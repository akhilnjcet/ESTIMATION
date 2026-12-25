import { useState, useRef } from 'react';
import QRCode from 'react-qr-code';
import {
  X, Globe, Lock, QrCode, Copy, Check, Share2, Download, Printer,
  ExternalLink, RefreshCw, Shield, CheckCircle2, AlertCircle, Loader2, Save
} from 'lucide-react';
import api from '../utils/api';
import { downloadBlob } from '../utils/downloadHelper';
import { useProgram } from '../context/ProgramContext';

const DEFAULT_VISIBILITY = {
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
  lastUpdated: true
};

const VISIBILITY_OPTIONS = [
  { key: 'orgLogo', label: 'Organisation Logo' },
  { key: 'orgName', label: 'Organisation Name' },
  { key: 'txDate', label: 'Transaction Date' },
  { key: 'receiptNumber', label: 'Receipt Number' },
  { key: 'voucherNumber', label: 'Voucher Number' },
  { key: 'partyName', label: 'Party Name (Off by default)' },
  { key: 'txDescription', label: 'Transaction Description' },
  { key: 'category', label: 'Category' },
  { key: 'paymentMethod', label: 'Payment Method' },
  { key: 'incomeDetails', label: 'Income Details' },
  { key: 'expenseDetails', label: 'Expense Details' },
  { key: 'netBalance', label: 'Net Balance' },
  { key: 'receiptPreview', label: 'Receipt Preview (Off by default)' },
  { key: 'expenseBillPreview', label: 'Expense Bill Preview (Off by default)' },
  { key: 'pdfDownload', label: 'PDF Download (Off by default)' },
  { key: 'charts', label: 'Charts & Graphs' },
  { key: 'lastUpdated', label: 'Last Updated Time' }
];

const ShareStatementModal = ({
  isOpen,
  onClose,
  existingStatement = null,
  selectedTransactionIds = [],
  initialFilter = {},
  accounts = [],
  staffList = [],
  categories = [],
  onSaved = null
}) => {
  const { selectedProgram } = useProgram();
  const qrWrapRef = useRef(null);

  const [step, setStep] = useState('config'); // 'config' | 'share'
  const [statementDoc, setStatementDoc] = useState(null);
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState(null);
  const [syncKey, setSyncKey] = useState('');

  const [form, setForm] = useState({
    title: '',
    description: '',
    programmeName: '',
    financialYear: String(new Date().getFullYear()),
    statementType: 'both',
    selectionMode: 'all',
    mode: 'live',
    allTime: true,
    startDate: '',
    endDate: '',
    partyFilter: 'ALL',
    categories: [],
    accountIds: [],
    enabled: true,
    isPermanent: true,
    expiresAt: '',
    visibility: { ...DEFAULT_VISIBILITY }
  });

  // Sync when modal opens with a new target (avoids setState-in-effect warnings)
  const currentKey = isOpen ? (existingStatement?._id || `new-${selectedTransactionIds.join(',')}`) : '';
  if (isOpen && currentKey !== syncKey) {
    setSyncKey(currentKey);
    setCopied(false);
    setToast(null);
    if (existingStatement) {
      setStatementDoc(existingStatement);
      setStep(existingStatement.shareToken ? 'share' : 'config');
      setForm({
        title: existingStatement.title || '',
        description: existingStatement.description || '',
        programmeName: existingStatement.programmeName || selectedProgram?.name || '',
        financialYear: existingStatement.financialYear || String(new Date().getFullYear()),
        statementType: existingStatement.statementType || 'both',
        selectionMode: existingStatement.selectionMode || 'all',
        mode: existingStatement.mode || 'live',
        allTime: existingStatement.filters?.allTime !== false,
        startDate: existingStatement.filters?.startDate ? new Date(existingStatement.filters.startDate).toISOString().split('T')[0] : '',
        endDate: existingStatement.filters?.endDate ? new Date(existingStatement.filters.endDate).toISOString().split('T')[0] : '',
        partyFilter: existingStatement.filters?.partyFilter || 'ALL',
        categories: existingStatement.filters?.categories || [],
        accountIds: existingStatement.filters?.accountIds || [],
        enabled: existingStatement.enabled !== false,
        isPermanent: existingStatement.isPermanent !== false,
        expiresAt: existingStatement.expiresAt ? new Date(existingStatement.expiresAt).toISOString().split('T')[0] : '',
        visibility: { ...DEFAULT_VISIBILITY, ...(existingStatement.visibility || {}) }
      });
    } else {
      const hasSelected = selectedTransactionIds.length > 0;
      const hasFiltered = !!(initialFilter.dateFrom || initialFilter.dateTo || (initialFilter.category && initialFilter.category !== 'ALL') || (initialFilter.account && initialFilter.account !== 'ALL') || (initialFilter.party && initialFilter.party !== 'ALL'));
      const defaultSel = hasSelected ? 'selected' : (hasFiltered ? 'filtered' : 'all');
      setStatementDoc(null);
      setStep('config');
      setForm({
        title: '',
        description: '',
        programmeName: selectedProgram?.name || '',
        financialYear: String(new Date().getFullYear()),
        statementType: initialFilter.type === 'Income' ? 'income' : (initialFilter.type === 'Expense' ? 'expense' : 'both'),
        selectionMode: defaultSel,
        mode: defaultSel === 'selected' ? 'fixed' : 'live',
        allTime: !(initialFilter.dateFrom || initialFilter.dateTo),
        startDate: initialFilter.dateFrom || '',
        endDate: initialFilter.dateTo || '',
        partyFilter: initialFilter.party || 'ALL',
        categories: initialFilter.category && initialFilter.category !== 'ALL' ? [initialFilter.category] : [],
        accountIds: initialFilter.account && initialFilter.account !== 'ALL' ? [initialFilter.account] : [],
        enabled: true,
        isPermanent: true,
        expiresAt: '',
        visibility: { ...DEFAULT_VISIBILITY }
      });
    }
  }
  if (!isOpen && syncKey !== '') {
    setSyncKey('');
  }

  if (!isOpen) return null;

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3200);
  };

  const publicUrl = statementDoc?.shareToken
    ? `${window.location.origin}/public/statement/${statementDoc.shareToken}`
    : '';

  const toggleListValue = (field, val) => {
    setForm((prev) => {
      const exists = prev[field].includes(val);
      return { ...prev, [field]: exists ? prev[field].filter((x) => x !== val) : [...prev[field], val] };
    });
  };

  const handleSaveAndGenerate = async (e) => {
    if (e) e.preventDefault();
    if (!form.title.trim()) {
      showToast('Please enter a Statement Title.', 'error');
      return;
    }
    if (form.selectionMode === 'selected' && selectedTransactionIds.length === 0 && !statementDoc?.selectedTransactionIds?.length) {
      showToast('No transactions selected. Choose All or Filtered transactions.', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        programmeName: form.programmeName.trim(),
        financialYear: form.financialYear.trim(),
        statementType: form.statementType,
        mode: form.mode,
        selectionMode: form.selectionMode,
        selectedTransactionIds: form.selectionMode === 'selected'
          ? (selectedTransactionIds.length > 0 ? selectedTransactionIds : (statementDoc?.selectedTransactionIds || []))
          : [],
        filters: {
          allTime: form.allTime,
          startDate: form.allTime ? null : (form.startDate || null),
          endDate: form.allTime ? null : (form.endDate || null),
          partyFilter: form.partyFilter || 'ALL',
          categories: form.categories,
          accountIds: form.accountIds
        },
        enabled: form.enabled,
        isPermanent: form.isPermanent,
        expiresAt: form.isPermanent ? null : (form.expiresAt || null),
        visibility: form.visibility,
        recaptureSnapshot: form.mode === 'fixed'
      };

      let saved;
      if (statementDoc?._id) {
        const { data } = await api.put(`/statements/${statementDoc._id}`, payload);
        saved = data.statement;
      } else {
        const { data } = await api.post('/statements', payload);
        saved = data.statement;
      }

      setStatementDoc(saved);
      setStep('share');
      if (typeof onSaved === 'function') onSaved(saved);
      showToast('Public Statement & QR Code ready!');
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to save statement', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEnabled = async () => {
    if (!statementDoc?._id) return;
    const next = !statementDoc.enabled;
    setSaving(true);
    try {
      const { data } = await api.put(`/statements/${statementDoc._id}`, { enabled: next });
      setStatementDoc(data.statement);
      setForm((prev) => ({ ...prev, enabled: next }));
      if (typeof onSaved === 'function') onSaved(data.statement);
      showToast(next ? 'Public Statement ENABLED.' : 'Public Statement DISABLED.');
    } catch (err) {
      showToast(err.response?.data?.message || 'Update failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerate = async () => {
    if (!statementDoc?._id) return;
    if (!window.confirm('Regenerate Link & QR Code?\n\nOld printed QR Code and shared link will become PERMANENTLY INVALID immediately. Continue?')) return;
    setRegenerating(true);
    try {
      const { data } = await api.post(`/statements/${statementDoc._id}/regenerate-token`);
      setStatementDoc(data.statement);
      if (typeof onSaved === 'function') onSaved(data.statement);
      showToast('New link & QR Code generated! Old link invalidated.');
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to regenerate link', 'error');
    } finally {
      setRegenerating(false);
    }
  };

  const handleCopyLink = async () => {
    if (!publicUrl) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      showToast('Public link copied!');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt('Copy this link:', publicUrl);
    }
  };

  const handleWhatsAppShare = () => {
    if (!publicUrl) return;
    const msg = `*${selectedProgram?.name || ''}*\n*${statementDoc?.title || form.title}*\nPublic Financial Statement (Read Only)\n\n${publicUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  const handleNativeShare = async () => {
    if (!publicUrl) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: statementDoc?.title || form.title,
          text: `${selectedProgram?.name || ''} — Public Financial Statement`,
          url: publicUrl
        });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    handleCopyLink();
  };

  const handleDownloadQrPng = () => {
    const svgEl = qrWrapRef.current?.querySelector('svg');
    if (!svgEl) return;
    const serializer = new XMLSerializer();
    const svgBlob = new Blob([serializer.serializeToString(svgEl)], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 1320;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = '#1E3A8A';
      ctx.lineWidth = 10;
      ctx.strokeRect(36, 36, canvas.width - 72, canvas.height - 72);
      ctx.fillStyle = '#1E3A8A';
      ctx.fillRect(36, 36, canvas.width - 72, 18);
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 36px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(selectedProgram?.name || 'Zingronix One', canvas.width / 2, 128, 860);
      ctx.fillStyle = '#2563EB';
      ctx.font = 'bold 32px Arial, sans-serif';
      ctx.fillText(statementDoc?.title || form.title, canvas.width / 2, 184, 860);
      ctx.fillStyle = '#475569';
      ctx.font = '600 22px Arial, sans-serif';
      ctx.fillText(
        form.statementType === 'income' ? 'INCOME STATEMENT' : form.statementType === 'expense' ? 'EXPENSE STATEMENT' : 'INCOME & EXPENSE STATEMENT',
        canvas.width / 2,
        228,
        860
      );
      const qrSize = 680;
      const qrX = (canvas.width - qrSize) / 2;
      const qrY = 285;
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 3;
      ctx.strokeRect(qrX - 24, qrY - 24, qrSize + 48, qrSize + 48);
      ctx.drawImage(img, qrX, qrY, qrSize, qrSize);
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 28px "Noto Serif Malayalam", Arial, sans-serif';
      ctx.fillText('കണക്കുകൾ കാണാൻ സ്കാൻ ചെയ്യുക', canvas.width / 2, 1060, 860);
      ctx.fillStyle = '#64748B';
      ctx.font = '600 22px Arial, sans-serif';
      ctx.fillText('Scan with any camera • No Login Required', canvas.width / 2, 1110, 860);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '500 17px monospace';
      ctx.fillText(publicUrl.length > 62 ? `${publicUrl.slice(0, 62)}...` : publicUrl, canvas.width / 2, 1180, 900);
      ctx.fillStyle = '#1E3A8A';
      ctx.font = 'bold 19px Arial, sans-serif';
      ctx.fillText('POWERED BY ZINGRONIX IT SOLUTIONS', canvas.width / 2, 1242, 860);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        if (blob) {
          const safe = String(statementDoc?.title || form.title).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32);
          downloadBlob(blob, `Statement_QR_${safe}.png`);
          showToast('High-quality QR PNG downloaded!');
        }
      }, 'image/png', 1.0);
    };
    img.src = url;
  };

  const handlePrintQr = () => {
    const svgEl = qrWrapRef.current?.querySelector('svg');
    if (!svgEl) return;
    const iframe = document.createElement('iframe');
    iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(`<!doctype html><html><head><meta charset="utf-8" /><title>Statement QR</title>
<style>@page{size:A4 portrait;margin:14mm;}*{box-sizing:border-box;}body{margin:0;font-family:Arial,sans-serif;display:flex;justify-content:center;align-items:center;min-height:90vh;color:#0f172a;}
.card{max-width:540px;width:100%;border:4px solid #1e3a8a;padding:36px 28px;text-align:center;border-radius:10px;}
.qr{display:inline-block;padding:18px;border:2px solid #cbd5e1;border-radius:12px;margin:20px 0;}.qr svg{width:280px;height:280px;display:block;}
.url{font-size:11px;color:#64748b;word-break:break-all;font-family:monospace;margin:12px 0;}
.foot{font-size:12px;font-weight:700;color:#1e3a8a;margin-top:16px;letter-spacing:.08em;}</style></head>
<body><div class="card">
<div style="font-size:22px;font-weight:800;">${selectedProgram?.name || ''}</div>
<div style="font-size:20px;font-weight:700;color:#2563eb;margin-top:6px;">${statementDoc?.title || form.title}</div>
<div style="font-size:13px;color:#475569;margin-top:4px;">Public Financial Statement • Read Only</div>
<div class="qr">${svgEl.outerHTML}</div>
<div style="font-size:16px;font-weight:700;">Scan to View Statement • No Login Required</div>
<div class="url">${publicUrl}</div>
<div class="foot">POWERED BY ZINGRONIX IT SOLUTIONS</div>
</div></body></html>`);
    doc.close();
    setTimeout(() => {
      try { iframe.contentWindow.focus(); iframe.contentWindow.print(); } catch { window.print(); }
      setTimeout(() => { if (document.body.contains(iframe)) document.body.removeChild(iframe); }, 1500);
    }, 300);
  };

  return (
    <div className="no-print" style={{ position: 'fixed', inset: 0, zIndex: 100000, background: 'var(--modal-backdrop)', backdropFilter: 'blur(12px)', overflowY: 'auto', padding: '0.75rem' }}>
      {toast && (
        <div style={{ position: 'fixed', top: '1.25rem', right: '1.25rem', zIndex: 100020, background: toast.type === 'error' ? '#DC2626' : '#059669', color: '#FFF', padding: '0.7rem 1.15rem', borderRadius: '10px', fontSize: '0.82rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.45rem', boxShadow: '0 10px 25px rgba(0,0,0,0.3)' }}>
          {toast.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />} {toast.msg}
        </div>
      )}

      <div style={{ maxWidth: '940px', margin: '0 auto', background: 'var(--modal-surface)', border: '1px solid var(--glass-border)', borderRadius: '18px', overflow: 'hidden', color: 'var(--text-primary)', boxShadow: '0 24px 60px rgba(0,0,0,0.35)' }}>
        {/* Header */}
        <div style={{ position: 'sticky', top: 0, zIndex: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', padding: '0.95rem 1.25rem', background: 'var(--modal-header-bg)', borderBottom: '1px solid var(--glass-border)', flexWrap: 'wrap' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <QrCode size={20} style={{ color: 'var(--primary)' }} /> Share Public Statement
            </h3>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
              {selectedProgram?.name} • Share read-only Income/Expense statement via QR &amp; Link
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
            {statementDoc?.shareToken && (
              <>
                <button type="button" className={step === 'config' ? 'btn-gradient' : 'btn-secondary-glass'} onClick={() => setStep('config')} style={{ padding: '0.38rem 0.8rem', fontSize: '0.76rem' }}>Settings</button>
                <button type="button" className={step === 'share' ? 'btn-gradient' : 'btn-secondary-glass'} onClick={() => setStep('share')} style={{ padding: '0.38rem 0.8rem', fontSize: '0.76rem' }}>QR &amp; Link</button>
              </>
            )}
            <button type="button" onClick={onClose} style={{ background: 'var(--danger-light)', border: '1px solid rgba(239,68,68,0.35)', color: 'var(--danger)', borderRadius: '8px', padding: '0.42rem', cursor: 'pointer', display: 'flex' }}>
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Step 1: Configuration & Visibility */}
        {step === 'config' && (
          <form onSubmit={handleSaveAndGenerate} style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
            {/* Statement Info */}
            <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)', borderRadius: '14px', padding: '1rem' }}>
              <h4 style={{ margin: '0 0 0.8rem', fontSize: '0.9rem', fontWeight: '800' }}>Statement Information</h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.8rem' }}>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Statement Title *</label>
                  <input type="text" className="form-input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Christmas Carol 2026 Statement" />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Programme Name (Optional)</label>
                  <input type="text" className="form-input" value={form.programmeName} onChange={(e) => setForm({ ...form, programmeName: e.target.value })} />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Financial Year</label>
                  <input type="text" className="form-input" value={form.financialYear} onChange={(e) => setForm({ ...form, financialYear: e.target.value })} placeholder="e.g. 2026-27" />
                </div>
              </div>
              <div className="form-group" style={{ margin: '0.8rem 0 0' }}>
                <label className="form-label">Statement Description (Optional)</label>
                <textarea className="form-textarea" rows="2" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Short public overview..." />
              </div>
            </div>

            {/* Statement Type & Mode */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
              <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)', borderRadius: '14px', padding: '1rem' }}>
                <h4 style={{ margin: '0 0 0.65rem', fontSize: '0.88rem', fontWeight: '800' }}>Statement Type</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.82rem' }}>
                  {[
                    { id: 'both', label: 'Income & Expense (Combined + 3 Tabs)' },
                    { id: 'income', label: 'Income Only (വരവ് മാത്രം)' },
                    { id: 'expense', label: 'Expense Only (ചെലവ് മാത്രം)' }
                  ].map((opt) => (
                    <label key={opt.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontWeight: form.statementType === opt.id ? '700' : '500' }}>
                      <input type="radio" name="statementType" checked={form.statementType === opt.id} onChange={() => setForm({ ...form, statementType: opt.id })} />
                      {opt.label}
                    </label>
                  ))}
                </div>
              </div>

              <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)', borderRadius: '14px', padding: '1rem' }}>
                <h4 style={{ margin: '0 0 0.65rem', fontSize: '0.88rem', fontWeight: '800' }}>Sharing Mode</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.82rem' }}>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', cursor: 'pointer' }}>
                    <input type="radio" name="mode" checked={form.mode === 'live'} onChange={() => setForm({ ...form, mode: 'live' })} style={{ marginTop: '3px' }} />
                    <span><strong>Live Statement</strong> — Auto-updates as new transactions match filters.</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', cursor: 'pointer' }}>
                    <input type="radio" name="mode" checked={form.mode === 'fixed'} onChange={() => setForm({ ...form, mode: 'fixed' })} style={{ marginTop: '3px' }} />
                    <span><strong>Fixed Statement</strong> — Freezes a snapshot until admin refreshes.</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Transaction Selection */}
            <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)', borderRadius: '14px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
              <h4 style={{ margin: 0, fontSize: '0.88rem', fontWeight: '800' }}>Transaction Selection</h4>
              <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', fontSize: '0.82rem' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                  <input type="radio" name="selMode" checked={form.selectionMode === 'all'} onChange={() => setForm({ ...form, selectionMode: 'all', mode: 'live' })} /> All Transactions
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                  <input type="radio" name="selMode" checked={form.selectionMode === 'selected'} onChange={() => setForm({ ...form, selectionMode: 'selected', mode: 'fixed' })} /> Selected Only ({selectedTransactionIds.length || statementDoc?.selectedTransactionIds?.length || 0})
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                  <input type="radio" name="selMode" checked={form.selectionMode === 'filtered'} onChange={() => setForm({ ...form, selectionMode: 'filtered' })} /> Filtered Transactions
                </label>
              </div>

              {form.selectionMode !== 'selected' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.7rem', paddingTop: '0.4rem' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', fontWeight: '700', cursor: 'pointer' }}>
                    <input type="checkbox" checked={form.allTime} onChange={(e) => setForm({ ...form, allTime: e.target.checked })} /> All Time (No date limit)
                  </label>
                  {!form.allTime && (
                    <>
                      <input type="date" className="form-input" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} style={{ padding: '0.42rem 0.6rem', fontSize: '0.8rem' }} />
                      <input type="date" className="form-input" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} style={{ padding: '0.42rem 0.6rem', fontSize: '0.8rem' }} />
                    </>
                  )}
                  <select className="form-select" value={form.partyFilter} onChange={(e) => setForm({ ...form, partyFilter: e.target.value })} style={{ padding: '0.42rem 0.6rem', fontSize: '0.8rem' }}>
                    <option value="ALL">All Parties</option>
                    <option value="MEMBERS_ONLY">Registered Members Only</option>
                    <option value="OTHERS_ONLY">External / Others Only</option>
                    {staffList.map((m) => <option key={m._id} value={m._id}>{m.name} ({m.memberId})</option>)}
                  </select>
                </div>
              )}

              {form.selectionMode === 'filtered' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
                  {categories.length > 0 && (
                    <div>
                      <div style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--text-muted)', marginBottom: '4px' }}>Categories (none = all)</div>
                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                        {categories.map((c) => {
                          const on = form.categories.includes(c);
                          return (
                            <button key={c} type="button" onClick={() => toggleListValue('categories', c)} style={{ padding: '0.25rem 0.6rem', borderRadius: '99px', fontSize: '0.72rem', border: '1px solid', borderColor: on ? 'var(--primary)' : 'var(--glass-border)', background: on ? 'var(--primary-light)' : 'var(--bg-card-solid)', color: on ? 'var(--primary)' : 'var(--text-secondary)', cursor: 'pointer', fontWeight: '600' }}>
                              {c}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  {accounts.length > 0 && (
                    <div>
                      <div style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--text-muted)', marginBottom: '4px' }}>Accounts (none = all)</div>
                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                        {accounts.map((a) => {
                          const on = form.accountIds.includes(a._id);
                          return (
                            <button key={a._id} type="button" onClick={() => toggleListValue('accountIds', a._id)} style={{ padding: '0.25rem 0.6rem', borderRadius: '99px', fontSize: '0.72rem', border: '1px solid', borderColor: on ? 'var(--primary)' : 'var(--glass-border)', background: on ? 'var(--primary-light)' : 'var(--bg-card-solid)', color: on ? 'var(--primary)' : 'var(--text-secondary)', cursor: 'pointer', fontWeight: '600' }}>
                              {a.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Expiry Settings */}
            <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)', borderRadius: '14px', padding: '1rem', display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.84rem', fontWeight: '700', cursor: 'pointer' }}>
                <input type="checkbox" checked={form.isPermanent} onChange={(e) => setForm({ ...form, isPermanent: e.target.checked })} />
                Permanent Link (Never expires)
              </label>
              {!form.isPermanent && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: '700' }}>Expires On:</span>
                  <input type="date" className="form-input" value={form.expiresAt} onChange={(e) => setForm({ ...form, expiresAt: e.target.value })} style={{ padding: '0.4rem 0.65rem', fontSize: '0.8rem', width: 'auto' }} />
                </div>
              )}
            </div>

            {/* 17 Privacy & Visibility Controls */}
            <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)', borderRadius: '14px', padding: '1rem' }}>
              <h4 style={{ margin: '0 0 0.75rem', fontSize: '0.88rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Shield size={16} style={{ color: 'var(--primary)' }} /> Public Visibility &amp; Privacy Controls
              </h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: '0.45rem' }}>
                {VISIBILITY_OPTIONS.map(({ key, label }) => (
                  <label key={key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.45rem', padding: '0.48rem 0.7rem', borderRadius: '8px', background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)', fontSize: '0.76rem', fontWeight: '600', cursor: 'pointer' }}>
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={!!form.visibility[key]}
                      onChange={(e) => setForm({ ...form, visibility: { ...form.visibility, [key]: e.target.checked } })}
                    />
                  </label>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
              <button type="submit" className="btn-gradient" disabled={saving} style={{ padding: '0.7rem 1.75rem' }}>
                {saving ? <Loader2 size={16} className="spin" /> : (statementDoc ? <Save size={16} /> : <QrCode size={16} />)}
                {statementDoc ? 'Save Changes & View QR' : 'Generate Public Link & QR Code'}
              </button>
            </div>
          </form>
        )}

        {/* Step 2: QR Code & Public Link Share Panel */}
        {step === 'share' && statementDoc && (
          <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', padding: '0.95rem 1.15rem', borderRadius: '14px', background: statementDoc.enabled ? 'rgba(34,197,94,0.08)' : 'var(--surface-subtle)', border: `1.5px solid ${statementDoc.enabled ? 'rgba(34,197,94,0.4)' : 'var(--glass-border)'}` }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                {statementDoc.enabled ? <Globe size={20} style={{ color: 'var(--success)' }} /> : <Lock size={20} style={{ color: 'var(--warning)' }} />}
                <div>
                  <div style={{ fontWeight: '800', fontSize: '0.92rem' }}>
                    {statementDoc.title} — {statementDoc.enabled ? 'ACTIVE' : 'DISABLED'}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    Mode: {statementDoc.mode === 'fixed' ? 'Fixed Snapshot' : 'Live Auto-Updating'} • Type: {statementDoc.statementType.toUpperCase()}
                  </div>
                </div>
              </div>
              <button type="button" className="btn-secondary-glass" onClick={handleToggleEnabled} disabled={saving} style={{ padding: '0.45rem 0.95rem', fontSize: '0.8rem' }}>
                {statementDoc.enabled ? 'Disable Sharing' : 'Enable Sharing'}
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.1rem' }}>
              <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)', borderRadius: '14px', padding: '1.15rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.8rem' }}>
                <div ref={qrWrapRef} style={{ background: '#FFFFFF', padding: '16px', borderRadius: '14px', border: '2px solid #CBD5E1' }}>
                  <QRCode value={publicUrl} size={196} level="H" bgColor="#FFFFFF" fgColor="#0F172A" />
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                  <button type="button" className="btn-gradient" onClick={handleDownloadQrPng} style={{ padding: '0.45rem 0.9rem', fontSize: '0.78rem' }}>
                    <Download size={14} /> Download PNG
                  </button>
                  <button type="button" className="btn-secondary-glass" onClick={handlePrintQr} style={{ padding: '0.45rem 0.9rem', fontSize: '0.78rem' }}>
                    <Printer size={14} /> Print QR
                  </button>
                </div>
              </div>

              <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)', borderRadius: '14px', padding: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.9rem', justifyContent: 'space-between' }}>
                <div>
                  <label className="form-label" style={{ fontSize: '0.72rem' }}>Public Statement Link</label>
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <input type="text" className="form-input" readOnly value={publicUrl} style={{ fontSize: '0.76rem', fontFamily: 'monospace', padding: '0.48rem 0.6rem' }} />
                    <button type="button" className="btn-secondary-glass" onClick={handleCopyLink} style={{ padding: '0.48rem 0.75rem', fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                      {copied ? <Check size={14} style={{ color: 'var(--success)' }} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.5rem' }}>
                  <button type="button" className="btn-secondary-glass" onClick={handleWhatsAppShare} style={{ fontSize: '0.78rem', padding: '0.52rem', color: 'var(--success)' }}>
                    <Share2 size={14} /> WhatsApp
                  </button>
                  <button type="button" className="btn-secondary-glass" onClick={handleNativeShare} style={{ fontSize: '0.78rem', padding: '0.52rem' }}>
                    <Share2 size={14} /> Share Apps
                  </button>
                  <button type="button" className="btn-secondary-glass" onClick={() => window.open(publicUrl, '_blank', 'noopener,noreferrer')} style={{ fontSize: '0.78rem', padding: '0.52rem', color: 'var(--primary)' }}>
                    <ExternalLink size={14} /> Preview
                  </button>
                  <button type="button" className="btn-secondary-glass" onClick={handleRegenerate} disabled={regenerating} style={{ fontSize: '0.78rem', padding: '0.52rem', color: 'var(--danger)' }}>
                    <RefreshCw size={14} /> Regenerate
                  </button>
                </div>

                <button type="button" className="btn-secondary-glass" onClick={() => setStep('config')} style={{ width: '100%', fontSize: '0.8rem', padding: '0.5rem' }}>
                  Edit Visibility &amp; Statement Settings
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ShareStatementModal;
