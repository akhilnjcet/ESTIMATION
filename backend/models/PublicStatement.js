const mongoose = require('mongoose');
const crypto = require('crypto');

const snapshotTxSchema = new mongoose.Schema({
  sourceTxId: { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction', default: null },
  date: { type: Date, required: true },
  type: { type: String, enum: ['Income', 'Expense'], required: true },
  category: { type: String, default: '' },
  description: { type: String, default: '' },
  amount: { type: Number, required: true },
  paymentMethod: { type: String, default: '' },
  receiptNumber: { type: String, default: '' },
  partyName: { type: String, default: '' }
}, { _id: false });

const visibilitySchema = new mongoose.Schema({
  orgLogo: { type: Boolean, default: true },
  orgName: { type: Boolean, default: true },
  txDate: { type: Boolean, default: true },
  receiptNumber: { type: Boolean, default: true },
  voucherNumber: { type: Boolean, default: true },
  partyName: { type: Boolean, default: false }, // OFF by default
  txDescription: { type: Boolean, default: true },
  category: { type: Boolean, default: true },
  paymentMethod: { type: Boolean, default: true },
  incomeDetails: { type: Boolean, default: true },
  expenseDetails: { type: Boolean, default: true },
  netBalance: { type: Boolean, default: true },
  receiptPreview: { type: Boolean, default: false }, // OFF by default
  expenseBillPreview: { type: Boolean, default: false }, // OFF by default
  pdfDownload: { type: Boolean, default: false }, // OFF by default
  charts: { type: Boolean, default: true },
  lastUpdated: { type: Boolean, default: true }
}, { _id: false });

const publicStatementSchema = new mongoose.Schema({
  programId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Program',
    required: true,
    index: true
  },
  title: { type: String, required: true, trim: true },
  description: { type: String, default: '', trim: true },
  programmeName: { type: String, default: '', trim: true },
  financialYear: { type: String, default: '', trim: true },

  // 'income' | 'expense' | 'both'
  statementType: {
    type: String,
    enum: ['income', 'expense', 'both'],
    default: 'both'
  },
  // 'live' (auto-updates) | 'fixed' (frozen snapshot until admin refreshes)
  mode: {
    type: String,
    enum: ['live', 'fixed'],
    default: 'live'
  },
  // 'all' | 'selected' | 'filtered'
  selectionMode: {
    type: String,
    enum: ['all', 'selected', 'filtered'],
    default: 'all'
  },
  selectedTransactionIds: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Transaction'
  }],

  filters: {
    allTime: { type: Boolean, default: true },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    partyFilter: { type: String, default: 'ALL' }, // 'ALL' | 'MEMBERS_ONLY' | 'OTHERS_ONLY' | Staff _id
    categories: { type: [String], default: [] },
    accountIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Account' }]
  },

  // Frozen snapshot for Fixed Statement mode
  fixedSnapshot: {
    capturedAt: { type: Date, default: null },
    transactions: { type: [snapshotTxSchema], default: [] },
    totalIncome: { type: Number, default: 0 },
    totalExpense: { type: Number, default: 0 },
    netBalance: { type: Number, default: 0 }
  },

  // Cryptographically secure unpredictable token (never expose DB _id in public URL!)
  shareToken: {
    type: String,
    unique: true,
    required: true,
    index: true
  },
  enabled: { type: Boolean, default: true },
  isPermanent: { type: Boolean, default: true },
  expiresAt: { type: Date, default: null },

  visibility: {
    type: visibilitySchema,
    default: () => ({})
  },

  // Per-statement Fully Customisable QR Code Poster Design (never alters shareToken!)
  qrDesign: {
    type: mongoose.Schema.Types.Mixed,
    default: null
  },

  viewCount: { type: Number, default: 0 },
  tokenRegeneratedAt: { type: Date, default: null },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
}, { timestamps: true });

publicStatementSchema.statics.generateSecureToken = () => {
  return crypto.randomBytes(24).toString('base64url');
};

module.exports = mongoose.model('PublicStatement', publicStatementSchema);
