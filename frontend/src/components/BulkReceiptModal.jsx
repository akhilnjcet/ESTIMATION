import { useState, useEffect, useRef } from 'react';
import { X, Printer, FileArchive, FileStack, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import api from '../utils/api';
import ClassicReceipt from './ClassicReceipt';
import { PAPER_SIZES } from '../utils/receiptHelpers';
import { exportBulkZip, exportBulkCombinedPdf, printReceiptHtml } from '../utils/receiptPdfEngine';
import { useProgram } from '../context/ProgramContext';

/**
 * Bulk Receipt Download & Print Modal
 * Allows downloading selected receipts as:
 *  - Separate PDFs packed in a ZIP file
 *  - Single combined PDF (each receipt on its own separate page)
 *  - Printing all selected receipts (one per page)
 */
const BulkReceiptModal = ({ isOpen, onClose, transactionIds = [], initialAction = null }) => {
  const { selectedProgram } = useProgram();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [items, setItems] = useState([]);
  const [settings, setSettings] = useState(null);
  const [paperSize, setPaperSize] = useState('a5-landscape');
  const [customWidthMm, setCustomWidthMm] = useState(210);
  const [customHeightMm, setCustomHeightMm] = useState(148);
  const [fitMode, setFitMode] = useState('fit');
  const [busy, setBusy] = useState('');
  const [progress, setProgress] = useState(null);
  const [toast, setToast] = useState(null);

  const refsMap = useRef({});
  const autoRunRef = useRef(false);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    if (!isOpen || !transactionIds.length) return;
    autoRunRef.current = false;
    refsMap.current = {};

    const loadBulk = async () => {
      setLoading(true);
      setError('');
      try {
        const { data } = await api.get(`/receipts/bulk?ids=${transactionIds.join(',')}`);
        setItems(data.items || []);
        setSettings(data.settings || null);
        if (data.settings) {
          setPaperSize(data.settings.defaultPaperSize || 'a5-landscape');
          setCustomWidthMm(data.settings.customWidthMm || 210);
          setCustomHeightMm(data.settings.customHeightMm || 148);
          setFitMode(data.settings.defaultFitMode || 'fit');
        }
      } catch (err) {
        setError(err.response?.data?.message || err.message || 'Failed to load selected receipts');
      } finally {
        setLoading(false);
      }
    };
    loadBulk();
  }, [isOpen, transactionIds]);

  const getOpts = () => ({
    paperSize,
    customWidthMm,
    customHeightMm,
    fitMode,
    theme: settings?.theme || 'cream'
  });

  const collectElements = () =>
    items
      .map((item) => ({
        ...item,
        element: refsMap.current[item.transaction._id]
      }))
      .filter((x) => !!x.element);

  const handleZip = async () => {
    const list = collectElements();
    if (!list.length) return;
    setBusy('zip');
    try {
      await exportBulkZip(list, getOpts(), (p) => setProgress(p));
      showToast(`Exported ${list.length} separate PDF receipts into ZIP!`);
    } catch (err) {
      showToast('ZIP export failed: ' + (err.message || 'Error'), 'error');
    } finally {
      setBusy('');
      setProgress(null);
    }
  };

  const handleCombinedPdf = async () => {
    const list = collectElements();
    if (!list.length) return;
    setBusy('pdf');
    try {
      await exportBulkCombinedPdf(list, getOpts(), (p) => setProgress(p));
      showToast(`Exported ${list.length} receipts into one multi-page PDF!`);
    } catch (err) {
      showToast('Combined PDF failed: ' + (err.message || 'Error'), 'error');
    } finally {
      setBusy('');
      setProgress(null);
    }
  };

  const handleBulkPrint = async () => {
    const list = collectElements();
    if (!list.length) return;
    setBusy('print');
    try {
      const html = list
        .map(({ element }) => `<div class="receipt-print-page"><div class="receipt-print-scale">${element.outerHTML}</div></div>`)
        .join('');
      await printReceiptHtml(html, { ...getOpts(), title: `Receipts (${list.length})` });
    } catch (err) {
      showToast('Bulk print failed: ' + (err.message || 'Error'), 'error');
    } finally {
      setBusy('');
    }
  };

  useEffect(() => {
    if (!isOpen || loading || error || !items.length || autoRunRef.current || !initialAction) return;
    autoRunRef.current = true;
    const t = setTimeout(() => {
      if (initialAction === 'zip') handleZip();
      else if (initialAction === 'pdf') handleCombinedPdf();
      else if (initialAction === 'print') handleBulkPrint();
    }, 450);
    return () => clearTimeout(t);
  }, [isOpen, loading, error, items, initialAction]);

  if (!isOpen) return null;

  return (
    <div
      className="no-print"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100000,
        background: 'var(--modal-backdrop)',
        backdropFilter: 'blur(12px)',
        padding: '0.65rem',
        overflowY: 'auto'
      }}
    >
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
            fontWeight: '700',
            fontSize: '0.82rem',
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
          maxWidth: '1020px',
          margin: '0 auto',
          background: 'var(--modal-surface)',
          border: '1px solid var(--glass-border)',
          borderRadius: '16px',
          overflow: 'hidden',
          color: 'var(--text-primary)'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.9rem 1.15rem', background: 'var(--modal-header-bg)', borderBottom: '1px solid var(--glass-border)', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <h3 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '1.02rem', fontWeight: '800' }}>
              Bulk Receipt Export ({items.length} Selected)
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              Each transaction maintains its own separate sequential receipt / payment voucher.
            </p>
          </div>
          <button
            onClick={onClose}
            style={{ background: 'var(--danger-light)', border: '1px solid rgba(239,68,68,0.35)', color: 'var(--danger)', borderRadius: '8px', padding: '0.42rem', cursor: 'pointer', display: 'flex' }}
            aria-label="Close bulk modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Options & Actions */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem', alignItems: 'flex-end', justifyContent: 'space-between', padding: '0.85rem 1.15rem', background: 'var(--modal-subbar-bg)', borderBottom: '1px solid var(--glass-border)' }}>
          <div style={{ display: 'flex', gap: '0.7rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div>
              <label style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: '700', display: 'block', marginBottom: '2px' }}>PAPER SIZE</label>
              <select className="form-select" value={paperSize} onChange={(e) => setPaperSize(e.target.value)} style={{ padding: '0.4rem 0.65rem', fontSize: '0.8rem' }}>
                {Object.values(PAPER_SIZES).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
            </div>
            {paperSize === 'custom' && (
              <>
                <input type="number" className="form-input" value={customWidthMm} onChange={(e) => setCustomWidthMm(Number(e.target.value))} style={{ width: '75px', padding: '0.4rem', fontSize: '0.8rem' }} title="Width mm" />
                <input type="number" className="form-input" value={customHeightMm} onChange={(e) => setCustomHeightMm(Number(e.target.value))} style={{ width: '75px', padding: '0.4rem', fontSize: '0.8rem' }} title="Height mm" />
              </>
            )}
            <div>
              <label style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: '700', display: 'block', marginBottom: '2px' }}>SCALE</label>
              <select className="form-select" value={fitMode} onChange={(e) => setFitMode(e.target.value)} style={{ padding: '0.4rem 0.65rem', fontSize: '0.8rem' }}>
                <option value="fit">Fit to Page</option>
                <option value="actual">Actual Size</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button className="btn-gradient" onClick={handleZip} disabled={loading || !!busy || !items.length} style={{ padding: '0.44rem 0.85rem', fontSize: '0.78rem' }}>
              {busy === 'zip' ? <Loader2 size={14} className="spin" /> : <FileArchive size={14} />}
              Download ZIP (Separate PDFs)
            </button>
            <button className="btn-secondary-glass" onClick={handleCombinedPdf} disabled={loading || !!busy || !items.length} style={{ padding: '0.44rem 0.85rem', fontSize: '0.78rem' }}>
              {busy === 'pdf' ? <Loader2 size={14} className="spin" /> : <FileStack size={14} />}
              Single PDF (1 per page)
            </button>
            <button className="btn-secondary-glass" onClick={handleBulkPrint} disabled={loading || !!busy || !items.length} style={{ padding: '0.44rem 0.85rem', fontSize: '0.78rem' }}>
              {busy === 'print' ? <Loader2 size={14} className="spin" /> : <Printer size={14} />}
              Print All
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        {progress && (
          <div style={{ padding: '0.65rem 1.15rem', background: 'var(--primary-light)', color: 'var(--primary)', fontSize: '0.8rem', fontWeight: '700' }}>
            Generating {progress.current} of {progress.total}: {progress.label}...
            <div style={{ height: '5px', background: 'rgba(59,130,246,0.2)', borderRadius: '99px', marginTop: '5px', overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${(progress.current / progress.total) * 100}%`, background: 'var(--primary)', transition: 'width 0.2s ease' }} />
            </div>
          </div>
        )}

        {/* Receipts Preview Scroll List (independent cream/white receipt inside theme-aware stage) */}
        <div className="receipt-preview-stage" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '1.5rem', maxHeight: '72vh', overflowY: 'auto' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>
              <Loader2 size={28} className="spin" style={{ marginBottom: '0.5rem' }} />
              <div>Preparing {transactionIds.length} individual receipts...</div>
            </div>
          ) : error ? (
            <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--danger)', fontWeight: '700' }}>{error}</div>
          ) : (
            items.map((item) => (
              <div key={item.transaction._id} style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: '700', marginBottom: '0.35rem', paddingLeft: '0.2rem' }}>
                  #{item.receipt?.receiptNumber} — {item.transaction.type}
                </div>
                <div style={{ minWidth: '680px', maxWidth: '810px', margin: '0 auto' }}>
                  <ClassicReceipt
                    ref={(el) => { if (el) refsMap.current[item.transaction._id] = el; }}
                    transaction={item.transaction}
                    receipt={item.receipt}
                    settings={settings}
                    program={selectedProgram}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default BulkReceiptModal;
