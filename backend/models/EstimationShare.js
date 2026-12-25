const mongoose = require('mongoose');
const crypto = require('crypto');

const estimateItemSchema = new mongoose.Schema({
  category: { type: String, required: true, trim: true },
  label: { type: String, default: '', trim: true }, // Optional display label (e.g. Malayalam or English title)
  estimatedAmount: { type: Number, required: true, min: 0, default: 0 }
}, { _id: true });

const visibilitySchema = new mongoose.Schema({
  orgDetails: { type: Boolean, default: true },
  estimatedIncome: { type: Boolean, default: true },
  estimatedExpenses: { type: Boolean, default: true },
  actualIncome: { type: Boolean, default: true },
  actualExpenses: { type: Boolean, default: true },
  remainingBalance: { type: Boolean, default: true },
  categoryBreakdown: { type: Boolean, default: true },
  incomeTransactions: { type: Boolean, default: false },
  expenseTransactions: { type: Boolean, default: false },
  charts: { type: Boolean, default: true },
  lastUpdated: { type: Boolean, default: true }
}, { _id: false });

const estimationShareSchema = new mongoose.Schema({
  programId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Program',
    required: true,
    index: true
  },
  title: {
    type: String,
    required: true,
    trim: true
  },
  eventDate: {
    type: Date,
    default: null
  },
  financialYear: {
    type: String,
    default: '',
    trim: true
  },
  description: {
    type: String,
    default: '',
    trim: true
  },
  // Date filter window for matching live transactions (optional — blank = all program transactions)
  transactionFrom: { type: Date, default: null },
  transactionTo: { type: Date, default: null },

  // Estimated Income & Expense line items (linked to actual Transactions by matching category name)
  estimatedIncomeItems: {
    type: [estimateItemSchema],
    default: []
  },
  estimatedExpenseItems: {
    type: [estimateItemSchema],
    default: []
  },

  // Secure unpredictable public sharing token (never expose DB _id in public URLs!)
  shareToken: {
    type: String,
    unique: true,
    sparse: true,
    index: true
  },
  // Public Access is STRICTLY OFF by default
  publicAccessEnabled: {
    type: Boolean,
    default: false
  },
  visibility: {
    type: visibilitySchema,
    default: () => ({})
  },
  lastSharedAt: { type: Date, default: null },
  tokenRegeneratedAt: { type: Date, default: null },
  viewCount: { type: Number, default: 0 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
}, { timestamps: true });

estimationShareSchema.statics.generateSecureToken = () => {
  return crypto.randomBytes(24).toString('base64url');
};

module.exports = mongoose.model('EstimationShare', estimationShareSchema);
