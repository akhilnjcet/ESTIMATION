const mongoose = require('mongoose');

const receiptSequenceSchema = new mongoose.Schema({
  programId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Program',
    required: true
  },
  type: {
    type: String,
    enum: ['Income', 'Expense'],
    required: true
  },
  financialYear: {
    type: String,
    required: true
  },
  seq: {
    type: Number,
    default: 0
  }
}, { timestamps: true });

receiptSequenceSchema.index({ programId: 1, type: 1, financialYear: 1 }, { unique: true });

module.exports = mongoose.model('ReceiptSequence', receiptSequenceSchema);
