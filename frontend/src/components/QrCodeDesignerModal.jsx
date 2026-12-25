import { useState, useRef, useMemo } from 'react';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import {
  X, Type, QrCode, Palette, LayoutTemplate, Download, Save, Undo2, Redo2,
  ZoomIn, ZoomOut, Smartphone, Monitor, Maximize2, Minimize2, Plus, Trash2,
  Upload, RotateCcw, Share2, ShieldCheck, AlertTriangle, CheckCircle2,
  AlertCircle, Loader2, Eye, EyeOff, Bold, Italic, Underline,
  AlignLeft, AlignCenter, AlignRight, Star
} from 'lucide-react';
import api from '../utils/api';
import { downloadBlob } from '../utils/downloadHelper';
import { useProgram } from '../context/ProgramContext';
import QrPosterCanvas from './QrPosterCanvas';
import {
  QR_FONT_OPTIONS,
  QR_DOT_STYLES,
  QR_CORNER_SQUARE_STYLES,
  QR_CORNER_DOT_STYLES,
  BACKGROUND_PATTERNS,
  EXPORT_PRESETS,
  QR_TEMPLATES,
  makeTextBlock,
  createDefaultQrDesign,
  applyTemplateToDesign,
  validateQrReadability
} from '../utils/qrPosterDefaults';

const QrCodeDesignerModal = ({ isOpen, onClose, statement, publicUrl, onDesignSaved }) => {
  const { selectedProgram } = useProgram();
  const previewCanvasRef = useRef(null);
  const exportCanvasRef = useRef(null);
  const customLogoInputRef = useRef(null);
  const customBgInputRef = useRef(null);

  const [activeTab, setActiveTab] = useState('text'); // 'text' | 'qr' | 'poster' | 'templates' | 'export'
  const [design, setDesign] = useState(null);
  const [history, setHistory] = useState([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [selectedBlockId, setSelectedBlockId] = useState('statementTitle');

  const [previewMode, setPreviewMode] = useState('desktop'); // 'desktop' | 'mobile'
  const [fullScreen, setFullScreen] = useState(false);
  const [zoom, setZoom] = useState(0.72);

  const [savedTemplates, setSavedTemplates] = useState([]);
  const [templateName, setTemplateName] = useState('');
  const [syncId, setSyncId] = useState('');

  const [exportPreset, setExportPreset] = useState('instagram-post');
  const [customW, setCustomW] = useState(1200);
  const [customH, setCustomH] = useState(1500);
  const [exporting, setExporting] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingAsset, setUploadingAsset] = useState('');
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3200);
  };

  // Initialize design when modal opens for a statement
  const currentSyncKey = isOpen && statement?._id ? statement._id : '';
  if (isOpen && statement && currentSyncKey !== syncId) {
    setSyncId(currentSyncKey);
    const initial = statement.qrDesign && Array.isArray(statement.qrDesign.blocks)
      ? statement.qrDesign
      : createDefaultQrDesign({
          orgName: selectedProgram?.name || '',
          subheading: '',
          statementTitle: statement.title || 'Income & Expense Statement',
          description: statement.description || '',
          footerText: ''
        });
    setDesign(initial);
    setHistory([initial]);
    setHistoryIdx(0);
    setSelectedBlockId('statementTitle');
    setToast(null);
    // Load workspace saved templates silently
    api.get('/statements/qr-templates')
      .then(({ data }) => setSavedTemplates(data?.templates || []))
      .catch(() => {});
  }
  if (!isOpen && syncId !== '') {
    setSyncId('');
  }

  const pushDesign = (next) => {
    setDesign(next);
    setHistory((prev) => {
      const sliced = prev.slice(0, historyIdx + 1);
      const updated = [...sliced, next].slice(-30);
      setHistoryIdx(updated.length - 1);
      return updated;
    });
  };

  const handleUndo = () => {
    if (historyIdx <= 0) return;
    const nextIdx = historyIdx - 1;
    setHistoryIdx(nextIdx);
    setDesign(history[nextIdx]);
  };

  const handleRedo = () => {
    if (historyIdx >= history.length - 1) return;
    const nextIdx = historyIdx + 1;
    setHistoryIdx(nextIdx);
    setDesign(history[nextIdx]);
  };

  const updateBg = (patch) => {
    if (!design) return;
    pushDesign({ ...design, background: { ...design.background, ...patch } });
  };

  const updateQr = (patch) => {
    if (!design) return;
    pushDesign({ ...design, qr: { ...design.qr, ...patch } });
  };

  const updateBlock = (id, patch) => {
    if (!design) return;
    pushDesign({
      ...design,
      blocks: design.blocks.map((b) => (b.id === id ? { ...b, ...patch } : b))
    });
  };

  const moveBlock = (id, offsetX, offsetY) => {
    setDesign((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) => (b.id === id ? { ...b, offsetX, offsetY } : b))
    }));
  };

  const addCustomTextBlock = () => {
    if (!design) return;
    const newId = `custom-${Date.now()}`;
    const newBlock = makeTextBlock(newId, {
      label: 'Custom Text',
      text: 'Custom Text',
      visible: true,
      placement: 'bottom',
      fontSize: 13,
      color: '#FFFFFF'
    });
    pushDesign({ ...design, blocks: [...design.blocks, newBlock] });
    setSelectedBlockId(newId);
  };

  const removeTextBlock = (id) => {
    if (!design) return;
    pushDesign({ ...design, blocks: design.blocks.filter((b) => b.id !== id) });
    if (selectedBlockId === id) setSelectedBlockId('statementTitle');
  };

  const handleResetDefault = () => {
    if (!window.confirm('Reset QR Poster to the default Reference Aurora design?')) return;
    const fresh = createDefaultQrDesign({
      orgName: selectedProgram?.name || '',
      subheading: '',
      statementTitle: statement?.title || 'Income & Expense Statement',
      description: statement?.description || '',
      footerText: ''
    });
    pushDesign(fresh);
    showToast('Reset to default reference design.');
  };

  // Permanent asset upload to MongoDB (logo or background image)
  const handleAssetUpload = async (e, kind) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      showToast('Image too large. Max 3 MB allowed.', 'error');
      return;
    }
    setUploadingAsset(kind);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('kind', kind);
      const { data } = await api.post('/statements/qr-asset', fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      if (kind === 'logo') {
        updateQr({ logoMode: 'custom', customLogoUrl: data.url });
        showToast('Custom centre logo uploaded & saved permanently!');
      } else {
        updateBg({ mode: 'image', imageUrl: data.url });
        showToast('Background image uploaded & saved permanently!');
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Upload failed', 'error');
    } finally {
      setUploadingAsset('');
    }
  };

  // Persist design to statement (NEVER alters shareToken or link!)
  const handleSaveDesign = async () => {
    if (!statement?._id || !design) return;
    setSaving(true);
    try {
      const { data } = await api.put(`/statements/${statement._id}/qr-design`, { qrDesign: design });
      if (typeof onDesignSaved === 'function') onDesignSaved(data.statement);
      showToast('QR Poster Design saved permanently! Destination link unchanged.');
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to save design', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTemplate = async (asDefault = false) => {
    const name = templateName.trim() || (asDefault ? 'Default Poster Template' : '');
    if (!name) {
      showToast('Enter a template name first.', 'error');
      return;
    }
    try {
      const { data } = await api.post('/statements/qr-templates', { name, design, isDefault: asDefault });
      setTemplateName('');
      const listRes = await api.get('/statements/qr-templates');
      setSavedTemplates(listRes.data?.templates || []);
      showToast(data.message || 'Template saved!');
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to save template', 'error');
    }
  };

  const handleDeleteTemplate = async (id) => {
    if (!window.confirm('Delete this saved template?')) return;
    try {
      await api.delete(`/statements/qr-templates/${id}`);
      setSavedTemplates((prev) => prev.filter((t) => t._id !== id));
      showToast('Template deleted.');
    } catch (err) {
      showToast(err.response?.data?.message || 'Delete failed', 'error');
    }
  };

  // Readability check
  const readability = useMemo(() => validateQrReadability(design), [design]);

  const currentPreset = useMemo(() => {
    const base = EXPORT_PRESETS.find((p) => p.id === exportPreset) || EXPORT_PRESETS[0];
    if (exportPreset === 'custom') {
      return {
        ...base,
        width: Math.max(400, Math.min(4800, Number(customW) || 1200)),
        height: Math.max(400, Math.min(4800, Number(customH) || 1500))
      };
    }
    return base;
  }, [exportPreset, customW, customH]);

  const waitImagesReady = async (rootEl) => {
    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch { /* ignore */ }
    }
    const imgs = Array.from(rootEl?.querySelectorAll('img') || []);
    await Promise.all(
      imgs.map((img) => new Promise((res) => {
        if (img.complete && img.naturalWidth > 0) return res();
        img.addEventListener('load', res, { once: true });
        img.addEventListener('error', res, { once: true });
        setTimeout(res, 4000);
      }))
    );
  };

  const safeFilename = String(statement?.title || 'statement').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32);

  // High-res Export Engine (QR Only OR Complete Poster in PNG / JPG / SVG / PDF)
  const handleExport = async (format, mode = 'poster') => {
    if (!design) return;
    if (readability.score === 'critical') {
      const ok = window.confirm('Warning: QR readability check flagged a potential scan issue. Continue exporting anyway?');
      if (!ok) return;
    }

    setExporting(`${mode}-${format}`);
    try {
      // QR ONLY exports directly from crisp `qr-code-styling` vector engine!
      if (mode === 'qr') {
        const size = exportPreset === 'custom' ? Math.max(400, Math.min(4000, Number(customW) || 1200)) : 1400;
        const qrInst = previewCanvasRef.current?.createHighResQrInstance(size);
        if (!qrInst) throw new Error('QR renderer not ready');
        const ext = format === 'jpg' ? 'jpeg' : format;
        await qrInst.download({ name: `QR_${safeFilename}`, extension: ext });
        showToast(`QR Code exported as ${format.toUpperCase()}!`);
        return;
      }

      // COMPLETE POSTER exports from the exact Live Preview DOM scaled precisely to preset resolution
      const el = exportCanvasRef.current?.getPosterElement();
      if (!el) throw new Error('Poster canvas not ready');
      await waitImagesReady(el);

      if (format === 'svg') {
        const qrInst = previewCanvasRef.current?.createHighResQrInstance(1000);
        if (qrInst) {
          await qrInst.download({ name: `Poster_QR_${safeFilename}`, extension: 'svg' });
          showToast('Vector SVG exported!');
        }
        return;
      }

      const targetW = currentPreset.width;
      const targetH = currentPreset.height;
      const scale = Math.min(5, Math.max(2, targetW / 540));

      const canvas = await html2canvas(el, {
        scale,
        useCORS: true,
        allowTaint: false,
        logging: false,
        backgroundColor: design.background?.solidColor || '#1E1B8B'
      });

      if (format === 'pdf') {
        const isA4 = exportPreset === 'a4-print';
        const pdfW = isA4 ? 210 : Math.round((targetW / 300) * 25.4);
        const pdfH = isA4 ? 297 : Math.round((targetH / 300) * 25.4);
        const pdf = new jsPDF({
          orientation: pdfW > pdfH ? 'landscape' : 'portrait',
          unit: 'mm',
          format: isA4 ? 'a4' : [pdfW, pdfH],
          compress: true
        });
        const imgData = canvas.toDataURL('image/jpeg', 0.96);
        const ratio = canvas.width / canvas.height;
        let dw = pdfW;
        let dh = dw / ratio;
        if (dh > pdfH) {
          dh = pdfH;
          dw = dh * ratio;
        }
        pdf.addImage(imgData, 'JPEG', (pdfW - dw) / 2, (pdfH - dh) / 2, dw, dh, undefined, 'FAST');
        downloadBlob(pdf.output('blob'), `QR_Poster_${safeFilename}.pdf`);
        showToast('Print-ready PDF downloaded!');
        return;
      }

      const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
      canvas.toBlob((blob) => {
        if (blob) {
          downloadBlob(blob, `QR_Poster_${safeFilename}_${targetW}x${targetH}.${format}`);
          showToast(`Poster exported (${targetW}×${targetH} ${format.toUpperCase()})!`);
        }
      }, mime, 0.98);
    } catch (err) {
      showToast('Export failed: ' + (err.message || 'Error'), 'error');
    } finally {
      setExporting('');
    }
  };

  const handleWhatsAppShare = async () => {
    const msg = `*${selectedProgram?.name || ''}*\n*${statement?.title || ''}*\nPublic Financial Statement (Read Only)\n\n${publicUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  if (!isOpen || !design) return null;

  const selectedBlock = design.blocks?.find((b) => b.id === selectedBlockId) || design.blocks?.[0];
  const posterAspectH = exportPreset === 'instagram-story' ? 960 : 675;
  const effectivePreviewZoom = previewMode === 'mobile' ? Math.min(zoom, 0.56) : zoom;

  return (
    <div
      className="no-print"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100010,
        background: 'var(--modal-backdrop)',
        backdropFilter: 'blur(12px)',
        padding: fullScreen ? '0' : '0.6rem',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      }}
    >
      {toast && (
        <div style={{ position: 'fixed', top: '1rem', right: '1rem', zIndex: 100030, background: toast.type === 'error' ? '#DC2626' : '#059669', color: '#FFF', padding: '0.65rem 1.1rem', borderRadius: '10px', fontSize: '0.8rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.45rem', boxShadow: '0 10px 28px rgba(0,0,0,0.35)' }}>
          {toast.type === 'error' ? <AlertCircle size={15} /> : <CheckCircle2 size={15} />} {toast.msg}
        </div>
      )}

      <div
        style={{
          flex: 1,
          maxWidth: fullScreen ? '100%' : '1360px',
          width: '100%',
          margin: '0 auto',
          background: 'var(--modal-surface)',
          border: fullScreen ? 'none' : '1px solid var(--glass-border)',
          borderRadius: fullScreen ? '0' : '16px',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          color: 'var(--text-primary)'
        }}
      >
        {/* Top Studio Toolbar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem', padding: '0.75rem 1rem', background: 'var(--modal-header-bg)', borderBottom: '1px solid var(--glass-border)' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Palette size={18} style={{ color: 'var(--primary)' }} /> QR Code Poster Designer
            </h3>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
              {statement?.title} • Design updates never alter the QR link
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="btn-icon" style={{ width: '32px', height: '32px' }} onClick={handleUndo} disabled={historyIdx <= 0} title="Undo">
              <Undo2 size={15} />
            </button>
            <button type="button" className="btn-icon" style={{ width: '32px', height: '32px' }} onClick={handleRedo} disabled={historyIdx >= history.length - 1} title="Redo">
              <Redo2 size={15} />
            </button>
            <button type="button" className="btn-secondary-glass" onClick={handleResetDefault} style={{ padding: '0.38rem 0.7rem', fontSize: '0.74rem' }}>
              <RotateCcw size={13} /> Reset
            </button>
            <button type="button" className="btn-gradient" onClick={handleSaveDesign} disabled={saving} style={{ padding: '0.4rem 0.95rem', fontSize: '0.78rem' }}>
              {saving ? <Loader2 size={14} className="spin" /> : <Save size={14} />}
              Save Design
            </button>
            <button type="button" className="btn-icon" style={{ width: '32px', height: '32px' }} onClick={() => setFullScreen((f) => !f)} title="Full Screen">
              {fullScreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>
            <button type="button" onClick={onClose} style={{ background: 'var(--danger-light)', border: '1px solid rgba(239,68,68,0.35)', color: 'var(--danger)', borderRadius: '8px', padding: '0.38rem', cursor: 'pointer', display: 'flex' }}>
              <X size={17} />
            </button>
          </div>
        </div>

        {/* Studio Main Split: Controls Left + Live Preview Right */}
        <div style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))', minHeight: 0, overflow: 'hidden' }}>
          {/* LEFT: Customisation Controls */}
          <div style={{ display: 'flex', flexDirection: 'column', borderRight: '1px solid var(--glass-border)', minHeight: 0, maxHeight: '100%', overflow: 'hidden' }}>
            {/* Tabs */}
            <div style={{ display: 'flex', gap: '0.25rem', padding: '0.5rem', background: 'var(--modal-subbar-bg)', borderBottom: '1px solid var(--glass-border)', overflowX: 'auto' }}>
              {[
                { id: 'text', label: 'Text', icon: Type },
                { id: 'qr', label: 'QR Style', icon: QrCode },
                { id: 'poster', label: 'Poster', icon: Palette },
                { id: 'templates', label: 'Templates', icon: LayoutTemplate },
                { id: 'export', label: 'Export', icon: Download }
              ].map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    padding: '0.42rem 0.72rem',
                    borderRadius: '8px',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '0.76rem',
                    fontWeight: '700',
                    whiteSpace: 'nowrap',
                    background: activeTab === id ? 'linear-gradient(135deg, var(--primary), var(--secondary))' : 'transparent',
                    color: activeTab === id ? '#FFF' : 'var(--text-secondary)'
                  }}
                >
                  <Icon size={13} /> {label}
                </button>
              ))}
            </div>

            {/* Active Tab Body */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '0.9rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {/* ── TAB 1: TEXT ── */}
              {activeTab === 'text' && (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.74rem', fontWeight: '800', color: 'var(--text-muted)' }}>TEXT FIELDS (CLICK OR DRAG ON PREVIEW)</span>
                    <button type="button" className="btn-secondary-glass" onClick={addCustomTextBlock} style={{ padding: '0.28rem 0.6rem', fontSize: '0.72rem' }}>
                      <Plus size={12} /> Add Text
                    </button>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    {design.blocks.map((b) => (
                      <div
                        key={b.id}
                        onClick={() => setSelectedBlockId(b.id)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                          padding: '0.42rem 0.6rem',
                          borderRadius: '8px',
                          cursor: 'pointer',
                          background: selectedBlockId === b.id ? 'var(--primary-light)' : 'var(--surface-subtle)',
                          border: `1px solid ${selectedBlockId === b.id ? 'var(--primary)' : 'var(--glass-border)'}`
                        }}
                      >
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); updateBlock(b.id, { visible: !b.visible }); }}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: b.visible ? 'var(--success)' : 'var(--text-muted)', display: 'flex', padding: 0 }}
                          title={b.visible ? 'Hide' : 'Show'}
                        >
                          {b.visible ? <Eye size={14} /> : <EyeOff size={14} />}
                        </button>
                        <span style={{ fontSize: '0.76rem', fontWeight: '700', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {b.label}: <span style={{ fontWeight: '400', color: 'var(--text-muted)' }}>{b.text || '(empty)'}</span>
                        </span>
                        {b.id.startsWith('custom-') && (
                          <button type="button" onClick={(e) => { e.stopPropagation(); removeTextBlock(b.id); }} style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', display: 'flex', padding: 0 }}>
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {selectedBlock && (
                    <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)', borderRadius: '12px', padding: '0.85rem', display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ fontSize: '0.82rem' }}>Edit: {selectedBlock.label}</strong>
                        <button type="button" onClick={() => updateBlock(selectedBlock.id, { offsetX: 0, offsetY: 0 })} style={{ background: 'none', border: 'none', color: 'var(--primary)', fontSize: '0.7rem', cursor: 'pointer', fontWeight: '700' }}>
                          Reset Position
                        </button>
                      </div>

                      <input
                        type="text"
                        className="form-input"
                        value={selectedBlock.text}
                        onChange={(e) => updateBlock(selectedBlock.id, { text: e.target.value })}
                        placeholder={`Enter ${selectedBlock.label} (EN / മലയാളം)`}
                        style={{ padding: '0.45rem 0.65rem', fontSize: '0.82rem' }}
                      />

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 78px', gap: '0.5rem' }}>
                        <select className="form-select" value={selectedBlock.fontFamily} onChange={(e) => updateBlock(selectedBlock.id, { fontFamily: e.target.value })} style={{ padding: '0.38rem 0.5rem', fontSize: '0.76rem' }}>
                          {QR_FONT_OPTIONS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
                        </select>
                        <input type="color" className="form-input" value={selectedBlock.color} onChange={(e) => updateBlock(selectedBlock.id, { color: e.target.value })} style={{ height: '34px', padding: '2px' }} />
                      </div>

                      <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
                        {[
                          { k: 'bold', icon: Bold, label: 'B' },
                          { k: 'italic', icon: Italic, label: 'I' },
                          { k: 'underline', icon: Underline, label: 'U' }
                        ].map(({ k, icon: Icon }) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => updateBlock(selectedBlock.id, { [k]: !selectedBlock[k] })}
                            className="btn-icon"
                            style={{ width: '32px', height: '32px', background: selectedBlock[k] ? 'var(--primary-light)' : undefined, color: selectedBlock[k] ? 'var(--primary)' : undefined, borderColor: selectedBlock[k] ? 'var(--primary)' : undefined }}
                          >
                            <Icon size={14} />
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => updateBlock(selectedBlock.id, { uppercase: !selectedBlock.uppercase })}
                          className="btn-icon"
                          style={{ width: '36px', height: '32px', fontSize: '0.72rem', fontWeight: '800', background: selectedBlock.uppercase ? 'var(--primary-light)' : undefined, color: selectedBlock.uppercase ? 'var(--primary)' : undefined }}
                        >
                          AA
                        </button>
                        {[
                          { id: 'left', icon: AlignLeft },
                          { id: 'center', icon: AlignCenter },
                          { id: 'right', icon: AlignRight }
                        ].map(({ id, icon: Icon }) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => updateBlock(selectedBlock.id, { align: id })}
                            className="btn-icon"
                            style={{ width: '32px', height: '32px', background: selectedBlock.align === id ? 'var(--primary-light)' : undefined, color: selectedBlock.align === id ? 'var(--primary)' : undefined }}
                          >
                            <Icon size={14} />
                          </button>
                        ))}
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem', fontSize: '0.72rem' }}>
                        <label>Size: {selectedBlock.fontSize}px
                          <input type="range" min={9} max={44} value={selectedBlock.fontSize} onChange={(e) => updateBlock(selectedBlock.id, { fontSize: Number(e.target.value) })} style={{ width: '100%' }} />
                        </label>
                        <label>Letter Spacing: {selectedBlock.letterSpacing}px
                          <input type="range" min={-1} max={8} step={0.2} value={selectedBlock.letterSpacing} onChange={(e) => updateBlock(selectedBlock.id, { letterSpacing: Number(e.target.value) })} style={{ width: '100%' }} />
                        </label>
                        <label>Line Height: {selectedBlock.lineHeight}
                          <input type="range" min={1} max={2} step={0.05} value={selectedBlock.lineHeight} onChange={(e) => updateBlock(selectedBlock.id, { lineHeight: Number(e.target.value) })} style={{ width: '100%' }} />
                        </label>
                        <label>Placement
                          <select className="form-select" value={selectedBlock.placement} onChange={(e) => updateBlock(selectedBlock.id, { placement: e.target.value })} style={{ padding: '0.28rem', fontSize: '0.74rem' }}>
                            <option value="top">Above QR</option>
                            <option value="bottom">Below QR</option>
                          </select>
                        </label>
                      </div>

                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.76rem', cursor: 'pointer' }}>
                        <input type="checkbox" checked={!!selectedBlock.isPill} onChange={(e) => updateBlock(selectedBlock.id, { isPill: e.target.checked })} />
                        Display as rounded pill badge
                      </label>
                    </div>
                  )}
                </>
              )}

              {/* ── TAB 2: QR STYLE ── */}
              {activeTab === 'qr' && (
                <>
                  {/* Readability Validator Card */}
                  <div style={{ padding: '0.65rem 0.8rem', borderRadius: '10px', fontSize: '0.74rem', background: readability.score === 'good' ? 'rgba(34,197,94,0.1)' : readability.score === 'warn' ? 'rgba(245,158,11,0.12)' : 'rgba(239,68,68,0.12)', border: `1px solid ${readability.score === 'good' ? 'rgba(34,197,94,0.35)' : readability.score === 'warn' ? 'rgba(245,158,11,0.4)' : 'rgba(239,68,68,0.4)'}` }}>
                    <div style={{ fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.35rem', color: readability.score === 'good' ? 'var(--success)' : readability.score === 'warn' ? 'var(--warning)' : 'var(--danger)' }}>
                      {readability.score === 'good' ? <ShieldCheck size={15} /> : <AlertTriangle size={15} />}
                      QR Readability: {readability.score.toUpperCase()} ({readability.minContrast.toFixed(1)}:1 contrast)
                    </div>
                    {readability.warnings.map((w, i) => <div key={i} style={{ marginTop: '3px', color: 'var(--text-secondary)' }}>• {w}</div>)}
                  </div>

                  {/* Centre Logo */}
                  <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)', borderRadius: '12px', padding: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                    <strong style={{ fontSize: '0.82rem' }}>Centre Logo</strong>
                    <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                      {[
                        { id: 'org', label: 'Org Logo' },
                        { id: 'custom', label: 'Custom Upload' },
                        { id: 'none', label: 'No Logo' }
                      ].map((m) => (
                        <button key={m.id} type="button" className={design.qr.logoMode === m.id ? 'btn-gradient' : 'btn-secondary-glass'} onClick={() => updateQr({ logoMode: m.id })} style={{ padding: '0.35rem 0.7rem', fontSize: '0.73rem' }}>
                          {m.label}
                        </button>
                      ))}
                    </div>
                    <input ref={customLogoInputRef} type="file" accept="image/png,image/jpeg,image/jpg,image/webp" onChange={(e) => handleAssetUpload(e, 'logo')} style={{ display: 'none' }} />
                    <button type="button" className="btn-secondary-glass" onClick={() => customLogoInputRef.current?.click()} disabled={uploadingAsset === 'logo'} style={{ padding: '0.38rem 0.75rem', fontSize: '0.74rem' }}>
                      {uploadingAsset === 'logo' ? <Loader2 size={13} className="spin" /> : <Upload size={13} />} Upload Custom Centre Logo
                    </button>
                    {design.qr.logoMode !== 'none' && (
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.55rem', fontSize: '0.72rem' }}>
                        <label>Logo Size: {Math.round(design.qr.logoSize * 100)}%
                          <input type="range" min={0.14} max={0.34} step={0.01} value={design.qr.logoSize} onChange={(e) => updateQr({ logoSize: Number(e.target.value) })} style={{ width: '100%' }} />
                        </label>
                        <label>Corner Radius: {design.qr.logoRadius}px
                          <input type="range" min={0} max={40} value={design.qr.logoRadius} onChange={(e) => updateQr({ logoRadius: Number(e.target.value) })} style={{ width: '100%' }} />
                        </label>
                        <label>Border Width: {design.qr.logoBorderWidth}px
                          <input type="range" min={0} max={6} value={design.qr.logoBorderWidth} onChange={(e) => updateQr({ logoBorderWidth: Number(e.target.value) })} style={{ width: '100%' }} />
                        </label>
                        <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                          <label style={{ flex: 1 }}>BG<input type="color" className="form-input" value={design.qr.logoBgColor} onChange={(e) => updateQr({ logoBgColor: e.target.value })} style={{ height: '30px', padding: '2px' }} /></label>
                          <label style={{ flex: 1 }}>Border<input type="color" className="form-input" value={design.qr.logoBorderColor} onChange={(e) => updateQr({ logoBorderColor: e.target.value })} style={{ height: '30px', padding: '2px' }} /></label>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* QR Pattern & Gradient Colors */}
                  <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)', borderRadius: '12px', padding: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.8rem', fontWeight: '700', cursor: 'pointer' }}>
                      <input type="checkbox" checked={!!design.qr.useGradient} onChange={(e) => updateQr({ useGradient: e.target.checked })} />
                      Gradient QR Colours
                    </label>
                    {design.qr.useGradient ? (
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.4rem', fontSize: '0.7rem' }}>
                        <label>Start<input type="color" className="form-input" value={design.qr.gradColor1} onChange={(e) => updateQr({ gradColor1: e.target.value })} style={{ height: '32px', padding: '2px' }} /></label>
                        <label>Middle<input type="color" className="form-input" value={design.qr.gradColor2} onChange={(e) => updateQr({ gradColor2: e.target.value })} style={{ height: '32px', padding: '2px' }} /></label>
                        <label>End<input type="color" className="form-input" value={design.qr.gradColor3} onChange={(e) => updateQr({ gradColor3: e.target.value })} style={{ height: '32px', padding: '2px' }} /></label>
                      </div>
                    ) : (
                      <label style={{ fontSize: '0.72rem' }}>QR Colour<input type="color" className="form-input" value={design.qr.fgColor} onChange={(e) => updateQr({ fgColor: e.target.value })} style={{ height: '32px', padding: '2px' }} /></label>
                    )}

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', fontSize: '0.72rem' }}>
                      <label>Dot Pattern
                        <select className="form-select" value={design.qr.dotStyle} onChange={(e) => updateQr({ dotStyle: e.target.value })} style={{ padding: '0.35rem', fontSize: '0.75rem' }}>
                          {QR_DOT_STYLES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                        </select>
                      </label>
                      <label>Corner Eye Frame
                        <select className="form-select" value={design.qr.cornerSquareStyle} onChange={(e) => updateQr({ cornerSquareStyle: e.target.value })} style={{ padding: '0.35rem', fontSize: '0.75rem' }}>
                          {QR_CORNER_SQUARE_STYLES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                        </select>
                      </label>
                      <label>Corner Dot
                        <select className="form-select" value={design.qr.cornerDotStyle} onChange={(e) => updateQr({ cornerDotStyle: e.target.value })} style={{ padding: '0.35rem', fontSize: '0.75rem' }}>
                          {QR_CORNER_DOT_STYLES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                        </select>
                      </label>
                      <label>QR Card BG
                        <input type="color" className="form-input" value={design.qr.cardBg} onChange={(e) => updateQr({ cardBg: e.target.value })} style={{ height: '32px', padding: '2px' }} />
                      </label>
                      <label>QR Size: {design.qr.size}px
                        <input type="range" min={200} max={420} value={design.qr.size} onChange={(e) => updateQr({ size: Number(e.target.value) })} style={{ width: '100%' }} />
                      </label>
                      <label>Card Radius: {design.qr.cardRadius}px
                        <input type="range" min={0} max={56} value={design.qr.cardRadius} onChange={(e) => updateQr({ cardRadius: Number(e.target.value) })} style={{ width: '100%' }} />
                      </label>
                    </div>
                  </div>
                </>
              )}

              {/* ── TAB 3: POSTER ── */}
              {activeTab === 'poster' && (
                <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)', borderRadius: '12px', padding: '0.85rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                    {[
                      { id: 'gradient', label: 'Gradient' },
                      { id: 'solid', label: 'Solid' },
                      { id: 'image', label: 'Bg Image' }
                    ].map((m) => (
                      <button key={m.id} type="button" className={design.background.mode === m.id ? 'btn-gradient' : 'btn-secondary-glass'} onClick={() => updateBg({ mode: m.id })} style={{ padding: '0.35rem 0.75rem', fontSize: '0.75rem' }}>
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {design.background.mode === 'solid' && (
                    <label style={{ fontSize: '0.72rem' }}>Background Colour
                      <input type="color" className="form-input" value={design.background.solidColor} onChange={(e) => updateBg({ solidColor: e.target.value })} style={{ height: '36px', padding: '2px' }} />
                    </label>
                  )}

                  {design.background.mode === 'gradient' && (
                    <>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '0.35rem', fontSize: '0.68rem' }}>
                        <label>C1<input type="color" className="form-input" value={design.background.gradColor1} onChange={(e) => updateBg({ gradColor1: e.target.value })} style={{ height: '32px', padding: '2px' }} /></label>
                        <label>C2<input type="color" className="form-input" value={design.background.gradColor2} onChange={(e) => updateBg({ gradColor2: e.target.value })} style={{ height: '32px', padding: '2px' }} /></label>
                        <label>Glow 1<input type="color" className="form-input" value={design.background.gradColor3} onChange={(e) => updateBg({ gradColor3: e.target.value })} style={{ height: '32px', padding: '2px' }} /></label>
                        <label>Glow 2<input type="color" className="form-input" value={design.background.gradColor4} onChange={(e) => updateBg({ gradColor4: e.target.value })} style={{ height: '32px', padding: '2px' }} /></label>
                      </div>
                      <label style={{ fontSize: '0.72rem' }}>Gradient Style
                        <select className="form-select" value={design.background.gradientType} onChange={(e) => updateBg({ gradientType: e.target.value })} style={{ padding: '0.35rem', fontSize: '0.76rem' }}>
                          <option value="aurora">Aurora Glow (Reference)</option>
                          <option value="linear">Smooth Linear</option>
                        </select>
                      </label>
                    </>
                  )}

                  {design.background.mode === 'image' && (
                    <>
                      <input ref={customBgInputRef} type="file" accept="image/png,image/jpeg,image/jpg,image/webp" onChange={(e) => handleAssetUpload(e, 'bg')} style={{ display: 'none' }} />
                      <button type="button" className="btn-secondary-glass" onClick={() => customBgInputRef.current?.click()} disabled={uploadingAsset === 'bg'} style={{ padding: '0.42rem 0.75rem', fontSize: '0.76rem' }}>
                        {uploadingAsset === 'bg' ? <Loader2 size={13} className="spin" /> : <Upload size={13} />} Upload Background Image
                      </button>
                      <label style={{ fontSize: '0.72rem' }}>Overlay Opacity: {Math.round((design.background.imageOpacity ?? 0.45) * 100)}%
                        <input type="range" min={0.1} max={1} step={0.05} value={design.background.imageOpacity ?? 0.45} onChange={(e) => updateBg({ imageOpacity: Number(e.target.value) })} style={{ width: '100%' }} />
                      </label>
                    </>
                  )}

                  <label style={{ fontSize: '0.72rem' }}>Background Pattern
                    <select className="form-select" value={design.background.pattern} onChange={(e) => updateBg({ pattern: e.target.value })} style={{ padding: '0.35rem', fontSize: '0.76rem' }}>
                      {BACKGROUND_PATTERNS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                    </select>
                  </label>

                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.78rem', cursor: 'pointer' }}>
                    <input type="checkbox" checked={design.background.sparkles !== false} onChange={(e) => updateBg({ sparkles: e.target.checked })} />
                    Show corner sparkle accents
                  </label>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', fontSize: '0.72rem' }}>
                    <label>Border Width: {design.background.borderWidth}px
                      <input type="range" min={0} max={20} value={design.background.borderWidth || 0} onChange={(e) => updateBg({ borderWidth: Number(e.target.value) })} style={{ width: '100%' }} />
                    </label>
                    <label>Border Colour
                      <input type="color" className="form-input" value={design.background.borderColor?.startsWith('#') ? design.background.borderColor : '#FFFFFF'} onChange={(e) => updateBg({ borderColor: e.target.value })} style={{ height: '30px', padding: '2px' }} />
                    </label>
                    <label>Padding Top: {design.background.paddingTop}px
                      <input type="range" min={12} max={70} value={design.background.paddingTop ?? 34} onChange={(e) => updateBg({ paddingTop: Number(e.target.value) })} style={{ width: '100%' }} />
                    </label>
                    <label>Padding Bottom: {design.background.paddingBottom}px
                      <input type="range" min={12} max={70} value={design.background.paddingBottom ?? 30} onChange={(e) => updateBg({ paddingBottom: Number(e.target.value) })} style={{ width: '100%' }} />
                    </label>
                  </div>
                </div>
              )}

              {/* ── TAB 4: TEMPLATES ── */}
              {activeTab === 'templates' && (
                <>
                  <div style={{ fontSize: '0.74rem', fontWeight: '800', color: 'var(--text-muted)' }}>BUILT-IN TEMPLATES</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.55rem' }}>
                    {Object.entries(QR_TEMPLATES).map(([id, tpl]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => pushDesign(applyTemplateToDesign(design, id))}
                        style={{
                          padding: '0.65rem',
                          borderRadius: '10px',
                          border: `2px solid ${design.templateId === id ? 'var(--primary)' : 'var(--glass-border)'}`,
                          background: 'var(--surface-subtle)',
                          cursor: 'pointer',
                          textAlign: 'left',
                          color: 'var(--text-primary)'
                        }}
                      >
                        <div style={{ height: '24px', borderRadius: '6px', marginBottom: '0.4rem', background: tpl.background.mode === 'solid' ? tpl.background.solidColor : `linear-gradient(135deg, ${tpl.background.gradColor1}, ${tpl.background.gradColor3}, ${tpl.background.gradColor4})` }} />
                        <div style={{ fontSize: '0.74rem', fontWeight: '700' }}>{tpl.name}</div>
                      </button>
                    ))}
                  </div>

                  <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)', borderRadius: '12px', padding: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                    <strong style={{ fontSize: '0.8rem' }}>Save Current Design as Template</strong>
                    <input type="text" className="form-input" placeholder="Template name..." value={templateName} onChange={(e) => setTemplateName(e.target.value)} style={{ padding: '0.42rem 0.65rem', fontSize: '0.8rem' }} />
                    <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <button type="button" className="btn-secondary-glass" onClick={() => handleSaveTemplate(false)} style={{ flex: 1, fontSize: '0.74rem', padding: '0.4rem' }}>Save Template</button>
                      <button type="button" className="btn-gradient" onClick={() => handleSaveTemplate(true)} style={{ flex: 1, fontSize: '0.74rem', padding: '0.4rem' }}><Star size={12} /> Set Default</button>
                    </div>
                  </div>

                  {savedTemplates.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                      <div style={{ fontSize: '0.74rem', fontWeight: '800', color: 'var(--text-muted)' }}>SAVED WORKSPACE TEMPLATES</div>
                      {savedTemplates.map((tpl) => (
                        <div key={tpl._id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.5rem 0.7rem', borderRadius: '8px', background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)', gap: '0.5rem' }}>
                          <button type="button" onClick={() => { pushDesign(tpl.design); showToast(`Applied "${tpl.name}"`); }} style={{ background: 'none', border: 'none', color: 'var(--text-primary)', fontWeight: '700', fontSize: '0.78rem', cursor: 'pointer', flex: 1, textAlign: 'left' }}>
                            {tpl.isDefault ? '★ ' : ''}{tpl.name}
                          </button>
                          <button type="button" onClick={() => handleDeleteTemplate(tpl._id)} style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', display: 'flex' }}>
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              {/* ── TAB 5: EXPORT ── */}
              {activeTab === 'export' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                  <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)', borderRadius: '12px', padding: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                    <label style={{ fontSize: '0.74rem', fontWeight: '800' }}>Export Size Preset</label>
                    <select className="form-select" value={exportPreset} onChange={(e) => setExportPreset(e.target.value)} style={{ padding: '0.45rem', fontSize: '0.78rem' }}>
                      {EXPORT_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                    </select>
                    {exportPreset === 'custom' && (
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                        <input type="number" className="form-input" value={customW} onChange={(e) => setCustomW(e.target.value)} placeholder="Width px" style={{ padding: '0.4rem', fontSize: '0.78rem' }} />
                        <input type="number" className="form-input" value={customH} onChange={(e) => setCustomH(e.target.value)} placeholder="Height px" style={{ padding: '0.4rem', fontSize: '0.78rem' }} />
                      </div>
                    )}
                  </div>

                  <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)', borderRadius: '12px', padding: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <strong style={{ fontSize: '0.8rem' }}>Download Complete Poster</strong>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem' }}>
                      <button type="button" className="btn-gradient" disabled={!!exporting} onClick={() => handleExport('png', 'poster')} style={{ fontSize: '0.76rem', padding: '0.48rem' }}>
                        {exporting === 'poster-png' ? <Loader2 size={13} className="spin" /> : <Download size={13} />} PNG
                      </button>
                      <button type="button" className="btn-secondary-glass" disabled={!!exporting} onClick={() => handleExport('jpg', 'poster')} style={{ fontSize: '0.76rem', padding: '0.48rem' }}>
                        {exporting === 'poster-jpg' ? <Loader2 size={13} className="spin" /> : <Download size={13} />} JPG
                      </button>
                      <button type="button" className="btn-secondary-glass" disabled={!!exporting} onClick={() => handleExport('pdf', 'poster')} style={{ fontSize: '0.76rem', padding: '0.48rem' }}>
                        {exporting === 'poster-pdf' ? <Loader2 size={13} className="spin" /> : <Download size={13} />} Print PDF
                      </button>
                      <button type="button" className="btn-secondary-glass" disabled={!!exporting} onClick={() => handleExport('svg', 'qr')} style={{ fontSize: '0.76rem', padding: '0.48rem' }}>
                        {exporting === 'qr-svg' ? <Loader2 size={13} className="spin" /> : <Download size={13} />} Vector SVG
                      </button>
                    </div>
                  </div>

                  <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)', borderRadius: '12px', padding: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <strong style={{ fontSize: '0.8rem' }}>Download QR Code Only</strong>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.4rem' }}>
                      <button type="button" className="btn-secondary-glass" disabled={!!exporting} onClick={() => handleExport('png', 'qr')} style={{ fontSize: '0.74rem', padding: '0.42rem' }}>PNG</button>
                      <button type="button" className="btn-secondary-glass" disabled={!!exporting} onClick={() => handleExport('jpg', 'qr')} style={{ fontSize: '0.74rem', padding: '0.42rem' }}>JPG</button>
                      <button type="button" className="btn-secondary-glass" disabled={!!exporting} onClick={() => handleExport('svg', 'qr')} style={{ fontSize: '0.74rem', padding: '0.42rem' }}>SVG</button>
                    </div>
                  </div>

                  <button type="button" className="btn-secondary-glass" onClick={handleWhatsAppShare} style={{ padding: '0.55rem', fontSize: '0.8rem', color: 'var(--success)' }}>
                    <Share2 size={14} /> Share Link via WhatsApp
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Live Preview Stage */}
          <div className="receipt-preview-stage" style={{ display: 'flex', flexDirection: 'column', minHeight: '380px', overflow: 'hidden' }}>
            {/* Preview Controls */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.55rem 0.9rem', background: 'var(--modal-subbar-bg)', borderBottom: '1px solid var(--glass-border)', flexWrap: 'wrap', gap: '0.4rem' }}>
              <div style={{ display: 'flex', gap: '0.35rem' }}>
                <button type="button" className={previewMode === 'desktop' ? 'btn-gradient' : 'btn-secondary-glass'} onClick={() => setPreviewMode('desktop')} style={{ padding: '0.3rem 0.6rem', fontSize: '0.72rem' }}>
                  <Monitor size={13} /> Desktop
                </button>
                <button type="button" className={previewMode === 'mobile' ? 'btn-gradient' : 'btn-secondary-glass'} onClick={() => setPreviewMode('mobile')} style={{ padding: '0.3rem 0.6rem', fontSize: '0.72rem' }}>
                  <Smartphone size={13} /> Mobile
                </button>
              </div>
              <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', fontSize: '0.74rem', fontWeight: '700' }}>
                <button type="button" className="btn-icon" style={{ width: '28px', height: '28px' }} onClick={() => setZoom((z) => Math.max(0.35, Number((z - 0.1).toFixed(2))))}><ZoomOut size={13} /></button>
                <span>{Math.round(effectivePreviewZoom * 100)}%</span>
                <button type="button" className="btn-icon" style={{ width: '28px', height: '28px' }} onClick={() => setZoom((z) => Math.min(1.25, Number((z + 0.1).toFixed(2))))}><ZoomIn size={13} /></button>
              </div>
            </div>

            {/* Centered Live Poster */}
            <div style={{ flex: 1, overflow: 'auto', display: 'flex', justifyContent: 'center', alignItems: 'flex-start', padding: '1.25rem' }}>
              <div
                style={{
                  transform: `scale(${effectivePreviewZoom})`,
                  transformOrigin: 'top center',
                  boxShadow: '0 20px 55px rgba(0,0,0,0.35)',
                  borderRadius: `${design.background?.borderRadius || 0}px`,
                  flexShrink: 0
                }}
              >
                <QrPosterCanvas
                  ref={previewCanvasRef}
                  value={publicUrl}
                  design={design}
                  orgLogo={selectedProgram?.logo || ''}
                  width={540}
                  height={posterAspectH}
                  interactiveDrag={true}
                  selectedBlockId={selectedBlockId}
                  onSelectBlock={setSelectedBlockId}
                  onMoveBlock={moveBlock}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Offscreen 1:1 unscaled canvas for exact high-resolution exports */}
      <div style={{ position: 'fixed', left: '-10000px', top: 0, pointerEvents: 'none' }}>
        <QrPosterCanvas
          ref={exportCanvasRef}
          value={publicUrl}
          design={design}
          orgLogo={selectedProgram?.logo || ''}
          width={540}
          height={posterAspectH}
        />
      </div>
    </div>
  );
};

export default QrCodeDesignerModal;
