import { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import {
  TrendingUp, TrendingDown, Wallet, AlertTriangle, RefreshCw, Search,
  Sun, Moon, Globe, ShieldCheck, Calendar, Clock, PieChart, BarChart3,
  Lock, Link2Off, WifiOff, FileText
} from 'lucide-react';
import { formatINR } from '../utils/amountToWords';
import { resolveAssetUrl } from '../utils/receiptHelpers';
import { useTheme } from '../context/ThemeContext';

const PIE_COLORS = ['#3B82F6', '#EF4444', '#10B981', '#F59E0B', '#8B5CF6', '#06B6D4', '#EC4899', '#64748B'];

const LABELS = {
  ml: {
    mainHeading: 'പൊതുജനങ്ങൾക്കുള്ള വരവ്-ചെലവ് കണക്കുകൾ',
    readOnly: 'Public View • Read Only',
    estIncome: 'പ്രതീക്ഷിക്കുന്ന വരവ്',
    estIncomeSub: 'Estimated Income',
    estExpense: 'പ്രതീക്ഷിക്കുന്ന ചെലവ്',
    estExpenseSub: 'Estimated Expense',
    estBalance: 'പ്രതീക്ഷിക്കുന്ന നീക്കിയിരിപ്പ്',
    estBalanceSub: 'Estimated Balance',
    actIncome: 'ആകെ ലഭിച്ച തുക',
    actIncomeSub: 'Actual Income',
    actExpense: 'ആകെ ചെലവായ തുക',
    actExpenseSub: 'Actual Expense',
    availBalance: 'നിലവിലെ നീക്കിയിരിപ്പ്',
    availBalanceSub: 'Available Balance',
    utilisation: 'ബജറ്റ് വിനിയോഗം',
    utilisationSub: 'Budget Utilisation',
    overBudget: 'ബജറ്റ് പരിധി കവിഞ്ഞു!',
    expenseBreakdown: 'ചെലവ് ഇനം തിരിച്ചുള്ള താരതമ്യം',
    incomeBreakdown: 'വരവ് ഇനം തിരിച്ചുള്ള താരതമ്യം',
    catExp: 'ചെലവിനം',
    catInc: 'വരവിനം',
    estimated: 'പ്രതീക്ഷിച്ചത്',
    actualExp: 'ചെലവായത്',
    actualInc: 'ലഭിച്ചത്',
    remaining: 'ബാക്കി',
    variance: 'വ്യത്യാസം',
    total: 'ആകെ',
    chartsTitle: 'സാമ്പത്തിക വിശകലന ചാർട്ടുകൾ',
    incomeVsExpense: 'വരവ് - ചെലവ് താരതമ്യം',
    expenseDistribution: 'ചെലവ് വിഹിതം',
    liveTransactions: 'തത്സമയ വരവ്-ചെലവ് വിവരങ്ങൾ',
    searchPlaceholder: 'തിരയുക (വിഭാഗം / വിവരണം)...',
    allCategories: 'എല്ലാ വിഭാഗങ്ങളും',
    date: 'തീയതി',
    category: 'വിഭാഗം',
    description: 'വിവരണം',
    type: 'തരം',
    amount: 'തുക (₹)',
    income: 'വരവ്',
    expense: 'ചെലവ്',
    lastUpdated: 'അവസാനം പുതുക്കിയത്',
    retry: 'വീണ്ടും ശ്രമിക്കുക',
    noTransactions: 'ഇതുവരെ വരവ്-ചെലവ് വിവരങ്ങൾ രേഖപ്പെടുത്തിയിട്ടില്ല.',
    disabledMsg: 'ഈ കണക്കുകൾ പൊതുജനങ്ങൾക്ക് ലഭ്യമാക്കുന്നത് സംഘടന താൽക്കാലികമായി നിർത്തിവെച്ചിരിക്കുന്നു.',
    invalidMsg: 'ഈ ലിങ്ക് നിലവിൽ ലഭ്യമല്ല. ദയവായി സംഘടനയുമായി ബന്ധപ്പെടുക.',
    networkMsg: 'വിവരങ്ങൾ ലഭ്യമാക്കാൻ സാധിച്ചില്ല. ദയവായി വീണ്ടും ശ്രമിക്കുക.',
    autoRefreshNote: 'കണക്കുകൾ സ്വയമേവ പുതുക്കപ്പെടുന്നു • Login ആവശ്യമില്ല'
  },
  en: {
    mainHeading: 'പൊതുജനങ്ങൾക്കുള്ള വരവ്-ചെലവ് കണക്കുകൾ',
    readOnly: 'Public View • Read Only',
    estIncome: 'Estimated Income',
    estIncomeSub: 'പ്രതീക്ഷിക്കുന്ന വരവ്',
    estExpense: 'Estimated Expense',
    estExpenseSub: 'പ്രതീക്ഷിക്കുന്ന ചെലവ്',
    estBalance: 'Estimated Balance',
    estBalanceSub: 'പ്രതീക്ഷിക്കുന്ന നീക്കിയിരിപ്പ്',
    actIncome: 'Actual Income',
    actIncomeSub: 'ആകെ ലഭിച്ച തുക',
    actExpense: 'Actual Expense',
    actExpenseSub: 'ആകെ ചെലവായ തുക',
    availBalance: 'Available Balance',
    availBalanceSub: 'നിലവിലെ നീക്കിയിരിപ്പ്',
    utilisation: 'Budget Utilisation',
    utilisationSub: 'ബജറ്റ് വിനിയോഗം',
    overBudget: 'Over Budget Warning!',
    expenseBreakdown: 'Expense Breakdown (Estimated vs Actual)',
    incomeBreakdown: 'Income Breakdown (Estimated vs Actual)',
    catExp: 'Category',
    catInc: 'Category',
    estimated: 'Estimated',
    actualExp: 'Actual',
    actualInc: 'Received',
    remaining: 'Remaining',
    variance: 'Variance',
    total: 'Total',
    chartsTitle: 'Financial Charts & Insights',
    incomeVsExpense: 'Income vs Expense',
    expenseDistribution: 'Expense Distribution',
    liveTransactions: 'Live Income & Expense Details',
    searchPlaceholder: 'Search category or description...',
    allCategories: 'All Categories',
    date: 'Date',
    category: 'Category',
    description: 'Description',
    type: 'Type',
    amount: 'Amount (₹)',
    income: 'Income',
    expense: 'Expense',
    lastUpdated: 'Last Updated',
    retry: 'Retry',
    noTransactions: 'No transactions have been recorded yet.',
    disabledMsg: 'ഈ കണക്കുകൾ പൊതുജനങ്ങൾക്ക് ലഭ്യമാക്കുന്നത് സംഘടന താൽക്കാലികമായി നിർത്തിവെച്ചിരിക്കുന്നു.',
    invalidMsg: 'ഈ ലിങ്ക് നിലവിൽ ലഭ്യമല്ല. ദയവായി സംഘടനയുമായി ബന്ധപ്പെടുക.',
    networkMsg: 'വിവരങ്ങൾ ലഭ്യമാക്കാൻ സാധിച്ചില്ല. ദയവായി വീണ്ടും ശ്രമിക്കുക.',
    autoRefreshNote: 'Updates automatically • Read-Only Public View'
  }
};

// Simple responsive SVG Donut / Pie Chart for Expense Distribution
const ExpensePieSvg = ({ items }) => {
  const total = items.reduce((s, i) => s + (Number(i.value) || 0), 0);
  if (!total) return null;
  const radius = 56;
  const circumference = 2 * Math.PI * radius;

  const segments = items.reduce((acc, item, idx) => {
    const pct = item.value / total;
    const strokeDasharray = `${pct * circumference} ${circumference}`;
    const prevOffset = acc.length ? acc[acc.length - 1].nextOffset : 0;
    const color = PIE_COLORS[idx % PIE_COLORS.length];
    acc.push({
      ...item,
      pct,
      color,
      strokeDasharray,
      strokeDashoffset: -prevOffset,
      nextOffset: prevOffset + pct * circumference
    });
    return acc;
  }, []);

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem', alignItems: 'center', justifyContent: 'center' }}>
      <svg width="150" height="150" viewBox="0 0 150 150" style={{ flexShrink: 0 }}>
        <circle cx="75" cy="75" r={radius} fill="none" stroke="var(--glass-border)" strokeWidth="22" />
        {segments.map((seg, i) => (
          <circle
            key={i}
            cx="75"
            cy="75"
            r={radius}
            fill="none"
            stroke={seg.color}
            strokeWidth="22"
            strokeDasharray={seg.strokeDasharray}
            strokeDashoffset={seg.strokeDashoffset}
            transform="rotate(-90 75 75)"
          />
        ))}
        <text x="75" y="72" textAnchor="middle" fill="var(--text-muted)" fontSize="10" fontWeight="700">TOTAL</text>
        <text x="75" y="88" textAnchor="middle" fill="var(--text-primary)" fontSize="12" fontWeight="800">₹{formatINR(total, 0)}</text>
      </svg>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', flex: '1 1 160px', minWidth: '150px' }}>
        {segments.slice(0, 7).map((seg, i) => (
          <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', fontSize: '0.78rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', minWidth: 0 }}>
              <span style={{ width: '10px', height: '10px', borderRadius: '3px', background: seg.color, flexShrink: 0 }} />
              <span style={{ color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{seg.name}</span>
            </div>
            <span style={{ fontWeight: '700', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
              {(seg.pct * 100).toFixed(0)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

// Simple responsive SVG Bar Chart for Income vs Expense
const ComparisonBarChart = ({ comparison }) => {
  const bars = [];
  if (comparison.estimatedIncome !== undefined) bars.push({ label: 'Est. Income', value: comparison.estimatedIncome, color: '#86EFAC' });
  if (comparison.actualIncome !== undefined) bars.push({ label: 'Actual Income', value: comparison.actualIncome, color: '#16A34A' });
  if (comparison.estimatedExpense !== undefined) bars.push({ label: 'Est. Expense', value: comparison.estimatedExpense, color: '#FCA5A5' });
  if (comparison.actualExpense !== undefined) bars.push({ label: 'Actual Expense', value: comparison.actualExpense, color: '#DC2626' });
  if (!bars.length) return null;

  const maxVal = Math.max(...bars.map((b) => Number(b.value) || 0), 1);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
      {bars.map((bar) => {
        const widthPct = Math.max(2, Math.min(100, ((Number(bar.value) || 0) / maxVal) * 100));
        return (
          <div key={bar.label} style={{ display: 'flex', flexDirection: 'column', gap: '0.28rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: '700' }}>
              <span style={{ color: 'var(--text-secondary)' }}>{bar.label}</span>
              <span style={{ color: 'var(--text-primary)' }}>₹{formatINR(bar.value, 0)}</span>
            </div>
            <div style={{ height: '12px', borderRadius: '99px', background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)', overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${widthPct}%`, background: bar.color, borderRadius: '99px', transition: 'width 0.5s ease' }} />
            </div>
          </div>
        );
      })}
    </div>
  );
};

const PublicEstimationDashboard = () => {
  const { token } = useParams();
  const { theme, toggleTheme } = useTheme();
  const [lang, setLang] = useState('ml'); // 'ml' | 'en'
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorState, setErrorState] = useState(null); // { code, message }

  // Live transaction filters
  const [txSearch, setTxSearch] = useState('');
  const [txCategory, setTxCategory] = useState('ALL');
  const [txDateFrom, setTxDateFrom] = useState('');
  const [txDateTo, setTxDateTo] = useState('');

  const t = LABELS[lang] || LABELS.ml;

  // Prevent search engine indexing on public financial links
  useEffect(() => {
    let meta = document.querySelector('meta[name="robots"]');
    const created = !meta;
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'robots');
      document.head.appendChild(meta);
    }
    const prevContent = meta.getAttribute('content');
    meta.setAttribute('content', 'noindex, nofollow, noarchive');
    return () => {
      if (created && meta.parentNode) meta.parentNode.removeChild(meta);
      else if (prevContent !== null) meta.setAttribute('content', prevContent);
    };
  }, []);

  const fetchPublicEstimation = useCallback(async (isSilent = false) => {
    if (!token) return;
    if (isSilent) setRefreshing(true);
    else setLoading(true);

    try {
      const apiBase = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
      const res = await fetch(`${apiBase}/public/estimation/${encodeURIComponent(token)}`, {
        method: 'GET',
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' }
      });

      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        setData(null);
        setErrorState({
          code: json.errorCode || (res.status === 403 ? 'PUBLIC_ACCESS_DISABLED' : 'INVALID_LINK'),
          message: json.message || (res.status === 403 ? LABELS.ml.disabledMsg : LABELS.ml.invalidMsg)
        });
        return;
      }

      setData(json);
      setErrorState(null);
    } catch {
      if (!isSilent) {
        setData(null);
        setErrorState({ code: 'NETWORK_ERROR', message: LABELS.ml.networkMsg });
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token]);

  // Initial load + automatic background refresh every 20s + refresh on focus/visibility
  useEffect(() => {
    if (!token) return;
    const runSilent = async () => {
      try {
        const apiBase = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
        const res = await fetch(`${apiBase}/public/estimation/${encodeURIComponent(token)}`, {
          method: 'GET',
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache' }
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          setData(null);
          setErrorState({
            code: json.errorCode || (res.status === 403 ? 'PUBLIC_ACCESS_DISABLED' : 'INVALID_LINK'),
            message: json.message || (res.status === 403 ? LABELS.ml.disabledMsg : LABELS.ml.invalidMsg)
          });
          return;
        }
        setData(json);
        setErrorState(null);
      } catch {
        setData((prev) => {
          if (!prev) setErrorState({ code: 'NETWORK_ERROR', message: LABELS.ml.networkMsg });
          return prev;
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    };

    const initialTimer = setTimeout(runSilent, 0);
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        runSilent();
      }
    }, 20000);
    const onFocus = () => runSilent();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [token]);

  const txList = useMemo(() => (Array.isArray(data?.transactions) ? data.transactions : []), [data]);
  const txCategories = useMemo(() => [...new Set(txList.map((x) => x.category).filter(Boolean))].sort(), [txList]);

  const filteredTx = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return txList.filter((item) => {
      if (q) {
        const hit =
          item.category?.toLowerCase().includes(q) ||
          item.description?.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (txCategory !== 'ALL' && item.category !== txCategory) return false;
      if (txDateFrom && new Date(item.date) < new Date(txDateFrom)) return false;
      if (txDateTo) {
        const end = new Date(txDateTo);
        end.setHours(23, 59, 59, 999);
        if (new Date(item.date) > end) return false;
      }
      return true;
    });
  }, [txList, txSearch, txCategory, txDateFrom, txDateTo]);

  const filteredTxIncome = filteredTx.filter((x) => x.type === 'Income').reduce((s, x) => s + (Number(x.amount) || 0), 0);
  const filteredTxExpense = filteredTx.filter((x) => x.type === 'Expense').reduce((s, x) => s + (Number(x.amount) || 0), 0);

  const fontFamily = "'Noto Serif Malayalam', 'Inter', system-ui, sans-serif";

  // Skeleton Loading State
  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--bg-main)', padding: '1.5rem 1rem', fontFamily }}>
        <div style={{ maxWidth: '1040px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div style={{ height: '110px', borderRadius: '18px', background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)', opacity: 0.7 }} />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
            {[1, 2, 3, 4].map((i) => (
              <div key={i} style={{ height: '105px', borderRadius: '16px', background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)', opacity: 0.65 }} />
            ))}
          </div>
          <div style={{ height: '240px', borderRadius: '18px', background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)', opacity: 0.6 }} />
        </div>
      </div>
    );
  }

  // Error State (Disabled / Invalid / Network Error)
  if (errorState || !data) {
    const isDisabled = errorState?.code === 'PUBLIC_ACCESS_DISABLED';
    const isNetwork = errorState?.code === 'NETWORK_ERROR';
    const ErrIcon = isDisabled ? Lock : (isNetwork ? WifiOff : Link2Off);
    const displayMsg = isDisabled ? t.disabledMsg : (isNetwork ? t.networkMsg : t.invalidMsg);

    return (
      <div style={{ minHeight: '100vh', background: 'var(--bg-main)', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.25rem', fontFamily }}>
        <div style={{ maxWidth: '520px', width: '100%', background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)', borderRadius: '20px', padding: '2.25rem 1.5rem', textAlign: 'center', boxShadow: 'var(--shadow-card)' }}>
          <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: isDisabled ? 'var(--warning-light)' : 'var(--danger-light)', color: isDisabled ? 'var(--warning)' : 'var(--danger)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem' }}>
            <ErrIcon size={30} />
          </div>
          <h2 style={{ margin: '0 0 0.6rem', fontSize: '1.25rem', fontWeight: '800' }}>
            {t.mainHeading}
          </h2>
          <p style={{ margin: '0 0 1.5rem', fontSize: '0.96rem', lineHeight: 1.6, color: 'var(--text-secondary)' }}>
            {errorState?.message || displayMsg}
          </p>
          <button
            type="button"
            className="btn-gradient"
            onClick={() => fetchPublicEstimation(false)}
            style={{ padding: '0.65rem 1.6rem', fontSize: '0.88rem' }}
          >
            <RefreshCw size={16} /> {t.retry}
          </button>
        </div>
      </div>
    );
  }

  const vis = data.visibility || {};
  const summary = data.summary || {};
  const org = data.organisation || {};
  const event = data.event || {};
  const expComp = Array.isArray(data.expenseComparison) ? data.expenseComparison : [];
  const incComp = Array.isArray(data.incomeComparison) ? data.incomeComparison : [];
  const util = summary.budgetUtilisation;
  const logoUrl = resolveAssetUrl(org.logo);

  const expTotalEst = expComp.reduce((s, r) => s + (Number(r.estimated) || 0), 0);
  const expTotalAct = expComp.reduce((s, r) => s + (Number(r.actual) || 0), 0);
  const incTotalEst = incComp.reduce((s, r) => s + (Number(r.estimated) || 0), 0);
  const incTotalAct = incComp.reduce((s, r) => s + (Number(r.actual) || 0), 0);

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-main)', color: 'var(--text-primary)', fontFamily, paddingBottom: '3rem' }}>
      {/* Top Public Banner Header (NO Admin Sidebar / Navbar) */}
      <header
        style={{
          background: 'var(--bg-card-solid)',
          borderBottom: '1px solid var(--glass-border)',
          position: 'sticky',
          top: 0,
          zIndex: 50,
          boxShadow: '0 4px 20px rgba(0,0,0,0.08)'
        }}
      >
        <div style={{ maxWidth: '1080px', margin: '0 auto', padding: '0.75rem 1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
            <ShieldCheck size={20} style={{ color: 'var(--success)', flexShrink: 0 }} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.88rem', fontWeight: '800', color: 'var(--text-primary)', lineHeight: 1.25 }}>
                {t.mainHeading}
              </div>
              <div style={{ fontSize: '0.7rem', color: 'var(--primary)', fontWeight: '700', letterSpacing: '0.03em' }}>
                {t.readOnly}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <button
              type="button"
              className="btn-secondary-glass"
              onClick={() => setLang((prev) => (prev === 'ml' ? 'en' : 'ml'))}
              style={{ padding: '0.38rem 0.7rem', fontSize: '0.76rem' }}
            >
              <Globe size={14} /> {lang === 'ml' ? 'English' : 'മലയാളം'}
            </button>
            <button
              type="button"
              className="btn-icon"
              onClick={toggleTheme}
              style={{ width: '34px', height: '34px' }}
              title="Switch Theme"
              aria-label="Switch Theme"
            >
              {theme === 'dark' ? <Sun size={15} style={{ color: '#F59E0B' }} /> : <Moon size={15} style={{ color: '#8B5CF6' }} />}
            </button>
            <button
              type="button"
              className="btn-icon"
              onClick={() => fetchPublicEstimation(true)}
              style={{ width: '34px', height: '34px' }}
              title="Refresh Now"
              aria-label="Refresh Now"
            >
              <RefreshCw size={14} style={{ animation: refreshing ? 'spin 1s linear infinite' : 'none' }} />
            </button>
          </div>
        </div>
      </header>

      <main style={{ maxWidth: '1080px', margin: '0 auto', padding: '1.25rem 1rem', display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
        {/* Organisation & Event Hero Card */}
        <section style={{ background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)', borderRadius: '18px', padding: '1.35rem 1.25rem', boxShadow: 'var(--shadow-card)', display: 'flex', alignItems: 'center', gap: '1.1rem', flexWrap: 'wrap' }}>
          {vis.orgDetails && logoUrl && (
            <img
              src={logoUrl}
              alt="Logo"
              style={{ width: '64px', height: '64px', objectFit: 'contain', borderRadius: '12px', background: '#FFFFFF', padding: '6px', border: '1px solid var(--glass-border)', flexShrink: 0 }}
            />
          )}
          <div style={{ flex: 1, minWidth: '210px' }}>
            {vis.orgDetails && org.name && (
              <div style={{ fontSize: '0.78rem', fontWeight: '800', color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                {org.name}
              </div>
            )}
            <h1 style={{ margin: '0.15rem 0 0', fontSize: '1.45rem', fontWeight: '900', color: 'var(--text-primary)', lineHeight: 1.25 }}>
              {event.title}
            </h1>
            {event.description && (
              <p style={{ margin: '0.35rem 0 0', fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                {event.description}
              </p>
            )}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginTop: '0.6rem', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              {event.eventDate && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                  <Calendar size={13} /> {new Date(event.eventDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                </span>
              )}
              {event.financialYear && (
                <span className="badge badge-primary" style={{ fontSize: '0.68rem' }}>FY: {event.financialYear}</span>
              )}
              {vis.lastUpdated && data.lastUpdated?.formatted && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                  <Clock size={13} /> {t.lastUpdated}: <strong style={{ color: 'var(--text-primary)' }}>{data.lastUpdated.formatted}</strong>
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Financial Summary Cards (Strict server-filtered metrics only!) */}
        {Object.keys(summary).length > 0 && (
          <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(215px, 1fr))', gap: '0.95rem' }}>
            {summary.actualIncome !== undefined && (
              <div style={{ background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)', borderLeft: '4px solid #16A34A', borderRadius: '16px', padding: '1rem 1.1rem', boxShadow: 'var(--shadow-card)' }}>
                <div style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>{t.actIncome}</span>
                  <TrendingUp size={16} style={{ color: '#16A34A' }} />
                </div>
                <div style={{ fontSize: '1.45rem', fontWeight: '900', color: '#16A34A', marginTop: '0.25rem' }}>₹{formatINR(summary.actualIncome, 2)}</div>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{t.actIncomeSub}</div>
              </div>
            )}

            {summary.actualExpense !== undefined && (
              <div style={{ background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)', borderLeft: '4px solid #DC2626', borderRadius: '16px', padding: '1rem 1.1rem', boxShadow: 'var(--shadow-card)' }}>
                <div style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>{t.actExpense}</span>
                  <TrendingDown size={16} style={{ color: '#DC2626' }} />
                </div>
                <div style={{ fontSize: '1.45rem', fontWeight: '900', color: '#DC2626', marginTop: '0.25rem' }}>₹{formatINR(summary.actualExpense, 2)}</div>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{t.actExpenseSub}</div>
              </div>
            )}

            {summary.availableBalance !== undefined && (
              <div style={{ background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)', borderLeft: '4px solid #2563EB', borderRadius: '16px', padding: '1rem 1.1rem', boxShadow: 'var(--shadow-card)' }}>
                <div style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>{t.availBalance}</span>
                  <Wallet size={16} style={{ color: '#2563EB' }} />
                </div>
                <div style={{ fontSize: '1.45rem', fontWeight: '900', color: '#2563EB', marginTop: '0.25rem' }}>₹{formatINR(summary.availableBalance, 2)}</div>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{t.availBalanceSub}</div>
              </div>
            )}

            {summary.estimatedIncome !== undefined && (
              <div style={{ background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)', borderLeft: '4px solid #22C55E', borderRadius: '16px', padding: '1rem 1.1rem', boxShadow: 'var(--shadow-card)' }}>
                <div style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--text-muted)' }}>{t.estIncome}</div>
                <div style={{ fontSize: '1.35rem', fontWeight: '800', color: 'var(--text-primary)', marginTop: '0.25rem' }}>₹{formatINR(summary.estimatedIncome, 2)}</div>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{t.estIncomeSub}</div>
              </div>
            )}

            {summary.estimatedExpense !== undefined && (
              <div style={{ background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)', borderLeft: '4px solid #EF4444', borderRadius: '16px', padding: '1rem 1.1rem', boxShadow: 'var(--shadow-card)' }}>
                <div style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--text-muted)' }}>{t.estExpense}</div>
                <div style={{ fontSize: '1.35rem', fontWeight: '800', color: 'var(--text-primary)', marginTop: '0.25rem' }}>₹{formatINR(summary.estimatedExpense, 2)}</div>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{t.estExpenseSub}</div>
              </div>
            )}

            {summary.estimatedBalance !== undefined && (
              <div style={{ background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)', borderLeft: '4px solid #3B82F6', borderRadius: '16px', padding: '1rem 1.1rem', boxShadow: 'var(--shadow-card)' }}>
                <div style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--text-muted)' }}>{t.estBalance}</div>
                <div style={{ fontSize: '1.35rem', fontWeight: '800', color: 'var(--text-primary)', marginTop: '0.25rem' }}>₹{formatINR(summary.estimatedBalance, 2)}</div>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{t.estBalanceSub}</div>
              </div>
            )}
          </section>
        )}

        {/* Budget Utilisation Progress Bar (with Over Budget Warning!) */}
        {'budgetUtilisation' in summary && (
          <section style={{ background: 'var(--bg-card-solid)', border: `1px solid ${summary.isOverBudget ? '#F59E0B' : 'var(--glass-border)'}`, borderRadius: '16px', padding: '1.15rem 1.25rem', boxShadow: 'var(--shadow-card)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.55rem' }}>
              <div>
                <span style={{ fontWeight: '800', fontSize: '0.92rem' }}>{t.utilisation}</span>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginLeft: '0.5rem' }}>{t.utilisationSub}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                {summary.isOverBudget && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.74rem', fontWeight: '800', color: '#D97706', background: 'rgba(245,158,11,0.16)', padding: '0.2rem 0.6rem', borderRadius: '99px' }}>
                    <AlertTriangle size={13} /> {t.overBudget}
                  </span>
                )}
                <span style={{ fontSize: '1.05rem', fontWeight: '900', color: summary.isOverBudget ? '#D97706' : 'var(--primary)' }}>
                  {util === null || util === undefined ? 'N/A' : `${util}%`}
                </span>
              </div>
            </div>
            <div style={{ height: '12px', borderRadius: '99px', background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)', overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  width: `${util === null || util === undefined ? 0 : Math.min(100, util)}%`,
                  background: summary.isOverBudget ? 'linear-gradient(90deg, #F59E0B, #DC2626)' : 'linear-gradient(90deg, #3B82F6, #10B981)',
                  borderRadius: '99px',
                  transition: 'width 0.5s ease'
                }}
              />
            </div>
          </section>
        )}

        {/* Charts Section */}
        {vis.charts && data.charts && (data.charts.comparison || (data.charts.expensePie && data.charts.expensePie.length > 0)) && (
          <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '1rem' }}>
            {data.charts.comparison && Object.keys(data.charts.comparison).length > 0 && (
              <div style={{ background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)', borderRadius: '16px', padding: '1.25rem', boxShadow: 'var(--shadow-card)' }}>
                <h3 style={{ margin: '0 0 1rem', fontSize: '0.95rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <BarChart3 size={17} style={{ color: 'var(--primary)' }} /> {t.incomeVsExpense}
                </h3>
                <ComparisonBarChart comparison={data.charts.comparison} />
              </div>
            )}
            {data.charts.expensePie && data.charts.expensePie.length > 0 && (
              <div style={{ background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)', borderRadius: '16px', padding: '1.25rem', boxShadow: 'var(--shadow-card)' }}>
                <h3 style={{ margin: '0 0 1rem', fontSize: '0.95rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <PieChart size={17} style={{ color: 'var(--danger)' }} /> {t.expenseDistribution}
                </h3>
                <ExpensePieSvg items={data.charts.expensePie} />
              </div>
            )}
          </section>
        )}

        {/* Detailed Expense Comparison Table */}
        {vis.categoryBreakdown && expComp.length > 0 && (
          <section style={{ background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)', borderRadius: '16px', overflow: 'hidden', boxShadow: 'var(--shadow-card)' }}>
            <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--glass-border)' }}>
              <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: '800', color: 'var(--danger)' }}>{t.expenseBreakdown}</h3>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem', minWidth: '460px' }}>
                <thead>
                  <tr style={{ background: 'var(--surface-subtle)', borderBottom: '1px solid var(--glass-border)', color: 'var(--text-secondary)' }}>
                    <th style={{ textAlign: 'left', padding: '0.75rem 1rem' }}>{t.catExp}</th>
                    {vis.estimatedExpenses && <th style={{ textAlign: 'right', padding: '0.75rem 1rem' }}>{t.estimated}</th>}
                    {vis.actualExpenses && <th style={{ textAlign: 'right', padding: '0.75rem 1rem' }}>{t.actualExp}</th>}
                    {vis.remainingBalance && vis.estimatedExpenses && vis.actualExpenses && (
                      <th style={{ textAlign: 'right', padding: '0.75rem 1rem' }}>{t.remaining}</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {expComp.map((row, i) => (
                    <tr key={i} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                      <td style={{ padding: '0.72rem 1rem', fontWeight: '600' }}>{row.category}</td>
                      {vis.estimatedExpenses && <td style={{ padding: '0.72rem 1rem', textAlign: 'right' }}>₹{formatINR(row.estimated, 0)}</td>}
                      {vis.actualExpenses && <td style={{ padding: '0.72rem 1rem', textAlign: 'right', fontWeight: '700', color: 'var(--danger)' }}>₹{formatINR(row.actual, 0)}</td>}
                      {vis.remainingBalance && vis.estimatedExpenses && vis.actualExpenses && (
                        <td style={{ padding: '0.72rem 1rem', textAlign: 'right', fontWeight: '700', color: row.remaining < 0 ? '#D97706' : '#16A34A' }}>
                          {row.remaining < 0 ? `-₹${formatINR(Math.abs(row.remaining), 0)}` : `₹${formatINR(row.remaining, 0)}`}
                        </td>
                      )}
                    </tr>
                  ))}
                  <tr style={{ background: 'var(--surface-subtle)', fontWeight: '900' }}>
                    <td style={{ padding: '0.8rem 1rem' }}>{t.total}</td>
                    {vis.estimatedExpenses && <td style={{ padding: '0.8rem 1rem', textAlign: 'right' }}>₹{formatINR(expTotalEst, 0)}</td>}
                    {vis.actualExpenses && <td style={{ padding: '0.8rem 1rem', textAlign: 'right', color: 'var(--danger)' }}>₹{formatINR(expTotalAct, 0)}</td>}
                    {vis.remainingBalance && vis.estimatedExpenses && vis.actualExpenses && (
                      <td style={{ padding: '0.8rem 1rem', textAlign: 'right', color: (expTotalEst - expTotalAct) < 0 ? '#D97706' : '#16A34A' }}>
                        {(expTotalEst - expTotalAct) < 0 ? `-₹${formatINR(Math.abs(expTotalEst - expTotalAct), 0)}` : `₹${formatINR(expTotalEst - expTotalAct, 0)}`}
                      </td>
                    )}
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Detailed Income Comparison Table (Variance = Actual − Estimated) */}
        {vis.categoryBreakdown && incComp.length > 0 && (
          <section style={{ background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)', borderRadius: '16px', overflow: 'hidden', boxShadow: 'var(--shadow-card)' }}>
            <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--glass-border)' }}>
              <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: '800', color: '#16A34A' }}>{t.incomeBreakdown}</h3>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem', minWidth: '460px' }}>
                <thead>
                  <tr style={{ background: 'var(--surface-subtle)', borderBottom: '1px solid var(--glass-border)', color: 'var(--text-secondary)' }}>
                    <th style={{ textAlign: 'left', padding: '0.75rem 1rem' }}>{t.catInc}</th>
                    {vis.estimatedIncome && <th style={{ textAlign: 'right', padding: '0.75rem 1rem' }}>{t.estimated}</th>}
                    {vis.actualIncome && <th style={{ textAlign: 'right', padding: '0.75rem 1rem' }}>{t.actualInc}</th>}
                    {vis.remainingBalance && vis.estimatedIncome && vis.actualIncome && (
                      <th style={{ textAlign: 'right', padding: '0.75rem 1rem' }}>{t.variance}</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {incComp.map((row, i) => (
                    <tr key={i} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                      <td style={{ padding: '0.72rem 1rem', fontWeight: '600' }}>{row.category}</td>
                      {vis.estimatedIncome && <td style={{ padding: '0.72rem 1rem', textAlign: 'right' }}>₹{formatINR(row.estimated, 0)}</td>}
                      {vis.actualIncome && <td style={{ padding: '0.72rem 1rem', textAlign: 'right', fontWeight: '700', color: '#16A34A' }}>₹{formatINR(row.actual, 0)}</td>}
                      {vis.remainingBalance && vis.estimatedIncome && vis.actualIncome && (
                        <td style={{ padding: '0.72rem 1rem', textAlign: 'right', fontWeight: '700', color: row.variance < 0 ? 'var(--danger)' : '#16A34A' }}>
                          {row.variance < 0 ? `-₹${formatINR(Math.abs(row.variance), 0)}` : `+₹${formatINR(row.variance, 0)}`}
                        </td>
                      )}
                    </tr>
                  ))}
                  <tr style={{ background: 'var(--surface-subtle)', fontWeight: '900' }}>
                    <td style={{ padding: '0.8rem 1rem' }}>{t.total}</td>
                    {vis.estimatedIncome && <td style={{ padding: '0.8rem 1rem', textAlign: 'right' }}>₹{formatINR(incTotalEst, 0)}</td>}
                    {vis.actualIncome && <td style={{ padding: '0.8rem 1rem', textAlign: 'right', color: '#16A34A' }}>₹{formatINR(incTotalAct, 0)}</td>}
                    {vis.remainingBalance && vis.estimatedIncome && vis.actualIncome && (
                      <td style={{ padding: '0.8rem 1rem', textAlign: 'right', color: (incTotalAct - incTotalEst) < 0 ? 'var(--danger)' : '#16A34A' }}>
                        {(incTotalAct - incTotalEst) < 0 ? `-₹${formatINR(Math.abs(incTotalAct - incTotalEst), 0)}` : `+₹${formatINR(incTotalAct - incTotalEst, 0)}`}
                      </td>
                    )}
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Live Public Transactions (ONLY when allowed by admin!) */}
        {Array.isArray(data.transactions) && (
          <section style={{ background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)', borderRadius: '16px', overflow: 'hidden', boxShadow: 'var(--shadow-card)' }}>
            <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--glass-border)', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <FileText size={17} style={{ color: 'var(--primary)' }} /> {t.liveTransactions}
                </h3>
                <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', fontSize: '0.76rem', fontWeight: '700' }}>
                  {vis.incomeTransactions && vis.actualIncome && (
                    <span style={{ color: '#16A34A' }}>{t.income}: ₹{formatINR(filteredTxIncome, 0)}</span>
                  )}
                  {vis.expenseTransactions && vis.actualExpenses && (
                    <span style={{ color: '#DC2626' }}>{t.expense}: ₹{formatINR(filteredTxExpense, 0)}</span>
                  )}
                  {vis.remainingBalance && vis.incomeTransactions && vis.expenseTransactions && vis.actualIncome && vis.actualExpenses && (
                    <span style={{ color: '#2563EB' }}>{t.remaining}: ₹{formatINR(filteredTxIncome - filteredTxExpense, 0)}</span>
                  )}
                </div>
              </div>

              {/* Search, Category Filter, Date Range Filter */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.6rem' }}>
                <div style={{ position: 'relative' }}>
                  <Search size={14} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    className="form-input"
                    value={txSearch}
                    onChange={(e) => setTxSearch(e.target.value)}
                    placeholder={t.searchPlaceholder}
                    style={{ padding: '0.45rem 0.65rem 0.45rem 2rem', fontSize: '0.8rem' }}
                  />
                </div>
                <select className="form-select" value={txCategory} onChange={(e) => setTxCategory(e.target.value)} style={{ padding: '0.45rem 0.65rem', fontSize: '0.8rem' }}>
                  <option value="ALL">{t.allCategories}</option>
                  {txCategories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <input type="date" className="form-input" value={txDateFrom} onChange={(e) => setTxDateFrom(e.target.value)} style={{ padding: '0.45rem 0.65rem', fontSize: '0.8rem' }} />
                <input type="date" className="form-input" value={txDateTo} onChange={(e) => setTxDateTo(e.target.value)} style={{ padding: '0.45rem 0.65rem', fontSize: '0.8rem' }} />
              </div>
            </div>

            {filteredTx.length === 0 ? (
              <div style={{ padding: '2.5rem 1rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                {t.noTransactions}
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem', minWidth: '520px' }}>
                  <thead>
                    <tr style={{ background: 'var(--surface-subtle)', borderBottom: '1px solid var(--glass-border)', color: 'var(--text-secondary)' }}>
                      <th style={{ textAlign: 'left', padding: '0.7rem 1rem' }}>{t.date}</th>
                      <th style={{ textAlign: 'left', padding: '0.7rem 1rem' }}>{t.type}</th>
                      <th style={{ textAlign: 'left', padding: '0.7rem 1rem' }}>{t.category}</th>
                      <th style={{ textAlign: 'left', padding: '0.7rem 1rem' }}>{t.description}</th>
                      <th style={{ textAlign: 'right', padding: '0.7rem 1rem' }}>{t.amount}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTx.map((item, i) => {
                      const isInc = item.type === 'Income';
                      return (
                        <tr key={i} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                          <td style={{ padding: '0.68rem 1rem', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                            {new Date(item.date).toLocaleDateString('en-GB')}
                          </td>
                          <td style={{ padding: '0.68rem 1rem', whiteSpace: 'nowrap' }}>
                            <span className={`badge ${isInc ? 'badge-success' : 'badge-danger'}`} style={{ fontSize: '0.68rem' }}>
                              {isInc ? t.income : t.expense}
                            </span>
                          </td>
                          <td style={{ padding: '0.68rem 1rem', fontWeight: '600' }}>{item.category}</td>
                          <td style={{ padding: '0.68rem 1rem', color: 'var(--text-secondary)' }}>{item.description || '-'}</td>
                          <td style={{ padding: '0.68rem 1rem', textAlign: 'right', fontWeight: '800', color: isInc ? '#16A34A' : '#DC2626', whiteSpace: 'nowrap' }}>
                            {isInc ? '+' : '-'}₹{formatINR(item.amount, 2)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* Footer note */}
        <footer style={{ textAlign: 'center', fontSize: '0.76rem', color: 'var(--text-muted)', paddingTop: '0.5rem' }}>
          {t.autoRefreshNote}
        </footer>
      </main>
    </div>
  );
};

export default PublicEstimationDashboard;
