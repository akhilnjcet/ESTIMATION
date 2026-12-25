const Receipt = require('../models/Receipt');
const ReceiptSequence = require('../models/ReceiptSequence');
const ReceiptSettings = require('../models/ReceiptSettings');
const Program = require('../models/Program');
const Staff = require('../models/Staff');
const Transaction = require('../models/Transaction');

/**
 * Determine financial year string from date and settings
 * e.g. '2026' or '2026-27' (Indian FY runs April 1 to March 31)
 */
const resolveFinancialYear = (txDate, settings) => {
  if (settings && settings.financialYear && settings.financialYear.trim()) {
    return settings.financialYear.trim();
  }
  const d = txDate ? new Date(txDate) : new Date();
  const validDate = isNaN(d.getTime()) ? new Date() : d;
  const year = validDate.getFullYear();
  const month = validDate.getMonth(); // 0 = Jan, 3 = Apr

  if (settings && settings.useFinancialYearRange) {
    const startYear = month >= 3 ? year : year - 1;
    const endYearShort = String((startYear + 1) % 100).padStart(2, '0');
    return `${startYear}-${endYearShort}`;
  }
  return String(year);
};

/**
 * Get or create ReceiptSettings for a program, falling back gracefully to Program metadata
 */
const getOrCreateReceiptSettings = async (programId) => {
  let settings = await ReceiptSettings.findOne({ programId })
    .populate('president.memberRef', 'name memberId designation contactNumber')
    .populate('secretary.memberRef', 'name memberId designation contactNumber')
    .populate('treasurer.memberRef', 'name memberId designation contactNumber');

  const program = await Program.findById(programId).lean();

  if (!settings) {
    settings = await ReceiptSettings.create({
      programId,
      organisationName: program?.name || '',
      address: program?.address || '',
      contactNumber: program?.phone || '',
      email: program?.email || '',
      registrationNumber: program?.gstNumber || '',
      logo: program?.logo || '',
      footerMessage: program?.footerText || 'Thank you for your valuable contribution and continued support.',
      enableIncomeFooter: true,
      incomeFooterMessage: 'Thank you for your valuable contribution and continued support.',
      enableExpenseFooter: true,
      expenseFooterMessage: 'Issued for official payment records.',
      useAcknowledgedExpenseFooter: false,
      expenseAcknowledgedFooterMessage: 'Payment received and acknowledged with thanks.'
    });
    settings = await ReceiptSettings.findById(settings._id)
      .populate('president.memberRef', 'name memberId designation contactNumber')
      .populate('secretary.memberRef', 'name memberId designation contactNumber')
      .populate('treasurer.memberRef', 'name memberId designation contactNumber');
  }

  return { settings, program };
};

/**
 * Build effective organisation snapshot using settings, falling back to program fields
 */
const buildOrgSnapshot = (settings, program) => ({
  name: (settings?.organisationName || program?.name || '').trim(),
  address: (settings?.address || program?.address || '').trim(),
  contactNumber: (settings?.contactNumber || program?.phone || '').trim(),
  email: (settings?.email || program?.email || '').trim(),
  registrationNumber: (settings?.registrationNumber || program?.gstNumber || '').trim(),
  logo: settings?.logo || program?.logo || '',
  sealUrl: settings?.sealUrl || ''
});

/**
 * Build signatory snapshot from ReceiptSettings
 */
const buildSignatorySnapshot = async (sig, defaultDesignation) => {
  if (!sig) {
    return {
      mode: 'manual',
      memberRef: null,
      name: '',
      memberId: '',
      designation: defaultDesignation,
      signatureUrl: '',
      showSignature: true
    };
  }

  let name = typeof sig.name === 'string' ? sig.name.trim() : '';
  let memberId = typeof sig.memberId === 'string' ? sig.memberId.trim() : '';
  let memberRefId = null;

  if (sig.mode === 'member' && sig.memberRef) {
    if (typeof sig.memberRef === 'object' && sig.memberRef._id) {
      memberRefId = sig.memberRef._id;
      name = String(sig.memberRef.name || name).trim();
      memberId = String(sig.memberRef.memberId || memberId).trim();
    } else {
      memberRefId = sig.memberRef;
      try {
        const staffDoc = await Staff.findById(sig.memberRef).select('name memberId designation').lean();
        if (staffDoc) {
          name = String(staffDoc.name || name).trim();
          memberId = String(staffDoc.memberId || memberId).trim();
        }
      } catch { /* ignore invalid ref */ }
    }
  }

  if (name.toLowerCase() === 'null' || name.toLowerCase() === 'undefined') name = '';
  if (memberId.toLowerCase() === 'null' || memberId.toLowerCase() === 'undefined') memberId = '';

  return {
    mode: sig.mode || 'manual',
    memberRef: memberRefId,
    name: name.trim(),
    memberId: memberId.trim(),
    designation: (sig.designation || defaultDesignation).trim(),
    signatureUrl: sig.signatureUrl || '',
    showSignature: sig.showSignature !== false
  };
};

/**
 * Build display config snapshot
 */
const buildDisplaySnapshot = (settings) => ({
  enableDigitalSignatures: !!settings?.enableDigitalSignatures,
  enableSeal: !!settings?.enableSeal,
  showSignatoryNames: settings?.showSignatoryNames !== false,
  showMemberId: settings?.showMemberId !== false,
  theme: settings?.theme || 'cream',
  language: settings?.language || 'en',
  footerMessage: settings?.footerMessage ?? '',
  enableIncomeFooter: settings?.enableIncomeFooter !== false,
  incomeFooterMessage: settings?.incomeFooterMessage ?? 'Thank you for your valuable contribution and continued support.',
  enableExpenseFooter: settings?.enableExpenseFooter !== false,
  expenseFooterMessage: settings?.expenseFooterMessage ?? 'Issued for official payment records.',
  useAcknowledgedExpenseFooter: !!settings?.useAcknowledgedExpenseFooter,
  expenseAcknowledgedFooterMessage: settings?.expenseAcknowledgedFooterMessage ?? 'Payment received and acknowledged with thanks.'
});

/**
 * Atomically get the next sequential receipt number for (programId, type, financialYear)
 * Guarantees no duplicates even with concurrent requests.
 */
const getNextSequence = async (programId, type, financialYear, startNumber = 1) => {
  const effectiveStart = Math.max(1, Number(startNumber) || 1);

  // Ensure document exists with initial value (startNumber - 1) if brand new
  let seqDoc = await ReceiptSequence.findOneAndUpdate(
    { programId, type, financialYear },
    { $setOnInsert: { seq: effectiveStart - 1 } },
    { upsert: true, new: true }
  );

  // If existing seq is somehow lower than startNumber - 1 and no receipts exist higher, bump up
  if (seqDoc.seq < effectiveStart - 1) {
    seqDoc = await ReceiptSequence.findOneAndUpdate(
      { _id: seqDoc._id, seq: { $lt: effectiveStart - 1 } },
      { $set: { seq: effectiveStart - 1 } },
      { new: true }
    ) || seqDoc;
  }

  // Atomic increment
  const updated = await ReceiptSequence.findOneAndUpdate(
    { programId, type, financialYear },
    { $inc: { seq: 1 } },
    { new: true }
  );

  return updated.seq;
};

/**
 * Format receipt number from parts
 * e.g. INC-2026-0001 or EXP-2026-0001
 */
const formatReceiptNumber = (prefix, financialYear, seqNum, padding = 4) => {
  const cleanPrefix = (prefix || 'RCP').trim().replace(/-+$/, '').toUpperCase();
  const padded = String(seqNum).padStart(Math.max(3, Math.min(8, Number(padding) || 4)), '0');
  if (financialYear) {
    return `${cleanPrefix}-${financialYear}-${padded}`;
  }
  return `${cleanPrefix}-${padded}`;
};

/**
 * Fetch fully populated transaction scoped to programId
 */
const getPopulatedTransaction = async (transactionId, programId) => {
  return Transaction.findOne({ _id: transactionId, programId })
    .populate('account', 'name type bankName accountNumber')
    .populate('party', 'customerName phone address email')
    .populate('partyMember', 'name memberId designation contactNumber');
};

/**
 * Ensure a Receipt document exists for an Income/Expense transaction.
 * - If already exists: returns existing Receipt UNCHANGED (preserves number & historical signatories!)
 * - If missing: atomically allocates a sequential receipt number, saves snapshot, mirrors receiptNumber on Transaction.
 * - NEVER modifies account balances or creates any transaction.
 */
const ensureReceiptForTransaction = async (transaction, programId, user = null, options = {}) => {
  if (!transaction) throw new Error('Transaction is required');
  if (!['Income', 'Expense'].includes(transaction.type)) {
    throw new Error('Receipts/Vouchers are only supported for Income and Expense transactions');
  }

  const txId = transaction._id;
  const existing = await Receipt.findOne({ transaction: txId, programId });

  if (existing) {
    // Keep transaction.receiptNumber synced if somehow missing
    if (!transaction.receiptNumber && existing.receiptNumber) {
      await Transaction.updateOne({ _id: txId }, { $set: { receiptNumber: existing.receiptNumber } });
      transaction.receiptNumber = existing.receiptNumber;
    }
    // Sync Cancelled status if transaction was cancelled
    if (transaction.status === 'Cancelled' && existing.status !== 'Cancelled') {
      existing.status = 'Cancelled';
      existing.revisions.push({
        action: 'Cancelled',
        byUser: user?._id || null,
        byName: user?.name || 'System',
        note: 'Transaction marked as Cancelled'
      });
      existing.revisionCount = (existing.revisionCount || 1) + 1;
      await existing.save();
    } else if (transaction.status !== 'Cancelled' && existing.status === 'Cancelled') {
      existing.status = 'Issued';
      existing.revisions.push({
        action: 'Restored',
        byUser: user?._id || null,
        byName: user?.name || 'System',
        note: 'Transaction status restored from Cancelled'
      });
      existing.revisionCount = (existing.revisionCount || 1) + 1;
      await existing.save();
    }
    return existing;
  }

  const { settings, program } = await getOrCreateReceiptSettings(programId);
  const type = transaction.type;
  const prefix = type === 'Income'
    ? (settings?.incomePrefix || 'INC')
    : (settings?.expensePrefix || 'EXP');
  const startNum = type === 'Income'
    ? (settings?.incomeStartNumber || 1)
    : (settings?.expenseStartNumber || 1);
  const financialYear = resolveFinancialYear(transaction.date || transaction.createdAt, settings);
  const padding = settings?.numberPadding || 4;

  // Try allocating a unique receipt number (retry on rare collision with pre-existing manual numbers)
  let seqNum = null;
  let receiptNumber = null;
  for (let attempt = 0; attempt < 25; attempt++) {
    seqNum = await getNextSequence(programId, type, financialYear, startNum);
    const candidate = formatReceiptNumber(prefix, financialYear, seqNum, padding);
    const clash = await Receipt.exists({ programId, receiptNumber: candidate });
    if (!clash) {
      receiptNumber = candidate;
      break;
    }
  }
  if (!receiptNumber) {
    throw new Error('Could not allocate a unique receipt number. Please try again.');
  }

  const [presidentSnap, secretarySnap, treasurerSnap] = await Promise.all([
    buildSignatorySnapshot(settings?.president, 'President'),
    buildSignatorySnapshot(settings?.secretary, 'Secretary'),
    buildSignatorySnapshot(settings?.treasurer, 'Treasurer')
  ]);

  const orgSnapshot = buildOrgSnapshot(settings, program);
  const displaySnapshot = buildDisplaySnapshot(settings);

  const initialStatus = transaction.status === 'Cancelled' ? 'Cancelled' : 'Issued';

  try {
    const receipt = await Receipt.create({
      programId,
      transaction: txId,
      type,
      receiptNumber,
      prefix: prefix.trim().toUpperCase(),
      financialYear,
      sequenceNumber: seqNum,
      issuedAt: new Date(),
      issuedBy: user?._id || null,
      issuedByName: user?.name || '',
      status: initialStatus,
      organisationSnapshot: orgSnapshot,
      signatoriesSnapshot: {
        president: presidentSnap,
        secretary: secretarySnap,
        treasurer: treasurerSnap
      },
      displayConfigSnapshot: displaySnapshot,
      revisionCount: 1,
      revisions: [{
        action: 'Issued',
        byUser: user?._id || null,
        byName: user?.name || 'System',
        timestamp: new Date(),
        note: options.note || `${type === 'Income' ? 'Income Receipt' : 'Payment Voucher'} ${receiptNumber} issued`
      }]
    });

    // Mirror receiptNumber on transaction without altering account balances
    await Transaction.updateOne({ _id: txId }, { $set: { receiptNumber } });
    transaction.receiptNumber = receiptNumber;

    return receipt;
  } catch (err) {
    // Handle race condition where two parallel requests tried to issue receipt for the same transaction
    if (err.code === 11000) {
      const retryExisting = await Receipt.findOne({ transaction: txId, programId });
      if (retryExisting) return retryExisting;
    }
    throw err;
  }
};

/**
 * Generate a clean unique transactionId string when missing
 */
const generateTransactionId = () => {
  const year = new Date().getFullYear();
  const rand = Math.random().toString(36).substring(2, 8).toUpperCase();
  const ts = Date.now().toString(36).slice(-4).toUpperCase();
  return `TXN-${year}-${ts}${rand}`;
};

module.exports = {
  resolveFinancialYear,
  getOrCreateReceiptSettings,
  buildOrgSnapshot,
  buildSignatorySnapshot,
  buildDisplaySnapshot,
  formatReceiptNumber,
  getPopulatedTransaction,
  ensureReceiptForTransaction,
  generateTransactionId
};
