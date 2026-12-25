import { useState, useEffect, useCallback } from 'react';
import {
  QrCode, Plus, Edit2, Trash2, ExternalLink, Copy, Share2, RefreshCw,
  Globe, Lock, Eye, Clock, CheckCircle2, AlertCircle, Loader2, Palette
} from 'lucide-react';
import api from '../utils/api';
import { useProgram } from '../context/ProgramContext';
import ShareStatementModal from '../components/ShareStatementModal';
import QrCodeDesignerModal from '../components/QrCodeDesignerModal';

const PublicStatements = () => {
  const { selectedProgram } = useProgram();
  const [statements, setStatements] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [categories, setCategories] = useState([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [designTarget, setDesignTarget] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3200);
  };

  const loadData = useCallback(async () => {
    if (!selectedProgram) return;
    try {
      const [stRes, accRes, staffRes, txRes] = await Promise.all([
        api.get('/statements'),
        api.get('/accounts').catch(() => ({ data: [] })),
        api.get('/staff').catch(() => ({ data: [] })),
        api.get('/transactions').catch(() => ({ data: [] }))
      ]);
      setStatements(stRes.data?.statements || []);
      setCanManage(!!stRes.data?.canManage);
      setAccounts(Array.isArray(accRes.data) ? accRes.data : []);
      setStaffList(Array.isArray(staffRes.data) ? staffRes.data : []);
      const cats = [...new Set((Array.isArray(txRes.data) ? txRes.data : []).map((t) => t.category).filter(Boolean))].sort();
      setCategories(cats);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load public statements', 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedProgram]);

  useEffect(() => {
    if (!selectedProgram) return;
    const t = setTimeout(loadData, 0);
    return () => clearTimeout(t);
  }, [selectedProgram, loadData]);

  const getPublicUrl = (token) => `${window.location.origin}/public/statement/${token}`;

  const handleCopy = async (token) => {
    const url = getPublicUrl(token);
    try {
      await navigator.clipboard.writeText(url);
      showToast('Public statement link copied!');
    } catch {
      window.prompt('Copy link:', url);
    }
  };

  const handleWhatsApp = (st) => {
    const url = getPublicUrl(st.shareToken);
    const msg = `*${selectedProgram?.name || ''}*\n*${st.title}*\nPublic Financial Statement (Read Only)\n\n${url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  const handleToggleEnabled = async (st) => {
    try {
      await api.put(`/statements/${st._id}`, { enabled: !st.enabled });
      showToast(!st.enabled ? 'Public statement enabled.' : 'Public statement disabled.');
      loadData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update status', 'error');
    }
  };

  const handleRegenerate = async (st) => {
    if (!window.confirm(`Regenerate link & QR Code for "${st.title}"?\n\nThe old link & QR Code will become PERMANENTLY INVALID immediately.`)) return;
    try {
      await api.post(`/statements/${st._id}/regenerate-token`);
      showToast('New link & QR Code generated! Old link invalidated.');
      loadData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Regenerate failed', 'error');
    }
  };

  const handleRefreshSnapshot = async (st) => {
    try {
      await api.post(`/statements/${st._id}/refresh-snapshot`);
      showToast('Fixed statement snapshot refreshed with latest transactions!');
      loadData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Snapshot refresh failed', 'error');
    }
  };

  const handleDelete = async (st) => {
    if (!window.confirm(`Delete public share "${st.title}"?\n\nOriginal Income, Expense, and Ledger transactions will NOT be deleted.`)) return;
    try {
      await api.delete(`/statements/${st._id}`);
      showToast('Public share deleted. Original transactions preserved.');
      loadData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Delete failed', 'error');
    }
  };

  const formatPeriod = (st) => {
    if (st.filters?.allTime !== false) return 'All Time';
    const s = st.filters?.startDate ? new Date(st.filters.startDate).toLocaleDateString('en-GB') : '...';
    const e = st.filters?.endDate ? new Date(st.filters.endDate).toLocaleDateString('en-GB') : '...';
    return `${s} – ${e}`;
  };

  const statusBadge = (status) => {
    if (status === 'Active') return 'badge-success';
    if (status === 'Expired') return 'badge-danger';
    return 'badge-warning';
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>
      {toast && (
        <div style={{ position: 'fixed', top: '5rem', right: '1.5rem', zIndex: 99999, background: toast.type === 'error' ? '#DC2626' : '#059669', color: '#FFF', padding: '0.75rem 1.25rem', borderRadius: '10px', fontSize: '0.84rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.45rem', boxShadow: '0 10px 25px rgba(0,0,0,0.3)' }}>
          {toast.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />} {toast.msg}
        </div>
      )}

      <div className="page-header">
        <div>
          <h1 className="page-title">
            <QrCode size={28} />
            Public Statements
          </h1>
          <p className="page-subtitle">
            Manage shared read-only Income, Expense &amp; Ledger statements accessible via QR Code and link without login.
          </p>
        </div>

        {canManage && (
          <button
            className="btn-gradient"
            onClick={() => { setEditTarget(null); setModalOpen(true); }}
          >
            <Plus size={18} /> New Public Statement
          </button>
        )}
      </div>

      {loading ? (
        <div className="glass-panel" style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>
          <Loader2 size={28} className="spin" style={{ marginBottom: '0.5rem' }} />
          <div>Loading public statements...</div>
        </div>
      ) : statements.length === 0 ? (
        <div className="glass-panel" style={{ padding: '3.5rem 1.5rem', textAlign: 'center' }}>
          <QrCode size={46} style={{ color: 'var(--primary)', opacity: 0.55, marginBottom: '0.75rem' }} />
          <h3 style={{ margin: '0 0 0.4rem', fontWeight: '800' }}>No Shared Statements Yet</h3>
          <p style={{ margin: '0 auto 1.25rem', maxWidth: '460px', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Share any Income Register, Expense Register, or Combined Party Ledger statement using a permanent QR Code or link.
          </p>
          {canManage && (
            <button className="btn-gradient" onClick={() => { setEditTarget(null); setModalOpen(true); }}>
              <Plus size={16} /> Share First Statement
            </button>
          )}
        </div>
      ) : (
        <div className="table-container">
          <table className="table-glass">
            <thead>
              <tr>
                <th>Statement</th>
                <th>Type / Mode</th>
                <th>Period</th>
                <th>Status</th>
                <th>Created / Expiry</th>
                <th style={{ textAlign: 'center' }}>Views</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {statements.map((st) => (
                <tr key={st._id}>
                  <td>
                    <div style={{ fontWeight: '800', color: 'var(--text-primary)' }}>{st.title}</div>
                    {st.programmeName && <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{st.programmeName}</div>}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                      <span className={`badge ${st.statementType === 'income' ? 'badge-success' : st.statementType === 'expense' ? 'badge-danger' : 'badge-primary'}`} style={{ fontSize: '0.66rem' }}>
                        {st.statementType === 'both' ? 'Income & Expense' : st.statementType === 'income' ? 'Income Only' : 'Expense Only'}
                      </span>
                      <span className="badge badge-info" style={{ fontSize: '0.64rem' }}>
                        {st.mode === 'fixed' ? 'Fixed' : 'Live'}
                      </span>
                    </div>
                  </td>
                  <td style={{ whiteSpace: 'nowrap', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    {formatPeriod(st)}
                  </td>
                  <td>
                    <span className={`badge ${statusBadge(st.computedStatus)}`} style={{ fontSize: '0.68rem' }}>
                      {st.computedStatus === 'Active' ? <Globe size={11} /> : (st.computedStatus === 'Expired' ? <Clock size={11} /> : <Lock size={11} />)}
                      {st.computedStatus}
                    </span>
                  </td>
                  <td style={{ whiteSpace: 'nowrap', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    <div>{new Date(st.createdAt).toLocaleDateString('en-GB')}</div>
                    <div style={{ fontSize: '0.68rem' }}>
                      {st.isPermanent ? 'Permanent' : (st.expiresAt ? `Exp: ${new Date(st.expiresAt).toLocaleDateString('en-GB')}` : 'Permanent')}
                    </div>
                  </td>
                  <td style={{ textAlign: 'center', fontWeight: '800', fontSize: '0.85rem' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      <Eye size={13} style={{ color: 'var(--text-muted)' }} /> {st.viewCount || 0}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'inline-flex', gap: '0.3rem', flexWrap: 'nowrap' }}>
                      <button className="btn-icon" style={{ width: '32px', height: '32px', color: 'var(--primary)' }} onClick={() => window.open(getPublicUrl(st.shareToken), '_blank', 'noopener,noreferrer')} title="Preview Public Page">
                        <ExternalLink size={14} />
                      </button>
                      <button className="btn-icon" style={{ width: '32px', height: '32px' }} onClick={() => handleCopy(st.shareToken)} title="Copy Public Link">
                        <Copy size={14} />
                      </button>
                      <button className="btn-icon" style={{ width: '32px', height: '32px', color: 'var(--success)' }} onClick={() => handleWhatsApp(st)} title="Share via WhatsApp">
                        <Share2 size={14} />
                      </button>
                      {canManage && (
                        <>
                          <button className="btn-icon" style={{ width: '32px', height: '32px', color: 'var(--secondary)' }} onClick={() => setDesignTarget(st)} title="Customise QR Poster Design">
                            <Palette size={14} />
                          </button>
                          <button className="btn-icon" style={{ width: '32px', height: '32px' }} onClick={() => { setEditTarget(st); setModalOpen(true); }} title="Edit & QR Code">
                            <Edit2 size={14} />
                          </button>
                          <button className="btn-icon" style={{ width: '32px', height: '32px', color: st.enabled ? 'var(--warning)' : 'var(--success)' }} onClick={() => handleToggleEnabled(st)} title={st.enabled ? 'Disable Public Access' : 'Enable Public Access'}>
                            {st.enabled ? <Lock size={14} /> : <Globe size={14} />}
                          </button>
                          {st.mode === 'fixed' && (
                            <button className="btn-icon" style={{ width: '32px', height: '32px', color: 'var(--info)' }} onClick={() => handleRefreshSnapshot(st)} title="Refresh Fixed Statement Snapshot">
                              <RefreshCw size={14} />
                            </button>
                          )}
                          <button className="btn-icon" style={{ width: '32px', height: '32px', color: 'var(--warning)' }} onClick={() => handleRegenerate(st)} title="Regenerate Link & QR Code">
                            <QrCode size={14} />
                          </button>
                          <button className="btn-icon" style={{ width: '32px', height: '32px', color: 'var(--danger)' }} onClick={() => handleDelete(st)} title="Delete Public Share (keeps transactions)">
                            <Trash2 size={14} />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ShareStatementModal
        isOpen={modalOpen}
        existingStatement={editTarget}
        accounts={accounts}
        staffList={staffList}
        categories={categories}
        onClose={() => { setModalOpen(false); setEditTarget(null); }}
        onSaved={() => loadData()}
      />

      <QrCodeDesignerModal
        isOpen={!!designTarget}
        statement={designTarget}
        publicUrl={designTarget?.shareToken ? getPublicUrl(designTarget.shareToken) : ''}
        onClose={() => setDesignTarget(null)}
        onDesignSaved={() => loadData()}
      />
    </div>
  );
};

export default PublicStatements;
