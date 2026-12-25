const mongoose = require('mongoose');

const signatorySnapshotSchema = new mongoose.Schema({
  mode: { type: String, default: 'manual' },
  memberRef: { type: mongoose.Schema.Types.ObjectId, ref: 'Staff', default: null },
  name: { type: String, default: '' },
  memberId: { type: String, default: '' },
  designation: { type: String, default: '' },
  signatureUrl: { type: String, default: '' },
  showSignature: { type: Boolean, default: true }
}, { _id: false });

const revisionSchema = new mongoose.Schema({
  action: {
    type: String,
    enum: ['Issued', 'Viewed', 'Previewed', 'Downloaded', 'Printed', 'Shared', 'Revised', 'Cancelled', 'Restored', 'SnapshotRefreshed'],
    required: true
  },
  byUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  byName: { type: String, default: '' },
  timestamp: { type: Date, default: Date.now },
  note: { type: String, default: '' }
}, { _id: false });

const receiptSchema = new mongoose.Schema({
  programId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Program',
    required: true
  },
  transaction: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Transaction',
    required: true,
    unique: true
  },
  type: {
    type: String,
    enum: ['Income', 'Expense'],
    required: true
  },
  receiptNumber: {
    type: String,
    required: true
  },
  prefix: { type: String, default: '' },
  financialYear: { type: String, default: '' },
  sequenceNumber: { type: Number, required: true },

  issuedAt: { type: Date, default: Date.now },
  issuedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  issuedByName: { type: String, default: '' },

  status: {
    type: String,
    enum: ['Issued', 'Cancelled'],
    default: 'Issued'
  },

  // Historical snapshots — updating current settings or office bearers will NOT mutate issued receipts
  organisationSnapshot: {
    name: { type: String, default: '' },
    address: { type: String, default: '' },
    contactNumber: { type: String, default: '' },
    email: { type: String, default: '' },
    registrationNumber: { type: String, default: '' },
    logo: { type: String, default: '' },
    sealUrl: { type: String, default: '' }
  },
  signatoriesSnapshot: {
    president: { type: signatorySnapshotSchema, default: () => ({ designation: 'President' }) },
    secretary: { type: signatorySnapshotSchema, default: () => ({ designation: 'Secretary' }) },
    treasurer: { type: signatorySnapshotSchema, default: () => ({ designation: 'Treasurer' }) }
  },
  displayConfigSnapshot: {
    enableDigitalSignatures: { type: Boolean, default: false },
    enableSeal: { type: Boolean, default: false },
    showSignatoryNames: { type: Boolean, default: true },
    showMemberId: { type: Boolean, default: true },
    theme: { type: String, default: 'cream' },
    language: { type: String, default: 'en' },
    footerMessage: { type: String, default: '' },
    enableIncomeFooter: { type: Boolean, default: true },
    incomeFooterMessage: { type: String, default: '' },
    enableExpenseFooter: { type: Boolean, default: true },
    expenseFooterMessage: { type: String, default: '' },
    useAcknowledgedExpenseFooter: { type: Boolean, default: false },
    expenseAcknowledgedFooterMessage: { type: String, default: '' }
  },

  revisionCount: { type: Number, default: 1 },
  revisions: [revisionSchema]
}, { timestamps: true });

receiptSchema.index({ programId: 1, receiptNumber: 1 }, { unique: true });
receiptSchema.index({ programId: 1, type: 1 });

module.exports = mongoose.model('Receipt', receiptSchema);
