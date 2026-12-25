const express = require('express');
const router = express.Router();
const PublicStatement = require('../models/PublicStatement');
const Program = require('../models/Program');
const ReceiptSettings = require('../models/ReceiptSettings');
const { queryTransactionsForStatement } = require('./statementRoutes');

/**
 * In-memory per-IP rate limiter (60 req/min/IP)
 */
const rateBuckets = new Map();
const WINDOW_MS = 60 * 1000;
const MAX_REQ = 60;

const publicRateLimit = (req, res, next) => {
  const ip =
    (req.headers['x-forwarded-for'] || '').toString().split(',')[0].trim() ||
    req.socket?.remoteAddress ||
    'unknown';
  const now = Date.now();
  let bucket = rateBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    bucket = { count: 0, resetAt: now + WINDOW_MS };
    rateBuckets.set(ip, bucket);
  }
  bucket.count += 1;
  if (rateBuckets.size > 2000) {
    for (const [k, v] of rateBuckets.entries()) {
      if (now > v.resetAt) rateBuckets.delete(k);
    }
  }
  if (bucket.count > MAX_REQ) {
    res.set('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
    return res.status(429).json({
      errorCode: 'RATE_LIMITED',
      message: 'അധികം അഭ്യർത്ഥനകൾ ലഭിച്ചു. ദയവായി അൽപസമയത്തിന് ശേഷം വീണ്ടും ശ്രമിക്കുക.'
    });
  }
  next();
};

const formatIST = (dateVal = new Date()) => {
  const d = new Date(dateVal);
  return {
    iso: d.toISOString(),
    formatted: d.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }) + ' IST'
  };
};

// @route   GET /api/public/statement/:token
// @desc    STRICT READ-ONLY public ledger statement API.
//          Zero auth, rate-limited, noindex, no-cache, strict server-side visibility stripping.
router.get('/statement/:token', publicRateLimit, async (req, res) => {
  res.set({
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
    'Pragma': 'no-cache',
    'Expires': '0',
    'X-Robots-Tag': 'noindex, nofollow, noarchive'
  });

  try {
    const token = String(req.params.token || '').trim();
    if (!token || token.length < 16 || !/^[A-Za-z0-9_-]+$/.test(token)) {
      return res.status(404).json({
        errorCode: 'INVALID_LINK',
        message: 'ഈ ലിങ്ക് നിലവിൽ ലഭ്യമല്ല.'
      });
    }

    const statement = await PublicStatement.findOne({ shareToken: token }).lean();
    if (!statement) {
      return res.status(404).json({
        errorCode: 'INVALID_LINK',
        message: 'ഈ ലിങ്ക് നിലവിൽ ലഭ്യമല്ല.'
      });
    }

    if (!statement.enabled) {
      return res.status(403).json({
        errorCode: 'PUBLIC_ACCESS_DISABLED',
        message: 'ഈ സ്റ്റേറ്റ്മെന്റ് പൊതുജനങ്ങൾക്ക് ലഭ്യമാക്കുന്നത് താൽക്കാലികമായി നിർത്തിവെച്ചിരിക്കുന്നു.'
      });
    }

    if (!statement.isPermanent && statement.expiresAt && new Date(statement.expiresAt).getTime() < Date.now()) {
      return res.status(410).json({
        errorCode: 'EXPIRED_STATEMENT',
        message: 'ഈ സ്റ്റേറ്റ്മെന്റിന്റെ കാലാവധി അവസാനിച്ചിരിക്കുന്നു.'
      });
    }

    // Async non-blocking view counter
    PublicStatement.updateOne({ _id: statement._id }, { $inc: { viewCount: 1 } }).catch(() => {});

    const vis = {
      orgLogo: true,
      orgName: true,
      txDate: true,
      receiptNumber: true,
      voucherNumber: true,
      partyName: false,
      txDescription: true,
      category: true,
      paymentMethod: true,
      incomeDetails: true,
      expenseDetails: true,
      netBalance: true,
      receiptPreview: false,
      expenseBillPreview: false,
      pdfDownload: false,
      charts: true,
      lastUpdated: true,
      ...(statement.visibility || {})
    };

    const allowIncome = statement.statementType !== 'expense' && vis.incomeDetails;
    const allowExpense = statement.statementType !== 'income' && vis.expenseDetails;
    const allowNetBalance = allowIncome && allowExpense && vis.netBalance;

    const [program, receiptSettings] = await Promise.all([
      Program.findById(statement.programId).select('name logo showLogo').lean(),
      ReceiptSettings.findOne({ programId: statement.programId }).select('organisationName logo').lean()
    ]);

    // Fetch Live transactions OR Fixed snapshot rows
    const rawRows = statement.mode === 'fixed'
      ? (statement.fixedSnapshot?.transactions || [])
      : await queryTransactionsForStatement(statement);

    // Filter rows strictly by allowed type & compute totals across ALL allowed rows (never per-page!)
    let totalIncome = 0;
    let totalExpense = 0;
    let incomeCount = 0;
    let expenseCount = 0;
    const incomeByCat = new Map();
    const expenseByCat = new Map();

    const sanitizedRows = [];
    for (const r of rawRows) {
      if (r.type === 'Income' && !allowIncome) continue;
      if (r.type === 'Expense' && !allowExpense) continue;

      const amt = Number(r.amount) || 0;
      const cat = String(r.category || 'General').trim();
      if (r.type === 'Income') {
        totalIncome += amt;
        incomeCount += 1;
        incomeByCat.set(cat, (incomeByCat.get(cat) || 0) + amt);
      } else if (r.type === 'Expense') {
        totalExpense += amt;
        expenseCount += 1;
        expenseByCat.set(cat, (expenseByCat.get(cat) || 0) + amt);
      }

      const row = {
        type: r.type,
        amount: amt
      };
      if (vis.txDate) row.date = r.date;
      if (vis.category) row.category = cat;
      if (vis.txDescription) row.description = String(r.description || '').trim();
      if (vis.paymentMethod) row.paymentMethod = String(r.paymentMethod || '').trim();
      if (vis.partyName && r.partyName) row.partyName = String(r.partyName).trim();
      if (r.type === 'Income' && vis.receiptNumber && r.receiptNumber) row.receiptNumber = r.receiptNumber;
      if (r.type === 'Expense' && vis.voucherNumber && r.receiptNumber) row.voucherNumber = r.receiptNumber;

      sanitizedRows.push(row);
    }

    sanitizedRows.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));

    // Safe public organisation branding (NEVER phone, email, address, seal, signatures, GST, bank)
    const organisation = {};
    if (vis.orgName) {
      organisation.name = (receiptSettings?.organisationName || program?.name || '').trim();
    }
    if (vis.orgLogo) {
      organisation.logo = receiptSettings?.logo || (program?.showLogo !== false ? (program?.logo || '') : '');
    }

    // Financial Summary — omit hidden totals so they cannot be reverse-engineered!
    const summary = {};
    if (allowIncome) {
      summary.totalIncome = totalIncome;
      summary.incomeCount = incomeCount;
    }
    if (allowExpense) {
      summary.totalExpense = totalExpense;
      summary.expenseCount = expenseCount;
    }
    if (allowNetBalance) {
      summary.netBalance = totalIncome - totalExpense;
    }

    const payload = {
      readOnly: true,
      statementType: statement.statementType,
      mode: statement.mode,
      allowIncome,
      allowExpense,
      visibility: vis,
      statement: {
        title: statement.title || '',
        description: statement.description || '',
        programmeName: statement.programmeName || '',
        financialYear: statement.financialYear || '',
        allTime: statement.filters?.allTime !== false,
        startDate: statement.filters?.startDate || null,
        endDate: statement.filters?.endDate || null,
        expiresAt: !statement.isPermanent ? statement.expiresAt : null
      },
      organisation,
      summary,
      transactions: sanitizedRows
    };

    if (vis.charts) {
      const charts = {};
      if (allowIncome || allowExpense) {
        charts.totals = {};
        if (allowIncome) charts.totals.income = totalIncome;
        if (allowExpense) charts.totals.expense = totalExpense;
      }
      if (vis.category && allowExpense && expenseByCat.size > 0) {
        charts.expensePie = Array.from(expenseByCat.entries())
          .map(([name, value]) => ({ name, value }))
          .sort((a, b) => b.value - a.value);
      }
      if (vis.category && allowIncome && incomeByCat.size > 0) {
        charts.incomePie = Array.from(incomeByCat.entries())
          .map(([name, value]) => ({ name, value }))
          .sort((a, b) => b.value - a.value);
      }
      payload.charts = charts;
    }

    if (vis.lastUpdated) {
      const effectiveTime = statement.mode === 'fixed' && statement.fixedSnapshot?.capturedAt
        ? new Date(statement.fixedSnapshot.capturedAt).getTime()
        : Math.max(
            statement.updatedAt ? new Date(statement.updatedAt).getTime() : 0,
            rawRows.reduce((m, r) => {
              const ts = new Date(r.date || 0).getTime();
              return isFinite(ts) && ts > m ? ts : m;
            }, 0)
          ) || Date.now();
      payload.lastUpdated = formatIST(effectiveTime);
    }

    return res.json(payload);
  } catch (error) {
    console.error('PUBLIC_STATEMENT_ERROR:', error);
    return res.status(500).json({
      errorCode: 'SERVER_ERROR',
      message: 'വിവരങ്ങൾ ലഭ്യമാക്കാൻ സാധിച്ചില്ല. ദയവായി വീണ്ടും ശ്രമിക്കുക.'
    });
  }
});

module.exports = router;
