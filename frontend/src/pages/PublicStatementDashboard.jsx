import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams } from 'react-router-dom';
import QRCode from 'react-qr-code';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import {
  Sun, Moon, Globe, ShieldCheck, Search, RefreshCw, Download, Printer,
  Lock, Link2Off, Clock, WifiOff, TrendingUp, TrendingDown, Wallet,
  Eye, X, ZoomIn, ZoomOut, PieChart, BarChart3, ChevronDown, Calendar
} from 'lucide-react';
import { formatINR } from '../utils/amountToWords';
import { resolveAssetUrl } from '../utils/receiptHelpers';
import { downloadBlob } from '../utils/downloadHelper';
import { useTheme } from '../context/ThemeContext';

const PIE_COLORS = ['#3B82F6', '#EF4444', '#10B981', '#F59E0B', '#8B5CF6', '#06B6D4', '#EC4899', '#64748B'];

const COPY = {
  en: {
    readOnly: 'Public View • Read Only',
    totalIncome: 'Total Income',
    totalExpense: 'Total Expense',
    netBalance: 'Net Balance',
    tabAll: 'All Transactions',
    tabIncome: 'Income Register',
    tabExpense: 'Expense Register',
    date: 'Date',
    particulars: 'Particulars',
    income: 'Income',
    expense: 'Expense',
    amount: 'Amount',
    search: 'Search transactions...',
    allCategories: 'All Categories',
    sortNewest: 'Newest First',
    sortOldest: 'Oldest First',
    sortHighest: 'Highest Amount',
    sortLowest: 'Lowest Amount',
    reset: 'Reset',
    loadMore: 'Load More',
    view: 'View',
    filteredTotal: 'Filtered Total',
    noTx: 'തിരഞ്ഞെടുത്ത കാലയളവിൽ ഇടപാടുകളൊന്നും ലഭ്യമല്ല.',
    lastUpdated: 'Last Updated',
    printBtn: 'Print Statement',
    pdfComplete: 'Complete PDF',
    pdfIncome: 'Income PDF',
    pdfExpense: 'Expense PDF',
    pdfFiltered: 'Filtered PDF',
    chartsTitle: 'Charts & Category Breakdown',
    retry: 'Retry',
    disabledMsg: 'ഈ സ്റ്റേറ്റ്മെന്റ് പൊതുജനങ്ങൾക്ക് ലഭ്യമാക്കുന്നത് താൽക്കാലികമായി നിർത്തിവെച്ചിരിക്കുന്നു.',
    invalidMsg: 'ഈ ലിങ്ക് നിലവിൽ ലഭ്യമല്ല.',
    expiredMsg: 'ഈ സ്റ്റേറ്റ്മെന്റിന്റെ കാലാവധി അവസാനിച്ചിരിക്കുന്നു.',
    networkMsg: 'വിവരങ്ങൾ ലഭ്യമാക്കാൻ സാധിച്ചില്ല. ദയവായി വീണ്ടും ശ്രമിക്കുക.'
  },
  ml: {
    readOnly: 'പൊതു കാഴ്ച • വായന മാത്രം',
    totalIncome: 'ആകെ വരവ്',
    totalExpense: 'ആകെ ചെലവ്',
    netBalance: 'ബാക്കി തുക',
    tabAll: 'എല്ലാ ഇടപാടുകളും',
    tabIncome: 'വരവ് രജിസ്റ്റർ',
    tabExpense: 'ചെലവ് രജിസ്റ്റർ',
    date: 'തീയതി',
    particulars: 'വിവരങ്ങൾ',
    income: 'വരവ്',
    expense: 'ചെലവ്',
    amount: 'തുക',
    search: 'ഇടപാടുകൾ തിരയുക...',
    allCategories: 'എല്ലാ വിഭാഗങ്ങളും',
    sortNewest: 'പുതിയവ ആദ്യം',
    sortOldest: 'പഴയവ ആദ്യം',
    sortHighest: 'കൂടിയ തുക',
    sortLowest: 'കുറഞ്ഞ തുക',
    reset: 'പുനഃസജ്ജീകരിക്കുക',
    loadMore: 'കൂടുതൽ കാണുക',
    view: 'കാണുക',
    filteredTotal: 'ഫിൽട്ടർ ചെയ്ത ആകെ',
    noTx: 'തിരഞ്ഞെടുത്ത കാലയളവിൽ ഇടപാടുകളൊന്നും ലഭ്യമല്ല.',
    lastUpdated: 'അവസാനം പുതുക്കിയത്',
    printBtn: 'പ്രിന്റ്',
    pdfComplete: 'പൂർണ്ണ PDF',
    pdfIncome: 'വരവ് PDF',
    pdfExpense: 'ചെലവ് PDF',
    pdfFiltered: 'ഫിൽട്ടർ PDF',
    chartsTitle: 'ചാർട്ടുകളും വിഭാഗം തിരിച്ചുള്ള കണക്കും',
    retry: 'വീണ്ടും ശ്രമിക്കുക',
    disabledMsg: 'ഈ സ്റ്റേറ്റ്മെന്റ് പൊതുജനങ്ങൾക്ക് ലഭ്യമാക്കുന്നത് താൽക്കാലികമായി നിർത്തിവെച്ചിരിക്കുന്നു.',
    invalidMsg: 'ഈ ലിങ്ക് നിലവിൽ ലഭ്യമല്ല.',
    expiredMsg: 'ഈ സ്റ്റേറ്റ്മെന്റിന്റെ കാലാവധി അവസാനിച്ചിരിക്കുന്നു.',
    networkMsg: 'വിവരങ്ങൾ ലഭ്യമാക്കാൻ സാധിച്ചില്ല. ദയവായി വീണ്ടും ശ്രമിക്കുക.'
  }
};

const MiniPieChart = ({ title, items, colorOffset = 0 }) => {
  const total = items.reduce((s, i) => s + (Number(i.value) || 0), 0);
  if (!total) return null;
  const r = 50;
  const C = 2 * Math.PI * r;
  const segs = items.reduce((acc, item, idx) => {
    const pct = item.value / total;
    const prev = acc.length ? acc[acc.length - 1].end : 0;
    acc.push({
      ...item,
      pct,
      color: PIE_COLORS[(idx + colorOffset) % PIE_COLORS.length],
      dash: `${pct * C} ${C}`,
      offset: -prev,
      end: prev + pct * C
    });
    return acc;
  }, []);

  return (
    <div style={{ background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)', borderRadius: '14px', padding: '1rem' }}>
      <div style={{ fontSize: '0.86rem', fontWeight: '800', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
        <PieChart size={15} style={{ color: 'var(--primary)' }} /> {title}
      </div>
      <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' }}>
        <svg width="132" height="132" viewBox="0 0 132 132">
          <circle cx="66" cy="66" r={r} fill="none" stroke="var(--glass-border)" strokeWidth="20" />
          {segs.map((s, i) => (
            <circle key={i} cx="66" cy="66" r={r} fill="none" stroke={s.color} strokeWidth="20" strokeDasharray={s.dash} strokeDashoffset={s.offset} transform="rotate(-90 66 66)" />
          ))}
          <text x="66" y="70" textAnchor="middle" fill="var(--text-primary)" fontSize="11" fontWeight="800">₹{formatINR(total, 0)}</text>
        </svg>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', flex: '1 1 130px' }}>
          {segs.slice(0, 6).map((s, i) => (
            <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', gap: '0.4rem' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                <span style={{ width: '9px', height: '9px', borderRadius: '2px', background: s.color, flexShrink: 0 }} />
                {s.name}
              </span>
              <strong>{(s.pct * 100).toFixed(0)}%</strong>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const PublicStatementDashboard = () => {
  const { token } = useParams();
  const { theme, toggleTheme } = useTheme();
  const [lang, setLang] = useState('en');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorState, setErrorState] = useState(null);

  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'income' | 'expense'
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState('date_desc');
  const [visibleCount, setVisibleCount] = useState(25);
  const [pdfBusy, setPdfBusy] = useState('');
  const [previewTx, setPreviewTx] = useState(null);
  const [previewZoom, setPreviewZoom] = useState(1);

  const pdfStageRef = useRef(null);
  const [pdfTarget, setPdfTarget] = useState(null); // { title, rows, showIncome, showExpense }

  const t = COPY[lang] || COPY.en;
  const fontFamily = "'Noto Serif Malayalam', 'Inter', system-ui, sans-serif";

  // Set noindex meta tag
  useEffect(() => {
    let meta = document.querySelector('meta[name="robots"]');
    const created = !meta;
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'robots');
      document.head.appendChild(meta);
    }
    const prev = meta.getAttribute('content');
    meta.setAttribute('content', 'noindex, nofollow, noarchive');
    return () => {
      if (created && meta.parentNode) meta.parentNode.removeChild(meta);
      else if (prev !== null) meta.setAttribute('content', prev);
    };
  }, []);

  const fetchStatement = useCallback(async (isRetry = false) => {
    if (!token) return;
    if (isRetry) setLoading(true);
    else setRefreshing(true);
    try {
      const apiBase = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
      const res = await fetch(`${apiBase}/public/statement/${encodeURIComponent(token)}`, {
        method: 'GET',
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' }
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setData(null);
        setErrorState({
          code: json.errorCode || (res.status === 410 ? 'EXPIRED_STATEMENT' : res.status === 403 ? 'PUBLIC_ACCESS_DISABLED' : 'INVALID_LINK'),
          message: json.message || COPY.en.invalidMsg
        });
        return;
      }
      setData(json);
      setErrorState(null);
      if (json.allowIncome && !json.allowExpense) setActiveTab('income');
      else if (!json.allowIncome && json.allowExpense) setActiveTab('expense');
    } catch {
      setData((prev) => {
        if (!prev) setErrorState({ code: 'NETWORK_ERROR', message: COPY.en.networkMsg });
        return prev;
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    const initial = setTimeout(() => fetchStatement(false), 0);
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') fetchStatement(false);
    }, 25000);
    const onFocus = () => fetchStatement(false);
    window.addEventListener('focus', onFocus);
    return () => {
      clearTimeout(initial);
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [token, fetchStatement]);

  const allRows = useMemo(() => (Array.isArray(data?.transactions) ? data.transactions : []), [data]);
  const categories = useMemo(() => [...new Set(allRows.map((r) => r.category).filter(Boolean))].sort(), [allRows]);

  // Filter & sort across ALL allowed rows (pagination NEVER affects totals!)
  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = allRows.filter((r) => {
      if (activeTab === 'income' && r.type !== 'Income') return false;
      if (activeTab === 'expense' && r.type !== 'Expense') return false;
      if (categoryFilter !== 'ALL' && r.category !== categoryFilter) return false;
      if (dateFrom && r.date && new Date(r.date) < new Date(dateFrom)) return false;
      if (dateTo && r.date) {
        const end = new Date(dateTo);
        end.setHours(23, 59, 59, 999);
        if (new Date(r.date) > end) return false;
      }
      if (q) {
        const hit =
          r.description?.toLowerCase().includes(q) ||
          r.category?.toLowerCase().includes(q) ||
          r.partyName?.toLowerCase().includes(q) ||
          r.receiptNumber?.toLowerCase().includes(q) ||
          r.voucherNumber?.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'date_asc') return new Date(a.date || 0) - new Date(b.date || 0);
      if (sortBy === 'amount_desc') return (Number(b.amount) || 0) - (Number(a.amount) || 0);
      if (sortBy === 'amount_asc') return (Number(a.amount) || 0) - (Number(b.amount) || 0);
      return new Date(b.date || 0) - new Date(a.date || 0);
    });
  }, [allRows, activeTab, categoryFilter, dateFrom, dateTo, search, sortBy]);

  const filteredIncome = filteredRows.filter((r) => r.type === 'Income').reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const filteredExpense = filteredRows.filter((r) => r.type === 'Expense').reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const visibleRows = filteredRows.slice(0, visibleCount);

  const exportStatementPdf = async (kind) => {
    if (!data) return;
    let rows = allRows;
    let pdfTitle = data.statement?.title || 'Public Statement';
    let showInc = data.allowIncome;
    let showExp = data.allowExpense;

    if (kind === 'income') {
      rows = allRows.filter((r) => r.type === 'Income');
      pdfTitle = `${pdfTitle} — Income Statement`;
      showExp = false;
    } else if (kind === 'expense') {
      rows = allRows.filter((r) => r.type === 'Expense');
      pdfTitle = `${pdfTitle} — Expense Statement`;
      showInc = false;
    } else if (kind === 'filtered') {
      rows = filteredRows;
      pdfTitle = `${pdfTitle} — Filtered Statement`;
    }

    setPdfBusy(kind);
    setPdfTarget({ title: pdfTitle, rows, showIncome: showInc, showExpense: showExp });

    setTimeout(async () => {
      try {
        if (document.fonts && document.fonts.ready) await document.fonts.ready;
        const el = pdfStageRef.current;
        if (!el) return;
        const canvas = await html2canvas(el, { scale: 2, useCORS: true, backgroundColor: '#FFFFFF', logging: false });
        const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
        const pageW = 210;
        const pageH = 297;
        const margin = 8;
        const imgW = pageW - margin * 2;
        const imgH = (canvas.height * imgW) / canvas.width;
        const usableH = pageH - margin * 2 - 8;
        const totalPages = Math.max(1, Math.ceil(imgH / usableH));
        const imgData = canvas.toDataURL('image/jpeg', 0.94);

        for (let p = 0; p < totalPages; p++) {
          if (p > 0) pdf.addPage();
          pdf.addImage(imgData, 'JPEG', margin, margin - p * usableH, imgW, imgH, undefined, 'FAST');
          // White mask at bottom for crisp page number footer
          pdf.setFillColor(255, 255, 255);
          pdf.rect(0, pageH - 10, pageW, 10, 'F');
          pdf.setFontSize(8);
          pdf.setTextColor(100, 116, 139);
          pdf.text(`Page ${p + 1} of ${totalPages}  •  Powered by Zingronix IT Solutions`, pageW / 2, pageH - 4.5, { align: 'center' });
        }

        const safe = String(pdfTitle).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
        downloadBlob(pdf.output('blob'), `${safe}.pdf`);
      } catch (err) {
        console.error('PDF export failed:', err);
      } finally {
        setPdfBusy('');
        setPdfTarget(null);
      }
    }, 350);
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--bg-main)', padding: '2rem 1rem', fontFamily }}>
        <div style={{ maxWidth: '1080px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ height: '100px', borderRadius: '16px', background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)' }} />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
            {[1, 2, 3].map((i) => <div key={i} style={{ height: '96px', borderRadius: '14px', background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)' }} />)}
          </div>
          <div style={{ height: '260px', borderRadius: '16px', background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)' }} />
        </div>
      </div>
    );
  }

  if (errorState || !data) {
    const code = errorState?.code;
    const Icon = code === 'PUBLIC_ACCESS_DISABLED' ? Lock : code === 'EXPIRED_STATEMENT' ? Clock : code === 'NETWORK_ERROR' ? WifiOff : Link2Off;
    const msg = code === 'PUBLIC_ACCESS_DISABLED' ? t.disabledMsg : code === 'EXPIRED_STATEMENT' ? t.expiredMsg : code === 'NETWORK_ERROR' ? t.networkMsg : t.invalidMsg;
    return (
      <div style={{ minHeight: '100vh', background: 'var(--bg-main)', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.25rem', fontFamily }}>
        <div style={{ maxWidth: '500px', width: '100%', background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)', borderRadius: '20px', padding: '2.25rem 1.5rem', textAlign: 'center', boxShadow: 'var(--shadow-card)' }}>
          <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: code === 'PUBLIC_ACCESS_DISABLED' ? 'var(--warning-light)' : 'var(--danger-light)', color: code === 'PUBLIC_ACCESS_DISABLED' ? 'var(--warning)' : 'var(--danger)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem' }}>
            <Icon size={30} />
          </div>
          <h2 style={{ margin: '0 0 0.6rem', fontSize: '1.15rem', fontWeight: '800' }}>{errorState?.message || msg}</h2>
          <button type="button" className="btn-gradient" onClick={() => fetchStatement(true)} style={{ marginTop: '1rem', padding: '0.6rem 1.5rem' }}>
            <RefreshCw size={15} /> {t.retry}
          </button>
          <div style={{ marginTop: '1.5rem', fontSize: '0.72rem', color: 'var(--text-muted)' }}>Powered by Zingronix IT Solutions</div>
        </div>
      </div>
    );
  }

  const vis = data.visibility || {};
  const st = data.statement || {};
  const org = data.organisation || {};
  const summary = data.summary || {};
  const allowBoth = data.allowIncome && data.allowExpense;
  const logoUrl = resolveAssetUrl(org.logo);
  const periodLabel = st.allTime
    ? 'All Time'
    : `${st.startDate ? new Date(st.startDate).toLocaleDateString('en-GB') : '...'} – ${st.endDate ? new Date(st.endDate).toLocaleDateString('en-GB') : '...'}`;
  const currentUrl = window.location.href;

  const canPreviewRow = (r) =>
    (r.type === 'Income' && vis.receiptPreview) || (r.type === 'Expense' && vis.expenseBillPreview);

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-main)', color: 'var(--text-primary)', fontFamily, paddingBottom: '2.5rem' }}>
      {/* Top Bar (NO Admin Sidebar / Nav) */}
      <header className="no-print" style={{ background: 'var(--bg-card-solid)', borderBottom: '1px solid var(--glass-border)', position: 'sticky', top: 0, zIndex: 40 }}>
        <div style={{ maxWidth: '1120px', margin: '0 auto', padding: '0.75rem 1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <ShieldCheck size={20} style={{ color: 'var(--success)', flexShrink: 0 }} />
            <span className="badge badge-primary" style={{ fontSize: '0.7rem' }}>{t.readOnly}</span>
          </div>
          <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
            <button type="button" className="btn-secondary-glass" onClick={() => setLang((p) => (p === 'en' ? 'ml' : 'en'))} style={{ padding: '0.35rem 0.7rem', fontSize: '0.76rem' }}>
              <Globe size={14} /> {lang === 'en' ? 'മലയാളം' : 'English'}
            </button>
            <button type="button" className="btn-icon" style={{ width: '34px', height: '34px' }} onClick={toggleTheme} aria-label="Toggle theme">
              {theme === 'dark' ? <Sun size={15} style={{ color: '#F59E0B' }} /> : <Moon size={15} style={{ color: '#8B5CF6' }} />}
            </button>
            <button type="button" className="btn-icon" style={{ width: '34px', height: '34px' }} onClick={() => fetchStatement(false)} aria-label="Refresh">
              <RefreshCw size={14} style={{ animation: refreshing ? 'spin 1s linear infinite' : 'none' }} />
            </button>
          </div>
        </div>
      </header>

      <main style={{ maxWidth: '1120px', margin: '0 auto', padding: '1.25rem 1rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        {/* Header Card */}
        <section style={{ background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)', borderRadius: '18px', padding: '1.35rem', display: 'flex', gap: '1.1rem', alignItems: 'center', flexWrap: 'wrap', boxShadow: 'var(--shadow-card)' }}>
          {vis.orgLogo && logoUrl && (
            <img src={logoUrl} alt="Logo" style={{ width: '64px', height: '64px', objectFit: 'contain', borderRadius: '12px', background: '#FFF', padding: '5px', border: '1px solid var(--glass-border)' }} />
          )}
          <div style={{ flex: 1, minWidth: '210px' }}>
            {vis.orgName && org.name && (
              <div style={{ fontSize: '0.78rem', fontWeight: '800', color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{org.name}</div>
            )}
            <h1 style={{ margin: '0.15rem 0 0', fontSize: '1.45rem', fontWeight: '900' }}>{st.title}</h1>
            {st.programmeName && <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', fontWeight: '600', marginTop: '2px' }}>{st.programmeName}</div>}
            {st.description && <p style={{ margin: '0.35rem 0 0', fontSize: '0.84rem', color: 'var(--text-muted)' }}>{st.description}</p>}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.7rem', marginTop: '0.55rem', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}><Calendar size={13} /> {periodLabel}</span>
              {st.financialYear && <span className="badge badge-primary" style={{ fontSize: '0.66rem' }}>{st.financialYear}</span>}
              {vis.lastUpdated && data.lastUpdated?.formatted && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}><Clock size={13} /> {t.lastUpdated}: <strong>{data.lastUpdated.formatted}</strong></span>
              )}
            </div>
          </div>
          {vis.pdfDownload && (
            <div className="no-print" style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {allowBoth && (
                <button type="button" className="btn-gradient" disabled={!!pdfBusy} onClick={() => exportStatementPdf('complete')} style={{ padding: '0.45rem 0.85rem', fontSize: '0.76rem' }}>
                  <Download size={14} /> {t.pdfComplete}
                </button>
              )}
              {data.allowIncome && (
                <button type="button" className="btn-secondary-glass" disabled={!!pdfBusy} onClick={() => exportStatementPdf('income')} style={{ padding: '0.45rem 0.8rem', fontSize: '0.76rem', color: '#16A34A' }}>
                  <Download size={14} /> {t.pdfIncome}
                </button>
              )}
              {data.allowExpense && (
                <button type="button" className="btn-secondary-glass" disabled={!!pdfBusy} onClick={() => exportStatementPdf('expense')} style={{ padding: '0.45rem 0.8rem', fontSize: '0.76rem', color: '#DC2626' }}>
                  <Download size={14} /> {t.pdfExpense}
                </button>
              )}
              <button type="button" className="btn-secondary-glass" disabled={!!pdfBusy} onClick={() => exportStatementPdf('filtered')} style={{ padding: '0.45rem 0.8rem', fontSize: '0.76rem' }}>
                <Download size={14} /> {t.pdfFiltered}
              </button>
              <button type="button" className="btn-secondary-glass" onClick={() => window.print()} style={{ padding: '0.45rem 0.8rem', fontSize: '0.76rem' }}>
                <Printer size={14} /> {t.printBtn}
              </button>
            </div>
          )}
        </section>

        {/* Summary Cards */}
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.95rem' }}>
          {summary.totalIncome !== undefined && (
            <div style={{ background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)', borderLeft: '4px solid #16A34A', borderRadius: '16px', padding: '1rem 1.15rem', boxShadow: 'var(--shadow-card)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-muted)' }}>
                <span>{t.totalIncome} ({summary.incomeCount || 0})</span>
                <TrendingUp size={16} style={{ color: '#16A34A' }} />
              </div>
              <div style={{ fontSize: '1.5rem', fontWeight: '900', color: '#16A34A', marginTop: '0.2rem' }}>₹{formatINR(summary.totalIncome, 2)}</div>
            </div>
          )}
          {summary.totalExpense !== undefined && (
            <div style={{ background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)', borderLeft: '4px solid #DC2626', borderRadius: '16px', padding: '1rem 1.15rem', boxShadow: 'var(--shadow-card)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-muted)' }}>
                <span>{t.totalExpense} ({summary.expenseCount || 0})</span>
                <TrendingDown size={16} style={{ color: '#DC2626' }} />
              </div>
              <div style={{ fontSize: '1.5rem', fontWeight: '900', color: '#DC2626', marginTop: '0.2rem' }}>₹{formatINR(summary.totalExpense, 2)}</div>
            </div>
          )}
          {summary.netBalance !== undefined && (
            <div style={{ background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)', borderLeft: '4px solid #2563EB', borderRadius: '16px', padding: '1rem 1.15rem', boxShadow: 'var(--shadow-card)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-muted)' }}>
                <span>{t.netBalance}</span>
                <Wallet size={16} style={{ color: '#2563EB' }} />
              </div>
              <div style={{ fontSize: '1.5rem', fontWeight: '900', color: '#2563EB', marginTop: '0.2rem' }}>₹{formatINR(summary.netBalance, 2)}</div>
            </div>
          )}
        </section>

        {/* Optional Charts */}
        {vis.charts && data.charts && (data.charts.totals || data.charts.expensePie || data.charts.incomePie) && (
          <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
            {data.charts.totals && (data.charts.totals.income !== undefined || data.charts.totals.expense !== undefined) && (
              <div style={{ background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)', borderRadius: '14px', padding: '1rem' }}>
                <div style={{ fontSize: '0.86rem', fontWeight: '800', marginBottom: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <BarChart3 size={15} style={{ color: 'var(--primary)' }} /> {t.chartsTitle}
                </div>
                {(() => {
                  const inc = data.charts.totals.income || 0;
                  const exp = data.charts.totals.expense || 0;
                  const max = Math.max(inc, exp, 1);
                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      {data.charts.totals.income !== undefined && (
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: '700', marginBottom: '3px' }}>
                            <span style={{ color: '#16A34A' }}>{t.totalIncome}</span><span>₹{formatINR(inc, 0)}</span>
                          </div>
                          <div style={{ height: '12px', borderRadius: '99px', background: 'var(--surface-subtle)', overflow: 'hidden' }}>
                            <div style={{ height: '100%', width: `${(inc / max) * 100}%`, background: '#16A34A' }} />
                          </div>
                        </div>
                      )}
                      {data.charts.totals.expense !== undefined && (
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: '700', marginBottom: '3px' }}>
                            <span style={{ color: '#DC2626' }}>{t.totalExpense}</span><span>₹{formatINR(exp, 0)}</span>
                          </div>
                          <div style={{ height: '12px', borderRadius: '99px', background: 'var(--surface-subtle)', overflow: 'hidden' }}>
                            <div style={{ height: '100%', width: `${(exp / max) * 100}%`, background: '#DC2626' }} />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
            {data.charts.incomePie && <MiniPieChart title={t.tabIncome} items={data.charts.incomePie} colorOffset={2} />}
            {data.charts.expensePie && <MiniPieChart title={t.tabExpense} items={data.charts.expensePie} colorOffset={1} />}
          </section>
        )}

        {/* Transactions Section with 3 Tabs */}
        <section style={{ background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)', borderRadius: '18px', overflow: 'hidden', boxShadow: 'var(--shadow-card)' }}>
          {/* Tab Bar (3 tabs ONLY when both Income & Expense are allowed) */}
          {allowBoth && (
            <div className="no-print" style={{ display: 'flex', gap: '0.35rem', padding: '0.75rem 1rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--surface-subtle)', overflowX: 'auto' }}>
              {[
                { id: 'all', label: t.tabAll, color: 'var(--primary)' },
                { id: 'income', label: `${t.tabIncome} (${summary.incomeCount || 0})`, color: '#16A34A' },
                { id: 'expense', label: `${t.tabExpense} (${summary.expenseCount || 0})`, color: '#DC2626' }
              ].map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => { setActiveTab(tab.id); setVisibleCount(25); }}
                    style={{
                      padding: '0.48rem 0.95rem',
                      borderRadius: '10px',
                      border: `1px solid ${active ? tab.color : 'transparent'}`,
                      background: active ? tab.color : 'transparent',
                      color: active ? '#FFFFFF' : 'var(--text-secondary)',
                      fontWeight: '700',
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Filters Bar */}
          <div className="no-print" style={{ padding: '0.9rem 1rem', borderBottom: '1px solid var(--glass-border)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: '0.55rem', alignItems: 'center' }}>
            <div style={{ position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: '0.6rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input type="text" className="form-input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t.search} style={{ padding: '0.42rem 0.6rem 0.42rem 1.9rem', fontSize: '0.8rem' }} />
            </div>
            {vis.category && categories.length > 0 && (
              <select className="form-select" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} style={{ padding: '0.42rem 0.6rem', fontSize: '0.8rem' }}>
                <option value="ALL">{t.allCategories}</option>
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            )}
            {vis.txDate && (
              <>
                <input type="date" className="form-input" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} style={{ padding: '0.42rem 0.6rem', fontSize: '0.8rem' }} />
                <input type="date" className="form-input" value={dateTo} onChange={(e) => setDateTo(e.target.value)} style={{ padding: '0.42rem 0.6rem', fontSize: '0.8rem' }} />
              </>
            )}
            <select className="form-select" value={sortBy} onChange={(e) => setSortBy(e.target.value)} style={{ padding: '0.42rem 0.6rem', fontSize: '0.8rem' }}>
              <option value="date_desc">{t.sortNewest}</option>
              <option value="date_asc">{t.sortOldest}</option>
              <option value="amount_desc">{t.sortHighest}</option>
              <option value="amount_asc">{t.sortLowest}</option>
            </select>
            <button type="button" className="btn-secondary-glass" onClick={() => { setSearch(''); setCategoryFilter('ALL'); setDateFrom(''); setDateTo(''); setSortBy('date_desc'); }} style={{ padding: '0.42rem 0.7rem', fontSize: '0.78rem' }}>
              {t.reset}
            </button>
          </div>

          {/* Tab Top Summary Banner for Income / Expense tabs */}
          {(activeTab === 'income' || activeTab === 'expense') && (
            <div style={{ padding: '0.7rem 1rem', background: activeTab === 'income' ? 'rgba(22,163,74,0.08)' : 'rgba(220,38,38,0.08)', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: '800', fontSize: '0.9rem', color: activeTab === 'income' ? '#16A34A' : '#DC2626' }}>
              <span>{activeTab === 'income' ? t.totalIncome : t.totalExpense} ({filteredRows.length})</span>
              <span>₹{formatINR(activeTab === 'income' ? filteredIncome : filteredExpense, 2)}</span>
            </div>
          )}

          {/* Transactions Table */}
          {filteredRows.length === 0 ? (
            <div style={{ padding: '2.5rem 1rem', textAlign: 'center', color: 'var(--text-muted)' }}>{t.noTx}</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem', minWidth: '500px' }}>
                <thead>
                  <tr style={{ background: 'var(--surface-subtle)', borderBottom: '1px solid var(--glass-border)', color: 'var(--text-secondary)' }}>
                    {vis.txDate && <th style={{ textAlign: 'left', padding: '0.7rem 1rem' }}>{t.date}</th>}
                    <th style={{ textAlign: 'left', padding: '0.7rem 1rem' }}>{t.particulars}</th>
                    {activeTab === 'all' ? (
                      <>
                        {data.allowIncome && <th style={{ textAlign: 'right', padding: '0.7rem 1rem', color: '#16A34A' }}>{t.income}</th>}
                        {data.allowExpense && <th style={{ textAlign: 'right', padding: '0.7rem 1rem', color: '#DC2626' }}>{t.expense}</th>}
                      </>
                    ) : (
                      <th style={{ textAlign: 'right', padding: '0.7rem 1rem' }}>{t.amount}</th>
                    )}
                    {(vis.receiptPreview || vis.expenseBillPreview) && <th className="no-print" style={{ textAlign: 'center', padding: '0.7rem 0.7rem' }}>{t.view}</th>}
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((r, i) => (
                    <tr key={i} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                      {vis.txDate && (
                        <td style={{ padding: '0.68rem 1rem', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                          {r.date ? new Date(r.date).toLocaleDateString('en-GB') : '-'}
                        </td>
                      )}
                      <td style={{ padding: '0.68rem 1rem' }}>
                        <div style={{ fontWeight: '700', color: 'var(--text-primary)' }}>
                          {r.description || r.category || '-'}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '2px' }}>
                          {vis.category && r.category && <span>{r.category}</span>}
                          {vis.partyName && r.partyName && <span>• {r.partyName}</span>}
                          {vis.paymentMethod && r.paymentMethod && <span>• {r.paymentMethod}</span>}
                          {r.type === 'Income' && vis.receiptNumber && r.receiptNumber && <span>• {r.receiptNumber}</span>}
                          {r.type === 'Expense' && vis.voucherNumber && r.voucherNumber && <span>• {r.voucherNumber}</span>}
                        </div>
                      </td>
                      {activeTab === 'all' ? (
                        <>
                          {data.allowIncome && (
                            <td style={{ padding: '0.68rem 1rem', textAlign: 'right', fontWeight: '800', color: '#16A34A', whiteSpace: 'nowrap' }}>
                              {r.type === 'Income' ? `₹${formatINR(r.amount, 0)}` : '—'}
                            </td>
                          )}
                          {data.allowExpense && (
                            <td style={{ padding: '0.68rem 1rem', textAlign: 'right', fontWeight: '800', color: '#DC2626', whiteSpace: 'nowrap' }}>
                              {r.type === 'Expense' ? `₹${formatINR(r.amount, 0)}` : '—'}
                            </td>
                          )}
                        </>
                      ) : (
                        <td style={{ padding: '0.68rem 1rem', textAlign: 'right', fontWeight: '800', color: r.type === 'Income' ? '#16A34A' : '#DC2626', whiteSpace: 'nowrap' }}>
                          ₹{formatINR(r.amount, 0)}
                        </td>
                      )}
                      {(vis.receiptPreview || vis.expenseBillPreview) && (
                        <td className="no-print" style={{ padding: '0.5rem', textAlign: 'center' }}>
                          {canPreviewRow(r) && (
                            <button type="button" className="btn-icon" style={{ width: '30px', height: '30px', color: 'var(--primary)' }} onClick={() => { setPreviewTx(r); setPreviewZoom(1); }} title={t.view}>
                              <Eye size={13} />
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr style={{ background: 'var(--surface-subtle)', fontWeight: '900', borderTop: '2px solid var(--glass-border)' }}>
                    {vis.txDate && <td />}
                    <td style={{ padding: '0.8rem 1rem' }}>
                      {activeTab === 'income' ? t.totalIncome : activeTab === 'expense' ? t.totalExpense : t.filteredTotal} ({filteredRows.length})
                    </td>
                    {activeTab === 'all' ? (
                      <>
                        {data.allowIncome && <td style={{ padding: '0.8rem 1rem', textAlign: 'right', color: '#16A34A' }}>₹{formatINR(filteredIncome, 0)}</td>}
                        {data.allowExpense && <td style={{ padding: '0.8rem 1rem', textAlign: 'right', color: '#DC2626' }}>₹{formatINR(filteredExpense, 0)}</td>}
                      </>
                    ) : (
                      <td style={{ padding: '0.8rem 1rem', textAlign: 'right', color: activeTab === 'income' ? '#16A34A' : '#DC2626' }}>
                        ₹{formatINR(activeTab === 'income' ? filteredIncome : filteredExpense, 0)}
                      </td>
                    )}
                    {(vis.receiptPreview || vis.expenseBillPreview) && <td className="no-print" />}
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          {/* Load More Pagination */}
          {filteredRows.length > visibleCount && (
            <div className="no-print" style={{ padding: '0.9rem', textAlign: 'center', borderTop: '1px solid var(--glass-border)' }}>
              <button type="button" className="btn-secondary-glass" onClick={() => setVisibleCount((c) => c + 25)} style={{ padding: '0.48rem 1.25rem', fontSize: '0.8rem' }}>
                <ChevronDown size={15} /> {t.loadMore} ({filteredRows.length - visibleCount} remaining)
              </button>
            </div>
          )}
        </section>

        {/* Footer */}
        <footer style={{ textAlign: 'center', fontSize: '0.78rem', color: 'var(--text-muted)', paddingTop: '0.5rem', fontWeight: '600' }}>
          Powered by Zingronix IT Solutions
        </footer>
      </main>

      {/* Sanitized Public Receipt / Voucher Preview Modal (NO private data, NO signatures, NO seal!) */}
      {previewTx && (
        <div className="no-print" style={{ position: 'fixed', inset: 0, zIndex: 100000, background: 'var(--modal-backdrop)', backdropFilter: 'blur(10px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div style={{ maxWidth: '520px', width: '100%', background: 'var(--modal-surface)', border: '1px solid var(--glass-border)', borderRadius: '16px', overflow: 'hidden' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.8rem 1rem', borderBottom: '1px solid var(--glass-border)' }}>
              <strong>{previewTx.type === 'Income' ? 'Receipt Summary' : 'Voucher Summary'}</strong>
              <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                <button type="button" className="btn-icon" style={{ width: '30px', height: '30px' }} onClick={() => setPreviewZoom((z) => Math.max(0.75, z - 0.15))}><ZoomOut size={14} /></button>
                <button type="button" className="btn-icon" style={{ width: '30px', height: '30px' }} onClick={() => setPreviewZoom((z) => Math.min(1.6, z + 0.15))}><ZoomIn size={14} /></button>
                <button type="button" className="btn-icon" style={{ width: '30px', height: '30px', color: 'var(--danger)' }} onClick={() => setPreviewTx(null)}><X size={15} /></button>
              </div>
            </div>
            <div style={{ padding: '1.25rem', overflow: 'auto', maxHeight: '72vh' }}>
              <div style={{ transform: `scale(${previewZoom})`, transformOrigin: 'top center', background: '#FDF9EE', color: '#0F2547', border: '2px solid #0F2547', padding: '1.1rem', borderRadius: '4px', fontFamily: 'Georgia, serif' }}>
                <div style={{ textAlign: 'center', borderBottom: '1.5px solid #7B1E28', paddingBottom: '0.5rem', marginBottom: '0.75rem' }}>
                  {vis.orgName && org.name && <div style={{ fontWeight: '800', fontSize: '1.05rem', textTransform: 'uppercase' }}>{org.name}</div>}
                  <div style={{ color: '#7B1E28', fontWeight: '700', fontSize: '0.85rem', letterSpacing: '0.08em' }}>
                    {previewTx.type === 'Income' ? 'PUBLIC RECEIPT SUMMARY' : 'PUBLIC VOUCHER SUMMARY'}
                  </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.85rem' }}>
                  {(previewTx.receiptNumber || previewTx.voucherNumber) && <div><strong>No.:</strong> <span style={{ color: '#B91C1C', fontWeight: '700' }}>{previewTx.receiptNumber || previewTx.voucherNumber}</span></div>}
                  {vis.txDate && previewTx.date && <div><strong>Date:</strong> {new Date(previewTx.date).toLocaleDateString('en-GB')}</div>}
                  {vis.partyName && previewTx.partyName && <div><strong>Party:</strong> {previewTx.partyName}</div>}
                  {vis.category && previewTx.category && <div><strong>Category:</strong> {previewTx.category}</div>}
                  {vis.txDescription && previewTx.description && <div><strong>Description:</strong> {previewTx.description}</div>}
                  {vis.paymentMethod && previewTx.paymentMethod && <div><strong>Mode:</strong> {previewTx.paymentMethod}</div>}
                  <div style={{ marginTop: '0.6rem', padding: '0.5rem 0.8rem', border: '1.5px solid #0F2547', fontWeight: '900', fontSize: '1.1rem', textAlign: 'right' }}>
                    ₹ {formatINR(previewTx.amount, 2)}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: '#475569', textAlign: 'center', marginTop: '0.5rem', fontStyle: 'italic' }}>
                    Read-only public summary. Private signatures, seals, and contact details are redacted.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Offscreen PDF Stage for Malayalam-safe crisp PDF Export with Verification QR */}
      {pdfTarget && (
        <div style={{ position: 'fixed', left: '-10000px', top: 0, width: '794px', background: '#FFFFFF', color: '#0F172A', padding: '24px', fontFamily }}>
          <div ref={pdfStageRef} style={{ background: '#FFFFFF', color: '#0F172A' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #1E3A8A', paddingBottom: '12px', marginBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                {vis.orgLogo && logoUrl && <img src={logoUrl} alt="Logo" style={{ width: '52px', height: '52px', objectFit: 'contain' }} />}
                <div>
                  {vis.orgName && org.name && <div style={{ fontSize: '16px', fontWeight: '800' }}>{org.name}</div>}
                  <div style={{ fontSize: '13px', fontWeight: '700', color: '#1D4ED8' }}>{pdfTarget.title}</div>
                  <div style={{ fontSize: '10px', color: '#64748B' }}>Period: {periodLabel} • Generated: {new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST</div>
                </div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <QRCode value={currentUrl} size={64} bgColor="#FFFFFF" fgColor="#0F172A" />
                <div style={{ fontSize: '8px', color: '#64748B' }}>Verify Online</div>
              </div>
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
              <thead>
                <tr style={{ background: '#F1F5F9', borderBottom: '1.5px solid #94A3B8' }}>
                  <th style={{ padding: '6px', textAlign: 'left' }}>Date</th>
                  <th style={{ padding: '6px', textAlign: 'left' }}>Particulars</th>
                  {pdfTarget.showIncome && <th style={{ padding: '6px', textAlign: 'right', color: '#16A34A' }}>Income (₹)</th>}
                  {pdfTarget.showExpense && <th style={{ padding: '6px', textAlign: 'right', color: '#DC2626' }}>Expense (₹)</th>}
                </tr>
              </thead>
              <tbody>
                {pdfTarget.rows.map((r, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid #E2E8F0' }}>
                    <td style={{ padding: '5px 6px', whiteSpace: 'nowrap' }}>{r.date ? new Date(r.date).toLocaleDateString('en-GB') : '-'}</td>
                    <td style={{ padding: '5px 6px' }}>{r.description || r.category || '-'}</td>
                    {pdfTarget.showIncome && <td style={{ padding: '5px 6px', textAlign: 'right', color: '#16A34A', fontWeight: '700' }}>{r.type === 'Income' ? formatINR(r.amount, 2) : '—'}</td>}
                    {pdfTarget.showExpense && <td style={{ padding: '5px 6px', textAlign: 'right', color: '#DC2626', fontWeight: '700' }}>{r.type === 'Expense' ? formatINR(r.amount, 2) : '—'}</td>}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ background: '#F8FAFC', fontWeight: '800', borderTop: '2px solid #0F172A' }}>
                  <td colSpan={2} style={{ padding: '7px 6px' }}>Total ({pdfTarget.rows.length} Transactions)</td>
                  {pdfTarget.showIncome && <td style={{ padding: '7px 6px', textAlign: 'right', color: '#16A34A' }}>₹{formatINR(pdfTarget.rows.filter((r) => r.type === 'Income').reduce((s, r) => s + r.amount, 0), 2)}</td>}
                  {pdfTarget.showExpense && <td style={{ padding: '7px 6px', textAlign: 'right', color: '#DC2626' }}>₹{formatINR(pdfTarget.rows.filter((r) => r.type === 'Expense').reduce((s, r) => s + r.amount, 0), 2)}</td>}
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default PublicStatementDashboard;
