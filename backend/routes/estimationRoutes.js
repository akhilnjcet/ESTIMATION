const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const EstimationShare = require('../models/EstimationShare');
const Transaction = require('../models/Transaction');
const Program = require('../models/Program');
const ReceiptSettings = require('../models/ReceiptSettings');
const { protect } = require('../middleware/authMiddleware');

// Helper: verify user is admin or program owner for sharing/visibility management
const canManageSharing = async (req) => {
  if (!req.user) return false;
  if (req.user.role === 'admin') return true;
  if (!req.programId) return false;
  const program = await Program.findById(req.programId).select('owner').lean();
  return !!(program && program.owner && program.owner.toString() === req.user._id.toString());
};

// Shared calculation helper (matches Admin Dashboard & Public Dashboard 100%)
const computeEstimationFinancials = async (estimation) => {
  const txFilter = {
    programId: estimation.programId,
    type: { $in: ['Income', 'Expense'] },
    status: { $ne: 'Cancelled' }
  };

  if (estimation.transactionFrom || estimation.transactionTo) {
    txFilter.date = {};
    if (estimation.transactionFrom) {
      const from = new Date(estimation.transactionFrom);
      from.setHours(0, 0, 0, 0);
      txFilter.date.$gte = from;
    }
    if (estimation.transactionTo) {
      const to = new Date(estimation.transactionTo);
      to.setHours(23, 59, 59, 999);
      txFilter.date.$lte = to;
    }
  }

  const transactions = await Transaction.find(txFilter)
    .select('type amount category description date createdAt status')
    .sort({ date: -1, createdAt: -1 })
    .lean();

  let actualIncome = 0;
  let actualExpense = 0;
  const actualIncomeByCat = new Map();
  const actualExpenseByCat = new Map();

  transactions.forEach((t) => {
    const amt = Number(t.amount) || 0;
    const catKey = String(t.category || 'Uncategorized').trim();
    if (t.type === 'Income') {
      actualIncome += amt;
      actualIncomeByCat.set(catKey, (actualIncomeByCat.get(catKey) || 0) + amt);
    } else if (t.type === 'Expense') {
      actualExpense += amt;
      actualExpenseByCat.set(catKey, (actualExpenseByCat.get(catKey) || 0) + amt);
    }
  });

  const estIncomeItems = Array.isArray(estimation.estimatedIncomeItems) ? estimation.estimatedIncomeItems : [];
  const estExpenseItems = Array.isArray(estimation.estimatedExpenseItems) ? estimation.estimatedExpenseItems : [];

  const estimatedIncome = estIncomeItems.reduce((s, item) => s + (Number(item.estimatedAmount) || 0), 0);
  const estimatedExpense = estExpenseItems.reduce((s, item) => s + (Number(item.estimatedAmount) || 0), 0);

  const estimatedBalance = estimatedIncome - estimatedExpense;
  const availableBalance = actualIncome - actualExpense;
  const remainingExpenseBudget = estimatedExpense - actualExpense;
  const budgetUtilisation = estimatedExpense > 0
    ? Number(((actualExpense / estimatedExpense) * 100).toFixed(2))
    : null;
  const isOverBudget = estimatedExpense > 0 && actualExpense > estimatedExpense;

  // Build Expense comparison (include estimated categories + any actual unestimated categories)
  const expenseSeen = new Set();
  const expenseComparison = [];
  estExpenseItems.forEach((item) => {
    const key = String(item.category || '').trim();
    if (!key) return;
    const lower = key.toLowerCase();
    expenseSeen.add(lower);
    let actual = 0;
    for (const [aKey, aVal] of actualExpenseByCat.entries()) {
      if (aKey.toLowerCase() === lower) actual += aVal;
    }
    const est = Number(item.estimatedAmount) || 0;
    expenseComparison.push({
      category: item.label?.trim() || key,
      rawCategory: key,
      estimated: est,
      actual,
      remaining: est - actual
    });
  });
  for (const [aKey, aVal] of actualExpenseByCat.entries()) {
    if (!expenseSeen.has(aKey.toLowerCase())) {
      expenseComparison.push({
        category: aKey,
        rawCategory: aKey,
        estimated: 0,
        actual: aVal,
        remaining: 0 - aVal
      });
    }
  }

  // Build Income comparison (Variance = Actual Income − Estimated Income)
  const incomeSeen = new Set();
  const incomeComparison = [];
  estIncomeItems.forEach((item) => {
    const key = String(item.category || '').trim();
    if (!key) return;
    const lower = key.toLowerCase();
    incomeSeen.add(lower);
    let actual = 0;
    for (const [aKey, aVal] of actualIncomeByCat.entries()) {
      if (aKey.toLowerCase() === lower) actual += aVal;
    }
    const est = Number(item.estimatedAmount) || 0;
    incomeComparison.push({
      category: item.label?.trim() || key,
      rawCategory: key,
      estimated: est,
      actual,
      variance: actual - est
    });
  });
  for (const [aKey, aVal] of actualIncomeByCat.entries()) {
    if (!incomeSeen.has(aKey.toLowerCase())) {
      incomeComparison.push({
        category: aKey,
        rawCategory: aKey,
        estimated: 0,
        actual: aVal,
        variance: aVal - 0
      });
    }
  }

  return {
    estimatedIncome,
    estimatedExpense,
    estimatedBalance,
    actualIncome,
    actualExpense,
    availableBalance,
    remainingExpenseBudget,
    budgetUtilisation,
    isOverBudget,
    expenseComparison,
    incomeComparison,
    transactions
  };
};

// @route   GET /api/estimations
// @desc    List all estimations for current program with live financial summary
router.get('/', protect, async (req, res) => {
  try {
    if (!req.programId) return res.status(400).json({ message: 'No program selected' });
    const estimations = await EstimationShare.find({ programId: req.programId })
      .sort({ createdAt: -1 })
      .lean();

    const canManage = await canManageSharing(req);

    const enriched = await Promise.all(
      estimations.map(async (est) => {
        const fin = await computeEstimationFinancials(est);
        return {
          ...est,
          summary: {
            estimatedIncome: fin.estimatedIncome,
            estimatedExpense: fin.estimatedExpense,
            estimatedBalance: fin.estimatedBalance,
            actualIncome: fin.actualIncome,
            actualExpense: fin.actualExpense,
            availableBalance: fin.availableBalance,
            remainingExpenseBudget: fin.remainingExpenseBudget,
            budgetUtilisation: fin.budgetUtilisation,
            isOverBudget: fin.isOverBudget,
            transactionCount: fin.transactions.length
          }
        };
      })
    );

    res.json({ estimations: enriched, canManage });
  } catch (error) {
    console.error('GET_ESTIMATIONS_ERROR:', error);
    res.status(500).json({ message: error.message || 'Failed to load estimations' });
  }
});

// @route   GET /api/estimations/categories
// @desc    Get distinct Income and Expense categories used in existing transactions (for easy auto-import)
router.get('/categories', protect, async (req, res) => {
  try {
    if (!req.programId) return res.status(400).json({ message: 'No program selected' });
    const [incomeCats, expenseCats] = await Promise.all([
      Transaction.distinct('category', { programId: req.programId, type: 'Income', status: { $ne: 'Cancelled' } }),
      Transaction.distinct('category', { programId: req.programId, type: 'Expense', status: { $ne: 'Cancelled' } })
    ]);
    res.json({
      incomeCategories: incomeCats.filter(Boolean).sort(),
      expenseCategories: expenseCats.filter(Boolean).sort()
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Failed to load categories' });
  }
});

// @route   POST /api/estimations
// @desc    Create a new Estimation (Public Access defaults to OFF)
router.post('/', protect, async (req, res) => {
  try {
    if (!req.programId) return res.status(400).json({ message: 'No program selected' });
    const authorized = await canManageSharing(req);
    if (!authorized) {
      return res.status(403).json({ message: 'Only authorised administrators can create estimations.' });
    }

    const {
      title, eventDate, financialYear, description,
      transactionFrom, transactionTo,
      estimatedIncomeItems, estimatedExpenseItems
    } = req.body;

    if (!title || !String(title).trim()) {
      return res.status(400).json({ message: 'Estimation title is required.' });
    }

    const sanitizeItems = (arr) =>
      Array.isArray(arr)
        ? arr
            .filter((i) => i && String(i.category || '').trim())
            .map((i) => ({
              category: String(i.category).trim(),
              label: String(i.label || '').trim(),
              estimatedAmount: Math.max(0, Number(i.estimatedAmount) || 0)
            }))
        : [];

    const created = await EstimationShare.create({
      programId: req.programId,
      title: String(title).trim(),
      eventDate: eventDate ? new Date(eventDate) : null,
      financialYear: String(financialYear || '').trim(),
      description: String(description || '').trim(),
      transactionFrom: transactionFrom ? new Date(transactionFrom) : null,
      transactionTo: transactionTo ? new Date(transactionTo) : null,
      estimatedIncomeItems: sanitizeItems(estimatedIncomeItems),
      estimatedExpenseItems: sanitizeItems(estimatedExpenseItems),
      publicAccessEnabled: false, // STRICTLY OFF BY DEFAULT
      shareToken: null,
      createdBy: req.user._id,
      updatedBy: req.user._id
    });

    res.status(201).json(created);
  } catch (error) {
    console.error('CREATE_ESTIMATION_ERROR:', error);
    res.status(500).json({ message: error.message || 'Failed to create estimation' });
  }
});

// @route   PUT /api/estimations/:id
// @desc    Update an Estimation
router.put('/:id', protect, async (req, res) => {
  try {
    if (!req.programId) return res.status(400).json({ message: 'No program selected' });
    const authorized = await canManageSharing(req);
    if (!authorized) {
      return res.status(403).json({ message: 'Only authorised administrators can modify estimations.' });
    }

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid estimation ID' });
    }

    const {
      title, eventDate, financialYear, description,
      transactionFrom, transactionTo,
      estimatedIncomeItems, estimatedExpenseItems
    } = req.body;

    const sanitizeItems = (arr) =>
      Array.isArray(arr)
        ? arr
            .filter((i) => i && String(i.category || '').trim())
            .map((i) => ({
              category: String(i.category).trim(),
              label: String(i.label || '').trim(),
              estimatedAmount: Math.max(0, Number(i.estimatedAmount) || 0)
            }))
        : [];

    const update = { updatedBy: req.user._id };
    if (title !== undefined) update.title = String(title).trim();
    if (eventDate !== undefined) update.eventDate = eventDate ? new Date(eventDate) : null;
    if (financialYear !== undefined) update.financialYear = String(financialYear || '').trim();
    if (description !== undefined) update.description = String(description || '').trim();
    if (transactionFrom !== undefined) update.transactionFrom = transactionFrom ? new Date(transactionFrom) : null;
    if (transactionTo !== undefined) update.transactionTo = transactionTo ? new Date(transactionTo) : null;
    if (estimatedIncomeItems !== undefined) update.estimatedIncomeItems = sanitizeItems(estimatedIncomeItems);
    if (estimatedExpenseItems !== undefined) update.estimatedExpenseItems = sanitizeItems(estimatedExpenseItems);

    const updated = await EstimationShare.findOneAndUpdate(
      { _id: req.params.id, programId: req.programId },
      { $set: update },
      { new: true }
    );
    if (!updated) return res.status(404).json({ message: 'Estimation not found' });

    res.json(updated);
  } catch (error) {
    console.error('UPDATE_ESTIMATION_ERROR:', error);
    res.status(500).json({ message: error.message || 'Failed to update estimation' });
  }
});

// @route   PUT /api/estimations/:id/sharing
// @desc    Enable/Disable Public Access, generate token if missing, and persist visibility settings
router.put('/:id/sharing', protect, async (req, res) => {
  try {
    if (!req.programId) return res.status(400).json({ message: 'No program selected' });
    const authorized = await canManageSharing(req);
    if (!authorized) {
      return res.status(403).json({ message: 'Only authorised administrators can manage public sharing.' });
    }

    const est = await EstimationShare.findOne({ _id: req.params.id, programId: req.programId });
    if (!est) return res.status(404).json({ message: 'Estimation not found' });

    const { publicAccessEnabled, generateToken, visibility } = req.body;

    if (publicAccessEnabled !== undefined) {
      est.publicAccessEnabled = !!publicAccessEnabled;
      if (est.publicAccessEnabled && !est.shareToken) {
        est.shareToken = EstimationShare.generateSecureToken();
        est.lastSharedAt = new Date();
      }
    }

    if (generateToken && !est.shareToken) {
      est.shareToken = EstimationShare.generateSecureToken();
      est.lastSharedAt = new Date();
    }

    if (visibility && typeof visibility === 'object') {
      const allowedKeys = [
        'orgDetails', 'estimatedIncome', 'estimatedExpenses',
        'actualIncome', 'actualExpenses', 'remainingBalance',
        'categoryBreakdown', 'incomeTransactions', 'expenseTransactions',
        'charts', 'lastUpdated'
      ];
      const nextVis = { ...(est.visibility?.toObject ? est.visibility.toObject() : est.visibility) };
      allowedKeys.forEach((k) => {
        if (visibility[k] !== undefined) nextVis[k] = !!visibility[k];
      });
      est.visibility = nextVis;
    }

    est.updatedBy = req.user._id;
    await est.save();

    res.json({
      message: 'Public sharing settings saved permanently.',
      estimation: est
    });
  } catch (error) {
    console.error('UPDATE_SHARING_ERROR:', error);
    res.status(500).json({ message: error.message || 'Failed to update sharing settings' });
  }
});

// @route   POST /api/estimations/:id/regenerate-token
// @desc    Regenerate secure public link & QR code (permanently invalidates previous link/QR!)
router.post('/:id/regenerate-token', protect, async (req, res) => {
  try {
    if (!req.programId) return res.status(400).json({ message: 'No program selected' });
    const authorized = await canManageSharing(req);
    if (!authorized) {
      return res.status(403).json({ message: 'Only authorised administrators can regenerate public links.' });
    }

    const est = await EstimationShare.findOne({ _id: req.params.id, programId: req.programId });
    if (!est) return res.status(404).json({ message: 'Estimation not found' });

    let newToken = EstimationShare.generateSecureToken();
    for (let i = 0; i < 5; i++) {
      const exists = await EstimationShare.exists({ shareToken: newToken });
      if (!exists) break;
      newToken = EstimationShare.generateSecureToken();
    }

    est.shareToken = newToken;
    est.tokenRegeneratedAt = new Date();
    est.lastSharedAt = new Date();
    est.updatedBy = req.user._id;
    await est.save();

    res.json({
      message: 'New public link & QR Code generated. Old link is permanently invalid.',
      estimation: est
    });
  } catch (error) {
    console.error('REGENERATE_TOKEN_ERROR:', error);
    res.status(500).json({ message: error.message || 'Failed to regenerate link' });
  }
});

// @route   DELETE /api/estimations/:id
// @desc    Delete an estimation (never deletes actual transactions or balances!)
router.delete('/:id', protect, async (req, res) => {
  try {
    if (!req.programId) return res.status(400).json({ message: 'No program selected' });
    const authorized = await canManageSharing(req);
    if (!authorized) {
      return res.status(403).json({ message: 'Only authorised administrators can delete estimations.' });
    }
    const deleted = await EstimationShare.findOneAndDelete({ _id: req.params.id, programId: req.programId });
    if (!deleted) return res.status(404).json({ message: 'Estimation not found' });
    res.json({ message: 'Estimation deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Failed to delete estimation' });
  }
});

// Also export helper for public read-only route
router.computeEstimationFinancials = computeEstimationFinancials;
module.exports = router;
