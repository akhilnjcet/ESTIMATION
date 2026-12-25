const mongoose = require('mongoose');

const signatorySchema = new mongoose.Schema({
  mode: {
    type: String,
    enum: ['member', 'manual'],
    default: 'manual'
  },
  memberRef: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Staff',
    default: null
  },
  name: { type: String, default: '' },
  memberId: { type: String, default: '' },
  designation: { type: String, default: '' },
  signatureUrl: { type: String, default: '' },
  showSignature: { type: Boolean, default: true }
}, { _id: false });

const visibleFieldsSchema = new mongoose.Schema({
  logo: { type: Boolean, default: true },
  address: { type: Boolean, default: true },
  contactNumber: { type: Boolean, default: true },
  email: { type: Boolean, default: false },
  registrationNumber: { type: Boolean, default: true },
  transactionId: { type: Boolean, default: true },
  memberId: { type: Boolean, default: true },
  category: { type: Boolean, default: true },
  showIncomeCategory: { type: Boolean, default: true },
  showExpenseCategory: { type: Boolean, default: true },
  description: { type: Boolean, default: true },
  account: { type: Boolean, default: true },
  paymentMethod: { type: Boolean, default: true },
  paymentReference: { type: Boolean, default: true },
  pendingBalance: { type: Boolean, default: true },
  amountInWords: { type: Boolean, default: true },
  footerMessage: { type: Boolean, default: true },
  receiverSignature: { type: Boolean, default: true } // For expense vouchers
}, { _id: false });

const receiptSettingsSchema = new mongoose.Schema({
  programId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Program',
    required: true,
    unique: true
  },

  // Organisation details (falls back to Program fields if blank)
  organisationName: { type: String, default: '' },
  address: { type: String, default: '' },
  contactNumber: { type: String, default: '' },
  email: { type: String, default: '' },
  registrationNumber: { type: String, default: '' },
  logo: { type: String, default: '' },

  // Numbering configuration
  incomePrefix: { type: String, default: 'INC' },
  expensePrefix: { type: String, default: 'EXP' },
  financialYear: { type: String, default: '' }, // e.g., '2026' or '2026-27' (blank = auto from tx date year)
  useFinancialYearRange: { type: Boolean, default: false }, // false -> '2026', true -> '2026-27'
  incomeStartNumber: { type: Number, default: 1, min: 1 },
  expenseStartNumber: { type: Number, default: 1, min: 1 },
  numberPadding: { type: Number, default: 4, min: 3, max: 8 },

  // Print & Layout preferences
  defaultPaperSize: {
    type: String,
    enum: ['a5-landscape', 'a4-landscape', 'a4-portrait-top', 'custom'],
    default: 'a5-landscape'
  },
  customWidthMm: { type: Number, default: 210, min: 100, max: 420 },
  customHeightMm: { type: Number, default: 148, min: 80, max: 420 },
  defaultFitMode: {
    type: String,
    enum: ['fit', 'actual'],
    default: 'fit'
  },

  // Theme & Language
  theme: {
    type: String,
    enum: ['cream', 'white'],
    default: 'cream'
  },
  language: {
    type: String,
    enum: ['en', 'ml', 'bilingual'],
    default: 'en'
  },
  footerMessage: {
    type: String,
    default: 'Thank you for your valuable contribution and continued support.'
  },
  // Separate Income & Expense Footer Settings
  enableIncomeFooter: { type: Boolean, default: true },
  incomeFooterMessage: {
    type: String,
    default: 'Thank you for your valuable contribution and continued support.'
  },
  enableExpenseFooter: { type: Boolean, default: true },
  expenseFooterMessage: {
    type: String,
    default: 'Issued for official payment records.'
  },
  useAcknowledgedExpenseFooter: { type: Boolean, default: false },
  expenseAcknowledgedFooterMessage: {
    type: String,
    default: 'Payment received and acknowledged with thanks.'
  },

  // Signatories
  president: {
    type: signatorySchema,
    default: () => ({ mode: 'manual', designation: 'President', name: '', memberId: '', signatureUrl: '', showSignature: true })
  },
  secretary: {
    type: signatorySchema,
    default: () => ({ mode: 'manual', designation: 'Secretary', name: '', memberId: '', signatureUrl: '', showSignature: true })
  },
  treasurer: {
    type: signatorySchema,
    default: () => ({ mode: 'manual', designation: 'Treasurer', name: '', memberId: '', signatureUrl: '', showSignature: true })
  },

  // Display switches
  enableDigitalSignatures: { type: Boolean, default: false },
  enableSeal: { type: Boolean, default: false },
  sealUrl: { type: String, default: '' },
  sealAssetId: { type: mongoose.Schema.Types.ObjectId, ref: 'ReceiptAsset', default: null },
  sealOriginalName: { type: String, default: '' },
  sealMimeType: { type: String, default: '' },
  sealSize: { type: Number, default: 0 },
  sealUpdatedAt: { type: Date, default: null },
  showSignatoryNames: { type: Boolean, default: true },
  showMemberId: { type: Boolean, default: true },

  // Field-level visibility
  visibleFields: {
    type: visibleFieldsSchema,
    default: () => ({})
  },

  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  }
}, { timestamps: true });

module.exports = mongoose.model('ReceiptSettings', receiptSettingsSchema);
