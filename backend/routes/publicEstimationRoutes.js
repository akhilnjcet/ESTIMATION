const express = require('express');
const router = express.Router();
const EstimationShare = require('../models/EstimationShare');
const Program = require('../models/Program');
const ReceiptSettings = require('../models/ReceiptSettings');
const { computeEstimationFinancials } = require('./estimationRoutes');

/**
 * Simple in-memory per-IP rate limiter for public read-only endpoints.
 * Limits each IP to 60 requests per 60-second window.
 */
const rateBuckets = new Map();
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX = 60;

const publicRateLimit = (req, res, next) => {
  const ip =
    (req.headers['x-forwarded-for'] || '').toString().split(',')[0].trim() ||
    req.socket?.remoteAddress ||
    'unknown';
  const now = Date.now();
  let bucket = rateBuckets.get(ip);

  if (!bucket || now > bucket.resetAt) {
    bucket = { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };
    rateBuckets.set(ip, bucket);
  }
  bucket.count += 1;

  // Periodic cleanup to avoid unbounded memory growth
  if (rateBuckets.size > 2000) {
    for (const [k, v] of rateBuckets.entries()) {
      if (now > v.resetAt) rateBuckets.delete(k);
    }
  }

  if (bucket.count > RATE_LIMIT_MAX) {
    res.set('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
    return res.status(429).json({
      errorCode: 'RATE_LIMITED',
      message: 'അധികം അഭ്യർത്ഥനകൾ ലഭിച്ചു. ദയവായി അൽപസമയത്തിന് ശേഷം വീണ്ടും ശ്രമിക്കുക.'
    });
  }
  next();
};

/**
 * Format timestamp in Indian Standard Time (IST)
 */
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

// @route   GET /api/public/estimation/:token
// @desc    STRICT READ-ONLY public endpoint for shared estimation dashboard.
//          Zero private fields, strict server-side visibility stripping, no-cache headers, noindex.
router.get('/estimation/:token', publicRateLimit, async (req, res) => {
  // Always prevent search engine indexing & stale cached financial data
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
        message: 'ഈ ലിങ്ക് നിലവിൽ ലഭ്യമല്ല. ദയവായി സംഘടനയുമായി ബന്ധപ്പെടുക.'
      });
    }

    const estimation = await EstimationShare.findOne({ shareToken: token }).lean();
    if (!estimation) {
      return res.status(404).json({
        errorCode: 'INVALID_LINK',
        message: 'ഈ ലിങ്ക് നിലവിൽ ലഭ്യമല്ല. ദയവായി സംഘടനയുമായി ബന്ധപ്പെടുക.'
      });
    }

    if (!estimation.publicAccessEnabled) {
      return res.status(403).json({
        errorCode: 'PUBLIC_ACCESS_DISABLED',
        message: 'ഈ കണക്കുകൾ പൊതുജനങ്ങൾക്ക് ലഭ്യമാക്കുന്നത് സംഘടന താൽക്കാലികമായി നിർത്തിവെച്ചിരിക്കുന്നു.'
      });
    }

    // Increment lightweight view count asynchronously (non-blocking)
    EstimationShare.updateOne({ _id: estimation._id }, { $inc: { viewCount: 1 } }).catch(() => {});

    const vis = {
      orgDetails: true,
      estimatedIncome: true,
      estimatedExpenses: true,
      actualIncome: true,
      actualExpenses: true,
      remainingBalance: true,
      categoryBreakdown: true,
      incomeTransactions: false,
      expenseTransactions: false,
      charts: true,
      lastUpdated: true,
      ...(estimation.visibility || {})
    };

    // Fetch ONLY safe public organisation branding (NEVER phone, email, address, seal, signatures, GST, bank, etc.)
    const [program, receiptSettings] = await Promise.all([
      Program.findById(estimation.programId).select('name logo showLogo').lean(),
      ReceiptSettings.findOne({ programId: estimation.programId }).select('organisationName logo').lean()
    ]);

    const fin = await computeEstimationFinancials(estimation);

    // Build STRICT allowlisted response — hidden metrics are NEVER transmitted in JSON!
    const payload = {
      readOnly: true,
      visibility: vis,
      event: {
        title: estimation.title || '',
        eventDate: estimation.eventDate || null,
        financialYear: estimation.financialYear || '',
        description: estimation.description || ''
      }
    };

    if (vis.orgDetails) {
      payload.organisation = {
        name: (receiptSettings?.organisationName || program?.name || '').trim(),
        logo: receiptSettings?.logo || (program?.showLogo !== false ? (program?.logo || '') : '')
      };
    }

    // Financial Summary — omit every disabled figure & any derived figure that could leak a hidden one!
    const summary = {};
    if (vis.estimatedIncome) summary.estimatedIncome = fin.estimatedIncome;
    if (vis.estimatedExpenses) summary.estimatedExpense = fin.estimatedExpense;
    if (vis.remainingBalance && vis.estimatedIncome && vis.estimatedExpenses) {
      summary.estimatedBalance = fin.estimatedBalance;
    }
    if (vis.actualIncome) summary.actualIncome = fin.actualIncome;
    if (vis.actualExpenses) summary.actualExpense = fin.actualExpense;
    if (vis.remainingBalance && vis.actualIncome && vis.actualExpenses) {
      summary.availableBalance = fin.availableBalance;
    }
    if (vis.remainingBalance && vis.estimatedExpenses && vis.actualExpenses) {
      summary.remainingExpenseBudget = fin.remainingExpenseBudget;
    }
    if (vis.estimatedExpenses && vis.actualExpenses) {
      summary.budgetUtilisation = fin.budgetUtilisation; // null => UI shows N/A
      summary.isOverBudget = fin.isOverBudget;
    }
    payload.summary = summary;

    // Category-wise breakdown — never expose actual or estimated columns that were individually turned off
    if (vis.categoryBreakdown) {
      if (vis.estimatedExpenses || vis.actualExpenses) {
        payload.expenseComparison = fin.expenseComparison.map((row) => {
          const safe = { category: row.category };
          if (vis.estimatedExpenses) safe.estimated = row.estimated;
          if (vis.actualExpenses) safe.actual = row.actual;
          if (vis.remainingBalance && vis.estimatedExpenses && vis.actualExpenses) {
            safe.remaining = row.remaining;
          }
          return safe;
        });
      }
      if (vis.estimatedIncome || vis.actualIncome) {
        payload.incomeComparison = fin.incomeComparison.map((row) => {
          const safe = { category: row.category };
          if (vis.estimatedIncome) safe.estimated = row.estimated;
          if (vis.actualIncome) safe.actual = row.actual;
          if (vis.remainingBalance && vis.estimatedIncome && vis.actualIncome) {
            safe.variance = row.variance;
          }
          return safe;
        });
      }
    }

    // Live transactions — ONLY when admin enabled respective toggle AND corresponding actual toggle
    // ZERO private fields: NO _id, NO transactionId, NO phone/email, NO party/member, NO account, NO paymentReference!
    const sanitizeTx = (t) => ({
      date: t.date || t.createdAt,
      category: String(t.category || 'General').trim(),
      description: String(t.description || '').trim(),
      amount: Number(t.amount) || 0,
      type: t.type
    });

    const publicTransactions = [];
    if (vis.incomeTransactions && vis.actualIncome) {
      fin.transactions.filter((t) => t.type === 'Income').forEach((t) => publicTransactions.push(sanitizeTx(t)));
    }
    if (vis.expenseTransactions && vis.actualExpenses) {
      fin.transactions.filter((t) => t.type === 'Expense').forEach((t) => publicTransactions.push(sanitizeTx(t)));
    }
    if (publicTransactions.length > 0 || (vis.incomeTransactions && vis.actualIncome) || (vis.expenseTransactions && vis.actualExpenses)) {
      publicTransactions.sort((a, b) => new Date(b.date) - new Date(a.date));
      payload.transactions = publicTransactions;
    }

    // Chart data (strictly only derived from allowed visible metrics)
    if (vis.charts) {
      const charts = {};
      if (vis.actualIncome || vis.actualExpenses || vis.estimatedIncome || vis.estimatedExpenses) {
        charts.comparison = {};
        if (vis.estimatedIncome) charts.comparison.estimatedIncome = fin.estimatedIncome;
        if (vis.actualIncome) charts.comparison.actualIncome = fin.actualIncome;
        if (vis.estimatedExpenses) charts.comparison.estimatedExpense = fin.estimatedExpense;
        if (vis.actualExpenses) charts.comparison.actualExpense = fin.actualExpense;
      }
      if (vis.categoryBreakdown && vis.actualExpenses) {
        charts.expensePie = fin.expenseComparison
          .filter((r) => r.actual > 0)
          .map((r) => ({ name: r.category, value: r.actual }))
          .sort((a, b) => b.value - a.value);
      }
      payload.charts = charts;
    }

    // Latest update timestamp in IST
    if (vis.lastUpdated) {
      const latestTxTime = fin.transactions.reduce((max, t) => {
        const ts = new Date(t.date || t.createdAt).getTime();
        return isFinite(ts) && ts > max ? ts : max;
      }, 0);
      const estUpdated = estimation.updatedAt ? new Date(estimation.updatedAt).getTime() : 0;
      const effectiveTime = Math.max(estUpdated, latestTxTime) || Date.now();
      payload.lastUpdated = formatIST(effectiveTime);
    }

    return res.json(payload);
  } catch (error) {
    console.error('PUBLIC_ESTIMATION_ERROR:', error);
    return res.status(500).json({
      errorCode: 'SERVER_ERROR',
      message: 'വിവരങ്ങൾ ലഭ്യമാക്കാൻ സാധിച്ചില്ല. ദയവായി വീണ്ടും ശ്രമിക്കുക.'
    });
  }
});

module.exports = router;
