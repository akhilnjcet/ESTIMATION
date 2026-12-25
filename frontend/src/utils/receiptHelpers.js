import api from './api';

export const PAPER_SIZES = {
  'a5-landscape': {
    id: 'a5-landscape',
    label: 'A5 Landscape (Default)',
    widthMm: 210,
    heightMm: 148,
    jsPdfFormat: 'a5',
    orientation: 'landscape',
    pageCssSize: '210mm 148mm',
    topAligned: false
  },
  'a4-landscape': {
    id: 'a4-landscape',
    label: 'A4 Landscape',
    widthMm: 297,
    heightMm: 210,
    jsPdfFormat: 'a4',
    orientation: 'landscape',
    pageCssSize: '297mm 210mm',
    topAligned: false
  },
  'a4-portrait-top': {
    id: 'a4-portrait-top',
    label: 'A4 Portrait (Top Aligned)',
    widthMm: 210,
    heightMm: 297,
    jsPdfFormat: 'a4',
    orientation: 'portrait',
    pageCssSize: '210mm 297mm',
    topAligned: true
  },
  'custom': {
    id: 'custom',
    label: 'Custom Size',
    widthMm: 210,
    heightMm: 148,
    jsPdfFormat: null,
    orientation: 'landscape',
    pageCssSize: null,
    topAligned: false
  }
};

export const RECEIPT_LABELS = {
  en: {
    receiptNo: 'Receipt No.',
    voucherNo: 'Voucher No.',
    date: 'Date',
    txnId: 'Transaction ID',
    receivedFrom: 'Received with thanks from',
    paidTo: 'Paid to',
    memberId: 'Member ID',
    sumOf: 'The sum of Rupees',
    paidSumOf: 'The sum of Rupees paid',
    towards: 'Towards / Purpose',
    category: 'Category',
    account: 'Receiving Account',
    paymentAccount: 'Payment Account',
    paymentMethod: 'Payment Method',
    referenceNo: 'Reference No.',
    pendingBalance: 'Pending Balance',
    secretary: 'SECRETARY',
    president: 'PRESIDENT',
    treasurer: 'TREASURER',
    receiverSig: "RECEIVER'S SIGNATURE",
    regNo: 'Reg. No.',
    phone: 'Ph',
    cancelled: 'CANCELLED',
    pending: 'PENDING',
    due: 'DUE'
  },
  ml: {
    receiptNo: 'രസീത് നം.',
    voucherNo: 'വൗച്ചർ നം.',
    date: 'തീയതി',
    txnId: 'ഇടപാട് ഐഡി',
    receivedFrom: 'കൈപ്പറ്റിയത് (വ്യക്തി / അംഗം)',
    paidTo: 'നൽകിയത് (വ്യക്തി / സ്ഥാപനം)',
    memberId: 'അംഗത്വ നം.',
    sumOf: 'അക്ഷരത്തിൽ തുക',
    paidSumOf: 'നൽകിയ തുക അക്ഷരത്തിൽ',
    towards: 'ആവശ്യം / വിവരണം',
    category: 'വിഭാഗം',
    account: 'സ്വീകരിച്ച അക്കൗണ്ട്',
    paymentAccount: 'നൽകിയ അക്കൗണ്ട്',
    paymentMethod: 'പണമടവ് രീതി',
    referenceNo: 'റഫറൻസ് നം.',
    pendingBalance: 'ബാക്കി തുക',
    secretary: 'സെക്രട്ടറി',
    president: 'പ്രസിഡന്റ്',
    treasurer: 'ട്രഷറർ',
    receiverSig: 'കൈപ്പറ്റുന്നയാളുടെ ഒപ്പ്',
    regNo: 'രജി. നം.',
    phone: 'ഫോൺ',
    cancelled: 'റദ്ദാക്കി',
    pending: 'ബാക്കി',
    due: 'കുടിശ്ശിക'
  },
  bilingual: {
    receiptNo: 'Receipt No. / രസീത് നം.',
    voucherNo: 'Voucher No. / വൗച്ചർ നം.',
    date: 'Date / തീയതി',
    txnId: 'Transaction ID / ഇടപാട് ഐഡി',
    receivedFrom: 'Received From / കൈപ്പറ്റിയത്',
    paidTo: 'Paid To / നൽകിയത്',
    memberId: 'Member ID / അംഗത്വ നം.',
    sumOf: 'Amount in Words / തുക അക്ഷരത്തിൽ',
    paidSumOf: 'Amount in Words / തുക അക്ഷരത്തിൽ',
    towards: 'Purpose / വിവരണം',
    category: 'Category / വിഭാഗം',
    account: 'Account / അക്കൗണ്ട്',
    paymentAccount: 'Payment Account / അക്കൗണ്ട്',
    paymentMethod: 'Mode / രീതി',
    referenceNo: 'Ref. No. / റഫറൻസ്',
    pendingBalance: 'Pending Balance / ബാക്കി തുക',
    secretary: 'SECRETARY / സെക്രട്ടറി',
    president: 'PRESIDENT / പ്രസിഡന്റ്',
    treasurer: 'TREASURER / ട്രഷറർ',
    receiverSig: "RECEIVER / കൈപ്പറ്റിയ ആൾ",
    regNo: 'Reg. No.',
    phone: 'Ph',
    cancelled: 'CANCELLED / റദ്ദാക്കി',
    pending: 'PENDING',
    due: 'DUE'
  }
};

/**
 * Resolve actual payer/recipient from existing transaction fields.
 * IMPORTANT: NEVER returns the logged-in admin or transaction creator.
 */
export const getPartyInfo = (transaction) => {
  if (!transaction) return { name: '-', memberId: '', isMember: false };

  const memberObj = transaction.partyMember && typeof transaction.partyMember === 'object'
    ? transaction.partyMember
    : null;

  if (memberObj && memberObj.name) {
    return {
      name: String(memberObj.name).trim(),
      memberId: memberObj.memberId ? String(memberObj.memberId).trim() : '',
      isMember: true,
      contactNumber: memberObj.contactNumber || ''
    };
  }

  // Fallback: extract name & optional "(MEM-0001)" from stored partyName
  if (transaction.partyName && String(transaction.partyName).trim()) {
    const raw = String(transaction.partyName).trim();
    const match = raw.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
    if (match && match[1]) {
      return {
        name: match[1].trim(),
        memberId: transaction.partyType === 'Member' ? match[2].trim() : match[2].trim(),
        isMember: transaction.partyType === 'Member'
      };
    }
    return {
      name: raw,
      memberId: '',
      isMember: transaction.partyType === 'Member'
    };
  }

  // Fallback: linked Customer
  if (transaction.party && typeof transaction.party === 'object' && transaction.party.customerName) {
    return {
      name: String(transaction.party.customerName).trim(),
      memberId: transaction.party.customerId || '',
      isMember: false,
      contactNumber: transaction.party.phone || ''
    };
  }

  return { name: '-', memberId: '', isMember: false };
};

/**
 * Resolve payment method cleanly
 */
export const getPaymentMethodLabel = (transaction) => {
  if (!transaction) return 'Cash';
  if (transaction.paymentMethod && String(transaction.paymentMethod).trim()) {
    return String(transaction.paymentMethod).trim();
  }
  if (transaction.account && typeof transaction.account === 'object' && transaction.account.type) {
    return String(transaction.account.type).trim();
  }
  return 'Cash';
};

/**
 * Dynamic heading based on transaction type, payment method, and language
 */
export const getReceiptHeading = (type, paymentMethod, language = 'en') => {
  const method = String(paymentMethod || '').toLowerCase();

  if (type === 'Expense') {
    let sub = '';
    if (method.includes('cash')) sub = language === 'ml' ? 'ക്യാഷ് പേയ്‌മെന്റ് വൗച്ചർ' : 'Cash Payment Voucher';
    else if (method.includes('upi')) sub = language === 'ml' ? 'യുപിഐ പേയ്‌മെന്റ് വൗച്ചർ' : 'UPI Payment Voucher';
    else if (method.includes('cheque')) sub = language === 'ml' ? 'ചെക്ക് പേയ്‌മെന്റ് വൗച്ചർ' : 'Cheque Payment Voucher';
    else if (method.includes('bank') || method.includes('transfer')) sub = language === 'ml' ? 'ബാങ്ക് പേയ്‌മെന്റ് വൗച്ചർ' : 'Bank Payment Voucher';
    else if (method) sub = `${paymentMethod} Payment Voucher`;

    if (language === 'ml') {
      return { title: 'പേയ്‌മെന്റ് വൗച്ചർ', subtitle: sub };
    }
    if (language === 'bilingual') {
      return { title: 'PAYMENT VOUCHER', subtitle: sub ? `പേയ്‌മെന്റ് വൗച്ചർ • ${sub}` : 'പേയ്‌മെന്റ് വൗച്ചർ' };
    }
    return { title: 'PAYMENT VOUCHER', subtitle: sub };
  }

  // Income receipt heading adapts to payment method
  let enTitle = 'INCOME RECEIPT';
  let mlTitle = 'വരവ് രസീത്';

  if (method.includes('cash')) {
    enTitle = 'CASH RECEIPT';
    mlTitle = 'ക്യാഷ് രസീത്';
  } else if (method.includes('cheque')) {
    enTitle = 'CHEQUE RECEIPT';
    mlTitle = 'ചെക്ക് രസീത്';
  } else if (method.includes('upi')) {
    enTitle = 'ONLINE / UPI RECEIPT';
    mlTitle = 'യുപിഐ വരവ് രസീത്';
  } else if (method.includes('bank') || method.includes('transfer')) {
    enTitle = 'BANK RECEIPT';
    mlTitle = 'ബാങ്ക് രസീത്';
  }

  if (language === 'ml') return { title: mlTitle, subtitle: '' };
  if (language === 'bilingual') return { title: enTitle, subtitle: mlTitle };
  return { title: enTitle, subtitle: 'Income Receipt' === enTitle ? '' : 'Official Income Receipt' };
};

/**
 * Format date consistently as DD/MM/YYYY
 */
export const formatReceiptDate = (dateVal) => {
  if (!dateVal) return '-';
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

/**
 * Clean safe filename segment (e.g. "Akhil N." -> "AKHIL-N")
 */
export const sanitizeFilenamePart = (val, fallback = 'PARTY') => {
  const cleaned = String(val || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned.slice(0, 32) || fallback;
};

/**
 * Generate required PDF filename:
 * Income_INC-2026-0001_AKHIL-N.pdf
 * Expense_EXP-2026-0001_ABC-STORES.pdf
 */
export const buildReceiptFilename = (type, receiptNumber, partyName, ext = 'pdf') => {
  const prefix = type === 'Expense' ? 'Expense' : 'Income';
  const rcpt = sanitizeFilenamePart(receiptNumber, 'RECEIPT');
  const party = sanitizeFilenamePart(partyName, 'PARTY');
  return `${prefix}_${rcpt}_${party}.${ext}`;
};

/**
 * Safe transaction ID display (never null/undefined)
 */
export const getDisplayTransactionId = (transaction) => {
  if (!transaction) return '-';
  if (transaction.transactionId && String(transaction.transactionId).trim()) {
    return String(transaction.transactionId).trim();
  }
  if (transaction._id) {
    return `TXN-${String(transaction._id).slice(-8).toUpperCase()}`;
  }
  return '-';
};

/**
 * Default footer messages for Income Receipts and Expense Payment Vouchers
 */
export const DEFAULT_FOOTER_MESSAGES = {
  income: 'Thank you for your valuable contribution and continued support.',
  expense: 'Issued for official payment records.',
  expenseAcknowledged: 'Payment received and acknowledged with thanks.'
};

/**
 * Build merged visible fields config with safe defaults
 * Keeps backward compatibility with legacy `visibleFields.category`
 */
export const getVisibleFields = (settings) => {
  const vf = settings?.visibleFields || {};
  const legacyCategory = vf.category !== false;
  return {
    logo: true,
    address: true,
    contactNumber: true,
    email: false,
    registrationNumber: true,
    transactionId: true,
    memberId: true,
    category: legacyCategory,
    description: true,
    account: true,
    paymentMethod: true,
    paymentReference: true,
    pendingBalance: true,
    amountInWords: true,
    footerMessage: true,
    receiverSignature: true,
    ...vf,
    showIncomeCategory: vf.showIncomeCategory !== undefined ? vf.showIncomeCategory : legacyCategory,
    showExpenseCategory: vf.showExpenseCategory !== undefined ? vf.showExpenseCategory : legacyCategory
  };
};

/**
 * Resolve whether Category should be rendered for a given transaction type
 */
export const isCategoryVisible = (type, visibleFields) => {
  if (!visibleFields) return true;
  if (type === 'Expense') {
    return visibleFields.showExpenseCategory !== undefined
      ? !!visibleFields.showExpenseCategory
      : visibleFields.category !== false;
  }
  return visibleFields.showIncomeCategory !== undefined
    ? !!visibleFields.showIncomeCategory
    : visibleFields.category !== false;
};

/**
 * Resolve the footer message & enabled state separately for Income Receipts vs Expense Vouchers.
 * Uses configured settings first so updates apply immediately to Preview, Print & PDF Download.
 */
export const resolveFooterConfig = (type, settings, receipt = null, useLiveSettings = false) => {
  const isExpense = type === 'Expense';
  const cfg = useLiveSettings ? (settings || {}) : (settings || receipt?.displayConfigSnapshot || {});
  const snap = receipt?.displayConfigSnapshot || {};

  if (isExpense) {
    const enabled = cfg.enableExpenseFooter !== undefined
      ? !!cfg.enableExpenseFooter
      : (snap.enableExpenseFooter !== undefined ? !!snap.enableExpenseFooter : true);

    const useAck = cfg.useAcknowledgedExpenseFooter !== undefined
      ? !!cfg.useAcknowledgedExpenseFooter
      : !!snap.useAcknowledgedExpenseFooter;

    if (useAck) {
      const ackMsg = cfg.expenseAcknowledgedFooterMessage !== undefined && cfg.expenseAcknowledgedFooterMessage !== ''
        ? cfg.expenseAcknowledgedFooterMessage
        : (snap.expenseAcknowledgedFooterMessage || DEFAULT_FOOTER_MESSAGES.expenseAcknowledged);
      return { enabled, message: String(ackMsg || '').trim() };
    }

    const expMsg = cfg.expenseFooterMessage !== undefined
      ? cfg.expenseFooterMessage
      : (snap.expenseFooterMessage !== undefined ? snap.expenseFooterMessage : DEFAULT_FOOTER_MESSAGES.expense);
    return { enabled, message: String(expMsg || '').trim() };
  }

  // Income Receipt greeting
  const enabled = cfg.enableIncomeFooter !== undefined
    ? !!cfg.enableIncomeFooter
    : (snap.enableIncomeFooter !== undefined ? !!snap.enableIncomeFooter : true);

  const incMsg = cfg.incomeFooterMessage !== undefined
    ? cfg.incomeFooterMessage
    : (snap.incomeFooterMessage !== undefined
        ? snap.incomeFooterMessage
        : (cfg.footerMessage || snap.footerMessage || DEFAULT_FOOTER_MESSAGES.income));

  return { enabled, message: String(incMsg || '').trim() };
};

/**
 * Resolve permanent asset URLs (e.g. /api/receipts/asset/<id>?v=...) safely
 * across Vite dev proxy, Vercel same-origin, and cross-origin VITE_API_URL deployments.
 * Rejects temporary blob: URLs so they are never relied on for display or persistence.
 */
export const resolveAssetUrl = (url) => {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('blob:')) return '';
  if (trimmed.startsWith('data:') || /^https?:\/\//i.test(trimmed)) return trimmed;

  const apiBase = import.meta.env.VITE_API_URL || '/api';
  if (/^https?:\/\//i.test(apiBase)) {
    const origin = apiBase.replace(/\/api\/?$/, '');
    return trimmed.startsWith('/') ? `${origin}${trimmed}` : `${origin}/${trimmed}`;
  }
  return trimmed;
};

/**
 * Format byte size cleanly (e.g. 42.5 KB, 1.2 MB)
 */
export const formatFileSize = (bytes) => {
  const n = Number(bytes) || 0;
  if (n <= 0) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
};

/**
 * Fire-and-forget audit log for receipt actions (skips for viewers)
 */
export const logReceiptAction = async (receiptId, action, note = '') => {
  if (!receiptId) return;
  const role = localStorage.getItem('role');
  if (role === 'viewer') return;
  try {
    await api.post(`/receipts/${receiptId}/log`, { action, note });
  } catch {
    // Non-blocking audit call
  }
};
