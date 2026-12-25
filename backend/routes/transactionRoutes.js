const express = require('express');
const router = express.Router();
const Transaction = require('../models/Transaction');
const Account = require('../models/Account');
const Receipt = require('../models/Receipt');
const { protect } = require('../middleware/authMiddleware');
const { syncTransactionToExcel } = require('../utils/excelSyncService');
const { ensureReceiptForTransaction, generateTransactionId } = require('../utils/receiptService');

// @route   GET /api/transactions
// @desc    Get transactions (filter by type, partyMember, partyType, etc)
router.get('/', protect, async (req, res) => {
  try {
    if (!req.programId) return res.status(400).json({ message: 'No program selected' });
    const { type, sortBy, partyMember, partyType } = req.query;
    const filter = { programId: req.programId };
    if (type) filter.type = type;
    if (partyMember) filter.partyMember = partyMember;
    if (partyType) filter.partyType = partyType;
    
    let sortOptions = { date: -1, createdAt: -1 };
    if (sortBy === 'date_asc') sortOptions = { date: 1, createdAt: 1 };
    if (sortBy === 'amount_desc') sortOptions = { amount: -1 };
    if (sortBy === 'amount_asc') sortOptions = { amount: 1 };
    
    const transactions = await Transaction.find(filter)
      .populate('account', 'name type bankName accountNumber')
      .populate('party', 'customerName phone address')
      .populate('partyMember', 'name memberId designation contactNumber')
      .sort(sortOptions);
    res.json(transactions);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @route   POST /api/transactions
// @desc    Add Income, Expense or Transfer
router.post('/', protect, async (req, res) => {
  try {
    if (!req.programId) return res.status(400).json({ message: 'No program selected' });
    
    const {
      type, amount, account, toAccount, category, description, date,
      party, partyType, partyMember, partyName,
      paymentMethod, paymentReference, pendingAmount, status
    } = req.body;

    // Resolve account to infer default paymentMethod if not provided
    const primaryAcc = await Account.findOne({ _id: account, programId: req.programId });
    if (!primaryAcc) return res.status(404).json({ message: 'Account not found in this workspace' });

    const resolvedStatus = status && ['Cleared', 'Pending', 'Due', 'Approved', 'Cancelled'].includes(status)
      ? status
      : 'Cleared';

    const transaction = new Transaction({
      transactionId: generateTransactionId(),
      type, amount, account, toAccount, category, description, date, party,
      partyType: partyType || 'Others',
      partyMember: partyType === 'Member' ? (partyMember || null) : null,
      partyName: partyName || '',
      paymentMethod: paymentMethod || primaryAcc.type || 'Cash',
      paymentReference: paymentReference || '',
      pendingAmount: Number(pendingAmount) || 0,
      status: resolvedStatus,
      programId: req.programId
    });

    await transaction.save();

    // Update Account Balance (only if not Cancelled)
    if (resolvedStatus !== 'Cancelled') {
      if (type === 'Transfer') {
        if (!toAccount) throw new Error('toAccount is required for transfers');
        
        const targetAcc = await Account.findOne({ _id: toAccount, programId: req.programId });
        if (!targetAcc) throw new Error('Target account not found');
        
        primaryAcc.balance -= Number(amount);
        targetAcc.balance += Number(amount);
        
        await primaryAcc.save();
        await targetAcc.save();
      } else {
        if (type === 'Income') {
          primaryAcc.balance += Number(amount);
        } else if (type === 'Expense') {
          primaryAcc.balance -= Number(amount);
        }
        await primaryAcc.save();
      }
    }

    // Automatically issue sequential Receipt / Payment Voucher for Income / Expense
    if (type === 'Income' || type === 'Expense') {
      try {
        await ensureReceiptForTransaction(transaction, req.programId, req.user);
      } catch (rcptErr) {
        console.error('Auto receipt issue failed (will issue lazily on view):', rcptErr.message);
      }
    }

    const populatedTx = await Transaction.findById(transaction._id)
      .populate('account', 'name type bankName accountNumber')
      .populate('party', 'customerName phone address')
      .populate('partyMember', 'name memberId designation contactNumber');
      
    // Trigger Excel sync in background
    syncTransactionToExcel(transaction._id).catch(e => console.error("Background sync failed:", e));

    res.status(201).json(populatedTx || transaction);
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error' });
  }
});

router.put('/:id', protect, async (req, res) => {
  try {
    const oldTransaction = await Transaction.findOne({ _id: req.params.id, programId: req.programId });
    if (!oldTransaction) return res.status(404).json({ message: 'Transaction not found' });

    const { amount, account, type, partyType, partyMember, status } = req.body;
    const wasCancelled = oldTransaction.status === 'Cancelled';
    const nextStatus = status !== undefined ? status : oldTransaction.status;
    const willBeCancelled = nextStatus === 'Cancelled';
    
    // If amount, account, type, or cancellation status changed, revert old balance and apply new
    if (amount !== undefined || account !== undefined || type !== undefined || wasCancelled !== willBeCancelled) {
      if (!wasCancelled) {
        const acc = await Account.findById(oldTransaction.account);
        if (acc) {
          if (oldTransaction.type === 'Income') acc.balance -= oldTransaction.amount;
          else if (oldTransaction.type === 'Expense') acc.balance += oldTransaction.amount;
          await acc.save();
        }
      }

      if (!willBeCancelled) {
        const targetAccId = account || oldTransaction.account;
        const targetAcc = await Account.findById(targetAccId);
        if (targetAcc) {
          const targetType = type || oldTransaction.type;
          const targetAmount = amount !== undefined ? Number(amount) : oldTransaction.amount;
          
          if (targetType === 'Income') targetAcc.balance += targetAmount;
          else if (targetType === 'Expense') targetAcc.balance -= targetAmount;
          await targetAcc.save();
        }
      }
    }

    const updatePayload = { ...req.body };
    // Never allow client PUT to overwrite receiptNumber silently
    delete updatePayload.receiptNumber;
    delete updatePayload.programId;

    if (partyType === 'Member') {
      updatePayload.partyMember = partyMember || null;
    } else if (partyType === 'Others') {
      updatePayload.partyMember = null;
    }
    if (updatePayload.pendingAmount !== undefined) {
      updatePayload.pendingAmount = Number(updatePayload.pendingAmount) || 0;
    }

    const updatedTransaction = await Transaction.findByIdAndUpdate(
      req.params.id,
      { $set: updatePayload, $inc: { editCount: 1 } },
      { new: true }
    )
      .populate('account', 'name type bankName accountNumber')
      .populate('party', 'customerName phone address')
      .populate('partyMember', 'name memberId designation contactNumber');

    // Sync cancellation / revision note to existing Receipt without changing receipt number
    const existingReceipt = await Receipt.findOne({ transaction: req.params.id, programId: req.programId });
    if (existingReceipt) {
      if (willBeCancelled && existingReceipt.status !== 'Cancelled') {
        existingReceipt.status = 'Cancelled';
        existingReceipt.revisionCount = (existingReceipt.revisionCount || 1) + 1;
        existingReceipt.revisions.push({
          action: 'Cancelled',
          byUser: req.user?._id || null,
          byName: req.user?.name || 'User',
          timestamp: new Date(),
          note: 'Transaction cancelled'
        });
        await existingReceipt.save();
      } else if (!willBeCancelled && existingReceipt.status === 'Cancelled') {
        existingReceipt.status = 'Issued';
        existingReceipt.revisionCount = (existingReceipt.revisionCount || 1) + 1;
        existingReceipt.revisions.push({
          action: 'Restored',
          byUser: req.user?._id || null,
          byName: req.user?.name || 'User',
          timestamp: new Date(),
          note: 'Transaction restored from Cancelled'
        });
        await existingReceipt.save();
      } else {
        existingReceipt.revisionCount = (existingReceipt.revisionCount || 1) + 1;
        existingReceipt.revisions.push({
          action: 'Revised',
          byUser: req.user?._id || null,
          byName: req.user?.name || 'User',
          timestamp: new Date(),
          note: 'Transaction record updated'
        });
        await existingReceipt.save();
      }
    }
      
    res.json(updatedTransaction);
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error' });
  }
});

router.delete('/:id', protect, async (req, res) => {
  try {
    const transaction = await Transaction.findOne({ _id: req.params.id, programId: req.programId });
    if (!transaction) return res.status(404).json({ message: 'Not found' });

    if (transaction.status !== 'Cancelled') {
      const acc = await Account.findById(transaction.account);
      if (acc) {
        if (transaction.type === 'Income') acc.balance -= transaction.amount;
        else if (transaction.type === 'Expense') acc.balance += transaction.amount;
        await acc.save();
      }
    }

    await Transaction.findByIdAndDelete(req.params.id);
    await Receipt.deleteOne({ transaction: req.params.id, programId: req.programId });
    res.json({ message: 'Deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
