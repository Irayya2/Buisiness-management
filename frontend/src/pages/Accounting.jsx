import React, { useState, useEffect, useMemo } from 'react';
import { accountingAPI, invoicesAPI, ordersAPI } from '../services/api-rbac';
import { useAuth } from '../contexts/AuthContext';
import { PERMISSIONS } from '../services/rbac';
import { toast } from 'react-toastify';
import { safeDate } from '../utils/dateUtils';
import { exportToExcel, exportToPDF } from '../utils/exportToExcel';
import './Products.css';

const Accounting = () => {
  const { checkPermission } = useAuth();
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [formData, setFormData] = useState({
    type: 'debit', category: '', amount: '', description: '', reference: '',
    date: new Date().toISOString().split('T')[0]
  });

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    try {
      const [entriesData] = await Promise.all([
        accountingAPI.getAll().catch(() => [])
      ]);
      setEntries(entriesData);
    } catch { toast.error('Failed to load data'); }
    finally { setLoading(false); }
  };

  const filteredEntries = useMemo(() => {
    return entries.filter(e => {
      const q = search.toLowerCase();
      const matchSearch = !q || e.category?.toLowerCase().includes(q) || e.description?.toLowerCase().includes(q) || e.reference?.toLowerCase().includes(q);
      const matchType = typeFilter === 'all' || e.type === typeFilter;
      return matchSearch && matchType;
    });
  }, [entries, search, typeFilter]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!checkPermission(PERMISSIONS.CREATE_ACCOUNTS)) { toast.error('Permission denied'); return; }
    try {
      const created = await accountingAPI.create({
        type: formData.type, category: formData.category,
        amount: parseFloat(formData.amount), description: formData.description,
        reference: formData.reference, date: formData.date
      });
      setEntries(prev => [created, ...prev]);
      toast.success('✅ Entry created');
      setShowModal(false);
      setFormData({
        type: 'debit', category: '', amount: '', description: '', reference: '',
        date: new Date().toISOString().split('T')[0]
      });
    } catch (error) { toast.error(error.message || 'Failed to create entry'); }
  };

  const totals = useMemo(() => {
    const debits = entries.filter(e => e.type === 'debit').reduce((s, e) => s + (e.amount || 0), 0);
    const credits = entries.filter(e => e.type === 'credit').reduce((s, e) => s + (e.amount || 0), 0);
    return { debits, credits, balance: debits - credits };
  }, [entries]);

  if (loading) return <div className="loading">Loading accounting data...</div>;

  // Prepare clean export data — matches exactly what's shown in the table
  const prepareExportData = () => filteredEntries.map(entry => ({
    'Date': safeDate(entry.date || entry.created_at || entry.createdAt, 'MMM dd, yyyy'),
    'Type': (entry.type || '').toUpperCase(),
    'Category': entry.category || '',
    'Description': entry.description || '',
    'Reference': entry.reference || 'N/A',
    'Amount (₹)': (entry.amount || 0).toFixed(2),
    'Created By': entry.created_by || entry.createdBy || 'N/A',
  }));

  return (
    <div className="page container">
      <div className="page-header">
        <div>
          <div className="page-title">Accounting & Financial Records</div>
          <div className="breadcrumb">Home / Accounting · {entries.length} entries</div>
        </div>
        <div className="page-actions">
          <button className="btn btn-secondary btn-excel" onClick={() => exportToExcel(prepareExportData(), 'Accounting', typeFilter === 'all' ? 'All-Types' : typeFilter)}>📊 Excel</button>
          <button className="btn btn-secondary btn-pdf" onClick={() => exportToPDF(prepareExportData(), 'Accounting', typeFilter === 'all' ? 'All-Types' : typeFilter)}>📄 PDF</button>
          {checkPermission(PERMISSIONS.CREATE_ACCOUNTS) && (
            <button className="btn btn-primary" onClick={() => setShowModal(true)}>+ New Entry</button>
          )}
        </div>
      </div>

      {/* Summary */}
      <div className="summary-row">
        <div className="summary-card card">
          <h3>Total Debits</h3>
          <p className="summary-value debit">₹{totals.debits.toFixed(2)}</p>
        </div>
        <div className="summary-card card">
          <h3>Total Credits</h3>
          <p className="summary-value credit">₹{totals.credits.toFixed(2)}</p>
        </div>
        <div className="summary-card card">
          <h3>Balance</h3>
          <p className={`summary-value ${totals.balance >= 0 ? 'debit' : 'credit'}`}>
            ₹{Math.abs(totals.balance).toFixed(2)}
          </p>
        </div>
      </div>

      <div className="filter-bar">
        <input className="input filter-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="🔍 Search entries..." />
        <select className="select filter-select" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
          <option value="all">All Types</option>
          <option value="debit">Debit</option>
          <option value="credit">Credit</option>
        </select>
      </div>

      <div className="card data-table-card">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th><th>Type</th><th>Category</th><th>Description</th><th>Reference</th><th>Amount</th><th>By</th>
              </tr>
            </thead>
            <tbody>
              {filteredEntries.length === 0 ? (
                <tr><td colSpan="7" className="empty-state">No entries found</td></tr>
              ) : filteredEntries.map(entry => (
                <tr key={entry.id}>
                  <td>{safeDate(entry.date || entry.created_at || entry.createdAt, 'MMM dd, yyyy')}</td>
                  <td><span className={`entry-type type-${entry.type}`}>{entry.type?.toUpperCase()}</span></td>
                  <td>{entry.category}</td>
                  <td>{entry.description}</td>
                  <td className="mono">{entry.reference || 'N/A'}</td>
                  <td className={entry.type === 'debit' ? 'debit' : 'credit'}>
                    <strong>₹{(entry.amount || 0).toFixed(2)}</strong>
                  </td>
                  <td className="muted">{entry.created_by || entry.createdBy || 'N/A'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>📒 New Accounting Entry</h3>
              <button className="modal-close" onClick={() => setShowModal(false)}>×</button>
            </div>
            <form onSubmit={handleSubmit} className="product-form">
              <div className="form-row">
                <div className="form-group">
                  <label>Type *</label>
                  <select name="type" value={formData.type} onChange={handleInputChange} required>
                    <option value="debit">Debit</option>
                    <option value="credit">Credit</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Date *</label>
                  <input type="date" name="date" value={formData.date} onChange={handleInputChange} required />
                </div>
              </div>
              <div className="form-group">
                <label>Category *</label>
                <select name="category" value={formData.category} onChange={handleInputChange} required>
                  <option value="">Select category</option>
                  <option value="Sales">Sales</option>
                  <option value="Purchase">Purchase</option>
                  <option value="Expense">Expense</option>
                  <option value="Income">Income</option>
                  <option value="Payment">Payment</option>
                  <option value="Receipt">Receipt</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div className="form-group">
                <label>Amount (₹) *</label>
                <input type="number" step="0.01" name="amount" value={formData.amount} onChange={handleInputChange} required min="0" />
              </div>
              <div className="form-group">
                <label>Description *</label>
                <textarea name="description" value={formData.description} onChange={handleInputChange} rows="3" required />
              </div>
              <div className="form-group">
                <label>Reference</label>
                <input type="text" name="reference" value={formData.reference} onChange={handleInputChange} placeholder="Invoice/Order number" />
              </div>
              <div className="form-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">✅ Create Entry</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Accounting;
