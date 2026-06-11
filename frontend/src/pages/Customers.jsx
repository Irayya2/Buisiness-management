import React, { useState, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { customersAPI } from '../services/api-rbac';
import { useAuth } from '../contexts/AuthContext';
import { PERMISSIONS } from '../services/rbac';
import { toast } from 'react-toastify';
import { exportToExcel, exportToPDF } from '../utils/exportToExcel';
import ConfirmModal from '../components/ConfirmModal';
import './Products.css';

const Customers = () => {
  const { checkPermission } = useAuth();
  const { search: urlSearch } = useLocation();
  const qParam = useMemo(() => new URLSearchParams(urlSearch).get('q') || '', [urlSearch]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [search, setSearch] = useState(qParam);

  useEffect(() => {
    setSearch(qParam);
  }, [qParam]);
  const [typeFilter, setTypeFilter] = useState('all');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [formData, setFormData] = useState({
    name: '', email: '', phone: '', address: '', type: 'wholesale', creditLimit: ''
  });

  useEffect(() => { loadCustomers(); }, []);

  const loadCustomers = async () => {
    try { setCustomers(await customersAPI.getAll()); }
    catch { toast.error('Failed to load customers'); }
    finally { setLoading(false); }
  };

  const filteredCustomers = useMemo(() => {
    return customers.filter(c => {
      const q = search.toLowerCase();
      const matchSearch = !q || c.name?.toLowerCase().includes(q) || c.email?.toLowerCase().includes(q) || c.phone?.includes(q);
      const matchType = typeFilter === 'all' || c.type === typeFilter;
      return matchSearch && matchType;
    });
  }, [customers, search, typeFilter]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (editingCustomer && !checkPermission(PERMISSIONS.EDIT_CUSTOMERS)) { toast.error('Permission denied'); return; }
    if (!editingCustomer && !checkPermission(PERMISSIONS.CREATE_CUSTOMERS)) { toast.error('Permission denied'); return; }
    try {
      const data = { ...formData, creditLimit: parseFloat(formData.creditLimit) || 0 };
      if (editingCustomer) {
        const updated = await customersAPI.update(editingCustomer.id, data);
        setCustomers(prev => prev.map(c => c.id === editingCustomer.id ? { ...c, ...updated } : c));
        toast.success('✅ Customer updated');
      } else {
        const created = await customersAPI.create(data);
        setCustomers(prev => [created, ...prev]);
        toast.success('✅ Customer created');
      }
      handleCloseModal();
    } catch (error) { toast.error(error.message || 'Failed to save customer'); }
  };

  const handleEdit = (customer) => {
    setEditingCustomer(customer);
    setFormData({
      name: customer.name, email: customer.email, phone: customer.phone,
      address: customer.address, type: customer.type, creditLimit: customer.creditLimit || customer.credit_limit || ''
    });
    setShowModal(true);
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      await customersAPI.delete(deleteTarget.id);
      setCustomers(prev => prev.filter(c => c.id !== deleteTarget.id));
      toast.success('✅ Customer deleted');
    } catch (error) { toast.error(error.message || 'Failed to delete customer'); }
    finally { setDeleteTarget(null); }
  };

  const handleCloseModal = () => {
    setShowModal(false); setEditingCustomer(null);
    setFormData({ name: '', email: '', phone: '', address: '', type: 'wholesale', creditLimit: '' });
  };

  if (loading) return <div className="loading">Loading customers...</div>;

  // Prepare clean export data — matches exactly what's shown in the table
  const prepareExportData = () => filteredCustomers.map(c => ({
    'Name': c.name || '',
    'Email': c.email || '',
    'Phone': c.phone || '',
    'Type': (c.type || '').charAt(0).toUpperCase() + (c.type || '').slice(1),
    'Credit Limit (₹)': (c.creditLimit || c.credit_limit || 0).toLocaleString(),
    'Address': c.address || '',
  }));

  return (
    <div className="page container">
      <div className="page-header">
        <div>
          <div className="page-title">Customer Management</div>
          <div className="breadcrumb">Home / Customers · {customers.length} total</div>
        </div>
        <div className="page-actions">
          <button className="btn btn-secondary btn-excel" onClick={() => exportToExcel(prepareExportData(), 'Customers', typeFilter === 'all' ? 'All-Types' : typeFilter)}>📊 Excel</button>
          <button className="btn btn-secondary btn-pdf" onClick={() => exportToPDF(prepareExportData(), 'Customers', typeFilter === 'all' ? 'All-Types' : typeFilter)}>📄 PDF</button>
          {checkPermission(PERMISSIONS.CREATE_CUSTOMERS) && (
            <button className="btn btn-primary" onClick={() => setShowModal(true)}>+ Add Customer</button>
          )}
        </div>
      </div>

      <div className="filter-bar">
        <input className="input filter-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="🔍 Search by name, email, or phone..." />
        <select className="select filter-select" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
          <option value="all">All Types</option>
          <option value="wholesale">Wholesale</option>
          <option value="retail">Retail</option>
          <option value="corporate">Corporate</option>
        </select>
      </div>

      <div className="card data-table-card">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th><th>Email</th><th>Phone</th><th>Type</th><th>Credit Limit</th><th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredCustomers.length === 0 ? (
                <tr><td colSpan="6" className="empty-state">No customers found</td></tr>
              ) : filteredCustomers.map(c => (
                <tr key={c.id}>
                  <td><strong>{c.name}</strong></td>
                  <td>{c.email}</td>
                  <td>{c.phone}</td>
                  <td><span className={`type-badge type-${c.type}`}>{c.type}</span></td>
                  <td>₹{(c.creditLimit || c.credit_limit || 0).toLocaleString()}</td>
                  <td>
                    <div className="action-buttons">
                      {checkPermission(PERMISSIONS.EDIT_CUSTOMERS) && (
                        <button className="btn btn-action btn-edit" onClick={() => handleEdit(c)}>✏️ Edit</button>
                      )}
                      {checkPermission(PERMISSIONS.DELETE_CUSTOMERS) && (
                        <button className="btn btn-action btn-delete" onClick={() => setDeleteTarget(c)}>🗑 Delete</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={handleCloseModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editingCustomer ? '✏️ Edit Customer' : '➕ New Customer'}</h3>
              <button className="modal-close" onClick={handleCloseModal}>×</button>
            </div>
            <form onSubmit={handleSubmit} className="product-form">
              <div className="form-row">
                <div className="form-group">
                  <label>Name *</label>
                  <input type="text" name="name" value={formData.name} onChange={handleInputChange} required autoFocus />
                </div>
                <div className="form-group">
                  <label>Type *</label>
                  <select name="type" value={formData.type} onChange={handleInputChange} required>
                    <option value="wholesale">Wholesale</option>
                    <option value="retail">Retail</option>
                    <option value="corporate">Corporate</option>
                  </select>
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Email *</label>
                  <input type="email" name="email" value={formData.email} onChange={handleInputChange} required />
                </div>
                <div className="form-group">
                  <label>Phone *</label>
                  <input type="tel" name="phone" value={formData.phone} onChange={handleInputChange} required />
                </div>
              </div>
              <div className="form-group">
                <label>Address *</label>
                <textarea name="address" value={formData.address} onChange={handleInputChange} rows="3" required />
              </div>
              <div className="form-group">
                <label>Credit Limit (₹)</label>
                <input type="number" step="0.01" name="creditLimit" value={formData.creditLimit} onChange={handleInputChange} />
              </div>
              <div className="form-actions">
                <button type="button" className="btn btn-secondary" onClick={handleCloseModal}>Cancel</button>
                <button type="submit" className="btn btn-primary">{editingCustomer ? '💾 Update' : '✅ Create'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={!!deleteTarget}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
        title="Delete Customer"
        message={`Delete "${deleteTarget?.name}"? This will also affect related orders.`}
        confirmText="Yes, Delete"
        variant="danger"
      />
    </div>
  );
};

export default Customers;
