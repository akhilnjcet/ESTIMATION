import { useState, useEffect, useMemo, useRef } from 'react';
import {
  Save, ShieldAlert, Upload, Trash2, Search, UserCheck, User,
  Eye, CheckCircle2, AlertCircle, Hash, FileText, Stamp, Sliders, Loader2,
  RotateCcw, MessageSquareQuote, RefreshCw
} from 'lucide-react';
import api from '../utils/api';
import { useProgram } from '../context/ProgramContext';
import ClassicReceipt from './ClassicReceipt';
import { PAPER_SIZES, DEFAULT_FOOTER_MESSAGES, resolveAssetUrl, formatFileSize } from '../utils/receiptHelpers';

const compressImageToDataUrl = (file, maxW = 360, keepPng = false) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = img.width > maxW ? maxW / img.width : 1;
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!keepPng) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL(keepPng ? 'image/png' : 'image/jpeg', keepPng ? 0.9 : 0.82));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
};

const normalizeClientSignatory = (sig, defaultDesignation) => {
  if (!sig || typeof sig !== 'object') {
    return { mode: 'manual', memberRef: null, name: '', memberId: '', designation: defaultDesignation, signatureUrl: '', showSignature: true };
  }
  const memberObj = sig.memberRef && typeof sig.memberRef === 'object' ? sig.memberRef : null;
  const refId = memberObj?._id || (typeof sig.memberRef === 'string' && sig.memberRef.trim() ? sig.memberRef.trim() : null) || sig.memberRefId || null;
  const rawName = sig.mode === 'member' && memberObj?.name ? memberObj.name : (sig.name || '');
  const rawMemberId = sig.mode === 'member' && memberObj?.memberId ? memberObj.memberId : (sig.memberId || '');
  const clean = (v) => {
    const s = v === null || v === undefined ? '' : String(v).trim();
    return s.toLowerCase() === 'null' || s.toLowerCase() === 'undefined' ? '' : s;
  };
  return {
    mode: sig.mode === 'member' ? 'member' : 'manual',
    memberRef: sig.mode === 'member' ? refId : null,
    name: clean(rawName),
    memberId: clean(rawMemberId),
    designation: clean(sig.designation) || defaultDesignation,
    signatureUrl: sig.signatureUrl || '',
    showSignature: sig.showSignature !== false
  };
};

const SignatoryCard = ({ title, roleKey, value, onChange, staffList, disabled, onUpload }) => {
  const [search, setSearch] = useState('');

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return staffList;
    return staffList.filter(
      (m) =>
        m.name?.toLowerCase().includes(q) ||
        m.memberId?.toLowerCase().includes(q) ||
        m.designation?.toLowerCase().includes(q)
    );
  }, [staffList, search]);

  const currentMemberId = typeof value?.memberRef === 'object' ? value.memberRef?._id : (value?.memberRef || '');

  const handleModeChange = (mode) => {
    if (mode === 'member') {
      onChange({ ...value, mode: 'member' });
    } else {
      onChange({ ...value, mode: 'manual', memberRef: null });
    }
  };

  const handleSelectMember = (memberId) => {
    const member = staffList.find((m) => m._id === memberId);
    if (member) {
      onChange({
        ...value,
        mode: 'member',
        memberRef: member._id,
        name: member.name,
        memberId: member.memberId,
        designation: value.designation || title
      });
    } else {
      onChange({ ...value, mode: 'member', memberRef: null });
    }
  };

  return (
    <div
      style={{
        background: 'var(--surface-subtle)',
        border: '1px solid var(--glass-border)',
        borderRadius: '14px',
        padding: '1.15rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.85rem'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: '800', color: 'var(--text-primary)' }}>
          {title}
        </h4>
        <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.72rem', fontWeight: '700', color: 'var(--text-secondary)', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={value?.showSignature !== false}
            disabled={disabled}
            onChange={(e) => onChange({ ...value, showSignature: e.target.checked })}
          />
          Show Signature Image
        </label>
      </div>

      {/* Mode Selector */}
      <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
        <button
          type="button"
          disabled={disabled}
          onClick={() => handleModeChange('member')}
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.35rem',
            padding: '0.45rem 0.65rem',
            borderRadius: '8px',
            border: '1px solid',
            borderColor: value?.mode === 'member' ? 'var(--primary)' : 'var(--glass-border)',
            background: value?.mode === 'member' ? 'var(--primary-light)' : 'transparent',
            color: value?.mode === 'member' ? 'var(--primary)' : 'var(--text-secondary)',
            fontSize: '0.76rem',
            fontWeight: '700',
            cursor: disabled ? 'not-allowed' : 'pointer'
          }}
        >
          <UserCheck size={14} /> From Member List
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => handleModeChange('manual')}
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.35rem',
            padding: '0.45rem 0.65rem',
            borderRadius: '8px',
            border: '1px solid',
            borderColor: value?.mode !== 'member' ? 'var(--primary)' : 'var(--glass-border)',
            background: value?.mode !== 'member' ? 'var(--primary-light)' : 'transparent',
            color: value?.mode !== 'member' ? 'var(--primary)' : 'var(--text-secondary)',
            fontSize: '0.76rem',
            fontWeight: '700',
            cursor: disabled ? 'not-allowed' : 'pointer'
          }}
        >
          <User size={14} /> Manual Entry
        </button>
      </div>

      {value?.mode === 'member' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              className="form-input"
              placeholder="Search member by name or Member ID..."
              value={search}
              disabled={disabled}
              onChange={(e) => setSearch(e.target.value)}
              style={{ paddingLeft: '2rem', fontSize: '0.8rem', padding: '0.45rem 0.65rem 0.45rem 2rem' }}
            />
          </div>
          <select
            className="form-select"
            value={currentMemberId || ''}
            disabled={disabled}
            onChange={(e) => handleSelectMember(e.target.value)}
            style={{ fontSize: '0.82rem', padding: '0.5rem 0.65rem' }}
          >
            <option value="">-- Select Member --</option>
            {filteredStaff.map((m) => (
              <option key={m._id} value={m._id}>
                {m.name} ({m.memberId}) — {m.designation}
              </option>
            ))}
          </select>
          {value?.name && (
            <div style={{ fontSize: '0.74rem', color: 'var(--success)', fontWeight: '600' }}>
              Selected: {value.name} {value.memberId ? `(${value.memberId})` : ''}
            </div>
          )}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: '0.5rem' }}>
          <div>
            <label className="form-label" style={{ fontSize: '0.72rem' }}>Full Name</label>
            <input
              type="text"
              className="form-input"
              placeholder={`Enter ${title} name`}
              value={value?.name || ''}
              disabled={disabled}
              onChange={(e) => onChange({ ...value, name: e.target.value })}
              style={{ fontSize: '0.82rem', padding: '0.45rem 0.65rem' }}
            />
          </div>
          <div>
            <label className="form-label" style={{ fontSize: '0.72rem' }}>Member ID</label>
            <input
              type="text"
              className="form-input"
              placeholder="Optional"
              value={value?.memberId || ''}
              disabled={disabled}
              onChange={(e) => onChange({ ...value, memberId: e.target.value })}
              style={{ fontSize: '0.82rem', padding: '0.45rem 0.65rem' }}
            />
          </div>
        </div>
      )}

      {/* Signature Upload */}
      <div style={{ paddingTop: '0.5rem', borderTop: '1px dashed var(--glass-border)' }}>
        <label className="form-label" style={{ fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          <Upload size={12} /> Authorised Signature Image (Optional)
        </label>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={disabled}
            onChange={(e) => onUpload(e, roleKey)}
            style={{ fontSize: '0.74rem', maxWidth: '100%' }}
          />
          {value?.signatureUrl && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: '#FDF9EE', padding: '4px 8px', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
              <img src={value.signatureUrl} alt={`${title} signature`} style={{ height: '32px', maxWidth: '90px', objectFit: 'contain' }} />
              {!disabled && (
                <button
                  type="button"
                  onClick={() => onChange({ ...value, signatureUrl: '' })}
                  style={{ background: 'none', border: 'none', color: '#DC2626', cursor: 'pointer', padding: '2px', display: 'flex' }}
                  title="Remove signature"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const FIELD_TOGGLE_OPTIONS = [
  { key: 'logo', label: 'Organisation Logo' },
  { key: 'address', label: 'Organisation Address' },
  { key: 'contactNumber', label: 'Contact Number' },
  { key: 'email', label: 'Email Address' },
  { key: 'registrationNumber', label: 'Registration / GST No.' },
  { key: 'transactionId', label: 'Transaction ID' },
  { key: 'memberId', label: 'Payer / Recipient Member ID' },
  { key: 'description', label: 'Purpose / Description' },
  { key: 'account', label: 'Account Name' },
  { key: 'paymentMethod', label: 'Payment Method' },
  { key: 'paymentReference', label: 'Payment Reference Number' },
  { key: 'pendingBalance', label: 'Pending Balance (when due)' },
  { key: 'amountInWords', label: 'Amount in Words' },
  { key: 'receiverSignature', label: "Receiver's Signature (Voucher)" },
  { key: 'footerMessage', label: 'Show Footer Section' }
];

const ReceiptSettings = () => {
  const { selectedProgram } = useProgram();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [staffList, setStaffList] = useState([]);
  const [canEdit, setCanEdit] = useState(false);
  const [seqPreview, setSeqPreview] = useState(null);
  const [previewType, setPreviewType] = useState('Income');
  const [previewCancelled, setPreviewCancelled] = useState(false);
  const [toast, setToast] = useState(null);
  const [autoSaveState, setAutoSaveState] = useState('idle'); // 'idle' | 'saving' | 'saved' | 'error'
  const [sealUploading, setSealUploading] = useState(false);
  const [sealProgress, setSealProgress] = useState(0);
  const [sealRemoving, setSealRemoving] = useState(false);
  const [sealError, setSealError] = useState('');
  const sealInputRef = useRef(null);
  const isHydratedRef = useRef(false);
  const lastSavedQuickRef = useRef('');

  const [form, setForm] = useState({
    organisationName: '',
    address: '',
    contactNumber: '',
    email: '',
    registrationNumber: '',
    logo: '',
    incomePrefix: 'INC',
    expensePrefix: 'EXP',
    financialYear: '',
    useFinancialYearRange: false,
    incomeStartNumber: 1,
    expenseStartNumber: 1,
    numberPadding: 4,
    defaultPaperSize: 'a5-landscape',
    customWidthMm: 210,
    customHeightMm: 148,
    defaultFitMode: 'fit',
    theme: 'cream',
    language: 'en',
    footerMessage: DEFAULT_FOOTER_MESSAGES.income,
    enableIncomeFooter: true,
    incomeFooterMessage: DEFAULT_FOOTER_MESSAGES.income,
    enableExpenseFooter: true,
    expenseFooterMessage: DEFAULT_FOOTER_MESSAGES.expense,
    useAcknowledgedExpenseFooter: false,
    expenseAcknowledgedFooterMessage: DEFAULT_FOOTER_MESSAGES.expenseAcknowledged,
    president: { mode: 'manual', memberRef: null, name: '', memberId: '', designation: 'President', signatureUrl: '', showSignature: true },
    secretary: { mode: 'manual', memberRef: null, name: '', memberId: '', designation: 'Secretary', signatureUrl: '', showSignature: true },
    treasurer: { mode: 'manual', memberRef: null, name: '', memberId: '', designation: 'Treasurer', signatureUrl: '', showSignature: true },
    enableDigitalSignatures: false,
    enableSeal: false,
    sealUrl: '',
    sealAssetId: null,
    sealOriginalName: '',
    sealMimeType: '',
    sealSize: 0,
    sealUpdatedAt: null,
    showSignatoryNames: true,
    showMemberId: true,
    visibleFields: {
      logo: true,
      address: true,
      contactNumber: true,
      email: false,
      registrationNumber: true,
      transactionId: true,
      memberId: true,
      category: true,
      showIncomeCategory: true,
      showExpenseCategory: true,
      description: true,
      account: true,
      paymentMethod: true,
      paymentReference: true,
      pendingBalance: true,
      amountInWords: true,
      footerMessage: true,
      receiverSignature: true
    }
  });

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    if (!selectedProgram) return;
    const loadAll = async () => {
      setLoading(true);
      try {
        const [setRes, staffRes] = await Promise.all([
          api.get('/receipts/settings'),
          api.get('/staff').catch(() => ({ data: [] }))
        ]);
        const s = setRes.data?.settings || {};
        const legacyCat = s.visibleFields?.category !== false;
        const hydratedVisible = {
          logo: true,
          address: true,
          contactNumber: true,
          email: false,
          registrationNumber: true,
          transactionId: true,
          memberId: true,
          category: legacyCat,
          description: true,
          account: true,
          paymentMethod: true,
          paymentReference: true,
          pendingBalance: true,
          amountInWords: true,
          footerMessage: true,
          receiverSignature: true,
          ...(s.visibleFields || {}),
          showIncomeCategory: s.visibleFields?.showIncomeCategory !== undefined ? s.visibleFields.showIncomeCategory : legacyCat,
          showExpenseCategory: s.visibleFields?.showExpenseCategory !== undefined ? s.visibleFields.showExpenseCategory : legacyCat
        };
        const hydratedFooterFields = {
          enableIncomeFooter: s.enableIncomeFooter !== undefined ? s.enableIncomeFooter : true,
          incomeFooterMessage: s.incomeFooterMessage !== undefined ? s.incomeFooterMessage : DEFAULT_FOOTER_MESSAGES.income,
          enableExpenseFooter: s.enableExpenseFooter !== undefined ? s.enableExpenseFooter : true,
          expenseFooterMessage: s.expenseFooterMessage !== undefined ? s.expenseFooterMessage : DEFAULT_FOOTER_MESSAGES.expense,
          useAcknowledgedExpenseFooter: !!s.useAcknowledgedExpenseFooter,
          expenseAcknowledgedFooterMessage: s.expenseAcknowledgedFooterMessage !== undefined ? s.expenseAcknowledgedFooterMessage : DEFAULT_FOOTER_MESSAGES.expenseAcknowledged
        };
        setForm((prev) => ({
          ...prev,
          ...s,
          ...hydratedFooterFields,
          president: normalizeClientSignatory(s.president, 'President'),
          secretary: normalizeClientSignatory(s.secretary, 'Secretary'),
          treasurer: normalizeClientSignatory(s.treasurer, 'Treasurer'),
          visibleFields: hydratedVisible
        }));
        lastSavedQuickRef.current = JSON.stringify({
          ...hydratedFooterFields,
          enableSeal: !!s.enableSeal,
          showIncomeCategory: hydratedVisible.showIncomeCategory,
          showExpenseCategory: hydratedVisible.showExpenseCategory
        });
        isHydratedRef.current = true;
        setSeqPreview(setRes.data?.sequencePreview || null);
        setCanEdit(!!setRes.data?.canEdit);
        setStaffList(Array.isArray(staffRes.data) ? staffRes.data : []);
      } catch (err) {
        showToast(err.response?.data?.message || 'Failed to load receipt settings', 'error');
      } finally {
        setLoading(false);
      }
    };
    loadAll();
  }, [selectedProgram]);

  const handleImageUpload = async (e, targetField) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast('File too large. Maximum allowed size is 2MB.', 'error');
      return;
    }
    try {
      const keepPng = file.type === 'image/png' || file.type === 'image/webp';
      const dataUrl = await compressImageToDataUrl(file, targetField === 'sealUrl' ? 280 : 340, keepPng);
      if (['president', 'secretary', 'treasurer'].includes(targetField)) {
        setForm((prev) => ({
          ...prev,
          [targetField]: { ...prev[targetField], signatureUrl: dataUrl }
        }));
      } else {
        setForm((prev) => ({ ...prev, [targetField]: dataUrl }));
      }
    } catch (err) {
      showToast('Image upload failed: ' + (err.message || 'Error'), 'error');
    }
    e.target.value = '';
  };

  // Dedicated permanent Organisation Seal upload / replace handler (stores original bytes in MongoDB)
  const handleSealUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !canEdit) return;

    setSealError('');
    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    const ext = (file.name || '').toLowerCase().split('.').pop();
    if (!allowedTypes.includes(String(file.type || '').toLowerCase()) && !['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
      const msg = 'Unsupported format. Please upload a PNG, JPG, JPEG, or WEBP seal image.';
      setSealError(msg);
      showToast(msg, 'error');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      const msg = 'Seal image is too large. Maximum allowed size is 3 MB.';
      setSealError(msg);
      showToast(msg, 'error');
      return;
    }

    const fd = new FormData();
    fd.append('seal', file);
    // Automatically enable seal display when uploading a fresh seal if not yet enabled
    if (!form.sealUrl && !form.enableSeal) {
      fd.append('autoEnable', 'true');
    }

    setSealUploading(true);
    setSealProgress(0);
    try {
      const { data } = await api.post('/receipts/seal', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total) {
            const pct = Math.min(99, Math.round((progressEvent.loaded * 100) / progressEvent.total));
            setSealProgress(pct);
          }
        }
      });

      setSealProgress(100);
      const updatedSettings = data.settings || {};
      setForm((prev) => ({
        ...prev,
        sealUrl: updatedSettings.sealUrl || data.seal?.url || prev.sealUrl,
        sealAssetId: updatedSettings.sealAssetId || data.seal?.assetId || null,
        sealOriginalName: updatedSettings.sealOriginalName || data.seal?.originalName || file.name,
        sealMimeType: updatedSettings.sealMimeType || data.seal?.mimeType || file.type,
        sealSize: updatedSettings.sealSize || data.seal?.size || file.size,
        sealUpdatedAt: updatedSettings.sealUpdatedAt || data.seal?.updatedAt || new Date().toISOString(),
        enableSeal: updatedSettings.enableSeal !== undefined ? updatedSettings.enableSeal : prev.enableSeal
      }));
      // Sync quick-save tracker so auto-enable does not trigger an extra redundant PUT
      if (updatedSettings.enableSeal !== undefined) {
        try {
          const parsed = JSON.parse(lastSavedQuickRef.current || '{}');
          parsed.enableSeal = !!updatedSettings.enableSeal;
          lastSavedQuickRef.current = JSON.stringify(parsed);
        } catch { /* ignore */ }
      }
      showToast('Organisation seal uploaded and saved permanently!');
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Failed to upload organisation seal.';
      setSealError(msg);
      showToast(msg, 'error');
    } finally {
      setTimeout(() => {
        setSealUploading(false);
        setSealProgress(0);
      }, 300);
    }
  };

  // Dedicated Organisation Seal permanent removal handler
  const handleRemoveSeal = async () => {
    if (!canEdit || !form.sealUrl) return;
    if (!window.confirm('Remove the saved Organisation Seal permanently from receipt settings?')) return;
    setSealRemoving(true);
    setSealError('');
    try {
      await api.delete('/receipts/seal');
      setForm((prev) => ({
        ...prev,
        sealUrl: '',
        sealAssetId: null,
        sealOriginalName: '',
        sealMimeType: '',
        sealSize: 0,
        sealUpdatedAt: null
      }));
      showToast('Organisation seal removed successfully.');
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Failed to remove organisation seal.';
      setSealError(msg);
      showToast(msg, 'error');
    } finally {
      setSealRemoving(false);
    }
  };

  // Debounced auto-save for footer messages, independent seal visibility toggle, and category visibility toggles
  useEffect(() => {
    if (!isHydratedRef.current || !canEdit || !selectedProgram) return;
    const quickPayload = {
      enableIncomeFooter: form.enableIncomeFooter !== false,
      incomeFooterMessage: form.incomeFooterMessage ?? '',
      enableExpenseFooter: form.enableExpenseFooter !== false,
      expenseFooterMessage: form.expenseFooterMessage ?? '',
      useAcknowledgedExpenseFooter: !!form.useAcknowledgedExpenseFooter,
      expenseAcknowledgedFooterMessage: form.expenseAcknowledgedFooterMessage ?? '',
      enableSeal: !!form.enableSeal,
      showIncomeCategory: form.visibleFields?.showIncomeCategory !== false,
      showExpenseCategory: form.visibleFields?.showExpenseCategory !== false
    };
    const serialized = JSON.stringify(quickPayload);
    if (serialized === lastSavedQuickRef.current) return;

    const timer = setTimeout(async () => {
      setAutoSaveState('saving');
      try {
        await api.put('/receipts/settings', {
          enableIncomeFooter: quickPayload.enableIncomeFooter,
          incomeFooterMessage: quickPayload.incomeFooterMessage,
          enableExpenseFooter: quickPayload.enableExpenseFooter,
          expenseFooterMessage: quickPayload.expenseFooterMessage,
          useAcknowledgedExpenseFooter: quickPayload.useAcknowledgedExpenseFooter,
          expenseAcknowledgedFooterMessage: quickPayload.expenseAcknowledgedFooterMessage,
          enableSeal: quickPayload.enableSeal,
          'visibleFields.showIncomeCategory': quickPayload.showIncomeCategory,
          'visibleFields.showExpenseCategory': quickPayload.showExpenseCategory
        });
        lastSavedQuickRef.current = serialized;
        setAutoSaveState('saved');
        setTimeout(() => setAutoSaveState((prev) => (prev === 'saved' ? 'idle' : prev)), 2500);
      } catch {
        setAutoSaveState('error');
      }
    }, 850);

    return () => clearTimeout(timer);
  }, [
    canEdit,
    selectedProgram,
    form.enableIncomeFooter,
    form.incomeFooterMessage,
    form.enableExpenseFooter,
    form.expenseFooterMessage,
    form.useAcknowledgedExpenseFooter,
    form.expenseAcknowledgedFooterMessage,
    form.enableSeal,
    form.visibleFields?.showIncomeCategory,
    form.visibleFields?.showExpenseCategory
  ]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    try {
      // Never send temporary blob URLs or overwrite permanent seal metadata during general settings save
      // Always normalize memberRef to string ObjectId (fixes populated object save bug!)
      const payload = {
        ...form,
        president: normalizeClientSignatory(form.president, 'President'),
        secretary: normalizeClientSignatory(form.secretary, 'Secretary'),
        treasurer: normalizeClientSignatory(form.treasurer, 'Treasurer')
      };
      delete payload.sealAssetId;
      delete payload.sealOriginalName;
      delete payload.sealMimeType;
      delete payload.sealSize;
      delete payload.sealUpdatedAt;
      if (!payload.sealUrl || String(payload.sealUrl).startsWith('blob:')) {
        delete payload.sealUrl;
      }

      const { data } = await api.put('/receipts/settings', payload);
      // Sync authoritative returned signatories & permanent seal fields from database
      if (data.settings) {
        setForm((prev) => ({
          ...prev,
          president: normalizeClientSignatory(data.settings.president, 'President'),
          secretary: normalizeClientSignatory(data.settings.secretary, 'Secretary'),
          treasurer: normalizeClientSignatory(data.settings.treasurer, 'Treasurer'),
          sealUrl: data.settings.sealUrl || '',
          sealAssetId: data.settings.sealAssetId || null,
          sealOriginalName: data.settings.sealOriginalName || '',
          sealMimeType: data.settings.sealMimeType || '',
          sealSize: data.settings.sealSize || 0,
          sealUpdatedAt: data.settings.sealUpdatedAt || null
        }));
      }
      lastSavedQuickRef.current = JSON.stringify({
        enableIncomeFooter: form.enableIncomeFooter !== false,
        incomeFooterMessage: form.incomeFooterMessage ?? '',
        enableExpenseFooter: form.enableExpenseFooter !== false,
        expenseFooterMessage: form.expenseFooterMessage ?? '',
        useAcknowledgedExpenseFooter: !!form.useAcknowledgedExpenseFooter,
        expenseAcknowledgedFooterMessage: form.expenseAcknowledgedFooterMessage ?? '',
        enableSeal: !!form.enableSeal,
        showIncomeCategory: form.visibleFields?.showIncomeCategory !== false,
        showExpenseCategory: form.visibleFields?.showExpenseCategory !== false
      });
      setAutoSaveState('saved');
      setSeqPreview(data.sequencePreview || seqPreview);
      showToast('Receipt & Signatory Settings saved successfully!');
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to save settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleResetFooters = (target = 'all') => {
    if (disabled) return;
    if (target === 'income' || target === 'all') {
      setForm((prev) => ({
        ...prev,
        enableIncomeFooter: true,
        incomeFooterMessage: DEFAULT_FOOTER_MESSAGES.income
      }));
    }
    if (target === 'expense' || target === 'all') {
      setForm((prev) => ({
        ...prev,
        enableExpenseFooter: true,
        expenseFooterMessage: DEFAULT_FOOTER_MESSAGES.expense
      }));
    }
    if (target === 'acknowledged' || target === 'all') {
      setForm((prev) => ({
        ...prev,
        expenseAcknowledgedFooterMessage: DEFAULT_FOOTER_MESSAGES.expenseAcknowledged
      }));
    }
    if (target === 'all') {
      showToast('Footer messages reset to default values.');
    }
  };

  const samplePreviewTx = useMemo(() => ({
    transactionId: 'TXN-PREVIEW-001',
    type: previewType,
    date: new Date().toISOString(),
    partyType: 'Member',
    partyName: previewType === 'Income' ? '[Sample Payer Name]' : '[Sample Payee / Vendor Name]',
    partyMember: { name: previewType === 'Income' ? '[Sample Payer Name]' : '[Sample Payee / Vendor]', memberId: 'MEM-0001' },
    category: previewType === 'Income' ? 'Sample Income Category' : 'Sample Expense Category',
    description: previewType === 'Income' ? 'Sample receipt preview description' : 'Sample voucher preview description',
    account: { name: previewType === 'Income' ? 'Cash Box' : 'Bank Account', type: previewType === 'Income' ? 'Cash' : 'Bank' },
    paymentMethod: previewType === 'Income' ? 'Cash' : 'Bank Transfer',
    paymentReference: previewType === 'Expense' ? 'UTR000000000' : '',
    amount: 12550,
    pendingAmount: 0,
    status: previewCancelled ? 'Cancelled' : 'Cleared',
    receiptNumber: previewType === 'Income'
      ? (seqPreview?.nextIncomeNumber || `${form.incomePrefix || 'INC'}-${form.financialYear || new Date().getFullYear()}-${String(form.incomeStartNumber || 1).padStart(form.numberPadding || 4, '0')}`)
      : (seqPreview?.nextExpenseNumber || `${form.expensePrefix || 'EXP'}-${form.financialYear || new Date().getFullYear()}-${String(form.expenseStartNumber || 1).padStart(form.numberPadding || 4, '0')}`)
  }), [previewType, previewCancelled, seqPreview, form.incomePrefix, form.expensePrefix, form.financialYear, form.incomeStartNumber, form.expenseStartNumber, form.numberPadding]);

  if (!selectedProgram) {
    return <div className="glass-panel" style={{ padding: '2rem' }}>Please select a workspace/program first.</div>;
  }

  if (loading) {
    return (
      <div className="glass-panel" style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>
        <Loader2 size={28} style={{ animation: 'spin 1s linear infinite', marginBottom: '0.5rem' }} />
        <div>Loading Receipt & Signatory Settings...</div>
      </div>
    );
  }

  const disabled = !canEdit;

  return (
    <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {toast && (
        <div
          style={{
            position: 'fixed',
            top: '5rem',
            right: '1.5rem',
            zIndex: 99999,
            background: toast.type === 'error' ? '#DC2626' : '#059669',
            color: '#FFF',
            padding: '0.75rem 1.25rem',
            borderRadius: '10px',
            boxShadow: '0 10px 25px rgba(0,0,0,0.35)',
            fontSize: '0.85rem',
            fontWeight: '700',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem'
          }}
        >
          {toast.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          {toast.msg}
        </div>
      )}

      {!canEdit && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.65rem',
            padding: '0.9rem 1.2rem',
            borderRadius: '12px',
            background: 'rgba(245,158,11,0.1)',
            border: '1px solid rgba(245,158,11,0.3)',
            color: '#F59E0B',
            fontWeight: '700',
            fontSize: '0.85rem'
          }}
        >
          <ShieldAlert size={18} />
          Read-Only Mode: Only authorised administrators can modify Receipt & Signatory Settings.
        </div>
      )}

      {/* 1. Organisation Header Details */}
      <div className="glass-panel" style={{ padding: '1.5rem' }}>
        <h3 style={{ margin: '0 0 1rem', fontSize: '1.05rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <FileText size={18} style={{ color: 'var(--primary)' }} />
          Organisation Details for Receipts & Vouchers
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Organisation Name</label>
            <input type="text" className="form-input" value={form.organisationName} disabled={disabled} onChange={(e) => setForm({ ...form, organisationName: e.target.value })} placeholder={selectedProgram?.name || 'Organisation Name'} />
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Registration / GST Number</label>
            <input type="text" className="form-input" value={form.registrationNumber} disabled={disabled} onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })} placeholder="e.g. REG/2026/001" />
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Contact Number</label>
            <input type="text" className="form-input" value={form.contactNumber} disabled={disabled} onChange={(e) => setForm({ ...form, contactNumber: e.target.value })} placeholder={selectedProgram?.phone || '+91 ...'} />
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Email Address</label>
            <input type="email" className="form-input" value={form.email} disabled={disabled} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder={selectedProgram?.email || 'contact@org.com'} />
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem', marginTop: '1rem' }}>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Organisation Address</label>
            <textarea className="form-textarea" rows="2" value={form.address} disabled={disabled} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder={selectedProgram?.address || 'Full address'} />
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Organisation Logo (Optional)</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <input type="file" accept="image/*" disabled={disabled} onChange={(e) => handleImageUpload(e, 'logo')} style={{ fontSize: '0.8rem' }} />
              {form.logo && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: '#FDF9EE', padding: '4px 8px', borderRadius: '6px' }}>
                  <img src={form.logo} alt="Logo" style={{ height: '36px', maxWidth: '72px', objectFit: 'contain' }} />
                  {!disabled && (
                    <button type="button" onClick={() => setForm({ ...form, logo: '' })} style={{ background: 'none', border: 'none', color: '#DC2626', cursor: 'pointer' }}>
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 2. Automatic Numbering */}
      <div className="glass-panel" style={{ padding: '1.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
          <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Hash size={18} style={{ color: 'var(--primary)' }} />
            Automatic Sequential Receipt & Voucher Numbering
          </h3>
          {seqPreview && (
            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', fontSize: '0.78rem', fontWeight: '700' }}>
              <span className="badge badge-success">Next Income: {seqPreview.nextIncomeNumber}</span>
              <span className="badge badge-danger">Next Expense: {seqPreview.nextExpenseNumber}</span>
            </div>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '1rem' }}>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Income Receipt Prefix</label>
            <input type="text" className="form-input" value={form.incomePrefix} disabled={disabled} onChange={(e) => setForm({ ...form, incomePrefix: e.target.value.toUpperCase() })} placeholder="INC" />
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Expense Voucher Prefix</label>
            <input type="text" className="form-input" value={form.expensePrefix} disabled={disabled} onChange={(e) => setForm({ ...form, expensePrefix: e.target.value.toUpperCase() })} placeholder="EXP" />
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Financial Year (blank = auto)</label>
            <input type="text" className="form-input" value={form.financialYear} disabled={disabled} onChange={(e) => setForm({ ...form, financialYear: e.target.value })} placeholder="e.g. 2026 or 2026-27" />
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Income Start Number</label>
            <input type="number" min={1} className="form-input" value={form.incomeStartNumber} disabled={disabled} onChange={(e) => setForm({ ...form, incomeStartNumber: Number(e.target.value) })} />
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Expense Start Number</label>
            <input type="number" min={1} className="form-input" value={form.expenseStartNumber} disabled={disabled} onChange={(e) => setForm({ ...form, expenseStartNumber: Number(e.target.value) })} />
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Number Digits (Padding)</label>
            <select className="form-select" value={form.numberPadding} disabled={disabled} onChange={(e) => setForm({ ...form, numberPadding: Number(e.target.value) })}>
              <option value={3}>3 (001)</option>
              <option value={4}>4 (0001)</option>
              <option value={5}>5 (00001)</option>
              <option value={6}>6 (000001)</option>
            </select>
          </div>
        </div>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.9rem', fontSize: '0.82rem', cursor: 'pointer' }}>
          <input type="checkbox" checked={!!form.useFinancialYearRange} disabled={disabled} onChange={(e) => setForm({ ...form, useFinancialYearRange: e.target.checked })} />
          Use Indian Financial Year format (e.g. 2026-27) when Financial Year field is blank
        </label>
      </div>

      {/* 3. Signatory Management */}
      <div className="glass-panel" style={{ padding: '1.5rem' }}>
        <h3 style={{ margin: '0 0 0.4rem', fontSize: '1.05rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <UserCheck size={18} style={{ color: 'var(--primary)' }} />
          Signatory Management (Office Bearers)
        </h3>
        <p style={{ margin: '0 0 1.15rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          Changing office bearers here only applies to <strong>future</strong> receipts. Previously issued receipts preserve their historical signatories.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
          <SignatoryCard
            title="Secretary"
            roleKey="secretary"
            value={form.secretary}
            onChange={(val) => setForm({ ...form, secretary: val })}
            staffList={staffList}
            disabled={disabled}
            onUpload={handleImageUpload}
          />
          <SignatoryCard
            title="President"
            roleKey="president"
            value={form.president}
            onChange={(val) => setForm({ ...form, president: val })}
            staffList={staffList}
            disabled={disabled}
            onUpload={handleImageUpload}
          />
          <SignatoryCard
            title="Treasurer"
            roleKey="treasurer"
            value={form.treasurer}
            onChange={(val) => setForm({ ...form, treasurer: val })}
            staffList={staffList}
            disabled={disabled}
            onUpload={handleImageUpload}
          />
        </div>

        {/* Global Signature & Seal Controls */}
        <div style={{ marginTop: '1.25rem', paddingTop: '1.15rem', borderTop: '1px solid var(--glass-border)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem', alignItems: 'start' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', fontWeight: '600', cursor: 'pointer' }}>
              <input type="checkbox" checked={!!form.enableDigitalSignatures} disabled={disabled} onChange={(e) => setForm({ ...form, enableDigitalSignatures: e.target.checked })} />
              Enable Digital Signature Images (when off, leaves handwritten space)
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', fontWeight: '600', cursor: 'pointer' }}>
              <input type="checkbox" checked={!!form.showSignatoryNames} disabled={disabled} onChange={(e) => setForm({ ...form, showSignatoryNames: e.target.checked })} />
              Show Signatory Names below signature lines
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', fontWeight: '600', cursor: 'pointer' }}>
              <input type="checkbox" checked={!!form.showMemberId} disabled={disabled} onChange={(e) => setForm({ ...form, showMemberId: e.target.checked })} />
              Show Signatory Member ID
            </label>
          </div>

          <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)', borderRadius: '12px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.86rem', fontWeight: '800', cursor: disabled ? 'not-allowed' : 'pointer' }}>
                <input
                  type="checkbox"
                  checked={!!form.enableSeal}
                  disabled={disabled}
                  onChange={(e) => setForm({ ...form, enableSeal: e.target.checked })}
                />
                <Stamp size={15} style={{ color: 'var(--warning)' }} /> Enable Organisation Seal
              </label>
              <span style={{ fontSize: '0.68rem', color: form.sealUrl ? 'var(--success)' : 'var(--text-muted)', fontWeight: '700' }}>
                {form.sealUrl ? 'Stored permanently' : 'No seal uploaded'}
              </span>
            </div>

            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
              Disabling hides the seal on receipts without deleting your uploaded image. Supports PNG (transparent), JPG, JPEG &amp; WEBP up to 3 MB.
            </div>

            {/* Hidden file input triggered by Upload / Replace buttons */}
            <input
              ref={sealInputRef}
              type="file"
              accept="image/png,image/jpeg,image/jpg,image/webp"
              disabled={disabled || sealUploading || sealRemoving}
              onChange={handleSealUpload}
              style={{ display: 'none' }}
            />

            {/* Saved Seal Preview Box (checkerboard shows PNG transparency clearly) */}
            {form.sealUrl && resolveAssetUrl(form.sealUrl) && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap', padding: '0.65rem', borderRadius: '10px', border: '1px solid var(--glass-border)', background: 'var(--bg-card-solid)' }}>
                <div
                  style={{
                    width: '84px',
                    height: '84px',
                    borderRadius: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '6px',
                    flexShrink: 0,
                    backgroundColor: '#FFFFFF',
                    backgroundImage: 'linear-gradient(45deg, #e5e7eb 25%, transparent 25%), linear-gradient(-45deg, #e5e7eb 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e5e7eb 75%), linear-gradient(-45deg, transparent 75%, #e5e7eb 75%)',
                    backgroundSize: '12px 12px',
                    backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0px',
                    opacity: form.enableSeal ? 1 : 0.45
                  }}
                >
                  <img
                    src={resolveAssetUrl(form.sealUrl)}
                    alt="Saved Organisation Seal"
                    {...(!form.sealUrl.startsWith('data:') ? { crossOrigin: 'anonymous' } : {})}
                    style={{ maxWidth: '100%', maxHeight: '100%', width: 'auto', height: 'auto', objectFit: 'contain' }}
                  />
                </div>
                <div style={{ flex: 1, minWidth: '140px', fontSize: '0.75rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  <div style={{ fontWeight: '700', color: 'var(--text-primary)', wordBreak: 'break-word' }}>
                    {form.sealOriginalName || 'Organisation Seal'}
                  </div>
                  {(form.sealMimeType || form.sealSize > 0) && (
                    <div style={{ color: 'var(--text-muted)' }}>
                      {form.sealMimeType ? form.sealMimeType.replace('image/', '').toUpperCase() : ''}
                      {form.sealMimeType && form.sealSize > 0 ? ' • ' : ''}
                      {formatFileSize(form.sealSize)}
                    </div>
                  )}
                  {form.sealUpdatedAt && (
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.68rem' }}>
                      Saved: {new Date(form.sealUpdatedAt).toLocaleString('en-GB')}
                    </div>
                  )}
                  {!form.enableSeal && (
                    <div style={{ color: 'var(--warning)', fontWeight: '700', fontSize: '0.7rem' }}>
                      Hidden on receipts (toggle above to show)
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Upload Progress Bar */}
            {sealUploading && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', fontWeight: '700', color: 'var(--primary)' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> Uploading &amp; saving permanently...
                  </span>
                  <span>{sealProgress}%</span>
                </div>
                <div style={{ height: '6px', borderRadius: '99px', background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${sealProgress}%`, background: 'linear-gradient(90deg, var(--primary), var(--secondary))', transition: 'width 0.15s ease' }} />
                </div>
              </div>
            )}

            {/* Upload Error Message */}
            {sealError && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.75rem', fontWeight: '600', color: '#F87171', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)', padding: '0.45rem 0.65rem', borderRadius: '8px' }}>
                <AlertCircle size={14} style={{ flexShrink: 0 }} />
                <span>{sealError}</span>
              </div>
            )}

            {/* Action Buttons: Upload / Replace / Remove (Admin Only) */}
            {!disabled && (
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={form.sealUrl ? 'btn-secondary-glass' : 'btn-gradient'}
                  disabled={sealUploading || sealRemoving}
                  onClick={() => sealInputRef.current?.click()}
                  style={{ padding: '0.45rem 0.9rem', fontSize: '0.78rem' }}
                >
                  {form.sealUrl ? <RefreshCw size={14} /> : <Upload size={14} />}
                  {form.sealUrl ? 'Replace Seal' : 'Upload Seal'}
                </button>
                {form.sealUrl && (
                  <button
                    type="button"
                    className="btn-secondary-glass"
                    disabled={sealUploading || sealRemoving}
                    onClick={handleRemoveSeal}
                    style={{ padding: '0.45rem 0.85rem', fontSize: '0.78rem', color: '#F87171', borderColor: 'rgba(239,68,68,0.35)' }}
                  >
                    {sealRemoving ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Trash2 size={14} />}
                    {sealRemoving ? 'Removing...' : 'Remove Seal'}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4. Separate Footer Messages & Greetings (Income vs Expense) */}
      <div className="glass-panel" style={{ padding: '1.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <MessageSquareQuote size={18} style={{ color: 'var(--primary)' }} />
              Footer Message Settings (Income & Expense)
            </h3>
            <p style={{ margin: '0.25rem 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              Independent italic serif messages positioned below the Secretary, President & Treasurer signatures. Supports English & Malayalam. Changes preview live and auto-save.
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            {autoSaveState === 'saving' && (
              <span className="badge badge-info" style={{ fontSize: '0.72rem' }}>
                <Loader2 size={12} style={{ animation: 'spin 1s linear infinite' }} /> Auto-saving...
              </span>
            )}
            {autoSaveState === 'saved' && (
              <span className="badge badge-success" style={{ fontSize: '0.72rem' }}>
                <CheckCircle2 size={12} /> Auto-saved
              </span>
            )}
            {autoSaveState === 'error' && (
              <span className="badge badge-danger" style={{ fontSize: '0.72rem' }}>
                <AlertCircle size={12} /> Save failed — click Save
              </span>
            )}
            {!disabled && (
              <button
                type="button"
                className="btn-secondary-glass"
                onClick={() => handleResetFooters('all')}
                style={{ padding: '0.4rem 0.85rem', fontSize: '0.76rem' }}
              >
                <RotateCcw size={13} /> Reset All to Default
              </button>
            )}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '1rem' }}>
          {/* Income Receipt Greeting */}
          <div style={{ background: 'rgba(34,197,94,0.05)', border: '1px solid rgba(34,197,94,0.22)', borderRadius: '12px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.88rem', fontWeight: '800', color: 'var(--success)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={form.enableIncomeFooter !== false}
                  disabled={disabled}
                  onChange={(e) => setForm({ ...form, enableIncomeFooter: e.target.checked })}
                />
                Enable Income Greeting
              </label>
              {!disabled && (
                <button
                  type="button"
                  onClick={() => handleResetFooters('income')}
                  style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', fontSize: '0.72rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontWeight: '600' }}
                >
                  <RotateCcw size={12} /> Reset
                </button>
              )}
            </div>
            <textarea
              className="form-textarea"
              rows="2"
              disabled={disabled || form.enableIncomeFooter === false}
              value={form.incomeFooterMessage}
              onChange={(e) => setForm({ ...form, incomeFooterMessage: e.target.value })}
              placeholder={DEFAULT_FOOTER_MESSAGES.income}
              style={{ fontStyle: 'italic', fontSize: '0.85rem', opacity: form.enableIncomeFooter === false ? 0.5 : 1 }}
            />
            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
              Default: “{DEFAULT_FOOTER_MESSAGES.income}”
            </span>
          </div>

          {/* Expense Payment Voucher Footer */}
          <div style={{ background: 'rgba(239,68,68,0.05)', border: '1px solid rgba(239,68,68,0.22)', borderRadius: '12px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.88rem', fontWeight: '800', color: 'var(--danger)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={form.enableExpenseFooter !== false}
                  disabled={disabled}
                  onChange={(e) => setForm({ ...form, enableExpenseFooter: e.target.checked })}
                />
                Enable Expense Footer
              </label>
              {!disabled && (
                <button
                  type="button"
                  onClick={() => handleResetFooters('expense')}
                  style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', fontSize: '0.72rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontWeight: '600' }}
                >
                  <RotateCcw size={12} /> Reset
                </button>
              )}
            </div>
            <textarea
              className="form-textarea"
              rows="2"
              disabled={disabled || form.enableExpenseFooter === false}
              value={form.expenseFooterMessage}
              onChange={(e) => setForm({ ...form, expenseFooterMessage: e.target.value })}
              placeholder={DEFAULT_FOOTER_MESSAGES.expense}
              style={{ fontStyle: 'italic', fontSize: '0.85rem', opacity: form.enableExpenseFooter === false || form.useAcknowledgedExpenseFooter ? 0.55 : 1 }}
            />
            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
              Default: “{DEFAULT_FOOTER_MESSAGES.expense}”
            </span>

            {/* Acknowledged Payment Message Option */}
            <div style={{ marginTop: '0.35rem', paddingTop: '0.65rem', borderTop: '1px dashed var(--glass-border)', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-primary)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={!!form.useAcknowledgedExpenseFooter}
                    disabled={disabled || form.enableExpenseFooter === false}
                    onChange={(e) => setForm({ ...form, useAcknowledgedExpenseFooter: e.target.checked })}
                  />
                  Use Acknowledged Payment Message
                </label>
                {!disabled && (
                  <button
                    type="button"
                    onClick={() => handleResetFooters('acknowledged')}
                    style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', fontSize: '0.7rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.2rem', fontWeight: '600' }}
                  >
                    <RotateCcw size={11} /> Reset
                  </button>
                )}
              </div>
              <input
                type="text"
                className="form-input"
                disabled={disabled || form.enableExpenseFooter === false}
                value={form.expenseAcknowledgedFooterMessage}
                onChange={(e) => setForm({ ...form, expenseAcknowledgedFooterMessage: e.target.value })}
                placeholder={DEFAULT_FOOTER_MESSAGES.expenseAcknowledged}
                style={{ fontStyle: 'italic', fontSize: '0.8rem', padding: '0.42rem 0.65rem', opacity: form.enableExpenseFooter === false ? 0.5 : 1 }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* 5. Theme, Language, Paper Size & Optional Field Visibility */}
      <div className="glass-panel" style={{ padding: '1.5rem' }}>
        <h3 style={{ margin: '0 0 1rem', fontSize: '1.05rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Sliders size={18} style={{ color: 'var(--primary)' }} />
          Appearance, Paper Size & Optional Fields
        </h3>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Receipt Theme</label>
            <select className="form-select" value={form.theme} disabled={disabled} onChange={(e) => setForm({ ...form, theme: e.target.value })}>
              <option value="cream">Classic Cream / Ivory</option>
              <option value="white">Classic White</option>
            </select>
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Language</label>
            <select className="form-select" value={form.language} disabled={disabled} onChange={(e) => setForm({ ...form, language: e.target.value })}>
              <option value="en">English</option>
              <option value="ml">Malayalam (മലയാളം)</option>
              <option value="bilingual">Bilingual (English + Malayalam)</option>
            </select>
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Default Paper Size</label>
            <select className="form-select" value={form.defaultPaperSize} disabled={disabled} onChange={(e) => setForm({ ...form, defaultPaperSize: e.target.value })}>
              {Object.values(PAPER_SIZES).map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Default Scale Mode</label>
            <select className="form-select" value={form.defaultFitMode} disabled={disabled} onChange={(e) => setForm({ ...form, defaultFitMode: e.target.value })}>
              <option value="fit">Fit to Page</option>
              <option value="actual">Actual Size</option>
            </select>
          </div>
        </div>

        {form.defaultPaperSize === 'custom' && (
          <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
            <div className="form-group" style={{ margin: 0, width: '140px' }}>
              <label className="form-label">Custom Width (mm)</label>
              <input type="number" min={100} max={420} className="form-input" value={form.customWidthMm} disabled={disabled} onChange={(e) => setForm({ ...form, customWidthMm: Number(e.target.value) })} />
            </div>
            <div className="form-group" style={{ margin: 0, width: '140px' }}>
              <label className="form-label">Custom Height (mm)</label>
              <input type="number" min={80} max={420} className="form-input" value={form.customHeightMm} disabled={disabled} onChange={(e) => setForm({ ...form, customHeightMm: Number(e.target.value) })} />
            </div>
          </div>
        )}

        {/* Prominent Optional Category Visibility Controls */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.85rem', marginBottom: '1.15rem', padding: '0.9rem', borderRadius: '12px', background: 'rgba(59,130,246,0.06)', border: '1px solid rgba(59,130,246,0.22)' }}>
          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', cursor: 'pointer', fontSize: '0.84rem', fontWeight: '700' }}>
            <span>Show Category on <strong>Income Receipts</strong></span>
            <input
              type="checkbox"
              checked={form.visibleFields?.showIncomeCategory !== false}
              disabled={disabled}
              onChange={(e) =>
                setForm({
                  ...form,
                  visibleFields: { ...form.visibleFields, showIncomeCategory: e.target.checked }
                })
              }
            />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', cursor: 'pointer', fontSize: '0.84rem', fontWeight: '700' }}>
            <span>Show Category on <strong>Expense Vouchers</strong></span>
            <input
              type="checkbox"
              checked={form.visibleFields?.showExpenseCategory !== false}
              disabled={disabled}
              onChange={(e) =>
                setForm({
                  ...form,
                  visibleFields: { ...form.visibleFields, showExpenseCategory: e.target.checked }
                })
              }
            />
          </label>
        </div>

        <label className="form-label" style={{ marginBottom: '0.5rem' }}>Show / Hide Individual Receipt Fields</label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '0.55rem' }}>
          {FIELD_TOGGLE_OPTIONS.map(({ key, label }) => (
            <label
              key={key}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.45rem 0.65rem',
                borderRadius: '8px',
                background: 'var(--surface-subtle)',
                border: '1px solid var(--glass-border)',
                fontSize: '0.78rem',
                cursor: 'pointer'
              }}
            >
              <input
                type="checkbox"
                checked={form.visibleFields?.[key] !== false}
                disabled={disabled}
                onChange={(e) =>
                  setForm({
                    ...form,
                    visibleFields: { ...form.visibleFields, [key]: e.target.checked }
                  })
                }
              />
              {label}
            </label>
          ))}
        </div>
      </div>

      {/* Save Button */}
      {canEdit && (
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn-gradient" disabled={saving} style={{ padding: '0.85rem 2.2rem', fontSize: '0.92rem' }}>
            {saving ? <Loader2 size={18} style={{ animation: 'spin 1s linear infinite' }} /> : <Save size={18} />}
            {saving ? 'Saving Settings...' : 'Save & Update Receipt Settings'}
          </button>
        </div>
      )}

      {/* 5. Live Receipt Preview */}
      <div className="glass-panel" style={{ padding: '1.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
          <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Eye size={18} style={{ color: 'var(--primary)' }} />
            Live Receipt Preview
          </h3>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setPreviewType('Income')}
              className={previewType === 'Income' ? 'btn-gradient' : 'btn-secondary-glass'}
              style={{ padding: '0.4rem 0.9rem', fontSize: '0.78rem' }}
            >
              Income Receipt
            </button>
            <button
              type="button"
              onClick={() => setPreviewType('Expense')}
              className={previewType === 'Expense' ? 'btn-gradient' : 'btn-secondary-glass'}
              style={{ padding: '0.4rem 0.9rem', fontSize: '0.78rem' }}
            >
              Payment Voucher
            </button>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.76rem', color: 'var(--text-secondary)', cursor: 'pointer', marginLeft: '0.35rem' }}>
              <input type="checkbox" checked={previewCancelled} onChange={(e) => setPreviewCancelled(e.target.checked)} />
              Preview Cancelled Stamp
            </label>
          </div>
        </div>

        <div className="receipt-preview-stage" style={{ padding: '1rem', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
          <div style={{ minWidth: '680px', maxWidth: '810px', margin: '0 auto' }}>
            <ClassicReceipt
              transaction={samplePreviewTx}
              settings={form}
              program={selectedProgram}
              useLiveSettings={true}
            />
          </div>
        </div>
        <p style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: '0.6rem', textAlign: 'center' }}>
          Preview uses placeholder sample transaction text. Actual receipts automatically fetch real payer/recipient, amount, and transaction data.
        </p>
      </div>
    </form>
  );
};

export default ReceiptSettings;
