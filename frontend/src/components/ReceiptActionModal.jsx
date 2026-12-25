import { useState, useEffect, useRef } from 'react';
import {
  X, Download, Printer, Share2, Eye, FileText, History, RefreshCw,
  CheckCircle2, AlertCircle, Sliders, Loader2, ExternalLink
} from 'lucide-react';
import api from '../utils/api';
import ClassicReceipt from './ClassicReceipt';
import {
  PAPER_SIZES,
  buildReceiptFilename,
  getPartyInfo,
  getPaymentMethodLabel,
  getDisplayTransactionId,
  formatReceiptDate,
  logReceiptAction
} from '../utils/receiptHelpers';
import { formatINR, numberToIndianWords } from '../utils/amountToWords';
import {
  downloadSingleReceiptPdf,
  shareReceiptPdf,
  printReceiptHtml
} from '../utils/receiptPdfEngine';
import { useProgram } from '../context/ProgramContext';

const ReceiptActionModal = ({
  transaction,
  isOpen,
  onClose,
  initialMode = 'view', // 'view' | 'preview' | 'details' | 'download' | 'print' | 'share'
  onReceiptIssued = null
}) => {
  const { selectedProgram } = useProgram();
  const receiptRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [txData, setTxData] = useState(transaction);
  const [settings, setSettings] = useState(null);
  const [activeTab, setActiveTab] = useState(
    initialMode === 'details' ? 'details' : initialMode === 'preview' ? 'preview' : 'receipt'
  );

  // Print & layout options
  const [paperSize, setPaperSize] = useState('a5-landscape');
  const [customWidthMm, setCustomWidthMm] = useState(210);
  const [customHeightMm, setCustomHeightMm] = useState(148);
  const [fitMode, setFitMode] = useState('fit');
  const [overrideTheme, setOverrideTheme] = useState('');
  const [overrideLang, setOverrideLang] = useState('');

  const [busyAction, setBusyAction] = useState('');
  const [toast, setToast] = useState(null);
  const [hasMissingSignatories, setHasMissingSignatories] = useState(false);
  const [canRefreshSignatories, setCanRefreshSignatories] = useState(false);
  const autoTriggeredRef = useRef(false);

  const role = localStorage.getItem('role') || 'user';
  const isAdmin = role === 'admin';

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    if (!isOpen || !transaction?._id) return;
    autoTriggeredRef.current = false;
    let cancelled = false;
    const targetTab = initialMode === 'details' ? 'details' : initialMode === 'preview' ? 'preview' : 'receipt';

    const loadReceipt = async () => {
      setActiveTab(targetTab);
      setLoading(true);
      setError('');
      try {
        const { data } = await api.get(`/receipts/transaction/${transaction._id}`);
        if (cancelled) return;
        setReceipt(data.receipt);
        setTxData(data.transaction || transaction);
        setSettings(data.settings);
        setHasMissingSignatories(!!data.hasMissingSignatories);
        setCanRefreshSignatories(!!data.canRefreshSignatories);
        if (data.settings) {
          setPaperSize(data.settings.defaultPaperSize || 'a5-landscape');
          setCustomWidthMm(data.settings.customWidthMm || 210);
          setCustomHeightMm(data.settings.customHeightMm || 148);
          setFitMode(data.settings.defaultFitMode || 'fit');
        }
        if (typeof onReceiptIssued === 'function' && data.receipt?.receiptNumber) {
          onReceiptIssued(transaction._id, data.receipt.receiptNumber);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.response?.data?.message || err.message || 'Failed to load receipt');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadReceipt();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, transaction?._id, initialMode]);

  const currentOptions = () => ({
    paperSize,
    customWidthMm,
    customHeightMm,
    fitMode,
    theme: overrideTheme || receipt?.displayConfigSnapshot?.theme || settings?.theme || 'cream',
    language: overrideLang || receipt?.displayConfigSnapshot?.language || settings?.language || 'en'
  });

  const handleDownloadPdf = async () => {
    if (!receiptRef.current || !txData) return;
    setBusyAction('download');
    try {
      const party = getPartyInfo(txData);
      const fname = buildReceiptFilename(txData.type, receipt?.receiptNumber || txData.receiptNumber, party.name);
      await downloadSingleReceiptPdf(receiptRef.current, fname, currentOptions());
      logReceiptAction(receipt?._id, 'Downloaded', fname);
      showToast(`Downloaded ${fname}`);
    } catch (err) {
      showToast('PDF download failed: ' + (err.message || 'Error'), 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handlePrint = async () => {
    if (!receiptRef.current) return;
    setBusyAction('print');
    try {
      const html = `<div class="receipt-print-page"><div class="receipt-print-scale">${receiptRef.current.outerHTML}</div></div>`;
      await printReceiptHtml(html, {
        ...currentOptions(),
        title: `${receipt?.receiptNumber || 'Receipt'}`
      });
      logReceiptAction(receipt?._id, 'Printed', `Printed (${paperSize})`);
    } catch (err) {
      showToast('Print failed: ' + (err.message || 'Error'), 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleShare = async () => {
    if (!receiptRef.current || !txData) return;
    setBusyAction('share');
    try {
      const party = getPartyInfo(txData);
      const fname = buildReceiptFilename(txData.type, receipt?.receiptNumber || txData.receiptNumber, party.name);
      const label = txData.type === 'Expense' ? 'Payment Voucher' : 'Receipt';
      const orgName = receipt?.organisationSnapshot?.name || settings?.organisationName || selectedProgram?.name || '';
      const text = `${orgName}\n${label}: ${receipt?.receiptNumber || ''}\n${txData.type === 'Expense' ? 'Paid To' : 'Received From'}: ${party.name}\nDate: ${formatReceiptDate(txData.date)}\nAmount: ₹${formatINR(txData.amount, 2)}\n${numberToIndianWords(txData.amount)}`;

      const res = await shareReceiptPdf(
        receiptRef.current,
        fname,
        { title: `${label} ${receipt?.receiptNumber || ''}`, text },
        currentOptions()
      );
      logReceiptAction(receipt?._id, 'Shared', `Shared via ${res.method}`);
      if (res.method === 'download-fallback') {
        showToast('PDF downloaded & receipt summary copied for sharing!');
      } else if (res.method !== 'cancelled') {
        showToast('Receipt shared successfully!');
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        showToast('Share failed: ' + (err.message || 'Error'), 'error');
      }
    } finally {
      setBusyAction('');
    }
  };

  const handleWhatsAppShare = () => {
    if (!txData) return;
    const party = getPartyInfo(txData);
    const label = txData.type === 'Expense' ? 'Payment Voucher' : 'Receipt';
    const orgName = receipt?.organisationSnapshot?.name || settings?.organisationName || selectedProgram?.name || '';
    const msg = `*${orgName}*\n*${label}:* ${receipt?.receiptNumber || '-'}\n*${txData.type === 'Expense' ? 'Paid To' : 'Received From'}:* ${party.name}\n*Date:* ${formatReceiptDate(txData.date)}\n*Category:* ${txData.category || '-'}\n*Amount:* ₹${formatINR(txData.amount, 2)}\n_${numberToIndianWords(txData.amount)}_`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
    logReceiptAction(receipt?._id, 'Shared', 'WhatsApp text share');
  };

  const handleRefreshSnapshot = async () => {
    if (!receipt?._id) return;
    if (!window.confirm('Refresh this receipt’s organisation and signatory details from current Settings? This will be recorded in the revision history.')) return;
    setBusyAction('refresh');
    try {
      const { data } = await api.post(`/receipts/${receipt._id}/refresh-snapshot`);
      setReceipt(data.receipt);
      setHasMissingSignatories(false);
      showToast('Receipt signatory & organisation details updated from current settings.');
    } catch (err) {
      showToast(err.response?.data?.message || 'Refresh failed', 'error');
    } finally {
      setBusyAction('');
    }
  };

  // Trigger automatic download / print / share when opened via quick row button
  useEffect(() => {
    if (!isOpen || loading || error || !receipt || autoTriggeredRef.current) return;
    if (['download', 'print', 'share'].includes(initialMode)) {
      autoTriggeredRef.current = true;
      const timer = setTimeout(() => {
        if (initialMode === 'download') handleDownloadPdf();
        else if (initialMode === 'print') handlePrint();
        else if (initialMode === 'share') handleShare();
      }, 350);
      return () => clearTimeout(timer);
    }
  }, [isOpen, loading, error, receipt, initialMode]);

  if (!isOpen) return null;

  const party = getPartyInfo(txData);
  const isExpense = txData?.type === 'Expense';

  return (
    <div
      className="no-print"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100000,
        background: 'var(--modal-backdrop)',
        backdropFilter: 'blur(12px)',
        display: 'flex',
        flexDirection: 'column',
        overflowY: 'auto',
        padding: '0.65rem'
      }}
    >
      {/* Toast */}
      {toast && (
        <div
          style={{
            position: 'fixed',
            top: '1.25rem',
            right: '1.25rem',
            zIndex: 100010,
            background: toast.type === 'error' ? '#DC2626' : '#059669',
            color: '#FFF',
            padding: '0.7rem 1.15rem',
            borderRadius: '10px',
            boxShadow: '0 10px 30px rgba(0,0,0,0.35)',
            fontSize: '0.82rem',
            fontWeight: '700',
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem'
          }}
        >
          {toast.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          {toast.msg}
        </div>
      )}

      <div
        style={{
          width: '100%',
          maxWidth: '1040px',
          margin: '0 auto',
          background: 'var(--modal-surface)',
          border: '1px solid var(--glass-border)',
          borderRadius: '16px',
          overflow: 'hidden',
          boxShadow: '0 24px 60px rgba(0,0,0,0.35)',
          display: 'flex',
          flexDirection: 'column',
          color: 'var(--text-primary)'
        }}
      >
        {/* Top Action Header (sticky on mobile so Download / Print / Share / Close remain accessible) */}
        <div
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 10,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.65rem',
            padding: '0.85rem 1.1rem',
            background: 'var(--modal-header-bg)',
            borderBottom: '1px solid var(--glass-border)'
          }}
        >
          <div style={{ minWidth: '180px', flex: '1 1 auto' }}>
            <h3 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '0.98rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
              <FileText size={18} style={{ color: isExpense ? 'var(--danger)' : 'var(--success)' }} />
              {isExpense ? 'Expense Payment Voucher' : 'Income Receipt'}
              {receipt?.receiptNumber && (
                <span style={{ color: '#B91C1C', fontSize: '0.8rem', fontWeight: '800', background: 'rgba(185,28,28,0.12)', border: '1px solid rgba(185,28,28,0.28)', padding: '0.1rem 0.5rem', borderRadius: '6px' }}>
                  {receipt.receiptNumber}
                </span>
              )}
            </h3>
            <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: '2px' }}>
              {isExpense ? 'Paid To' : 'Received From'}: <strong style={{ color: 'var(--text-primary)' }}>{party.name}</strong>
              {party.memberId ? ` (${party.memberId})` : ''} &nbsp;•&nbsp; ₹{formatINR(txData?.amount, 2)}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              className="btn-secondary-glass"
              onClick={handleDownloadPdf}
              disabled={loading || !!error || !!busyAction}
              style={{ padding: '0.42rem 0.78rem', fontSize: '0.78rem' }}
            >
              {busyAction === 'download' ? <Loader2 size={14} className="spin" /> : <Download size={14} />}
              Download PDF
            </button>
            <button
              className="btn-secondary-glass"
              onClick={handlePrint}
              disabled={loading || !!error || !!busyAction}
              style={{ padding: '0.42rem 0.78rem', fontSize: '0.78rem' }}
            >
              {busyAction === 'print' ? <Loader2 size={14} className="spin" /> : <Printer size={14} />}
              Print
            </button>
            <button
              className="btn-secondary-glass"
              onClick={handleShare}
              disabled={loading || !!error || !!busyAction}
              style={{ padding: '0.42rem 0.78rem', fontSize: '0.78rem' }}
            >
              {busyAction === 'share' ? <Loader2 size={14} className="spin" /> : <Share2 size={14} />}
              Share
            </button>
            <button
              className="btn-secondary-glass"
              onClick={handleWhatsAppShare}
              disabled={loading || !!error}
              style={{ padding: '0.42rem 0.65rem', fontSize: '0.76rem', color: 'var(--success)' }}
              title="Share Summary via WhatsApp"
            >
              <ExternalLink size={14} /> WhatsApp
            </button>
            <button
              onClick={onClose}
              style={{
                background: 'var(--danger-light)',
                border: '1px solid rgba(239,68,68,0.35)',
                color: 'var(--danger)',
                borderRadius: '8px',
                padding: '0.42rem',
                cursor: 'pointer',
                display: 'flex'
              }}
              title="Close"
              aria-label="Close receipt modal"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Mode Tabs */}
        <div
          style={{
            display: 'flex',
            gap: '0.35rem',
            padding: '0.55rem 1.1rem',
            background: 'var(--modal-subbar-bg)',
            borderBottom: '1px solid var(--glass-border)',
            overflowX: 'auto'
          }}
        >
          {[
            { id: 'receipt', label: 'View Receipt', icon: Eye },
            { id: 'preview', label: 'Print Preview & Size', icon: Sliders },
            { id: 'details', label: 'Transaction Details & History', icon: History }
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.45rem 0.88rem',
                borderRadius: '8px',
                border: 'none',
                cursor: 'pointer',
                fontSize: '0.79rem',
                fontWeight: '700',
                whiteSpace: 'nowrap',
                background: activeTab === id ? 'linear-gradient(135deg, var(--primary), var(--secondary))' : 'transparent',
                color: activeTab === id ? '#FFFFFF' : 'var(--text-secondary)'
              }}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>

        {/* Admin banner when an existing receipt had blank signatory snapshot while settings are now configured */}
        {!loading && !error && hasMissingSignatories && (isAdmin || canRefreshSignatories) && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.6rem',
              padding: '0.65rem 1.1rem',
              background: 'var(--warning-light)',
              borderBottom: '1px solid rgba(245,158,11,0.35)',
              color: 'var(--text-primary)',
              fontSize: '0.78rem'
            }}
          >
            <span>
              <strong>Notice:</strong> This receipt was originally issued before all signatories were configured. Showing live configured names — click to permanently save them to this receipt’s record.
            </span>
            <button
              type="button"
              className="btn-secondary-glass"
              onClick={handleRefreshSnapshot}
              disabled={busyAction === 'refresh'}
              style={{ padding: '0.35rem 0.75rem', fontSize: '0.74rem' }}
            >
              <RefreshCw size={13} /> Save Current Signatories
            </button>
          </div>
        )}

        {/* Print Size Controls Bar (shown in Preview mode) */}
        {activeTab === 'preview' && !loading && !error && (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0.85rem',
              alignItems: 'flex-end',
              padding: '0.8rem 1.1rem',
              background: 'var(--surface-subtle)',
              borderBottom: '1px solid var(--glass-border)'
            }}
          >
            <div>
              <label style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: '700', display: 'block', marginBottom: '3px' }}>PAPER SIZE</label>
              <select
                className="form-select"
                value={paperSize}
                onChange={(e) => setPaperSize(e.target.value)}
                style={{ padding: '0.4rem 0.65rem', fontSize: '0.8rem', minWidth: '175px' }}
              >
                {Object.values(PAPER_SIZES).map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
            </div>

            {paperSize === 'custom' && (
              <>
                <div>
                  <label style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: '700', display: 'block', marginBottom: '3px' }}>WIDTH (mm)</label>
                  <input
                    type="number"
                    className="form-input"
                    value={customWidthMm}
                    min={100}
                    max={420}
                    onChange={(e) => setCustomWidthMm(Number(e.target.value))}
                    style={{ padding: '0.4rem 0.6rem', fontSize: '0.8rem', width: '88px' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: '700', display: 'block', marginBottom: '3px' }}>HEIGHT (mm)</label>
                  <input
                    type="number"
                    className="form-input"
                    value={customHeightMm}
                    min={80}
                    max={420}
                    onChange={(e) => setCustomHeightMm(Number(e.target.value))}
                    style={{ padding: '0.4rem 0.6rem', fontSize: '0.8rem', width: '88px' }}
                  />
                </div>
              </>
            )}

            <div>
              <label style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: '700', display: 'block', marginBottom: '3px' }}>SCALE MODE</label>
              <select
                className="form-select"
                value={fitMode}
                onChange={(e) => setFitMode(e.target.value)}
                style={{ padding: '0.4rem 0.65rem', fontSize: '0.8rem' }}
              >
                <option value="fit">Fit to Page</option>
                <option value="actual">Actual Size</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: '700', display: 'block', marginBottom: '3px' }}>PAPER THEME</label>
              <select
                className="form-select"
                value={overrideTheme || receipt?.displayConfigSnapshot?.theme || settings?.theme || 'cream'}
                onChange={(e) => setOverrideTheme(e.target.value)}
                style={{ padding: '0.4rem 0.65rem', fontSize: '0.8rem' }}
              >
                <option value="cream">Classic Cream</option>
                <option value="white">Classic White</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: '700', display: 'block', marginBottom: '3px' }}>LANGUAGE</label>
              <select
                className="form-select"
                value={overrideLang || receipt?.displayConfigSnapshot?.language || settings?.language || 'en'}
                onChange={(e) => setOverrideLang(e.target.value)}
                style={{ padding: '0.4rem 0.65rem', fontSize: '0.8rem' }}
              >
                <option value="en">English</option>
                <option value="ml">Malayalam</option>
                <option value="bilingual">Bilingual (EN + ML)</option>
              </select>
            </div>
          </div>
        )}

        {/* Content Body (Preview stage adapts to Dark/Light; receipt paper inside stays classic Cream/White!) */}
        <div className="receipt-preview-stage" style={{ padding: '1rem', minHeight: '320px' }}>
          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '4rem 1rem', color: 'var(--text-secondary)', gap: '0.75rem' }}>
              <Loader2 size={32} style={{ animation: 'spin 1s linear infinite' }} />
              <div style={{ fontSize: '0.9rem', fontWeight: '600' }}>Preparing official receipt...</div>
            </div>
          ) : error ? (
            <div style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--danger)' }}>
              <AlertCircle size={32} style={{ marginBottom: '0.5rem' }} />
              <div style={{ fontWeight: '700' }}>{error}</div>
            </div>
          ) : (
            <>
              {/* Keep ClassicReceipt mounted so Download/Print/Share always works even from Details tab */}
              <div
                style={{
                  display: activeTab === 'details' ? 'none' : 'block',
                  overflowX: 'auto',
                  WebkitOverflowScrolling: 'touch',
                  padding: paperSize === 'a4-portrait-top' && activeTab === 'preview' ? '0.5rem 0 4rem 0' : '0.25rem 0'
                }}
              >
                <div
                  style={{
                    minWidth: '680px',
                    maxWidth: paperSize === 'a4-landscape' ? '920px' : '810px',
                    margin: '0 auto',
                    background: activeTab === 'preview' ? '#FFFFFF' : 'transparent',
                    padding: activeTab === 'preview' ? '14px' : '0',
                    borderRadius: activeTab === 'preview' ? '6px' : '0',
                    boxShadow: activeTab === 'preview' ? '0 10px 30px rgba(0,0,0,0.2)' : 'none',
                    paddingBottom: activeTab === 'preview' && paperSize === 'a4-portrait-top' ? '140px' : (activeTab === 'preview' ? '14px' : '0')
                  }}
                >
                  <ClassicReceipt
                    ref={receiptRef}
                    transaction={txData}
                    receipt={receipt}
                    settings={settings}
                    program={selectedProgram}
                    overrideOptions={{
                      ...(overrideTheme ? { theme: overrideTheme } : {}),
                      ...(overrideLang ? { language: overrideLang } : {})
                    }}
                  />
                </div>
              </div>

              {/* Details & Revision History Tab */}
              {activeTab === 'details' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem', color: 'var(--text-primary)' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
                    {[
                      { label: isExpense ? 'Voucher Number' : 'Receipt Number', value: receipt?.receiptNumber || '-' },
                      { label: 'Transaction ID', value: getDisplayTransactionId(txData) },
                      { label: 'Transaction Date', value: formatReceiptDate(txData?.date) },
                      { label: 'Type', value: txData?.type || '-' },
                      { label: isExpense ? 'Paid To' : 'Received From', value: party.name },
                      { label: 'Member ID', value: party.memberId || 'N/A' },
                      { label: 'Category', value: txData?.category || '-' },
                      { label: isExpense ? 'Payment Account' : 'Receiving Account', value: txData?.account?.name || '-' },
                      { label: 'Payment Method', value: getPaymentMethodLabel(txData) },
                      { label: 'Reference Number', value: txData?.paymentReference || 'Not Provided' },
                      { label: 'Amount', value: `₹ ${formatINR(txData?.amount, 2)}` },
                      { label: 'Pending Balance', value: Number(txData?.pendingAmount) > 0 ? `₹ ${formatINR(txData.pendingAmount, 2)}` : '₹ 0.00' },
                      { label: 'Status', value: txData?.status || 'Cleared' },
                      { label: 'Issued On', value: receipt?.issuedAt ? new Date(receipt.issuedAt).toLocaleString('en-GB') : '-' }
                    ].map(({ label, value }) => (
                      <div key={label} style={{ background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)', borderRadius: '10px', padding: '0.75rem 0.9rem' }}>
                        <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: '700', letterSpacing: '0.04em' }}>{label}</div>
                        <div style={{ fontSize: '0.9rem', fontWeight: '700', color: 'var(--text-primary)', marginTop: '2px', wordBreak: 'break-word' }}>{value}</div>
                      </div>
                    ))}
                  </div>

                  {txData?.description && (
                    <div style={{ background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)', borderRadius: '10px', padding: '0.85rem 1rem' }}>
                      <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: '700' }}>Purpose / Description</div>
                      <div style={{ fontSize: '0.9rem', color: 'var(--text-primary)', marginTop: '4px' }}>{txData.description}</div>
                    </div>
                  )}

                  {/* Historical Signatory Snapshot Notice + Admin Refresh */}
                  <div style={{ background: 'var(--bg-card-solid)', border: '1px solid rgba(245,158,11,0.4)', borderRadius: '10px', padding: '0.9rem 1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                    <div>
                      <div style={{ fontSize: '0.82rem', fontWeight: '800', color: 'var(--warning)' }}>Historical Signatory Preservation Active</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                        Secretary: {receipt?.signatoriesSnapshot?.secretary?.name || settings?.secretary?.name || 'Not set'} • President: {receipt?.signatoriesSnapshot?.president?.name || settings?.president?.name || 'Not set'} • Treasurer: {receipt?.signatoriesSnapshot?.treasurer?.name || settings?.treasurer?.name || 'Not set'}
                      </div>
                    </div>
                    {(isAdmin || canRefreshSignatories) && (
                      <button
                        className="btn-secondary-glass"
                        onClick={handleRefreshSnapshot}
                        disabled={busyAction === 'refresh'}
                        style={{ fontSize: '0.75rem', padding: '0.4rem 0.8rem' }}
                      >
                        <RefreshCw size={13} /> Refresh Snapshot from Current Settings
                      </button>
                    )}
                  </div>

                  {/* Revision History Table */}
                  <div style={{ background: 'var(--bg-card-solid)', border: '1px solid var(--glass-border)', borderRadius: '10px', padding: '1rem' }}>
                    <h4 style={{ margin: '0 0 0.75rem 0', fontSize: '0.85rem', fontWeight: '800', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <History size={15} style={{ color: 'var(--primary)' }} />
                      Receipt Generation & Revision History (Rev #{receipt?.revisionCount || 1})
                    </h4>
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                        <thead>
                          <tr style={{ borderBottom: '1px solid var(--glass-border)', color: 'var(--text-muted)' }}>
                            <th style={{ textAlign: 'left', padding: '0.45rem' }}>Action</th>
                            <th style={{ textAlign: 'left', padding: '0.45rem' }}>By</th>
                            <th style={{ textAlign: 'left', padding: '0.45rem' }}>Date & Time</th>
                            <th style={{ textAlign: 'left', padding: '0.45rem' }}>Note</th>
                          </tr>
                        </thead>
                        <tbody>
                          {[...(receipt?.revisions || [])].reverse().map((rev, i) => (
                            <tr key={i} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                              <td style={{ padding: '0.45rem', fontWeight: '700', color: rev.action === 'Cancelled' ? 'var(--danger)' : 'var(--primary)' }}>{rev.action}</td>
                              <td style={{ padding: '0.45rem', color: 'var(--text-primary)' }}>{rev.byName || 'System'}</td>
                              <td style={{ padding: '0.45rem', color: 'var(--text-muted)' }}>{rev.timestamp ? new Date(rev.timestamp).toLocaleString('en-GB') : '-'}</td>
                              <td style={{ padding: '0.45rem', color: 'var(--text-secondary)' }}>{rev.note || '-'}</td>
                            </tr>
                          ))}
                          {(!receipt?.revisions || receipt.revisions.length === 0) && (
                            <tr>
                              <td colSpan="4" style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-muted)' }}>No revision history recorded yet.</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .spin {
          animation: spin 1s linear infinite;
        }
      `}</style>
    </div>
  );
};

export default ReceiptActionModal;
