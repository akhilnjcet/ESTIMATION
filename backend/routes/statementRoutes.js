const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const multer = require('multer');
const PublicStatement = require('../models/PublicStatement');
const QrTemplate = require('../models/QrTemplate');
const ReceiptAsset = require('../models/ReceiptAsset');
const Transaction = require('../models/Transaction');
const Program = require('../models/Program');
const { protect } = require('../middleware/authMiddleware');

const qrAssetUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = String(file.originalname || '').toLowerCase().split('.').pop();
    const ok = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(String(file.mimetype || '').toLowerCase()) ||
      ['png', 'jpg', 'jpeg', 'webp'].includes(ext);
    if (!ok) return cb(new Error('Unsupported format. Upload PNG, JPG, JPEG, or WEBP.'));
    cb(null, true);
  }
});

const detectImageMime = (buf) => {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) return 'image/png';
  if (buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return 'image/jpeg';
  if (buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  return null;
};

const ALLOWED_VISIBILITY_KEYS = [
  'orgLogo', 'orgName', 'txDate', 'receiptNumber', 'voucherNumber',
  'partyName', 'txDescription', 'category', 'paymentMethod',
  'incomeDetails', 'expenseDetails', 'netBalance',
  'receiptPreview', 'expenseBillPreview', 'pdfDownload',
  'charts', 'lastUpdated'
];

const canManageStatements = async (req) => {
  if (!req.user) return false;
  if (req.user.role === 'admin') return true;
  if (!req.programId) return false;
  const program = await Program.findById(req.programId).select('owner').lean();
  return !!(program && program.owner && program.owner.toString() === req.user._id.toString());
};

/**
 * Safely sanitize a Transaction document into a normalized statement row.
 * Strips all private details (phone, email, bank account numbers, UPI IDs, paymentReference, etc.).
 */
const normalizeTxRow = (t) => {
  const memberObj = t.partyMember && typeof t.partyMember === 'object' ? t.partyMember : null;
  const rawParty = memberObj?.name
    ? memberObj.name
    : (t.partyName ? String(t.partyName).replace(/\s*\([^)]+\)\s*$/, '').trim() : '');

  const payMethod = (t.paymentMethod && String(t.paymentMethod).trim())
    || (t.account && typeof t.account === 'object' && t.account.type ? String(t.account.type).trim() : '')
    || 'Cash';

  return {
    sourceTxId: t._id,
    date: t.date || t.createdAt || new Date(),
    type: t.type,
    category: String(t.category || 'General').trim(),
    description: String(t.description || '').trim(),
    amount: Number(t.amount) || 0,
    paymentMethod: payMethod,
    receiptNumber: String(t.receiptNumber || '').trim(),
    partyName: rawParty
  };
};

/**
 * Fetch matching active (non-Cancelled, non-Transfer) transactions strictly scoped to statement.programId
 */
const queryTransactionsForStatement = async (statement) => {
  const filter = {
    programId: statement.programId,
    status: { $ne: 'Cancelled' }
  };

  // Statement Type scoping (strictly enforce Income Only / Expense Only / Both)
  if (statement.statementType === 'income') {
    filter.type = 'Income';
  } else if (statement.statementType === 'expense') {
    filter.type = 'Expense';
  } else {
    filter.type = { $in: ['Income', 'Expense'] }; // excludes internal Transfers
  }

  // Transaction Selection scoping
  if (statement.selectionMode === 'selected') {
    const validIds = (statement.selectedTransactionIds || [])
      .filter((id) => mongoose.Types.ObjectId.isValid(String(id)));
    if (validIds.length === 0) return [];
    filter._id = { $in: validIds };
  } else {
    const f = statement.filters || {};
    if (!f.allTime && (f.startDate || f.endDate)) {
      filter.date = {};
      if (f.startDate) {
        const sd = new Date(f.startDate);
        sd.setHours(0, 0, 0, 0);
        filter.date.$gte = sd;
      }
      if (f.endDate) {
        const ed = new Date(f.endDate);
        ed.setHours(23, 59, 59, 999);
        filter.date.$lte = ed;
      }
    }

    if (f.partyFilter && f.partyFilter !== 'ALL') {
      if (f.partyFilter === 'MEMBERS_ONLY') {
        filter.$or = [{ partyType: 'Member' }, { partyMember: { $ne: null } }];
      } else if (f.partyFilter === 'OTHERS_ONLY') {
        filter.partyType = 'Others';
        filter.partyMember = null;
      } else if (mongoose.Types.ObjectId.isValid(f.partyFilter)) {
        filter.partyMember = new mongoose.Types.ObjectId(f.partyFilter);
      }
    }

    if (Array.isArray(f.categories) && f.categories.length > 0) {
      filter.category = { $in: f.categories };
    }

    if (Array.isArray(f.accountIds) && f.accountIds.length > 0) {
      const accIds = f.accountIds
        .filter((id) => mongoose.Types.ObjectId.isValid(String(id)))
        .map((id) => new mongoose.Types.ObjectId(String(id)));
      if (accIds.length > 0) filter.account = { $in: accIds };
    }
  }

  const rawTxs = await Transaction.find(filter)
    .select('date createdAt type category description amount paymentMethod receiptNumber partyName partyType partyMember account status')
    .populate('account', 'type') // ONLY type (Cash/Bank/UPI), NEVER accountNumber/bankName/balance!
    .populate('partyMember', 'name') // ONLY name, NEVER contactNumber/memberId!
    .sort({ date: -1, createdAt: -1 })
    .lean();

  // Deduplicate by _id just in case
  const seen = new Set();
  const rows = [];
  for (const t of rawTxs) {
    const key = String(t._id);
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(normalizeTxRow(t));
  }
  return rows;
};

const computeSnapshotFromRows = (rows) => {
  let totalIncome = 0;
  let totalExpense = 0;
  for (const r of rows) {
    if (r.type === 'Income') totalIncome += Number(r.amount) || 0;
    else if (r.type === 'Expense') totalExpense += Number(r.amount) || 0;
  }
  return {
    capturedAt: new Date(),
    transactions: rows,
    totalIncome,
    totalExpense,
    netBalance: totalIncome - totalExpense
  };
};

const sanitizeVisibility = (input, existing = null) => {
  const base = existing ? (existing.toObject ? existing.toObject() : { ...existing }) : {
    orgLogo: true,
    orgName: true,
    txDate: true,
    receiptNumber: true,
    voucherNumber: true,
    partyName: false,
    txDescription: true,
    category: true,
    paymentMethod: true,
    incomeDetails: true,
    expenseDetails: true,
    netBalance: true,
    receiptPreview: false,
    expenseBillPreview: false,
    pdfDownload: false,
    charts: true,
    lastUpdated: true
  };
  if (input && typeof input === 'object') {
    ALLOWED_VISIBILITY_KEYS.forEach((k) => {
      if (input[k] !== undefined) base[k] = !!input[k];
    });
  }
  return base;
};

const sanitizeFilters = (f) => ({
  allTime: f?.allTime !== undefined ? !!f.allTime : true,
  startDate: f?.startDate ? new Date(f.startDate) : null,
  endDate: f?.endDate ? new Date(f.endDate) : null,
  partyFilter: f?.partyFilter ? String(f.partyFilter) : 'ALL',
  categories: Array.isArray(f?.categories) ? f.categories.filter(Boolean).map(String) : [],
  accountIds: Array.isArray(f?.accountIds)
    ? f.accountIds.filter((id) => mongoose.Types.ObjectId.isValid(String(id)))
    : []
});

// @route   GET /api/statements
// @desc    List all public statements for current program
router.get('/', protect, async (req, res) => {
  try {
    if (!req.programId) return res.status(400).json({ message: 'No program selected' });
    const docs = await PublicStatement.find({ programId: req.programId })
      .sort({ createdAt: -1 })
      .select('-fixedSnapshot.transactions')
      .lean();
    const canManage = await canManageStatements(req);

    const now = Date.now();
    const enriched = docs.map((d) => {
      const isExpired = !d.isPermanent && d.expiresAt && new Date(d.expiresAt).getTime() < now;
      const computedStatus = !d.enabled ? 'Disabled' : (isExpired ? 'Expired' : 'Active');
      return { ...d, computedStatus };
    });

    res.json({ statements: enriched, canManage });
  } catch (error) {
    console.error('GET_STATEMENTS_ERROR:', error);
    res.status(500).json({ message: error.message || 'Failed to load public statements' });
  }
});

// @route   POST /api/statements
// @desc    Create a new Public Ledger Statement share with secure token
router.post('/', protect, async (req, res) => {
  try {
    if (!req.programId) return res.status(400).json({ message: 'No program selected' });
    const authorized = await canManageStatements(req);
    if (!authorized) {
      return res.status(403).json({ message: 'Only authorised administrators can share statements.' });
    }

    const {
      title, description, programmeName, financialYear,
      statementType, mode, selectionMode, selectedTransactionIds,
      filters, enabled, isPermanent, expiresAt, visibility
    } = req.body;

    if (!title || !String(title).trim()) {
      return res.status(400).json({ message: 'Statement title is required.' });
    }

    const resolvedSelection = ['all', 'selected', 'filtered'].includes(selectionMode) ? selectionMode : 'all';
    const resolvedMode = resolvedSelection === 'selected' && !mode
      ? 'fixed'
      : (mode === 'fixed' ? 'fixed' : 'live');

    let shareToken = PublicStatement.generateSecureToken();
    for (let i = 0; i < 5; i++) {
      const exists = await PublicStatement.exists({ shareToken });
      if (!exists) break;
      shareToken = PublicStatement.generateSecureToken();
    }

    const doc = new PublicStatement({
      programId: req.programId,
      title: String(title).trim(),
      description: String(description || '').trim(),
      programmeName: String(programmeName || '').trim(),
      financialYear: String(financialYear || '').trim(),
      statementType: ['income', 'expense', 'both'].includes(statementType) ? statementType : 'both',
      mode: resolvedMode,
      selectionMode: resolvedSelection,
      selectedTransactionIds: Array.isArray(selectedTransactionIds)
        ? selectedTransactionIds.filter((id) => mongoose.Types.ObjectId.isValid(String(id)))
        : [],
      filters: sanitizeFilters(filters),
      shareToken,
      enabled: enabled !== undefined ? !!enabled : true,
      isPermanent: isPermanent !== undefined ? !!isPermanent : true,
      expiresAt: isPermanent === false && expiresAt ? new Date(expiresAt) : null,
      visibility: sanitizeVisibility(visibility),
      createdBy: req.user._id,
      updatedBy: req.user._id
    });

    if (doc.mode === 'fixed') {
      const rows = await queryTransactionsForStatement(doc);
      doc.fixedSnapshot = computeSnapshotFromRows(rows);
    }

    await doc.save();

    res.status(201).json({
      message: 'Public Statement created successfully.',
      statement: doc
    });
  } catch (error) {
    console.error('CREATE_STATEMENT_ERROR:', error);
    res.status(500).json({ message: error.message || 'Failed to create public statement' });
  }
});

// @route   PUT /api/statements/:id
// @desc    Update Public Statement sharing & visibility settings
router.put('/:id', protect, async (req, res) => {
  try {
    if (!req.programId) return res.status(400).json({ message: 'No program selected' });
    const authorized = await canManageStatements(req);
    if (!authorized) {
      return res.status(403).json({ message: 'Only authorised administrators can modify shared statements.' });
    }

    const doc = await PublicStatement.findOne({ _id: req.params.id, programId: req.programId });
    if (!doc) return res.status(404).json({ message: 'Public statement not found' });

    const {
      title, description, programmeName, financialYear,
      statementType, mode, selectionMode, selectedTransactionIds,
      filters, enabled, isPermanent, expiresAt, visibility, recaptureSnapshot
    } = req.body;

    if (title !== undefined) doc.title = String(title).trim();
    if (description !== undefined) doc.description = String(description || '').trim();
    if (programmeName !== undefined) doc.programmeName = String(programmeName || '').trim();
    if (financialYear !== undefined) doc.financialYear = String(financialYear || '').trim();
    if (statementType && ['income', 'expense', 'both'].includes(statementType)) doc.statementType = statementType;
    if (mode && ['live', 'fixed'].includes(mode)) doc.mode = mode;
    if (selectionMode && ['all', 'selected', 'filtered'].includes(selectionMode)) doc.selectionMode = selectionMode;
    if (Array.isArray(selectedTransactionIds)) {
      doc.selectedTransactionIds = selectedTransactionIds.filter((id) => mongoose.Types.ObjectId.isValid(String(id)));
    }
    if (filters !== undefined) doc.filters = sanitizeFilters(filters);
    if (enabled !== undefined) doc.enabled = !!enabled;
    if (isPermanent !== undefined) doc.isPermanent = !!isPermanent;
    if (doc.isPermanent) doc.expiresAt = null;
    else if (expiresAt !== undefined) doc.expiresAt = expiresAt ? new Date(expiresAt) : null;
    if (visibility !== undefined) doc.visibility = sanitizeVisibility(visibility, doc.visibility);

    if (doc.mode === 'fixed' && (recaptureSnapshot || !doc.fixedSnapshot?.capturedAt)) {
      const rows = await queryTransactionsForStatement(doc);
      doc.fixedSnapshot = computeSnapshotFromRows(rows);
    }

    doc.updatedBy = req.user._id;
    await doc.save();

    res.json({
      message: 'Public Statement updated successfully.',
      statement: doc
    });
  } catch (error) {
    console.error('UPDATE_STATEMENT_ERROR:', error);
    res.status(500).json({ message: error.message || 'Failed to update public statement' });
  }
});

// @route   POST /api/statements/:id/regenerate-token
// @desc    Regenerate secure token (permanently invalidates previous link & QR Code!)
router.post('/:id/regenerate-token', protect, async (req, res) => {
  try {
    if (!req.programId) return res.status(400).json({ message: 'No program selected' });
    const authorized = await canManageStatements(req);
    if (!authorized) {
      return res.status(403).json({ message: 'Only authorised administrators can regenerate statement links.' });
    }

    const doc = await PublicStatement.findOne({ _id: req.params.id, programId: req.programId });
    if (!doc) return res.status(404).json({ message: 'Public statement not found' });

    let newToken = PublicStatement.generateSecureToken();
    for (let i = 0; i < 5; i++) {
      const exists = await PublicStatement.exists({ shareToken: newToken });
      if (!exists) break;
      newToken = PublicStatement.generateSecureToken();
    }

    doc.shareToken = newToken;
    doc.tokenRegeneratedAt = new Date();
    doc.updatedBy = req.user._id;
    await doc.save();

    res.json({
      message: 'Link & QR Code regenerated. Old link is permanently invalid.',
      statement: doc
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Failed to regenerate token' });
  }
});

// @route   POST /api/statements/:id/refresh-snapshot
// @desc    Explicitly refresh a Fixed Statement snapshot from current matching transactions
router.post('/:id/refresh-snapshot', protect, async (req, res) => {
  try {
    if (!req.programId) return res.status(400).json({ message: 'No program selected' });
    const authorized = await canManageStatements(req);
    if (!authorized) {
      return res.status(403).json({ message: 'Only authorised administrators can refresh fixed statements.' });
    }

    const doc = await PublicStatement.findOne({ _id: req.params.id, programId: req.programId });
    if (!doc) return res.status(404).json({ message: 'Public statement not found' });

    const rows = await queryTransactionsForStatement(doc);
    doc.fixedSnapshot = computeSnapshotFromRows(rows);
    doc.updatedBy = req.user._id;
    await doc.save();

    res.json({
      message: 'Fixed statement snapshot refreshed with latest transactions.',
      statement: doc
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Failed to refresh fixed statement' });
  }
});

// @route   POST /api/statements/qr-asset
// @desc    Upload custom QR centre logo or poster background image permanently to MongoDB (Admin ONLY)
router.post('/qr-asset', protect, async (req, res) => {
  const authorized = await canManageStatements(req);
  if (!authorized) {
    return res.status(403).json({ message: 'Only authorised administrators can upload QR design assets.' });
  }
  if (!req.programId) return res.status(400).json({ message: 'No program selected' });

  qrAssetUpload.single('file')(req, res, async (err) => {
    try {
      if (err) {
        return res.status(400).json({ message: err.code === 'LIMIT_FILE_SIZE' ? 'Image too large (max 3 MB).' : err.message });
      }
      if (!req.file?.buffer) return res.status(400).json({ message: 'No image file received.' });
      const mime = detectImageMime(req.file.buffer);
      if (!mime) return res.status(400).json({ message: 'Invalid image file. Use PNG, JPG, JPEG, or WEBP.' });

      const asset = await ReceiptAsset.create({
        programId: req.programId,
        kind: req.body?.kind === 'bg' ? 'logo' : 'logo',
        originalName: req.file.originalname || 'qr-asset',
        mimeType: mime,
        size: req.file.buffer.length,
        data: req.file.buffer,
        uploadedBy: req.user._id
      });

      const url = `/api/receipts/asset/${asset._id}?v=${Date.now()}`;
      res.status(201).json({
        url,
        assetId: asset._id,
        originalName: asset.originalName,
        mimeType: mime,
        size: asset.size
      });
    } catch (uploadErr) {
      console.error('QR_ASSET_UPLOAD_ERROR:', uploadErr);
      res.status(500).json({ message: uploadErr.message || 'Failed to save QR asset.' });
    }
  });
});

// @route   GET /api/statements/qr-templates
// @desc    Get saved custom QR templates & default template for current program
router.get('/qr-templates', protect, async (req, res) => {
  try {
    if (!req.programId) return res.status(400).json({ message: 'No program selected' });
    const templates = await QrTemplate.find({ programId: req.programId }).sort({ isDefault: -1, updatedAt: -1 }).lean();
    res.json({ templates });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Failed to load templates' });
  }
});

// @route   POST /api/statements/qr-templates
// @desc    Save a custom QR template (or save as Default Template for workspace)
router.post('/qr-templates', protect, async (req, res) => {
  try {
    if (!req.programId) return res.status(400).json({ message: 'No program selected' });
    const authorized = await canManageStatements(req);
    if (!authorized) {
      return res.status(403).json({ message: 'Only authorised administrators can save QR templates.' });
    }
    const { name, design, isDefault } = req.body;
    if (!name || !String(name).trim()) return res.status(400).json({ message: 'Template name is required.' });
    if (!design || typeof design !== 'object') return res.status(400).json({ message: 'Design data is required.' });

    if (isDefault) {
      await QrTemplate.updateMany({ programId: req.programId, isDefault: true }, { $set: { isDefault: false } });
    }

    const template = await QrTemplate.create({
      programId: req.programId,
      name: String(name).trim(),
      isDefault: !!isDefault,
      design,
      createdBy: req.user._id
    });
    res.status(201).json({ template, message: isDefault ? 'Saved as Default QR Template!' : 'Custom template saved!' });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Failed to save template' });
  }
});

// @route   DELETE /api/statements/qr-templates/:templateId
// @desc    Delete a saved custom QR template
router.delete('/qr-templates/:templateId', protect, async (req, res) => {
  try {
    if (!req.programId) return res.status(400).json({ message: 'No program selected' });
    const authorized = await canManageStatements(req);
    if (!authorized) return res.status(403).json({ message: 'Only authorised administrators can delete templates.' });
    const deleted = await QrTemplate.findOneAndDelete({ _id: req.params.templateId, programId: req.programId });
    if (!deleted) return res.status(404).json({ message: 'Template not found' });
    res.json({ message: 'Template deleted.' });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Failed to delete template' });
  }
});

// @route   PUT /api/statements/:id/qr-design
// @desc    Save custom QR poster design for a statement (NEVER modifies shareToken or link!)
router.put('/:id/qr-design', protect, async (req, res) => {
  try {
    if (!req.programId) return res.status(400).json({ message: 'No program selected' });
    const authorized = await canManageStatements(req);
    if (!authorized) {
      return res.status(403).json({ message: 'Only authorised administrators can customise QR designs.' });
    }
    const { qrDesign } = req.body;
    if (!qrDesign || typeof qrDesign !== 'object') {
      return res.status(400).json({ message: 'Invalid qrDesign payload' });
    }
    const updated = await PublicStatement.findOneAndUpdate(
      { _id: req.params.id, programId: req.programId },
      { $set: { qrDesign, updatedBy: req.user._id } },
      { new: true }
    );
    if (!updated) return res.status(404).json({ message: 'Public statement not found' });
    res.json({ message: 'QR Design saved permanently!', statement: updated });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Failed to save QR design' });
  }
});

// @route   DELETE /api/statements/:id
// @desc    Delete ONLY the Public Statement share (NEVER deletes any Income/Expense/Ledger transaction!)
router.delete('/:id', protect, async (req, res) => {
  try {
    if (!req.programId) return res.status(400).json({ message: 'No program selected' });
    const authorized = await canManageStatements(req);
    if (!authorized) {
      return res.status(403).json({ message: 'Only authorised administrators can delete public shares.' });
    }
    const deleted = await PublicStatement.findOneAndDelete({ _id: req.params.id, programId: req.programId });
    if (!deleted) return res.status(404).json({ message: 'Public statement not found' });
    res.json({ message: 'Public share deleted. Original transactions were not affected.' });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Failed to delete public statement' });
  }
});

router.queryTransactionsForStatement = queryTransactionsForStatement;
module.exports = router;
