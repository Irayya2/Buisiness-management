import React, { useState, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { suppliersAPI } from '../services/api-rbac';
import { useAuth } from '../contexts/AuthContext';
import { PERMISSIONS } from '../services/rbac';
import { toast } from 'react-toastify';
import { exportToExcel, exportToPDF } from '../utils/exportToExcel';
import ConfirmModal from '../components/ConfirmModal';
import './Products.css';

const Suppliers = () => {
  const { checkPermission } = useAuth();
  const { search: urlSearch } = useLocation();
  const qParam = useMemo(() => new URLSearchParams(urlSearch).get('q') || '', [urlSearch]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [search, setSearch] = useState(qParam);

  useEffect(() => {
    setSearch(qParam);
  }, [qParam]);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [formData, setFormData] = useState({
    name: '', email: '', phone: '', address: '', contactPerson: ''
  });

  useEffect(() => { loadSuppliers(); }, []);

  const loadSuppliers = async () => {
    try { setSuppliers(await suppliersAPI.getAll()); }
    catch { toast.error('Failed to load suppliers'); }
    finally { setLoading(false); }
  };

  const filteredSuppliers = useMemo(() => {
    const q = search.toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(s =>
      s.name?.toLowerCase().includes(q) || s.email?.toLowerCase().includes(q) ||
      s.phone?.includes(q) || (s.contactPerson || s.contact_person || '').toLowerCase().includes(q)
    );
  }, [suppliers, search]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (editingSupplier && !checkPermission(PERMISSIONS.EDIT_SUPPLIERS)) { toast.error('Permission denied'); return; }
    if (!editingSupplier && !checkPermission(PERMISSIONS.CREATE_SUPPLIERS)) { toast.error('Permission denied'); return; }
    try {
      if (editingSupplier) {
        const updated = await suppliersAPI.update(editingSupplier.id, formData);
        setSuppliers(prev => prev.map(s => s.id === editingSupplier.id ? { ...s, ...updated } : s));
        toast.success('✅ Supplier updated');
      } else {
        const created = await suppliersAPI.create(formData);
        setSuppliers(prev => [created, ...prev]);
        toast.success('✅ Supplier created');
      }
      handleCloseModal();
    } catch (error) { toast.error(error.message || 'Failed to save supplier'); }
  };

  const handleEdit = (supplier) => {
    setEditingSupplier(supplier);
    setFormData({
      name: supplier.name, email: supplier.email, phone: supplier.phone,
      address: supplier.address, contactPerson: supplier.contactPerson || supplier.contact_person || ''
    });
    setShowModal(true);
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      await suppliersAPI.delete(deleteTarget.id);
      setSuppliers(prev => prev.filter(s => s.id !== deleteTarget.id));
      toast.success('✅ Supplier deleted');
    } catch (error) { toast.error(error.message || 'Failed to delete supplier'); }
    finally { setDeleteTarget(null); }
  };

  const handleCloseModal = () => {
    setShowModal(false); setEditingSupplier(null);
    setFormData({ name: '', email: '', phone: '', address: '', contactPerson: '' });
  };

  if (loading) return <div className="loading">Loading suppliers...</div>;

  // Prepare clean export data — matches exactly what's shown in the table
  const prepareExportData = () => filteredSuppliers.map(s => ({
    'Name': s.name || '',
    'Contact Person': s.contactPerson || s.contact_person || 'N/A',
    'Email': s.email || '',
    'Phone': s.phone || '',
    'Address': s.address || '',
  }));

  return (
    <div className="page container">
      <div className="page-header">
        <div>
          <div className="page-title">Supplier Management</div>
          <div className="breadcrumb">Home / Suppliers · {suppliers.length} total</div>
        </div>
        <div className="page-actions">
          <button className="btn btn-secondary btn-excel" onClick={() => exportToExcel(prepareExportData(), 'Suppliers', search ? 'Filtered' : 'All-Records')}>📊 Excel</button>
          <button className="btn btn-secondary btn-pdf" onClick={() => exportToPDF(prepareExportData(), 'Suppliers', search ? 'Filtered' : 'All-Records')}>📄 PDF</button>
          {checkPermission(PERMISSIONS.CREATE_SUPPLIERS) && (
            <button className="btn btn-primary" onClick={() => setShowModal(true)}>+ Add Supplier</button>
          )}
        </div>
      </div>

      <div className="filter-bar">
        <input className="input filter-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="🔍 Search suppliers..." />
      </div>

      <div className="card data-table-card">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th><th>Contact Person</th><th>Email</th><th>Phone</th><th>Address</th><th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredSuppliers.length === 0 ? (
                <tr><td colSpan="6" className="empty-state">No suppliers found</td></tr>
              ) : filteredSuppliers.map(s => (
                <tr key={s.id}>
                  <td><strong>{s.name}</strong></td>
                  <td>{s.contactPerson || s.contact_person || 'N/A'}</td>
                  <td>{s.email}</td>
                  <td>{s.phone}</td>
                  <td className="muted">{s.address}</td>
                  <td>
                    <div className="action-buttons">
                      {checkPermission(PERMISSIONS.EDIT_SUPPLIERS) && (
                        <button className="btn btn-action btn-edit" onClick={() => handleEdit(s)}>✏️ Edit</button>
                      )}
                      {checkPermission(PERMISSIONS.DELETE_SUPPLIERS) && (
                        <button className="btn btn-action btn-delete" onClick={() => setDeleteTarget(s)}>🗑 Delete</button>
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
              <h3>{editingSupplier ? '✏️ Edit Supplier' : '➕ New Supplier'}</h3>
              <button className="modal-close" onClick={handleCloseModal}>×</button>
            </div>
            <form onSubmit={handleSubmit} className="product-form">
              <div className="form-row">
                <div className="form-group">
                  <label>Supplier Name *</label>
                  <input type="text" name="name" value={formData.name} onChange={handleInputChange} required autoFocus />
                </div>
                <div className="form-group">
                  <label>Contact Person</label>
                  <input type="text" name="contactPerson" value={formData.contactPerson} onChange={handleInputChange} />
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
              <div className="form-actions">
                <button type="button" className="btn btn-secondary" onClick={handleCloseModal}>Cancel</button>
                <button type="submit" className="btn btn-primary">{editingSupplier ? '💾 Update' : '✅ Create'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={!!deleteTarget}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
        title="Delete Supplier"
        message={`Delete "${deleteTarget?.name}"? This cannot be undone.`}
        confirmText="Yes, Delete"
        variant="danger"
      />
    </div>
  );
};

export default Suppliers;
