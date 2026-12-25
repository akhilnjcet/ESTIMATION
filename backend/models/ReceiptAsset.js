const mongoose = require('mongoose');

const receiptAssetSchema = new mongoose.Schema({
  programId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Program',
    required: true,
    index: true
  },
  kind: {
    type: String,
    enum: ['seal', 'logo', 'signature'],
    default: 'seal',
    index: true
  },
  originalName: { type: String, default: '' },
  mimeType: {
    type: String,
    enum: ['image/png', 'image/jpeg', 'image/webp'],
    required: true
  },
  size: { type: Number, required: true },
  data: { type: Buffer, required: true },
  uploadedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  }
}, { timestamps: true });

module.exports = mongoose.model('ReceiptAsset', receiptAssetSchema);
