import { useState, useRef } from 'react';
import QRCode from 'react-qr-code';
import {
  X, Globe, Lock, QrCode, Copy, Check, Share2, Download, Printer,
  ExternalLink, RefreshCw, Shield, CheckCircle2, AlertCircle, Loader2
} from 'lucide-react';
import api from '../utils/api';
import { downloadBlob } from '../utils/downloadHelper';
import { useProgram } from '../context/ProgramContext';

const VISIBILITY_OPTIONS = [
  { key: 'orgDetails', label: 'Organisation Details', ml: 'സംഘടനയുടെ വിവരങ്ങൾ' },
  { key: 'estimatedIncome', label: 'Estimated Income', ml: 'പ്രതീക്ഷിക്കുന്ന വരവ്' },
  { key: 'estimatedExpenses', label: 'Estimated Expenses', ml: 'പ്രതീക്ഷിക്കുന്ന ചെലവ്' },
  { key: 'actualIncome', label: 'Actual Income', ml: 'യഥാർത്ഥ വരവ്' },
  { key: 'actualExpenses', label: 'Actual Expenses', ml: 'യഥാർത്ഥ ചെലവ്' },
  { key: 'remainingBalance', label: 'Remaining Balance', ml: 'നീക്കിയിരിപ്പ് / ബാക്കി' },
  { key: 'categoryBreakdown', label: 'Category-wise Breakdown', ml: 'ഇനം തിരിച്ചുള്ള താരതമ്യം' },
  { key: 'incomeTransactions', label: 'Income Transactions', ml: 'വരവ് ഇടപാടുകൾ' },
  { key: 'expenseTransactions', label: 'Expense Transactions', ml: 'ചെലവ് ഇടപാടുകൾ' },
  { key: 'charts', label: 'Charts & Graphs', ml: 'ചാർട്ടുകളും ഗ്രാഫുകളും' },
  { key: 'lastUpdated', label: 'Last Updated Time (IST)', ml: 'അവസാനം പുതുക്കിയ സമയം' }
];

const DEFAULT_VISIBILITY = {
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
  lastUpdated: true
};

const ShareEstimationModal = ({ isOpen, onClose, estimation, onUpdated, canManage = false }) => {
  const { selectedProgram } = useProgram();
  const qrWrapRef = useRef(null);

  const [publicEnabled, setPublicEnabled] = useState(false);
  const [shareToken, setShareToken] = useState('');
  const [visibility, setVisibility] = useState(DEFAULT_VISIBILITY);
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState(null);
  const [syncedEstId, setSyncedEstId] = useState(null);

  // Sync local state smoothly when switching which estimation is open (avoids effect cascading renders)
  if (isOpen && estimation && estimation._id !== syncedEstId) {
    setSyncedEstId(estimation._id);
    setPublicEnabled(!!estimation.publicAccessEnabled);
    setShareToken(estimation.shareToken || '');
    setVisibility({ ...DEFAULT_VISIBILITY, ...(estimation.visibility || {}) });
    setCopied(false);
    setToast(null);
  }
  if (!isOpen && syncedEstId !== null) {
    setSyncedEstId(null);
  }

  if (!isOpen || !estimation) return null;

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3200);
  };

  const publicUrl = shareToken
    ? `${window.location.origin}/public/estimation/${shareToken}`
    : '';

  const persistSharing = async (patch, successMsg = 'Sharing settings saved permanently.') => {
    if (!canManage) return;
    setSaving(true);
    try {
      const { data } = await api.put(`/estimations/${estimation._id}/sharing`, patch);
      const updated = data.estimation;
      setPublicEnabled(!!updated.publicAccessEnabled);
      setShareToken(updated.shareToken || '');
      setVisibility({ ...DEFAULT_VISIBILITY, ...(updated.visibility || {}) });
      if (typeof onUpdated === 'function') onUpdated(updated);
      showToast(successMsg);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update sharing settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublic = (nextVal) => {
    persistSharing(
      { publicAccessEnabled: nextVal },
      nextVal
        ? 'Public Access ENABLED. Anyone with the link or QR Code can view allowed details.'
        : 'Public Access DISABLED. Public viewers are blocked immediately.'
    );
  };

  const handleGenerateQr = () => {
    persistSharing({ generateToken: true }, 'Permanent QR Code & secure link generated!');
  };

  const handleToggleVisibility = (key) => {
    const nextVis = { ...visibility, [key]: !visibility[key] };
    setVisibility(nextVis);
    persistSharing({ visibility: nextVis }, 'Visibility settings updated.');
  };

  const handleRegenerate = async () => {
    if (!canManage) return;
    const confirmed = window.confirm(
      'Regenerate Public Link & QR Code?\n\nWARNING: The previously printed QR Code and shared link will become PERMANENTLY INVALID immediately. Continue?'
    );
    if (!confirmed) return;

    setRegenerating(true);
    try {
      const { data } = await api.post(`/estimations/${estimation._id}/regenerate-token`);
      const updated = data.estimation;
      setShareToken(updated.shareToken || '');
      if (typeof onUpdated === 'function') onUpdated(updated);
      showToast('New link & QR Code generated! Old link is permanently invalid.');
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
      showToast('Public link copied to clipboard!');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt('Copy this public link:', publicUrl);
    }
  };

  const handleWhatsAppShare = () => {
    if (!publicUrl) return;
    const orgName = selectedProgram?.name || '';
    const msg = `*${orgName}*\n*${estimation.title}*\nപൊതുജനങ്ങൾക്കുള്ള വരവ്-ചെലവ് കണക്കുകൾ (Public View • Read Only)\n\n${publicUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  const handleNativeShare = async () => {
    if (!publicUrl) return;
    const title = `${estimation.title} — Public Estimation`;
    const text = `${selectedProgram?.name || ''}\nപൊതുജനങ്ങൾക്കുള്ള വരവ്-ചെലവ് കണക്കുകൾ (Read Only)`;
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url: publicUrl });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    handleCopyLink();
  };

  // High-resolution 1024x1280 PNG poster download (mobile & desktop safe via downloadBlob)
  const handleDownloadQrPng = async () => {
    const svgEl = qrWrapRef.current?.querySelector('svg');
    if (!svgEl) return;

    try {
      const serializer = new XMLSerializer();
      const svgString = serializer.serializeToString(svgEl);
      const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);

      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 1024;
        canvas.height = 1320;
        const ctx = canvas.getContext('2d');

        // Crisp white card poster background
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Outer border frame
        ctx.strokeStyle = '#1E3A8A';
        ctx.lineWidth = 10;
        ctx.strokeRect(36, 36, canvas.width - 72, canvas.height - 72);

        // Top accent bar
        ctx.fillStyle = '#1E3A8A';
        ctx.fillRect(36, 36, canvas.width - 72, 18);

        // Organisation Name
        ctx.fillStyle = '#0F172A';
        ctx.font = 'bold 38px Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(selectedProgram?.name || 'Organisation', canvas.width / 2, 128, 860);

        // Estimation Title
        ctx.fillStyle = '#1D4ED8';
        ctx.font = 'bold 32px Arial, sans-serif';
        ctx.fillText(estimation.title || 'Public Estimation', canvas.width / 2, 184, 860);

        // Subtitle
        ctx.fillStyle = '#475569';
        ctx.font = '600 24px "Noto Serif Malayalam", Arial, sans-serif';
        ctx.fillText('പൊതുജനങ്ങൾക്കുള്ള വരവ്-ചെലവ് കണക്കുകൾ', canvas.width / 2, 232, 860);

        // QR Frame
        const qrSize = 680;
        const qrX = (canvas.width - qrSize) / 2;
        const qrY = 290;
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 3;
        ctx.strokeRect(qrX - 24, qrY - 24, qrSize + 48, qrSize + 48);
        ctx.drawImage(img, qrX, qrY, qrSize, qrSize);

        // Scan instruction
        ctx.fillStyle = '#0F172A';
        ctx.font = 'bold 30px "Noto Serif Malayalam", Arial, sans-serif';
        ctx.fillText('സ്കാൻ ചെയ്ത് തത്സമയ കണക്കുകൾ കാണുക', canvas.width / 2, 1068, 860);

        ctx.fillStyle = '#64748B';
        ctx.font = '600 24px Arial, sans-serif';
        ctx.fillText('Scan with any camera app • No Login Required', canvas.width / 2, 1120, 860);

        ctx.fillStyle = '#94A3B8';
        ctx.font = '500 18px monospace';
        const shortUrl = publicUrl.length > 62 ? `${publicUrl.slice(0, 62)}...` : publicUrl;
        ctx.fillText(shortUrl, canvas.width / 2, 1190, 900);

        ctx.fillStyle = '#1E3A8A';
        ctx.font = 'bold 20px Arial, sans-serif';
        ctx.fillText('PUBLIC VIEW • READ ONLY', canvas.width / 2, 1240, 860);

        URL.revokeObjectURL(url);

        canvas.toBlob((pngBlob) => {
          if (pngBlob) {
            const safeTitle = String(estimation.title || 'estimation')
              .replace(/[^a-zA-Z0-9_-]/g, '_')
              .slice(0, 32);
            downloadBlob(pngBlob, `QR_${safeTitle}.png`);
            showToast('High-quality QR Code PNG downloaded!');
          }
        }, 'image/png', 1.0);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        showToast('Failed to render QR PNG image.', 'error');
      };
      img.src = url;
    } catch (err) {
      showToast('QR download error: ' + (err.message || 'Error'), 'error');
    }
  };

  // Isolated clean printable QR poster
  const handlePrintQr = () => {
    const svgEl = qrWrapRef.current?.querySelector('svg');
    if (!svgEl) return;
    const svgHtml = svgEl.outerHTML;
    const iframe = document.createElement('iframe');
    iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>QR Poster - ${estimation.title}</title>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Serif+Malayalam:wght@500;700&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { margin: 0; font-family: 'Noto Serif Malayalam', Georgia, serif; display: flex; justify-content: center; align-items: center; min-height: 92vh; background: #fff; color: #0f172a; }
    .poster { width: 100%; max-width: 560px; border: 4px solid #1e3a8a; padding: 36px 28px; text-align: center; border-radius: 8px; }
    .org { font-size: 24px; font-weight: 800; color: #0f172a; margin: 0 0 8px; }
    .title { font-size: 20px; font-weight: 700; color: #1d4ed8; margin: 0 0 8px; }
    .sub { font-size: 16px; color: #475569; margin: 0 0 26px; }
    .qr-box { display: inline-block; padding: 20px; border: 2px solid #cbd5e1; border-radius: 12px; background: #fff; margin-bottom: 24px; }
    .qr-box svg { width: 290px; height: 290px; display: block; }
    .scan-ml { font-size: 18px; font-weight: 700; color: #0f172a; margin: 0 0 6px; }
    .scan-en { font-size: 14px; color: #64748b; margin: 0 0 18px; font-family: Arial, sans-serif; }
    .url { font-size: 11px; color: #64748b; word-break: break-all; font-family: monospace; margin-bottom: 14px; }
    .badge { display: inline-block; background: #1e3a8a; color: #fff; font-family: Arial, sans-serif; font-size: 12px; font-weight: 700; letter-spacing: 0.1em; padding: 6px 16px; border-radius: 99px; }
  </style>
</head>
<body>
  <div class="poster">
    <div class="org">${selectedProgram?.name || ''}</div>
    <div class="title">${estimation.title || ''}</div>
    <div class="sub">പൊതുജനങ്ങൾക്കുള്ള വരവ്-ചെലവ് കണക്കുകൾ</div>
    <div class="qr-box">${svgHtml}</div>
    <div class="scan-ml">സ്കാൻ ചെയ്ത് തത്സമയ കണക്കുകൾ കാണുക</div>
    <div class="scan-en">Scan with phone camera • No Login Required</div>
    <div class="url">${publicUrl}</div>
    <div class="badge">PUBLIC VIEW • READ ONLY</div>
  </div>
</body>
</html>`);
    doc.close();
    setTimeout(() => {
      try {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } catch {
        window.print();
      }
      setTimeout(() => {
        if (document.body.contains(iframe)) document.body.removeChild(iframe);
      }, 1500);
    }, 350);
  };

  return (
    <div
      className="no-print"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100000,
        background: 'var(--modal-backdrop)',
        backdropFilter: 'blur(12px)',
        overflowY: 'auto',
        padding: '0.75rem'
      }}
    >
      {toast && (
        <div
          style={{
            position: 'fixed',
            top: '1.25rem',
            right: '1.25rem',
            zIndex: 100020,
            background: toast.type === 'error' ? '#DC2626' : '#059669',
            color: '#FFF',
            padding: '0.7rem 1.15rem',
            borderRadius: '10px',
            boxShadow: '0 10px 28px rgba(0,0,0,0.3)',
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
          maxWidth: '920px',
          margin: '0 auto',
          background: 'var(--modal-surface)',
          border: '1px solid var(--glass-border)',
          borderRadius: '18px',
          overflow: 'hidden',
          boxShadow: '0 24px 60px rgba(0,0,0,0.35)',
          color: 'var(--text-primary)'
        }}
      >
        {/* Sticky Header */}
        <div style={{ position: 'sticky', top: 0, zIndex: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', padding: '1rem 1.25rem', background: 'var(--modal-header-bg)', borderBottom: '1px solid var(--glass-border)', flexWrap: 'wrap' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <QrCode size={20} style={{ color: 'var(--primary)' }} />
              Share Estimation
            </h3>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>
              {estimation.title}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{ background: 'var(--danger-light)', border: '1px solid rgba(239,68,68,0.35)', color: 'var(--danger)', borderRadius: '8px', padding: '0.45rem', cursor: 'pointer', display: 'flex' }}
            aria-label="Close share modal"
          >
            <X size={18} />
          </button>
        </div>

        <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Public Access Master Toggle */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.85rem',
              padding: '1rem 1.15rem',
              borderRadius: '14px',
              background: publicEnabled ? 'rgba(34,197,94,0.08)' : 'var(--surface-subtle)',
              border: `1.5px solid ${publicEnabled ? 'rgba(34,197,94,0.4)' : 'var(--glass-border)'}`
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: publicEnabled ? 'var(--success-light)' : 'var(--surface-elevated)', color: publicEnabled ? 'var(--success)' : 'var(--text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {publicEnabled ? <Globe size={20} /> : <Lock size={20} />}
              </div>
              <div>
                <div style={{ fontWeight: '800', fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                  Public Access: {publicEnabled ? 'ENABLED (Live)' : 'DISABLED (Private)'}
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '1px' }}>
                  {publicEnabled
                    ? 'Anyone with the QR Code or link can view allowed summary details without login.'
                    : 'Default OFF. Enable to let the public scan the QR Code and view approved figures.'}
                </div>
              </div>
            </div>

            {canManage && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleTogglePublic(!publicEnabled)}
                className={publicEnabled ? 'btn-secondary-glass' : 'btn-gradient'}
                style={{
                  padding: '0.55rem 1.15rem',
                  fontSize: '0.82rem',
                  background: publicEnabled ? undefined : 'linear-gradient(135deg, #22C55E, #16A34A)'
                }}
              >
                {saving ? <Loader2 size={14} className="spin" /> : (publicEnabled ? <Lock size={14} /> : <Globe size={14} />)}
                {publicEnabled ? 'Disable Public Access' : 'Enable Public Access'}
              </button>
            )}
          </div>

          {/* Two-Column: QR Code Card + Link/Actions */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))', gap: '1.15rem' }}>
            {/* QR Code Display */}
            <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)', borderRadius: '14px', padding: '1.15rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.85rem', textAlign: 'center' }}>
              {shareToken ? (
                <>
                  <div
                    ref={qrWrapRef}
                    style={{
                      background: '#FFFFFF',
                      padding: '16px',
                      borderRadius: '14px',
                      border: '2px solid #CBD5E1',
                      boxShadow: '0 6px 18px rgba(0,0,0,0.08)',
                      display: 'inline-block'
                    }}
                  >
                    <QRCode value={publicUrl} size={196} level="H" bgColor="#FFFFFF" fgColor="#0F172A" />
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', maxWidth: '240px' }}>
                    Permanent QR Code — updates live as Income &amp; Expense change. No reprinting needed.
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                    <button type="button" className="btn-gradient" onClick={handleDownloadQrPng} style={{ padding: '0.45rem 0.9rem', fontSize: '0.78rem' }}>
                      <Download size={14} /> Download PNG
                    </button>
                    <button type="button" className="btn-secondary-glass" onClick={handlePrintQr} style={{ padding: '0.45rem 0.9rem', fontSize: '0.78rem' }}>
                      <Printer size={14} /> Print QR
                    </button>
                  </div>
                </>
              ) : (
                <div style={{ padding: '2rem 1rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.85rem' }}>
                  <QrCode size={48} style={{ color: 'var(--text-muted)', opacity: 0.6 }} />
                  <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', fontWeight: '600' }}>
                    No QR Code generated yet.
                  </div>
                  {canManage && (
                    <button type="button" className="btn-gradient" onClick={handleGenerateQr} disabled={saving} style={{ padding: '0.5rem 1.1rem', fontSize: '0.82rem' }}>
                      {saving ? <Loader2 size={14} className="spin" /> : <QrCode size={14} />}
                      Generate QR Code
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Shareable Link & Quick Actions */}
            <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)', borderRadius: '14px', padding: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.9rem', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: '0.76rem', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: '0.4rem' }}>
                  Permanent Shareable Public Link
                </div>
                {shareToken ? (
                  <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
                    <input
                      type="text"
                      className="form-input"
                      readOnly
                      value={publicUrl}
                      style={{ fontSize: '0.78rem', fontFamily: 'monospace', padding: '0.5rem 0.65rem' }}
                    />
                    <button
                      type="button"
                      className="btn-secondary-glass"
                      onClick={handleCopyLink}
                      style={{ padding: '0.5rem 0.75rem', fontSize: '0.78rem', whiteSpace: 'nowrap' }}
                    >
                      {copied ? <Check size={14} style={{ color: 'var(--success)' }} /> : <Copy size={14} />}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                ) : (
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', padding: '0.6rem', borderRadius: '8px', border: '1px dashed var(--glass-border)' }}>
                    Generate QR Code or Enable Public Access to create a secure unpredictable link.
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.55rem' }}>
                <button
                  type="button"
                  className="btn-secondary-glass"
                  disabled={!shareToken}
                  onClick={handleWhatsAppShare}
                  style={{ padding: '0.55rem 0.75rem', fontSize: '0.78rem', color: 'var(--success)' }}
                >
                  <Share2 size={14} /> WhatsApp
                </button>
                <button
                  type="button"
                  className="btn-secondary-glass"
                  disabled={!shareToken}
                  onClick={handleNativeShare}
                  style={{ padding: '0.55rem 0.75rem', fontSize: '0.78rem' }}
                >
                  <Share2 size={14} /> Share Apps
                </button>
                <button
                  type="button"
                  className="btn-secondary-glass"
                  disabled={!shareToken}
                  onClick={() => window.open(publicUrl, '_blank', 'noopener,noreferrer')}
                  style={{ padding: '0.55rem 0.75rem', fontSize: '0.78rem', color: 'var(--primary)' }}
                >
                  <ExternalLink size={14} /> Preview Page
                </button>
                {canManage && shareToken && (
                  <button
                    type="button"
                    className="btn-secondary-glass"
                    disabled={regenerating}
                    onClick={handleRegenerate}
                    style={{ padding: '0.55rem 0.75rem', fontSize: '0.78rem', color: 'var(--danger)', borderColor: 'rgba(239,68,68,0.35)' }}
                  >
                    {regenerating ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
                    Regenerate Link
                  </button>
                )}
              </div>

              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', lineHeight: 1.45, paddingTop: '0.5rem', borderTop: '1px dashed var(--glass-border)' }}>
                <strong>Privacy Guarantee:</strong> Phone numbers, emails, bank accounts, UPI IDs, member details, payment references, seals &amp; signatures are <strong>never</strong> exposed publicly.
              </div>
            </div>
          </div>

          {/* Manage Public Visibility (11 Persistent Toggles) */}
          <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)', borderRadius: '14px', padding: '1.15rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <Shield size={16} style={{ color: 'var(--primary)' }} />
                Manage Public Visibility (Saved Permanently)
              </h4>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                Hidden fields are completely stripped from the Public API response.
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(225px, 1fr))', gap: '0.55rem' }}>
              {VISIBILITY_OPTIONS.map(({ key, label, ml }) => {
                const checked = !!visibility[key];
                return (
                  <label
                    key={key}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                      padding: '0.6rem 0.8rem',
                      borderRadius: '10px',
                      background: 'var(--bg-card-solid)',
                      border: `1px solid ${checked ? 'rgba(59,130,246,0.4)' : 'var(--glass-border)'}`,
                      cursor: canManage && !saving ? 'pointer' : 'not-allowed',
                      opacity: saving ? 0.7 : 1
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.79rem', fontWeight: '700', color: 'var(--text-primary)' }}>{label}</div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{ml}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!canManage || saving}
                      onChange={() => handleToggleVisibility(key)}
                      style={{ width: '17px', height: '17px', accentColor: 'var(--primary)', flexShrink: 0 }}
                    />
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ShareEstimationModal;
