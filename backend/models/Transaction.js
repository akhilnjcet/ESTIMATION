const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema({
  programId: { type: mongoose.Schema.Types.ObjectId, ref: 'Program', required: true },
  transactionId: {
    type: String,
    unique: true
  },
  type: {
    type: String,
    enum: ['Income', 'Expense', 'Transfer'],
    required: true
  },
  amount: {
    type: Number,
    required: true
  },
  account: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Account',
    required: true
  },
  // If Transfer, we need a toAccount
  toAccount: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Account'
  },
  category: {
    type: String,
    required: true
  },
  description: {
    type: String
  },
  date: {
    type: Date,
    default: Date.now
  },
  receiptUrl: {
    type: String
  },
  party: {
    // Optional link to Customer/Supplier for Ledger tracking
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer'
  },
  partyType: {
    type: String,
    enum: ['Member', 'Others'],
    default: 'Others'
  },
  partyMember: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Staff'
  },
  partyName: {
    type: String
  },
  status: {
    type: String,
    enum: ['Cleared', 'Pending', 'Due', 'Approved', 'Cancelled'],
    default: 'Cleared'
  },
  receiptNumber: {
    type: String
  },
  paymentMethod: {
    type: String,
    default: ''
  },
  paymentReference: {
    type: String,
    default: ''
  },
  pendingAmount: {
    type: Number,
    default: 0
  },
  editCount: {
    type: Number,
    default: 0
  },
  excelSyncStatus: {
    type: String,
    enum: ['Synced', 'Pending', 'Failed'],
    default: 'Pending'
  },
  excelSyncTime: {
    type: Date
  },
  excelRowId: {
    type: String
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

transactionSchema.index({ programId: 1 });
transactionSchema.index({ programId: 1, receiptNumber: 1 });
transactionSchema.index({ date: -1 });

module.exports = mongoose.model('Transaction', transactionSchema);
