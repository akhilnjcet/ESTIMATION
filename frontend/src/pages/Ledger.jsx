import React, { useState, useEffect } from 'react';
import api from '../utils/api';
import { useProgram } from '../context/ProgramContext';
import { FileText, Printer, Wallet, X, BookOpen, Search, UserCheck, User, Filter, FileArchive, FileStack, CheckSquare, QrCode } from 'lucide-react';
import ReceiptActionModal from '../components/ReceiptActionModal';
import BulkReceiptModal from '../components/BulkReceiptModal';
import ShareStatementModal from '../components/ShareStatementModal';
import TransactionReceiptActions from '../components/TransactionReceiptActions';
import { getPaymentMethodLabel } from '../utils/receiptHelpers';

const Ledger = () => {
  const [transactions, setTransactions] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('All');
  const [memberFilter, setMemberFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('date_desc');
  const [searchTerm, setSearchTerm] = useState('');
  const { selectedProgram } = useProgram();
  const [previewData, setPreviewData] = useState(null);
  const [showFilters, setShowFilters] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [accountFilter, setAccountFilter] = useState('ALL');
  const [methodFilter, setMethodFilter] = useState('ALL');
  const [selectedIds, setSelectedIds] = useState([]);
  const [receiptModal, setReceiptModal] = useState({ open: false, tx: null, mode: 'view' });
  const [bulkModal, setBulkModal] = useState({ open: false, action: null });
  const [shareModalOpen, setShareModalOpen] = useState(false);

  useEffect(() => {
    fetchTransactions();
    fetchAccounts();
    fetchStaff();
  }, [filter, sortBy, selectedProgram]);

  const fetchAccounts = async () => {
    try {
      const { data } = await api.get('/accounts');
      setAccounts(data);
    } catch (err) { console.error(err); }
  };

  const fetchStaff = async () => {
    try {
      const { data } = await api.get('/staff');
      setStaffList(data);
    } catch (err) { console.error(err); }
  };

  const fetchTransactions = async () => {
    try {
      setLoading(true);
      let url = `/transactions?sortBy=${sortBy}`;
      if (filter !== 'All') url += `&type=${filter}`;
      const { data } = await api.get(url);
      setTransactions(data);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  const uniqueCategories = [...new Set(transactions.map(t => t.category).filter(Boolean))];
  const uniqueMethods = [...new Set(transactions.map(t => getPaymentMethodLabel(t)).filter(Boolean))];

  const filteredTransactions = transactions.filter(t => {
    const q = searchTerm.toLowerCase();
    const matchesSearch = 
      !q ||
      t.category?.toLowerCase().includes(q) ||
      t.description?.toLowerCase().includes(q) ||
      t.account?.name?.toLowerCase().includes(q) ||
      t.partyName?.toLowerCase().includes(q) ||
      t.receiptNumber?.toLowerCase().includes(q) ||
      t.transactionId?.toLowerCase().includes(q) ||
      t.paymentReference?.toLowerCase().includes(q) ||
      t.partyMember?.name?.toLowerCase().includes(q) ||
      t.partyMember?.memberId?.toLowerCase().includes(q);

    if (!matchesSearch) return false;

    if (memberFilter === 'MEMBERS_ONLY' && !(t.partyType === 'Member' || t.partyMember)) return false;
    if (memberFilter === 'OTHERS_ONLY' && !(t.partyType === 'Others' && !t.partyMember)) return false;
    if (memberFilter !== 'ALL' && memberFilter !== 'MEMBERS_ONLY' && memberFilter !== 'OTHERS_ONLY') {
      if ((t.partyMember?._id || t.partyMember) !== memberFilter) return false;
    }

    if (categoryFilter !== 'ALL' && t.category !== categoryFilter) return false;
    if (accountFilter !== 'ALL' && (t.account?._id || t.account) !== accountFilter) return false;
    if (methodFilter !== 'ALL' && getPaymentMethodLabel(t) !== methodFilter) return false;
    if (dateFrom && new Date(t.date) < new Date(dateFrom)) return false;
    if (dateTo) {
      const endD = new Date(dateTo);
      endD.setHours(23, 59, 59, 999);
      if (new Date(t.date) > endD) return false;
    }
    return true;
  });

  const receiptEligibleFiltered = filteredTransactions.filter(t => ['Income', 'Expense'].includes(t.type));
  const allFilteredSelected = receiptEligibleFiltered.length > 0 && receiptEligibleFiltered.every(t => selectedIds.includes(t._id));

  const toggleSelectOne = (id) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const toggleSelectAllFiltered = () => {
    const ids = receiptEligibleFiltered.map(t => t._id);
    const allSel = ids.length > 0 && ids.every(id => selectedIds.includes(id));
    if (allSel) setSelectedIds(prev => prev.filter(id => !ids.includes(id)));
    else setSelectedIds(Array.from(new Set([...selectedIds, ...ids])));
  };

  const handleReceiptAction = (tx, mode = 'view') => {
    setReceiptModal({ open: true, tx, mode });
  };

  const handleReceiptIssued = (txId, receiptNumber) => {
    setTransactions(prev => prev.map(t => t._id === txId ? { ...t, receiptNumber } : t));
  };

  const cashBalance = accounts.filter(a => a.type === 'Cash').reduce((acc, curr) => acc + curr.balance, 0);
  const bankBalance = accounts.filter(a => a.type !== 'Cash').reduce((acc, curr) => acc + curr.balance, 0);
  const cashOpeningBalance = accounts.filter(a => a.type === 'Cash').reduce((acc, curr) => acc + (curr.openingBalance || 0), 0);
  const bankOpeningBalance = accounts.filter(a => a.type !== 'Cash').reduce((acc, curr) => acc + (curr.openingBalance || 0), 0);
  const totalOpeningBalance = accounts.reduce((acc, curr) => acc + (curr.openingBalance || 0), 0);
  const totalCredit = filteredTransactions.filter(t => t.type === 'Income' && t.status !== 'Cancelled').reduce((acc, curr) => acc + curr.amount, 0);
  const totalDebit = filteredTransactions.filter(t => t.type === 'Expense' && t.status !== 'Cancelled').reduce((acc, curr) => acc + curr.amount, 0);
  const netBalance = totalCredit - totalDebit;

  const handlePrint = () => {
    const includeBalances = window.confirm('Include Cash on Hand and Bank Balance in this statement report?');
    const selectedMemberObj = staffList.find(m => m._id === memberFilter);
    setPreviewData({
      transactions: filteredTransactions,
      totalOpeningBalance,
      totalCredit,
      totalDebit,
      netBalance,
      cashBalance,
      bankBalance,
      cashOpeningBalance,
      bankOpeningBalance,
      includeBalances,
      memberFilterName: memberFilter === 'ALL' 
        ? 'All Parties & Members' 
        : memberFilter === 'MEMBERS_ONLY' 
        ? 'All Registered Members' 
        : memberFilter === 'OTHERS_ONLY' 
        ? 'External / Others' 
        : selectedMemberObj ? `${selectedMemberObj.name} (${selectedMemberObj.memberId})` : 'Selected Member',
      date: new Date().toLocaleDateString('en-GB')
    });
  };

  const triggerPrint = async () => {
    const images = document.querySelectorAll('.preview-overlay img');
    await Promise.all(
      [...images].map((img) => {
        if (img.complete) return Promise.resolve();
        return new Promise((resolve) => {
          img.onload = resolve;
          img.onerror = resolve;
        });
      })
    );
    setTimeout(() => { window.print(); }, 500);
  };

  const renderStatementPreview = (data) => {
    return (
      <div className="invoice-container no-shadow" style={{ background: '#FFF', padding: '2.5rem', color: '#0f172a' }}>
        <div className="invoice-header" style={{ marginBottom: '1.5rem' }}>
          <div className="company-section" style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
            {selectedProgram?.showLogo && selectedProgram?.logo && (
              <img src={selectedProgram.logo} alt="Logo" className="company-logo" style={{ width: '50px', height: '50px', objectFit: 'contain' }} />
            )}
            <div className="company-details">
              <h1 className="company-name" style={{ fontSize: '1.25rem', fontWeight: '800', margin: 0 }}>{selectedProgram?.name}</h1>
              <p className="company-address" style={{ fontSize: '0.8rem', color: '#64748b', margin: 0 }}>{selectedProgram?.address}</p>
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: '1rem', borderTop: '2px solid #e2e8f0', paddingTop: '1rem' }}>
            <div>
              <h2 style={{ margin: 0, color: '#2563eb', fontSize: '22px', fontWeight: '900' }}>ACCOUNT STATEMENT</h2>
              <span style={{ fontSize: '12px', fontWeight: '700', color: '#64748b' }}>Filter: {data.memberFilterName}</span>
            </div>
            <p style={{ margin: 0, fontSize: '13px', color: '#475569' }}><b>Date:</b> {data.date}</p>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden', marginBottom: '1.5rem' }}>
          <div style={{ padding: '0.85rem', background: '#f8fafc', borderRight: '1px solid #e2e8f0' }}>
            <span style={{ fontSize: '10px', fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase' }}>Opening</span>
            <div style={{ fontWeight: '800', fontSize: '1rem' }}>&#8377; {data.totalOpeningBalance.toLocaleString()}</div>
          </div>
          <div style={{ padding: '0.85rem', background: '#f0fdf4', borderRight: '1px solid #e2e8f0', color: '#16a34a' }}>
            <span style={{ fontSize: '10px', fontWeight: '700', textTransform: 'uppercase' }}>Credit (+)</span>
            <div style={{ fontWeight: '800', fontSize: '1rem' }}>&#8377; {data.totalCredit.toLocaleString()}</div>
          </div>
          <div style={{ padding: '0.85rem', background: '#fef2f2', borderRight: '1px solid #e2e8f0', color: '#dc2626' }}>
            <span style={{ fontSize: '10px', fontWeight: '700', textTransform: 'uppercase' }}>Debit (-)</span>
            <div style={{ fontWeight: '800', fontSize: '1rem' }}>&#8377; {data.totalDebit.toLocaleString()}</div>
          </div>
          <div style={{ padding: '0.85rem', background: '#eff6ff', color: '#2563eb' }}>
            <span style={{ fontSize: '10px', fontWeight: '700', textTransform: 'uppercase' }}>Net Total</span>
            <div style={{ fontWeight: '800', fontSize: '1rem' }}>&#8377; {data.netBalance.toLocaleString()}</div>
          </div>
        </div>

        {data.includeBalances && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
            <div style={{ padding: '1rem 1.25rem', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '12px' }}>
              <span style={{ fontSize: '10px', fontWeight: '700', color: '#16a34a', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                💵 Cash on Hand
              </span>
              <div style={{ fontWeight: '800', fontSize: '1.15rem', color: '#15803d', marginTop: '0.25rem' }}>
                ₹ {data.cashBalance.toLocaleString()}
              </div>
              <div style={{ fontSize: '11px', color: '#4ade80', marginTop: '0.25rem', borderTop: '1px dashed #86efac', paddingTop: '0.25rem' }}>
                Opening Balance: ₹ {data.cashOpeningBalance.toLocaleString()}
              </div>
            </div>
            <div style={{ padding: '1rem 1.25rem', background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '12px' }}>
              <span style={{ fontSize: '10px', fontWeight: '700', color: '#2563eb', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                🏦 Bank Balance
              </span>
              <div style={{ fontWeight: '800', fontSize: '1.15rem', color: '#1d4ed8', marginTop: '0.25rem' }}>
                ₹ {data.bankBalance.toLocaleString()}
              </div>
              <div style={{ fontSize: '11px', color: '#60a5fa', marginTop: '0.25rem', borderTop: '1px dashed #93c5fd', paddingTop: '0.25rem' }}>
                Opening Balance: ₹ {data.bankOpeningBalance.toLocaleString()}
              </div>
            </div>
          </div>
        )}

        <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '1rem' }}>
          <thead>
            <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0' }}>
              <th style={{ padding: '0.6rem', textAlign: 'left', fontSize: '0.75rem' }}>Date</th>
              <th style={{ padding: '0.6rem', textAlign: 'left', fontSize: '0.75rem' }}>Party (From / To)</th>
              <th style={{ padding: '0.6rem', textAlign: 'left', fontSize: '0.75rem' }}>Category & Details</th>
              <th style={{ padding: '0.6rem', textAlign: 'left', fontSize: '0.75rem' }}>Account</th>
              <th style={{ padding: '0.6rem', textAlign: 'right', fontSize: '0.75rem' }}>Debit (-)</th>
              <th style={{ padding: '0.6rem', textAlign: 'right', fontSize: '0.75rem' }}>Credit (+)</th>
            </tr>
          </thead>
          <tbody>
            {data.transactions.map((t, idx) => {
              const partyStr = t.partyMember 
                ? `${t.partyMember.name} (${t.partyMember.memberId})` 
                : (t.partyName || '-');

              return (
                <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '0.6rem', fontSize: '0.8rem', color: '#64748b' }}>
                    {new Date(t.date).toLocaleDateString('en-GB')}
                  </td>
                  <td style={{ padding: '0.6rem', fontSize: '0.825rem', fontWeight: '600', color: '#0f172a' }}>
                    {partyStr}
                  </td>
                  <td style={{ padding: '0.6rem', fontSize: '0.85rem' }}>
                    <div style={{ fontWeight: '600', color: '#0f172a' }}>{t.category}</div>
                    {t.description && <div style={{ fontSize: '11px', color: '#64748b' }}>{t.description}</div>}
                  </td>
                  <td style={{ padding: '0.6rem', fontSize: '0.8rem', color: '#475569' }}>{t.account?.name}</td>
                  <td style={{ padding: '0.6rem', textAlign: 'right', fontWeight: '700', color: '#dc2626', fontSize: '0.85rem' }}>
                    {t.type === 'Expense' ? `₹${t.amount.toLocaleString()}` : '-'}
                  </td>
                  <td style={{ padding: '0.6rem', textAlign: 'right', fontWeight: '700', color: '#16a34a', fontSize: '0.85rem' }}>
                    {t.type === 'Income' ? `₹${t.amount.toLocaleString()}` : '-'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {/* Footer Note */}
        <div style={{ marginTop: '2rem', borderTop: '1px dashed #e2e8f0', paddingTop: '1rem', textAlign: 'center' }}>
          <p style={{ fontSize: '11px', color: '#94a3b8', margin: 0, fontStyle: 'italic', letterSpacing: '0.02em' }}>
            ✅ This is a digitally generated statement. No signature is required.
          </p>
          <p style={{ fontSize: '10px', color: '#cbd5e1', margin: '0.25rem 0 0', }}>
            Generated on {new Date().toLocaleString('en-GB')} &nbsp;|&nbsp; {selectedProgram?.name}
          </p>
        </div>

      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">
            <BookOpen size={28} style={{ color: 'var(--primary)' }} />
            Party & General Ledger
          </h1>
          <p className="page-subtitle">Unified transaction history and member statement reports</p>
        </div>

        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button className="btn-secondary-glass" onClick={() => setShareModalOpen(true)}>
            <QrCode size={18} /> Share Statement
          </button>
          <button className="btn-gradient" onClick={handlePrint}>
            <Printer size={18} /> Print Statement PDF
          </button>
        </div>
      </div>

      {/* Overview Cards */}
      <div className="no-print" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.25rem' }}>
        <div className="glass-card">
          <span className="form-label">Total Credit (+)</span>
          <h3 style={{ fontSize: '1.5rem', fontWeight: '900', color: 'var(--success)', marginTop: '0.25rem' }}>
            &#8377; {totalCredit.toLocaleString()}
          </h3>
        </div>
        <div className="glass-card">
          <span className="form-label">Total Debit (-)</span>
          <h3 style={{ fontSize: '1.5rem', fontWeight: '900', color: 'var(--danger)', marginTop: '0.25rem' }}>
            &#8377; {totalDebit.toLocaleString()}
          </h3>
        </div>
        <div className="glass-card">
          <span className="form-label">Net Balance Flow</span>
          <h3 style={{ fontSize: '1.5rem', fontWeight: '900', color: netBalance >= 0 ? 'var(--primary)' : 'var(--danger)', marginTop: '0.25rem' }}>
            &#8377; {netBalance.toLocaleString()}
          </h3>
        </div>
      </div>

      {/* Transaction History Glass Card */}
      <div className="glass-panel" style={{ padding: '1.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
          <h2 style={{ fontSize: '1.1rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <FileText size={20} style={{ color: 'var(--primary)' }} />
            Transaction History Logs
          </h2>

          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', flex: '1 1 300px', justifyContent: 'flex-end' }}>
            <div style={{ position: 'relative', flex: '1 1 180px', minWidth: '150px' }}>
              <input 
                type="text" 
                className="form-input" 
                placeholder="Search transactions..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{ paddingLeft: '2.5rem', padding: '0.5rem 0.75rem 0.5rem 2.5rem', fontSize: '0.85rem', width: '100%' }}
              />
              <Search size={14} style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            </div>

            <select 
              className="form-select"
              value={memberFilter}
              onChange={(e) => setMemberFilter(e.target.value)}
              style={{ flex: '1 1 150px', minWidth: '140px', padding: '0.5rem 0.75rem', fontSize: '0.85rem' }}
            >
              <option value="ALL">All Parties</option>
              <option value="MEMBERS_ONLY">All Registered Members</option>
              <option value="OTHERS_ONLY">Others / External</option>
              {staffList.length > 0 && <optgroup label="Specific Member">
                {staffList.map(m => (
                  <option key={m._id} value={m._id}>{m.name} ({m.memberId})</option>
                ))}
              </optgroup>}
            </select>

            <select 
              className="form-select"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              style={{ flex: '1 1 110px', minWidth: '110px', padding: '0.5rem 0.75rem', fontSize: '0.85rem' }}
            >
              <option value="All">All Types</option>
              <option value="Income">Income Only</option>
              <option value="Expense">Expense Only</option>
            </select>

            <select 
              className="form-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              style={{ flex: '1 1 130px', minWidth: '130px', padding: '0.5rem 0.75rem', fontSize: '0.85rem' }}
            >
              <option value="date_desc">Newest First</option>
              <option value="date_asc">Oldest First</option>
              <option value="amount_desc">Highest Amount</option>
              <option value="amount_asc">Lowest Amount</option>
            </select>

            <button
              type="button"
              className="btn-secondary-glass"
              onClick={() => setShowFilters(v => !v)}
              style={{ padding: '0.45rem 0.85rem', fontSize: '0.82rem', borderColor: showFilters ? 'var(--primary)' : undefined }}
            >
              <Filter size={14} /> Filters
            </button>
          </div>
        </div>

        {/* Collapsible Advanced Filters */}
        {showFilters && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.75rem', alignItems: 'end', padding: '0.9rem', marginBottom: '1rem', borderRadius: '12px', background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)' }}>
            <div>
              <label className="form-label" style={{ fontSize: '0.7rem' }}>From Date</label>
              <input type="date" className="form-input" value={dateFrom} onChange={e => setDateFrom(e.target.value)} style={{ padding: '0.4rem 0.6rem', fontSize: '0.8rem' }} />
            </div>
            <div>
              <label className="form-label" style={{ fontSize: '0.7rem' }}>To Date</label>
              <input type="date" className="form-input" value={dateTo} onChange={e => setDateTo(e.target.value)} style={{ padding: '0.4rem 0.6rem', fontSize: '0.8rem' }} />
            </div>
            <div>
              <label className="form-label" style={{ fontSize: '0.7rem' }}>Category</label>
              <select className="form-select" value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)} style={{ padding: '0.4rem 0.6rem', fontSize: '0.8rem' }}>
                <option value="ALL">All Categories</option>
                {uniqueCategories.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="form-label" style={{ fontSize: '0.7rem' }}>Account</label>
              <select className="form-select" value={accountFilter} onChange={e => setAccountFilter(e.target.value)} style={{ padding: '0.4rem 0.6rem', fontSize: '0.8rem' }}>
                <option value="ALL">All Accounts</option>
                {accounts.map(a => <option key={a._id} value={a._id}>{a.name}</option>)}
              </select>
            </div>
            <div>
              <label className="form-label" style={{ fontSize: '0.7rem' }}>Payment Method</label>
              <select className="form-select" value={methodFilter} onChange={e => setMethodFilter(e.target.value)} style={{ padding: '0.4rem 0.6rem', fontSize: '0.8rem' }}>
                <option value="ALL">All Methods</option>
                {uniqueMethods.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <button
              type="button"
              className="btn-secondary-glass"
              onClick={() => { setDateFrom(''); setDateTo(''); setCategoryFilter('ALL'); setAccountFilter('ALL'); setMethodFilter('ALL'); setMemberFilter('ALL'); setSearchTerm(''); setFilter('All'); }}
              style={{ padding: '0.42rem 0.75rem', fontSize: '0.78rem' }}
            >
              Reset
            </button>
          </div>
        )}

        {/* Bulk Export Toolbar */}
        {selectedIds.length > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.65rem', padding: '0.75rem 1rem', marginBottom: '1rem', borderRadius: '10px', background: 'rgba(59,130,246,0.1)', border: '1px solid rgba(59,130,246,0.3)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.84rem', fontWeight: '800' }}>
              <CheckSquare size={16} style={{ color: 'var(--primary)' }} /> {selectedIds.length} transaction(s) selected
            </div>
            <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
              <button className="btn-gradient" onClick={() => setBulkModal({ open: true, action: null })} style={{ padding: '0.4rem 0.8rem', fontSize: '0.76rem' }}>
                <FileArchive size={14} /> Bulk ZIP (Separate PDFs)
              </button>
              <button className="btn-secondary-glass" onClick={() => setBulkModal({ open: true, action: 'pdf' })} style={{ padding: '0.4rem 0.8rem', fontSize: '0.76rem' }}>
                <FileStack size={14} /> Single PDF
              </button>
              <button className="btn-secondary-glass" onClick={() => setBulkModal({ open: true, action: 'print' })} style={{ padding: '0.4rem 0.8rem', fontSize: '0.76rem' }}>
                <Printer size={14} /> Print Selected
              </button>
              <button className="btn-secondary-glass" onClick={() => setSelectedIds([])} style={{ padding: '0.4rem 0.7rem', fontSize: '0.76rem' }}>
                Clear
              </button>
            </div>
          </div>
        )}

        <div className="table-container">
          <table className="table-glass">
            <thead>
              <tr>
                <th style={{ width: '34px', textAlign: 'center' }}>
                  <input type="checkbox" checked={allFilteredSelected} onChange={toggleSelectAllFiltered} title="Select all filtered" />
                </th>
                <th style={{ whiteSpace: 'nowrap' }}>Date / Receipt No.</th>
                <th style={{ whiteSpace: 'nowrap' }}>Party (From / To)</th>
                <th style={{ minWidth: '180px' }}>Transaction Details</th>
                <th style={{ whiteSpace: 'nowrap' }}>Payment Account</th>
                <th style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>Debit (-)</th>
                <th style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>Credit (+)</th>
                <th style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>Receipt / Voucher</th>
              </tr>
            </thead>
            <tbody>
              {filteredTransactions.map(txn => {
                const isMember = txn.partyType === 'Member' || txn.partyMember;
                const mObj = txn.partyMember;
                const displayParty = mObj 
                  ? `${mObj.name} (${mObj.memberId})` 
                  : (txn.partyName || '-');
                const isEligible = ['Income', 'Expense'].includes(txn.type);
                const isCancelled = txn.status === 'Cancelled';

                return (
                  <tr
                    key={txn._id}
                    style={{ opacity: isCancelled ? 0.65 : 1, cursor: isEligible ? 'pointer' : 'default' }}
                    onClick={() => isEligible && handleReceiptAction(txn, 'details')}
                  >
                    <td style={{ textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                      {isEligible && (
                        <input type="checkbox" checked={selectedIds.includes(txn._id)} onChange={() => toggleSelectOne(txn._id)} />
                      )}
                    </td>
                    <td style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      <div>{new Date(txn.date).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })}</div>
                      {txn.receiptNumber && (
                        <div style={{ fontSize: '0.7rem', color: '#F87171', fontWeight: '700', marginTop: '2px' }}>{txn.receiptNumber}</div>
                      )}
                    </td>
                    <td>
                      {isMember ? (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: '#3b82f6', fontWeight: '600', fontSize: '0.825rem' }}>
                          <UserCheck size={14} />
                          <span>{displayParty}</span>
                        </div>
                      ) : (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: 'var(--text-secondary)', fontSize: '0.825rem' }}>
                          <User size={14} style={{ color: 'var(--text-muted)' }} />
                          <span>{displayParty}</span>
                        </div>
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: '700' }}>{txn.category}</span>
                        {isCancelled && <span className="badge badge-danger" style={{ fontSize: '0.6rem' }}>CANCELLED</span>}
                        {txn.status === 'Pending' && <span className="badge badge-warning" style={{ fontSize: '0.6rem' }}>PENDING</span>}
                        {txn.status === 'Due' && <span className="badge badge-danger" style={{ fontSize: '0.6rem' }}>DUE</span>}
                      </div>
                      {txn.description && <div style={{ fontSize: '0.775rem', color: 'var(--text-muted)' }}>{txn.description}</div>}
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <span className="badge badge-primary" style={{ whiteSpace: 'nowrap' }}>{txn.account?.name || 'Account'}</span>
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: '2px' }}>{getPaymentMethodLabel(txn)}</div>
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: '800', color: isCancelled ? 'var(--text-muted)' : 'var(--danger)', whiteSpace: 'nowrap', textDecoration: isCancelled ? 'line-through' : 'none' }}>
                      {txn.type === 'Expense' ? `- ₹${Number(txn.amount).toLocaleString('en-IN')}` : '-'}
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: '800', color: isCancelled ? 'var(--text-muted)' : 'var(--success)', whiteSpace: 'nowrap', textDecoration: isCancelled ? 'line-through' : 'none' }}>
                      {txn.type === 'Income' ? `+ ₹${Number(txn.amount).toLocaleString('en-IN')}` : '-'}
                    </td>
                    <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                      <TransactionReceiptActions transaction={txn} onAction={handleReceiptAction} compact />
                    </td>
                  </tr>
                );
              })}
              {filteredTransactions.length === 0 && !loading && (
                <tr>
                  <td colSpan="8" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                    No matching ledger transactions found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Statement Print Modal Overlay */}
      {previewData && (
        <div 
          className="modal-print-overlay labour-preview-overlay"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 99999,
            background: 'rgba(15, 23, 42, 0.85)',
            backdropFilter: 'blur(16px)',
            padding: '2rem 1rem',
            overflowY: 'auto',
            display: 'flex',
            justify: 'center',
            alignItems: 'flex-start'
          }}
        >
          <div className="printable" style={{ width: '100%', maxWidth: '900px', margin: '0 auto' }}>
            <div 
              className="no-print" 
              style={{ 
                display: 'flex', 
                justifyContent: 'space-between', 
                alignItems: 'center', 
                marginBottom: '1.25rem',
                background: 'var(--modal-header-bg)',
                padding: '1rem 1.25rem',
                borderRadius: '16px',
                border: '1px solid var(--glass-border)',
                boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
                position: 'sticky',
                top: 0,
                zIndex: 10,
                flexWrap: 'wrap',
                gap: '0.5rem'
              }}
            >
              <button className="btn-secondary-glass" onClick={() => setPreviewData(null)}>
                <X size={18} /> Close Statement
              </button>
              <button className="btn-gradient" onClick={triggerPrint}>
                <Printer size={18} /> Print Statement PDF
              </button>
            </div>
            <div style={{ borderRadius: '16px', background: '#fff' }}>
              {renderStatementPreview(previewData)}
            </div>
          </div>
        </div>
      )}
      {/* Individual Receipt / Payment Voucher Modal */}
      <ReceiptActionModal
        isOpen={receiptModal.open}
        transaction={receiptModal.tx}
        initialMode={receiptModal.mode}
        onClose={() => setReceiptModal({ open: false, tx: null, mode: 'view' })}
        onReceiptIssued={handleReceiptIssued}
      />

      {/* Bulk Receipt Export Modal */}
      <BulkReceiptModal
        isOpen={bulkModal.open}
        transactionIds={selectedIds}
        initialAction={bulkModal.action}
        onClose={() => setBulkModal({ open: false, action: null })}
      />

      {/* Public Ledger Statement Sharing Modal (QR Code & Link) */}
      <ShareStatementModal
        isOpen={shareModalOpen}
        selectedTransactionIds={selectedIds}
        initialFilter={{
          type: filter,
          dateFrom,
          dateTo,
          party: memberFilter,
          category: categoryFilter,
          account: accountFilter
        }}
        accounts={accounts}
        staffList={staffList}
        categories={uniqueCategories}
        onClose={() => setShareModalOpen(false)}
      />
    </div>
  );
};

export default Ledger;
