import { useState, useEffect, useCallback } from 'react';
import {
  QrCode, Plus, Edit2, Trash2, X, Globe, Lock, TrendingUp, TrendingDown,
  Wallet, AlertTriangle, Loader2, Sparkles, Calendar, CheckCircle2, AlertCircle
} from 'lucide-react';
import api from '../utils/api';
import { useProgram } from '../context/ProgramContext';
import { formatINR } from '../utils/amountToWords';
import ShareEstimationModal from '../components/ShareEstimationModal';

const emptyForm = {
  title: '',
  eventDate: '',
  financialYear: String(new Date().getFullYear()),
  description: '',
  transactionFrom: '',
  transactionTo: '',
  estimatedIncomeItems: [],
  estimatedExpenseItems: []
};

const PublicEstimations = () => {
  const { selectedProgram } = useProgram();
  const [estimations, setEstimations] = useState([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [availableCats, setAvailableCats] = useState({ incomeCategories: [], expenseCategories: [] });
  const [shareTarget, setShareTarget] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3200);
  };

  const fetchAll = useCallback(async () => {
    if (!selectedProgram) return;
    setLoading(true);
    try {
      const [estRes, catRes] = await Promise.all([
        api.get('/estimations'),
        api.get('/estimations/categories').catch(() => ({ data: { incomeCategories: [], expenseCategories: [] } }))
      ]);
      setEstimations(estRes.data?.estimations || []);
      setCanManage(!!estRes.data?.canManage);
      setAvailableCats({
        incomeCategories: catRes.data?.incomeCategories || [],
        expenseCategories: catRes.data?.expenseCategories || []
      });
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load estimations', 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedProgram]);

  useEffect(() => {
    if (!selectedProgram) return;
    let cancelled = false;
    const load = async () => {
      try {
        const [estRes, catRes] = await Promise.all([
          api.get('/estimations'),
          api.get('/estimations/categories').catch(() => ({ data: { incomeCategories: [], expenseCategories: [] } }))
        ]);
        if (cancelled) return;
        setEstimations(estRes.data?.estimations || []);
        setCanManage(!!estRes.data?.canManage);
        setAvailableCats({
          incomeCategories: catRes.data?.incomeCategories || [],
          expenseCategories: catRes.data?.expenseCategories || []
        });
      } catch (err) {
        if (!cancelled) showToast(err.response?.data?.message || 'Failed to load estimations', 'error');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [selectedProgram]);

  const addItem = (typeKey, category = '') => {
    setForm((prev) => ({
      ...prev,
      [typeKey]: [...prev[typeKey], { category, label: '', estimatedAmount: '' }]
    }));
  };

  const updateItem = (typeKey, index, field, val) => {
    setForm((prev) => ({
      ...prev,
      [typeKey]: prev[typeKey].map((item, i) => (i === index ? { ...item, [field]: val } : item))
    }));
  };

  const removeItem = (typeKey, index) => {
    setForm((prev) => ({
      ...prev,
      [typeKey]: prev[typeKey].filter((_, i) => i !== index)
    }));
  };

  const importActiveCategories = (typeKey, cats) => {
    setForm((prev) => {
      const existing = new Set(prev[typeKey].map((i) => String(i.category || '').toLowerCase()));
      const additions = cats
        .filter((c) => !existing.has(String(c).toLowerCase()))
        .map((c) => ({ category: c, label: '', estimatedAmount: '' }));
      if (!additions.length) {
        showToast('All existing categories are already added.');
        return prev;
      }
      return { ...prev, [typeKey]: [...prev[typeKey], ...additions] };
    });
  };

  const handleEdit = (est) => {
    setEditingId(est._id);
    setForm({
      title: est.title || '',
      eventDate: est.eventDate ? new Date(est.eventDate).toISOString().split('T')[0] : '',
      financialYear: est.financialYear || '',
      description: est.description || '',
      transactionFrom: est.transactionFrom ? new Date(est.transactionFrom).toISOString().split('T')[0] : '',
      transactionTo: est.transactionTo ? new Date(est.transactionTo).toISOString().split('T')[0] : '',
      estimatedIncomeItems: (est.estimatedIncomeItems || []).map((i) => ({
        category: i.category || '',
        label: i.label || '',
        estimatedAmount: i.estimatedAmount ?? ''
      })),
      estimatedExpenseItems: (est.estimatedExpenseItems || []).map((i) => ({
        category: i.category || '',
        label: i.label || '',
        estimatedAmount: i.estimatedAmount ?? ''
      }))
    });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (est) => {
    if (!window.confirm(`Delete estimation "${est.title}"? This will NOT delete any Income or Expense transactions.`)) return;
    try {
      await api.delete(`/estimations/${est._id}`);
      showToast('Estimation deleted.');
      fetchAll();
    } catch (err) {
      showToast(err.response?.data?.message || 'Delete failed', 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setSaving(true);
    try {
      if (editingId) {
        await api.put(`/estimations/${editingId}`, form);
        showToast('Estimation updated successfully!');
      } else {
        await api.post('/estimations', form);
        showToast('Estimation created! Public Access is OFF by default — click "Share Estimation" to configure.');
      }
      setForm(emptyForm);
      setEditingId(null);
      setShowForm(false);
      fetchAll();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to save estimation', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleShareUpdated = (updatedEst) => {
    setEstimations((prev) =>
      prev.map((e) => (e._id === updatedEst._id ? { ...e, ...updatedEst } : e))
    );
    setShareTarget((prev) => (prev && prev._id === updatedEst._id ? { ...prev, ...updatedEst } : prev));
  };

  const totalEstInc = form.estimatedIncomeItems.reduce((s, i) => s + (Number(i.estimatedAmount) || 0), 0);
  const totalEstExp = form.estimatedExpenseItems.reduce((s, i) => s + (Number(i.estimatedAmount) || 0), 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>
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
            boxShadow: '0 10px 25px rgba(0,0,0,0.3)',
            fontSize: '0.84rem',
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

      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">
            <QrCode size={28} />
            Public Estimations &amp; QR Sharing
          </h1>
          <p className="page-subtitle">
            Create event budgets and share live, strictly read-only Income &amp; Expense dashboards with the public via permanent QR Codes.
          </p>
        </div>

        {canManage && (
          <button
            className="btn-gradient"
            onClick={() => {
              if (showForm) {
                setShowForm(false);
                setEditingId(null);
                setForm(emptyForm);
              } else {
                setEditingId(null);
                setForm(emptyForm);
                setShowForm(true);
              }
            }}
          >
            {showForm ? <X size={18} /> : <Plus size={18} />}
            {showForm ? 'Cancel' : 'New Estimation'}
          </button>
        )}
      </div>

      {/* Create / Edit Form */}
      {showForm && (
        <form onSubmit={handleSubmit} className="glass-panel" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem', borderTop: '4px solid var(--primary)' }}>
          <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: '800' }}>
            {editingId ? 'Edit Estimation Budget' : 'Create New Estimation Budget'}
          </h2>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem' }}>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Event / Estimation Title *</label>
              <input type="text" className="form-input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Annual Festival Budget" />
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Event Date (Optional)</label>
              <input type="date" className="form-input" value={form.eventDate} onChange={(e) => setForm({ ...form, eventDate: e.target.value })} />
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Financial Year (Optional)</label>
              <input type="text" className="form-input" value={form.financialYear} onChange={(e) => setForm({ ...form, financialYear: e.target.value })} placeholder="e.g. 2026-27" />
            </div>
          </div>

          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Public Description (Optional)</label>
            <textarea className="form-textarea" rows="2" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Brief public overview of this estimation (English or Malayalam)..." />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', padding: '0.9rem', borderRadius: '12px', background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)' }}>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Match Transactions From (Optional)</label>
              <input type="date" className="form-input" value={form.transactionFrom} onChange={(e) => setForm({ ...form, transactionFrom: e.target.value })} />
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Match Transactions To (Optional)</label>
              <input type="date" className="form-input" value={form.transactionTo} onChange={(e) => setForm({ ...form, transactionTo: e.target.value })} />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              Leave dates blank to automatically include all active (non-cancelled) Income &amp; Expense transactions in this workspace.
            </div>
          </div>

          {/* Estimated Income Items */}
          <div style={{ padding: '1rem', borderRadius: '12px', background: 'rgba(34,197,94,0.05)', border: '1px solid rgba(34,197,94,0.22)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
              <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: '800', color: 'var(--success)' }}>
                Estimated Income Items (Total: ₹{formatINR(totalEstInc, 0)})
              </h3>
              <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                {availableCats.incomeCategories.length > 0 && (
                  <button type="button" className="btn-secondary-glass" onClick={() => importActiveCategories('estimatedIncomeItems', availableCats.incomeCategories)} style={{ padding: '0.35rem 0.7rem', fontSize: '0.74rem' }}>
                    <Sparkles size={13} /> Import Active Categories
                  </button>
                )}
                <button type="button" className="btn-secondary-glass" onClick={() => addItem('estimatedIncomeItems')} style={{ padding: '0.35rem 0.7rem', fontSize: '0.74rem', color: 'var(--success)' }}>
                  <Plus size={13} /> Add Income Item
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {form.estimatedIncomeItems.map((item, idx) => (
                <div key={idx} className="estimation-item-row">
                  <input type="text" className="form-input" list="est-income-cats" placeholder="Matching Category (e.g. Sales)" value={item.category} onChange={(e) => updateItem('estimatedIncomeItems', idx, 'category', e.target.value)} style={{ padding: '0.48rem 0.65rem', fontSize: '0.82rem' }} />
                  <input type="text" className="form-input" placeholder="Display Label (Optional, EN/ML)" value={item.label} onChange={(e) => updateItem('estimatedIncomeItems', idx, 'label', e.target.value)} style={{ padding: '0.48rem 0.65rem', fontSize: '0.82rem' }} />
                  <input type="number" min="0" step="0.01" className="form-input" placeholder="₹ Amount" value={item.estimatedAmount} onChange={(e) => updateItem('estimatedIncomeItems', idx, 'estimatedAmount', e.target.value)} style={{ padding: '0.48rem 0.65rem', fontSize: '0.82rem' }} />
                  <button type="button" className="btn-icon" onClick={() => removeItem('estimatedIncomeItems', idx)} style={{ width: '34px', height: '34px', color: 'var(--danger)' }}><Trash2 size={14} /></button>
                </div>
              ))}
              {form.estimatedIncomeItems.length === 0 && (
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>No estimated income items added yet.</div>
              )}
            </div>
            <datalist id="est-income-cats">
              {availableCats.incomeCategories.map((c) => <option key={c} value={c} />)}
            </datalist>
          </div>

          {/* Estimated Expense Items */}
          <div style={{ padding: '1rem', borderRadius: '12px', background: 'rgba(239,68,68,0.05)', border: '1px solid rgba(239,68,68,0.22)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
              <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: '800', color: 'var(--danger)' }}>
                Estimated Expense Items (Total: ₹{formatINR(totalEstExp, 0)})
              </h3>
              <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                {availableCats.expenseCategories.length > 0 && (
                  <button type="button" className="btn-secondary-glass" onClick={() => importActiveCategories('estimatedExpenseItems', availableCats.expenseCategories)} style={{ padding: '0.35rem 0.7rem', fontSize: '0.74rem' }}>
                    <Sparkles size={13} /> Import Active Categories
                  </button>
                )}
                <button type="button" className="btn-secondary-glass" onClick={() => addItem('estimatedExpenseItems')} style={{ padding: '0.35rem 0.7rem', fontSize: '0.74rem', color: 'var(--danger)' }}>
                  <Plus size={13} /> Add Expense Item
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {form.estimatedExpenseItems.map((item, idx) => (
                <div key={idx} className="estimation-item-row">
                  <input type="text" className="form-input" list="est-expense-cats" placeholder="Matching Category (e.g. Sound System)" value={item.category} onChange={(e) => updateItem('estimatedExpenseItems', idx, 'category', e.target.value)} style={{ padding: '0.48rem 0.65rem', fontSize: '0.82rem' }} />
                  <input type="text" className="form-input" placeholder="Display Label (Optional, EN/ML)" value={item.label} onChange={(e) => updateItem('estimatedExpenseItems', idx, 'label', e.target.value)} style={{ padding: '0.48rem 0.65rem', fontSize: '0.82rem' }} />
                  <input type="number" min="0" step="0.01" className="form-input" placeholder="₹ Amount" value={item.estimatedAmount} onChange={(e) => updateItem('estimatedExpenseItems', idx, 'estimatedAmount', e.target.value)} style={{ padding: '0.48rem 0.65rem', fontSize: '0.82rem' }} />
                  <button type="button" className="btn-icon" onClick={() => removeItem('estimatedExpenseItems', idx)} style={{ width: '34px', height: '34px', color: 'var(--danger)' }}><Trash2 size={14} /></button>
                </div>
              ))}
              {form.estimatedExpenseItems.length === 0 && (
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>No estimated expense items added yet.</div>
              )}
            </div>
            <datalist id="est-expense-cats">
              {availableCats.expenseCategories.map((c) => <option key={c} value={c} />)}
            </datalist>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div style={{ fontSize: '0.84rem', fontWeight: '700', color: 'var(--primary)' }}>
              Estimated Balance: ₹{formatINR(totalEstInc - totalEstExp, 2)}
            </div>
            <button type="submit" className="btn-gradient" disabled={saving} style={{ padding: '0.75rem 2rem' }}>
              {saving ? <Loader2 size={16} className="spin" /> : null}
              {editingId ? 'Update Estimation' : 'Save Estimation'}
            </button>
          </div>
        </form>
      )}

      {/* Estimations Grid */}
      {loading ? (
        <div className="glass-panel" style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>
          <Loader2 size={28} style={{ animation: 'spin 1s linear infinite', marginBottom: '0.5rem' }} />
          <div>Loading estimations...</div>
        </div>
      ) : estimations.length === 0 ? (
        <div className="glass-panel" style={{ padding: '3.5rem 1.5rem', textAlign: 'center' }}>
          <QrCode size={44} style={{ color: 'var(--primary)', opacity: 0.55, marginBottom: '0.75rem' }} />
          <h3 style={{ margin: '0 0 0.4rem', fontWeight: '800' }}>No Public Estimations Yet</h3>
          <p style={{ margin: '0 auto 1.25rem', maxWidth: '460px', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Create an Estimation budget to compare estimated vs actual Income &amp; Expense and generate a permanent QR Code for public transparency.
          </p>
          {canManage && (
            <button className="btn-gradient" onClick={() => setShowForm(true)}>
              <Plus size={16} /> Create First Estimation
            </button>
          )}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '1.25rem' }}>
          {estimations.map((est) => {
            const s = est.summary || {};
            const util = s.budgetUtilisation;
            return (
              <div key={est._id} className="glass-card" style={{ gap: '0.95rem', borderTop: `4px solid ${est.publicAccessEnabled ? 'var(--success)' : 'var(--glass-border)'}` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.6rem' }}>
                  <div style={{ minWidth: 0 }}>
                    <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: '800', color: 'var(--text-primary)' }}>{est.title}</h3>
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center', marginTop: '0.35rem' }}>
                      <span className={`badge ${est.publicAccessEnabled ? 'badge-success' : 'badge-warning'}`} style={{ fontSize: '0.66rem' }}>
                        {est.publicAccessEnabled ? <><Globe size={11} /> PUBLIC LIVE</> : <><Lock size={11} /> PRIVATE (OFF)</>}
                      </span>
                      {est.financialYear && <span className="badge badge-primary" style={{ fontSize: '0.66rem' }}>{est.financialYear}</span>}
                      {est.eventDate && (
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                          <Calendar size={11} /> {new Date(est.eventDate).toLocaleDateString('en-GB')}
                        </span>
                      )}
                    </div>
                  </div>
                  {canManage && (
                    <div style={{ display: 'flex', gap: '0.3rem', flexShrink: 0 }}>
                      <button className="btn-icon" style={{ width: '32px', height: '32px' }} onClick={() => handleEdit(est)} title="Edit Estimation"><Edit2 size={14} /></button>
                      <button className="btn-icon" style={{ width: '32px', height: '32px', color: 'var(--danger)' }} onClick={() => handleDelete(est)} title="Delete Estimation"><Trash2 size={14} /></button>
                    </div>
                  )}
                </div>

                {est.description && (
                  <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>{est.description}</p>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.55rem', fontSize: '0.78rem' }}>
                  <div style={{ padding: '0.55rem 0.7rem', borderRadius: '9px', background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)' }}>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.66rem', fontWeight: '700' }}>ACTUAL INCOME</div>
                    <div style={{ color: 'var(--success)', fontWeight: '800', fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                      <TrendingUp size={13} /> ₹{formatINR(s.actualIncome || 0, 0)}
                    </div>
                    <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)' }}>Est: ₹{formatINR(s.estimatedIncome || 0, 0)}</div>
                  </div>
                  <div style={{ padding: '0.55rem 0.7rem', borderRadius: '9px', background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)' }}>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.66rem', fontWeight: '700' }}>ACTUAL EXPENSE</div>
                    <div style={{ color: 'var(--danger)', fontWeight: '800', fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                      <TrendingDown size={13} /> ₹{formatINR(s.actualExpense || 0, 0)}
                    </div>
                    <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)' }}>Est: ₹{formatINR(s.estimatedExpense || 0, 0)}</div>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem', paddingTop: '0.2rem' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontWeight: '800', color: 'var(--primary)' }}>
                    <Wallet size={14} /> Balance: ₹{formatINR(s.availableBalance || 0, 0)}
                  </span>
                  <span style={{ fontSize: '0.73rem', fontWeight: '700', color: s.isOverBudget ? '#F59E0B' : 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                    {s.isOverBudget && <AlertTriangle size={13} />}
                    Budget: {util === null || util === undefined ? 'N/A' : `${util}%`}
                  </span>
                </div>

                <button
                  className="btn-gradient"
                  onClick={() => setShareTarget(est)}
                  style={{ width: '100%', padding: '0.65rem 1rem', fontSize: '0.84rem' }}
                >
                  <QrCode size={16} /> Share Estimation
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Share Estimation Modal (QR Code, Link, WhatsApp, Print, Visibility Controls) */}
      <ShareEstimationModal
        isOpen={!!shareTarget}
        estimation={shareTarget}
        canManage={canManage}
        onClose={() => setShareTarget(null)}
        onUpdated={handleShareUpdated}
      />
    </div>
  );
};

export default PublicEstimations;
