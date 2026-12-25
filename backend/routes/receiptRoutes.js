const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const multer = require('multer');
const Receipt = require('../models/Receipt');
const ReceiptSettings = require('../models/ReceiptSettings');
const ReceiptSequence = require('../models/ReceiptSequence');
const ReceiptAsset = require('../models/ReceiptAsset');
const Program = require('../models/Program');
const Staff = require('../models/Staff');
const Transaction = require('../models/Transaction');
const { protect } = require('../middleware/authMiddleware');
const {
  getOrCreateReceiptSettings,
  buildOrgSnapshot,
  buildSignatorySnapshot,
  buildDisplaySnapshot,
  getPopulatedTransaction,
  ensureReceiptForTransaction,
  resolveFinancialYear
} = require('../utils/receiptService');

// Multer memory storage for exact original bytes (preserves PNG transparency, aspect ratio, & print quality)
const ALLOWED_SEAL_MIMES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);
const MAX_SEAL_BYTES = 3 * 1024 * 1024; // 3MB

const sealUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_SEAL_BYTES },
  fileFilter: (req, file, cb) => {
    const mime = String(file.mimetype || '').toLowerCase();
    const ext = String(file.originalname || '').toLowerCase().split('.').pop();
    const validExt = ['png', 'jpg', 'jpeg', 'webp'].includes(ext);
    if (!ALLOWED_SEAL_MIMES.has(mime) && !validExt) {
      return cb(new Error('Unsupported file format. Please upload PNG, JPG, JPEG, or WEBP image.'));
    }
    cb(null, true);
  }
});

// Verify actual file signature (magic bytes) so renamed/corrupt files are rejected cleanly
const detectImageMime = (buf) => {
  if (!buf || buf.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) return 'image/png';
  // JPEG: FF D8 FF
  if (buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return 'image/jpeg';
  // WEBP: RIFF....WEBP
  if (
    buf.slice(0, 4).toString('ascii') === 'RIFF' &&
    buf.slice(8, 12).toString('ascii') === 'WEBP'
  ) return 'image/webp';
  return null;
};

// Safely remove an old ReceiptAsset only if no issued receipt snapshot references it
const cleanupUnreferencedAsset = async (assetId, programId) => {
  if (!assetId || !mongoose.Types.ObjectId.isValid(assetId)) return;
  try {
    const refUrlPattern = `/api/receipts/asset/${assetId}`;
    const inUse = await Receipt.exists({
      programId,
      'organisationSnapshot.sealUrl': { $regex: refUrlPattern }
    });
    if (!inUse) {
      await ReceiptAsset.deleteOne({ _id: assetId, programId });
    }
  } catch (err) {
    console.warn('Asset cleanup skipped:', err.message);
  }
};

// Helper: sanitize & hydrate a signatory object for both member-linked and manual modes
// Fixes root cause where populated memberRef objects failed ObjectId.isValid() and got wiped to null!
const normalizeSignatoryInput = async (sig, defaultDesignation, programId, existingSig = null) => {
  if (!sig || typeof sig !== 'object') return existingSig || undefined;

  const mode = sig.mode === 'member' ? 'member' : 'manual';
  const rawRef = sig.memberRef && typeof sig.memberRef === 'object'
    ? (sig.memberRef._id || sig.memberRef.id || null)
    : (sig.memberRef || null);
  const validRef = rawRef && mongoose.Types.ObjectId.isValid(String(rawRef)) ? String(rawRef) : null;

  let name = typeof sig.name === 'string' ? sig.name.trim() : '';
  let memberId = typeof sig.memberId === 'string' ? sig.memberId.trim() : '';
  let memberRef = null;

  if (mode === 'member' && validRef) {
    memberRef = validRef;
    try {
      const staffDoc = await Staff.findOne({ _id: validRef, programId })
        .select('name memberId designation')
        .lean();
      if (staffDoc) {
        name = String(staffDoc.name || name).trim();
        memberId = String(staffDoc.memberId || memberId).trim();
      }
    } catch { /* fallback to submitted name */ }
  } else if (mode === 'manual') {
    memberRef = null;
  }

  // Filter accidental literal 'null' / 'undefined'
  if (name.toLowerCase() === 'null' || name.toLowerCase() === 'undefined') name = '';
  if (memberId.toLowerCase() === 'null' || memberId.toLowerCase() === 'undefined') memberId = '';

  const designation = (typeof sig.designation === 'string' && sig.designation.trim())
    ? sig.designation.trim()
    : defaultDesignation;

  // Preserve signatureUrl unless explicitly cleared to '' or replaced
  const signatureUrl = sig.signatureUrl !== undefined
    ? String(sig.signatureUrl || '')
    : (existingSig?.signatureUrl || '');

  return {
    mode,
    memberRef,
    name,
    memberId,
    designation,
    signatureUrl,
    showSignature: sig.showSignature !== false
  };
};

// Helper: ensure returned settings always carry resolved name & memberId on president/secretary/treasurer
const hydrateSettingsSignatories = (settingsDoc) => {
  if (!settingsDoc) return settingsDoc;
  const obj = typeof settingsDoc.toObject === 'function' ? settingsDoc.toObject() : { ...settingsDoc };
  ['president', 'secretary', 'treasurer'].forEach((role) => {
    const sig = obj[role];
    if (!sig) return;
    const memberObj = sig.memberRef && typeof sig.memberRef === 'object' ? sig.memberRef : null;
    let name = sig.mode === 'member' && memberObj?.name ? memberObj.name : (sig.name || '');
    let memberId = sig.mode === 'member' && memberObj?.memberId ? memberObj.memberId : (sig.memberId || '');
    if (String(name).toLowerCase() === 'null' || String(name).toLowerCase() === 'undefined') name = '';
    if (String(memberId).toLowerCase() === 'null' || String(memberId).toLowerCase() === 'undefined') memberId = '';
    obj[role] = {
      ...sig,
      name: String(name).trim(),
      memberId: String(memberId).trim(),
      memberRefId: memberObj?._id ? String(memberObj._id) : (sig.memberRef ? String(sig.memberRef) : null)
    };
  });
  return obj;
};

// Helper: check if an issued receipt is missing signatory names that ARE configured in live settings
const hasMissingSignatoriesComparedToSettings = (receipt, settings) => {
  if (!receipt || !settings) return false;
  return ['secretary', 'president', 'treasurer'].some((role) => {
    const snapName = String(receipt.signatoriesSnapshot?.[role]?.name || '').trim();
    const liveName = String(settings?.[role]?.name || '').trim();
    return !snapName && !!liveName;
  });
};

// Helper: verify user is admin or owner of current program
const canEditSettings = async (req) => {
  if (!req.user) return false;
  if (req.user.role === 'admin') return true;
  if (!req.programId) return false;
  const program = await Program.findById(req.programId).select('owner').lean();
  return !!(program && program.owner && program.owner.toString() === req.user._id.toString());
};

// @route   POST /api/receipts/seal
// @desc    Upload or replace Organisation Seal permanently in MongoDB (Admin / Owner ONLY)
router.post('/seal', protect, async (req, res) => {
  const authorized = await canEditSettings(req);
  if (!authorized) {
    return res.status(403).json({ message: 'Only authorised administrators can upload or replace the organisation seal.' });
  }
  if (!req.programId) return res.status(400).json({ message: 'No program selected' });

  sealUpload.single('seal')(req, res, async (uploadErr) => {
    try {
      if (uploadErr) {
        if (uploadErr.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ message: 'Seal image is too large. Maximum allowed size is 3 MB.' });
        }
        return res.status(400).json({ message: uploadErr.message || 'Invalid seal file upload.' });
      }
      if (!req.file || !req.file.buffer) {
        return res.status(400).json({ message: 'No seal image file received.' });
      }

      const detectedMime = detectImageMime(req.file.buffer);
      if (!detectedMime) {
        return res.status(400).json({ message: 'Invalid or corrupted image file. Please upload a valid PNG, JPG, JPEG, or WEBP seal.' });
      }

      // Ensure settings doc exists before attaching seal
      await getOrCreateReceiptSettings(req.programId);
      const prevSettings = await ReceiptSettings.findOne({ programId: req.programId }).select('sealAssetId enableSeal').lean();
      const oldAssetId = prevSettings?.sealAssetId || null;

      // Store exact original binary buffer permanently in MongoDB
      const asset = await ReceiptAsset.create({
        programId: req.programId,
        kind: 'seal',
        originalName: req.file.originalname || 'organisation-seal',
        mimeType: detectedMime,
        size: req.file.buffer.length,
        data: req.file.buffer,
        uploadedBy: req.user._id
      });

      const versionStamp = Date.now();
      const permanentUrl = `/api/receipts/asset/${asset._id}?v=${versionStamp}`;

      // Keep enableSeal enabled if user requested or leave as-is (preserve independent toggle)
      const updateDoc = {
        sealUrl: permanentUrl,
        sealAssetId: asset._id,
        sealOriginalName: req.file.originalname || 'organisation-seal',
        sealMimeType: detectedMime,
        sealSize: req.file.buffer.length,
        sealUpdatedAt: new Date(versionStamp),
        updatedBy: req.user._id
      };
      if (req.body?.autoEnable === 'true') {
        updateDoc.enableSeal = true;
      }

      const updated = await ReceiptSettings.findOneAndUpdate(
        { programId: req.programId },
        { $set: updateDoc },
        { new: true, upsert: true }
      )
        .populate('president.memberRef', 'name memberId designation contactNumber')
        .populate('secretary.memberRef', 'name memberId designation contactNumber')
        .populate('treasurer.memberRef', 'name memberId designation contactNumber');

      // Clean up old replaced seal asset if not referenced by issued receipts
      if (oldAssetId && oldAssetId.toString() !== asset._id.toString()) {
        cleanupUnreferencedAsset(oldAssetId, req.programId);
      }

      res.status(201).json({
        message: 'Organisation seal uploaded and saved permanently.',
        seal: {
          url: permanentUrl,
          assetId: asset._id,
          originalName: updateDoc.sealOriginalName,
          mimeType: detectedMime,
          size: updateDoc.sealSize,
          updatedAt: updateDoc.sealUpdatedAt
        },
        settings: updated
      });
    } catch (error) {
      console.error('UPLOAD_SEAL_ERROR:', error);
      res.status(500).json({ message: error.message || 'Server error while saving organisation seal.' });
    }
  });
});

// @route   DELETE /api/receipts/seal
// @desc    Remove Organisation Seal permanently (Admin / Owner ONLY)
router.delete('/seal', protect, async (req, res) => {
  try {
    if (!req.programId) return res.status(400).json({ message: 'No program selected' });
    const authorized = await canEditSettings(req);
    if (!authorized) {
      return res.status(403).json({ message: 'Only authorised administrators can remove the organisation seal.' });
    }

    const prevSettings = await ReceiptSettings.findOne({ programId: req.programId }).select('sealAssetId').lean();
    const oldAssetId = prevSettings?.sealAssetId || null;

    const updated = await ReceiptSettings.findOneAndUpdate(
      { programId: req.programId },
      {
        $set: {
          sealUrl: '',
          sealAssetId: null,
          sealOriginalName: '',
          sealMimeType: '',
          sealSize: 0,
          sealUpdatedAt: null,
          updatedBy: req.user._id
        }
      },
      { new: true }
    )
      .populate('president.memberRef', 'name memberId designation contactNumber')
      .populate('secretary.memberRef', 'name memberId designation contactNumber')
      .populate('treasurer.memberRef', 'name memberId designation contactNumber');

    if (oldAssetId) {
      cleanupUnreferencedAsset(oldAssetId, req.programId);
    }

    res.json({
      message: 'Organisation seal removed successfully.',
      settings: updated
    });
  } catch (error) {
    console.error('DELETE_SEAL_ERROR:', error);
    res.status(500).json({ message: error.message || 'Failed to remove organisation seal.' });
  }
});

// @route   GET /api/receipts/settings
// @desc    Get Receipt & Signatory Settings for current program (plus next number preview)
router.get('/settings', protect, async (req, res) => {
  try {
    if (!req.programId) return res.status(400).json({ message: 'No program selected' });
    const { settings, program } = await getOrCreateReceiptSettings(req.programId);

    const fy = resolveFinancialYear(new Date(), settings);
    const [incSeq, expSeq] = await Promise.all([
      ReceiptSequence.findOne({ programId: req.programId, type: 'Income', financialYear: fy }).lean(),
      ReceiptSequence.findOne({ programId: req.programId, type: 'Expense', financialYear: fy }).lean()
    ]);

    const nextIncomeSeq = Math.max(settings.incomeStartNumber || 1, (incSeq?.seq || 0) + 1);
    const nextExpenseSeq = Math.max(settings.expenseStartNumber || 1, (expSeq?.seq || 0) + 1);

    const canEdit = await canEditSettings(req);

    res.json({
      settings: hydrateSettingsSignatories(settings),
      programFallback: {
        name: program?.name || '',
        address: program?.address || '',
        phone: program?.phone || '',
        email: program?.email || '',
        gstNumber: program?.gstNumber || '',
        logo: program?.logo || ''
      },
      sequencePreview: {
        financialYear: fy,
        nextIncomeNumber: `${(settings.incomePrefix || 'INC').toUpperCase()}-${fy}-${String(nextIncomeSeq).padStart(settings.numberPadding || 4, '0')}`,
        nextExpenseNumber: `${(settings.expensePrefix || 'EXP').toUpperCase()}-${fy}-${String(nextExpenseSeq).padStart(settings.numberPadding || 4, '0')}`,
        incomeLastIssued: incSeq?.seq || 0,
        expenseLastIssued: expSeq?.seq || 0
      },
      canEdit
    });
  } catch (error) {
    console.error('GET_RECEIPT_SETTINGS_ERROR:', error);
    res.status(500).json({ message: error.message || 'Server error loading receipt settings' });
  }
});

// @route   PUT /api/receipts/settings
// @desc    Update Receipt & Signatory Settings (Admin / Program Owner ONLY)
router.put('/settings', protect, async (req, res) => {
  try {
    if (!req.programId) return res.status(400).json({ message: 'No program selected' });
    const authorized = await canEditSettings(req);
    if (!authorized) {
      return res.status(403).json({ message: 'Only authorised administrators can modify receipt and signatory settings.' });
    }

    const body = { ...req.body };
    delete body._id;
    delete body.__v;
    delete body.programId;
    delete body.createdAt;
    delete body.updatedAt;

    // Protect permanently stored seal metadata from being overwritten/cleared by unrelated settings saves.
    // Seal uploads/replacements use POST /api/receipts/seal; removal uses DELETE /api/receipts/seal.
    delete body.sealAssetId;
    delete body.sealOriginalName;
    delete body.sealMimeType;
    delete body.sealSize;
    delete body.sealUpdatedAt;
    if (
      body.sealUrl === undefined ||
      body.sealUrl === null ||
      body.sealUrl === '' ||
      String(body.sealUrl).startsWith('blob:')
    ) {
      delete body.sealUrl;
    } else {
      // Only allow permanent /api/receipts/asset/ URLs or existing data: URLs to remain untouched
      const existingSet = await ReceiptSettings.findOne({ programId: req.programId }).select('sealUrl').lean();
      if (existingSet?.sealUrl && existingSet.sealUrl.startsWith('/api/receipts/asset/') && body.sealUrl !== existingSet.sealUrl) {
        delete body.sealUrl;
      }
    }

    // Properly sanitize & resolve signatory memberRef (handles populated objects & string IDs)
    const existingSettings = await ReceiptSettings.findOne({ programId: req.programId }).lean();
    for (const [role, defaultLabel] of [['president', 'President'], ['secretary', 'Secretary'], ['treasurer', 'Treasurer']]) {
      if (body[role] !== undefined) {
        body[role] = await normalizeSignatoryInput(body[role], defaultLabel, req.programId, existingSettings?.[role]);
      }
    }

    // Validate prefixes & numeric bounds
    if (body.incomePrefix !== undefined) {
      body.incomePrefix = String(body.incomePrefix).trim().replace(/[^a-zA-Z0-9-]/g, '').toUpperCase() || 'INC';
    }
    if (body.expensePrefix !== undefined) {
      body.expensePrefix = String(body.expensePrefix).trim().replace(/[^a-zA-Z0-9-]/g, '').toUpperCase() || 'EXP';
    }
    if (body.incomeStartNumber !== undefined) {
      body.incomeStartNumber = Math.max(1, parseInt(body.incomeStartNumber, 10) || 1);
    }
    if (body.expenseStartNumber !== undefined) {
      body.expenseStartNumber = Math.max(1, parseInt(body.expenseStartNumber, 10) || 1);
    }
    if (body.numberPadding !== undefined) {
      body.numberPadding = Math.max(3, Math.min(8, parseInt(body.numberPadding, 10) || 4));
    }
    if (body.customWidthMm !== undefined) {
      body.customWidthMm = Math.max(100, Math.min(420, Number(body.customWidthMm) || 210));
    }
    if (body.customHeightMm !== undefined) {
      body.customHeightMm = Math.max(80, Math.min(420, Number(body.customHeightMm) || 148));
    }

    body.updatedBy = req.user._id;

    const updated = await ReceiptSettings.findOneAndUpdate(
      { programId: req.programId },
      { $set: body, $setOnInsert: { programId: req.programId } },
      { new: true, upsert: true }
    )
      .populate('president.memberRef', 'name memberId designation contactNumber')
      .populate('secretary.memberRef', 'name memberId designation contactNumber')
      .populate('treasurer.memberRef', 'name memberId designation contactNumber');

    const fy = resolveFinancialYear(new Date(), updated);
    const [incSeq, expSeq] = await Promise.all([
      ReceiptSequence.findOne({ programId: req.programId, type: 'Income', financialYear: fy }).lean(),
      ReceiptSequence.findOne({ programId: req.programId, type: 'Expense', financialYear: fy }).lean()
    ]);

    const nextIncomeSeq = Math.max(updated.incomeStartNumber || 1, (incSeq?.seq || 0) + 1);
    const nextExpenseSeq = Math.max(updated.expenseStartNumber || 1, (expSeq?.seq || 0) + 1);

    res.json({
      message: 'Receipt & Signatory Settings updated successfully.',
      settings: hydrateSettingsSignatories(updated),
      sequencePreview: {
        financialYear: fy,
        nextIncomeNumber: `${(updated.incomePrefix || 'INC').toUpperCase()}-${fy}-${String(nextIncomeSeq).padStart(updated.numberPadding || 4, '0')}`,
        nextExpenseNumber: `${(updated.expensePrefix || 'EXP').toUpperCase()}-${fy}-${String(nextExpenseSeq).padStart(updated.numberPadding || 4, '0')}`,
        incomeLastIssued: incSeq?.seq || 0,
        expenseLastIssued: expSeq?.seq || 0
      }
    });
  } catch (error) {
    console.error('UPDATE_RECEIPT_SETTINGS_ERROR:', error);
    res.status(500).json({ message: error.message || 'Server error updating receipt settings' });
  }
});

// @route   GET /api/receipts/transaction/:transactionId
// @desc    Get or lazily issue individual receipt for a transaction (scoped to programId)
router.get('/transaction/:transactionId', protect, async (req, res) => {
  try {
    if (!req.programId) return res.status(400).json({ message: 'No program selected' });
    const { transactionId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(transactionId)) {
      return res.status(400).json({ message: 'Invalid transaction ID' });
    }

    const transaction = await getPopulatedTransaction(transactionId, req.programId);
    if (!transaction) {
      return res.status(404).json({ message: 'Transaction not found in this workspace' });
    }

    if (!['Income', 'Expense'].includes(transaction.type)) {
      return res.status(400).json({ message: 'Receipts are available only for Income and Expense transactions.' });
    }

    const receipt = await ensureReceiptForTransaction(transaction, req.programId, req.user);
    const { settings } = await getOrCreateReceiptSettings(req.programId);
    const hydratedSettings = hydrateSettingsSignatories(settings);
    const canRefreshSignatories = await canEditSettings(req);
    const hasMissingSignatories = hasMissingSignatoriesComparedToSettings(receipt, hydratedSettings);

    res.json({
      receipt,
      transaction,
      settings: hydratedSettings,
      hasMissingSignatories,
      canRefreshSignatories
    });
  } catch (error) {
    console.error('GET_RECEIPT_BY_TX_ERROR:', error);
    res.status(500).json({ message: error.message || 'Failed to generate receipt' });
  }
});

// @route   GET /api/receipts/bulk?ids=id1,id2,...
// @desc    Fetch or lazily issue receipts for multiple transactions (GET supports viewers too)
router.get('/bulk', protect, async (req, res) => {
  try {
    if (!req.programId) return res.status(400).json({ message: 'No program selected' });
    const idsParam = req.query.ids || '';
    const ids = String(idsParam)
      .split(',')
      .map(s => s.trim())
      .filter(id => mongoose.Types.ObjectId.isValid(id));

    if (ids.length === 0) {
      return res.status(400).json({ message: 'No valid transaction IDs provided' });
    }
    if (ids.length > 200) {
      return res.status(400).json({ message: 'Maximum 200 receipts can be generated in one batch' });
    }

    const transactions = await Transaction.find({
      _id: { $in: ids },
      programId: req.programId,
      type: { $in: ['Income', 'Expense'] }
    })
      .populate('account', 'name type bankName accountNumber')
      .populate('party', 'customerName phone address email')
      .populate('partyMember', 'name memberId designation contactNumber')
      .sort({ date: 1, createdAt: 1 });

    // Preserve requested ordering if desired
    const { settings } = await getOrCreateReceiptSettings(req.programId);
    const hydratedSettings = hydrateSettingsSignatories(settings);
    const items = [];

    for (const tx of transactions) {
      const receipt = await ensureReceiptForTransaction(tx, req.programId, req.user);
      items.push({ receipt, transaction: tx });
    }

    res.json({ items, settings: hydratedSettings });
  } catch (error) {
    console.error('BULK_RECEIPTS_ERROR:', error);
    res.status(500).json({ message: error.message || 'Failed to fetch bulk receipts' });
  }
});

// @route   POST /api/receipts/:receiptId/log
// @desc    Record receipt activity (Downloaded / Printed / Shared / Viewed / Previewed)
router.post('/:receiptId/log', protect, async (req, res) => {
  try {
    if (!req.programId) return res.status(400).json({ message: 'No program selected' });
    const { receiptId } = req.params;
    const { action, note } = req.body;

    const allowedActions = ['Viewed', 'Previewed', 'Downloaded', 'Printed', 'Shared'];
    if (!allowedActions.includes(action)) {
      return res.status(400).json({ message: 'Invalid log action' });
    }

    const receipt = await Receipt.findOneAndUpdate(
      { _id: receiptId, programId: req.programId },
      {
        $push: {
          revisions: {
            $each: [{
              action,
              byUser: req.user._id,
              byName: req.user.name || req.user.email || 'User',
              timestamp: new Date(),
              note: note || ''
            }],
            $slice: -100 // keep latest 100 audit events
          }
        }
      },
      { new: true }
    );

    if (!receipt) return res.status(404).json({ message: 'Receipt not found' });
    res.json({ ok: true, revisions: receipt.revisions });
  } catch (error) {
    console.error('LOG_RECEIPT_ERROR:', error);
    res.status(500).json({ message: error.message || 'Failed to log receipt activity' });
  }
});

// @route   POST /api/receipts/:receiptId/refresh-snapshot
// @desc    Explicit ADMIN-ONLY refresh of receipt org/signatory snapshot (logs revision history)
router.post('/:receiptId/refresh-snapshot', protect, async (req, res) => {
  try {
    if (!req.programId) return res.status(400).json({ message: 'No program selected' });
    const authorized = await canEditSettings(req);
    if (!authorized) {
      return res.status(403).json({ message: 'Only authorised administrators can refresh issued receipt snapshots.' });
    }

    const receipt = await Receipt.findOne({ _id: req.params.receiptId, programId: req.programId });
    if (!receipt) return res.status(404).json({ message: 'Receipt not found' });

    const { settings, program } = await getOrCreateReceiptSettings(req.programId);
    const [presidentSnap, secretarySnap, treasurerSnap] = await Promise.all([
      buildSignatorySnapshot(settings?.president, 'President'),
      buildSignatorySnapshot(settings?.secretary, 'Secretary'),
      buildSignatorySnapshot(settings?.treasurer, 'Treasurer')
    ]);

    receipt.organisationSnapshot = buildOrgSnapshot(settings, program);
    receipt.signatoriesSnapshot = {
      president: presidentSnap,
      secretary: secretarySnap,
      treasurer: treasurerSnap
    };
    receipt.displayConfigSnapshot = buildDisplaySnapshot(settings);
    receipt.revisionCount = (receipt.revisionCount || 1) + 1;
    receipt.revisions.push({
      action: 'SnapshotRefreshed',
      byUser: req.user._id,
      byName: req.user.name || req.user.email || 'Admin',
      timestamp: new Date(),
      note: req.body?.note || 'Receipt organisation & signatory details refreshed from current settings by admin'
    });

    await receipt.save();
    res.json({ receipt, message: 'Receipt snapshot refreshed and logged.' });
  } catch (error) {
    console.error('REFRESH_SNAPSHOT_ERROR:', error);
    res.status(500).json({ message: error.message || 'Failed to refresh receipt snapshot' });
  }
});

// @route   GET /api/receipts/list
// @desc    List issued receipts for current program
router.get('/list', protect, async (req, res) => {
  try {
    if (!req.programId) return res.status(400).json({ message: 'No program selected' });
    const filter = { programId: req.programId };
    if (req.query.type && ['Income', 'Expense'].includes(req.query.type)) {
      filter.type = req.query.type;
    }
    const receipts = await Receipt.find(filter)
      .sort({ issuedAt: -1 })
      .limit(200)
      .select('-organisationSnapshot.logo -organisationSnapshot.sealUrl -signatoriesSnapshot.president.signatureUrl -signatoriesSnapshot.secretary.signatureUrl -signatoriesSnapshot.treasurer.signatureUrl');
    res.json(receipts);
  } catch (error) {
    res.status(500).json({ message: error.message || 'Failed to list receipts' });
  }
});

module.exports = router;
