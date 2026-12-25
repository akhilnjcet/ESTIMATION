const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Receipt = require('../models/Receipt');
const ReceiptSettings = require('../models/ReceiptSettings');
const ReceiptSequence = require('../models/ReceiptSequence');
const Program = require('../models/Program');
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

// Helper: verify user is admin or owner of current program
const canEditSettings = async (req) => {
  if (!req.user) return false;
  if (req.user.role === 'admin') return true;
  if (!req.programId) return false;
  const program = await Program.findById(req.programId).select('owner').lean();
  return !!(program && program.owner && program.owner.toString() === req.user._id.toString());
};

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
      settings,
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

    // Sanitize signatory memberRef fields (empty string -> null)
    ['president', 'secretary', 'treasurer'].forEach((role) => {
      if (body[role]) {
        if (!body[role].memberRef || !mongoose.Types.ObjectId.isValid(body[role].memberRef)) {
          body[role].memberRef = null;
        }
        if (body[role].mode === 'manual') {
          body[role].memberRef = null;
        }
      }
    });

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
      settings: updated,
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

    res.json({ receipt, transaction, settings });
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
    const items = [];

    for (const tx of transactions) {
      const receipt = await ensureReceiptForTransaction(tx, req.programId, req.user);
      items.push({ receipt, transaction: tx });
    }

    res.json({ items, settings });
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
