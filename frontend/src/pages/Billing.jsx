import React, { useState, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { invoicesAPI, ordersAPI, customersAPI } from '../services/api-rbac';
import { useAuth } from '../contexts/AuthContext';
import { PERMISSIONS } from '../services/rbac';
import { toast } from 'react-toastify';
import { safeDate } from '../utils/dateUtils';
import { exportToExcel, exportToPDF } from '../utils/exportToExcel';
import './Products.css';

const Billing = () => {
  const { checkPermission } = useAuth();
  const { search: urlSearch } = useLocation();
  const qParam = useMemo(() => new URLSearchParams(urlSearch).get('q') || '', [urlSearch]);
  const [invoices, setInvoices] = useState([]);
  const [orders, setOrders] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [search, setSearch] = useState(qParam);

  useEffect(() => {
    setSearch(qParam);
  }, [qParam]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [formData, setFormData] = useState({ orderId: '', customerId: '', dueDate: '', notes: '' });

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    try {
      const [inv, ord, cust] = await Promise.all([
        invoicesAPI.getAll().catch(() => []),
        ordersAPI.getAll().catch(() => []),
        customersAPI.getAll().catch(() => [])
      ]);
      setInvoices(inv); setOrders(ord); setCustomers(cust);
    } catch { toast.error('Failed to load data'); }
    finally { setLoading(false); }
  };

  const filteredInvoices = useMemo(() => {
    return invoices.filter(inv => {
      const q = search.toLowerCase();
      const matchSearch = !q ||
        (inv.invoice_number || inv.invoiceNumber || '').toLowerCase().includes(q) ||
        customers.find(c => c.id === (inv.customer_id || inv.customerId))?.name?.toLowerCase().includes(q);
      const matchStatus = statusFilter === 'all' || inv.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [invoices, search, statusFilter, customers]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!checkPermission(PERMISSIONS.CREATE_INVOICES)) { toast.error('Permission denied'); return; }
    try {
      const selectedOrder = orders.find(o => o.id === formData.orderId);
      if (!selectedOrder) { toast.error('Please select an order'); return; }
      const created = await invoicesAPI.create({
        orderId: formData.orderId,
        customerId: formData.customerId || selectedOrder.customer_id || selectedOrder.customerId,
        amount: selectedOrder.total,
        total: selectedOrder.total,
        dueDate: formData.dueDate,
        notes: formData.notes,
        items: selectedOrder.items
      });
      setInvoices(prev => [created, ...prev]);
      toast.success('✅ Invoice created');
      setShowModal(false);
      setFormData({ orderId: '', customerId: '', dueDate: '', notes: '' });
    } catch (error) { toast.error(error.message || 'Failed to create invoice'); }
  };

  const downloadInvoice = (invoice) => {
    const customer = customers.find(c => c.id === (invoice.customer_id || invoice.customerId));
    const content = `
      INVOICE
      Invoice: ${invoice.invoice_number || invoice.invoiceNumber}
      Date: ${safeDate(invoice.created_at || invoice.createdAt, 'MMM dd, yyyy')}
      Due: ${invoice.due_date || invoice.dueDate ? safeDate(invoice.due_date || invoice.dueDate, 'MMM dd, yyyy') : 'N/A'}
      Customer: ${customer?.name || 'N/A'}
      Amount: ₹${(parseFloat(invoice.total || invoice.amount) || 0).toFixed(2)}
      Status: ${invoice.status}
    `;
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `invoice-${invoice.invoice_number || invoice.invoiceNumber}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('📄 Invoice downloaded');
  };

  if (loading) return <div className="loading">Loading billing data...</div>;

  const activeOrders = orders.filter(o => o.status !== 'cancelled');
  const totalRevenue = invoices.reduce((sum, inv) => sum + (parseFloat(inv.total || inv.amount) || 0), 0);
  const paidInvoices = invoices.filter(inv => inv.status === 'paid').length;

  // Prepare clean export data — matches exactly what's shown in the table
  const prepareExportData = () => filteredInvoices.map(inv => {
    const cust = customers.find(c => c.id === (inv.customer_id || inv.customerId));
    return {
      'Invoice #': inv.invoice_number || inv.invoiceNumber || '',
      'Customer': cust?.name || 'N/A',
      'Amount (₹)': (parseFloat(inv.total || inv.amount) || 0).toFixed(2),
      'Due Date': (inv.due_date || inv.dueDate) ? safeDate(inv.due_date || inv.dueDate, 'MMM dd, yyyy') : 'N/A',
      'Status': (inv.status || '').charAt(0).toUpperCase() + (inv.status || '').slice(1),
      'Created': safeDate(inv.created_at || inv.createdAt, 'MMM dd, yyyy'),
    };
  });

  return (
    <div className="page container">
      <div className="page-header">
        <div>
          <div className="page-title">Billing & Invoices</div>
          <div className="breadcrumb">Home / Billing · {invoices.length} invoices · ₹{totalRevenue.toLocaleString()} total</div>
        </div>
        <div className="page-actions">
          <button className="btn btn-secondary btn-excel" onClick={() => exportToExcel(prepareExportData(), 'Invoices', statusFilter === 'all' ? 'All-Statuses' : statusFilter)}>📊 Excel</button>
          <button className="btn btn-secondary btn-pdf" onClick={() => exportToPDF(prepareExportData(), 'Invoices', statusFilter === 'all' ? 'All-Statuses' : statusFilter)}>📄 PDF</button>
          {checkPermission(PERMISSIONS.CREATE_INVOICES) && (
            <button className="btn btn-primary" onClick={() => setShowModal(true)}>+ Create Invoice</button>
          )}
        </div>
      </div>

      {/* Summary cards */}
      <div className="summary-row">
        <div className="summary-card card">
          <h3>Total Revenue</h3>
          <p className="summary-value credit">₹{totalRevenue.toFixed(2)}</p>
        </div>
        <div className="summary-card card">
          <h3>Total Invoices</h3>
          <p className="summary-value">{invoices.length}</p>
        </div>
        <div className="summary-card card">
          <h3>Paid</h3>
          <p className="summary-value credit">{paidInvoices}</p>
        </div>
      </div>

      <div className="filter-bar">
        <input className="input filter-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="🔍 Search invoices..." />
        <select className="select filter-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="all">All Statuses</option>
          <option value="draft">Draft</option>
          <option value="pending">Pending</option>
          <option value="paid">Paid</option>
          <option value="overdue">Overdue</option>
        </select>
      </div>

      <div className="card data-table-card">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Invoice #</th><th>Customer</th><th>Amount</th><th>Due Date</th><th>Status</th><th>Created</th><th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredInvoices.length === 0 ? (
                <tr><td colSpan="7" className="empty-state">No invoices found</td></tr>
              ) : filteredInvoices.map(inv => {
                const cust = customers.find(c => c.id === (inv.customer_id || inv.customerId));
                return (
                  <tr key={inv.id}>
                    <td className="mono">{inv.invoice_number || inv.invoiceNumber}</td>
                    <td><strong>{cust?.name || 'N/A'}</strong></td>
                    <td><strong>₹{(parseFloat(inv.total || inv.amount) || 0).toFixed(2)}</strong></td>
                    <td>{(inv.due_date || inv.dueDate) ? safeDate(inv.due_date || inv.dueDate, 'MMM dd, yyyy') : 'N/A'}</td>
                    <td><span className={`status-pill status-${inv.status}`}>{inv.status}</span></td>
                    <td>{safeDate(inv.created_at || inv.createdAt, 'MMM dd, yyyy')}</td>
                    <td>
                      <button className="btn btn-action btn-download" onClick={() => downloadInvoice(inv)}>📄 Download</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>🧾 Create Invoice</h3>
              <button className="modal-close" onClick={() => setShowModal(false)}>×</button>
            </div>
            <form onSubmit={handleSubmit} className="product-form">
              <div className="form-group">
                <label>Order *</label>
                <select name="orderId" value={formData.orderId} onChange={handleInputChange} required disabled={activeOrders.length === 0}>
                  <option value="">{activeOrders.length === 0 ? 'No orders' : 'Select order'}</option>
                  {activeOrders.map(o => (
                    <option key={o.id} value={o.id}>{o.order_number || o.orderNumber} — ₹{(parseFloat(o.total) || 0).toFixed(2)}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Due Date</label>
                <input type="date" name="dueDate" value={formData.dueDate} onChange={handleInputChange} />
              </div>
              <div className="form-group">
                <label>Notes</label>
                <textarea name="notes" value={formData.notes} onChange={handleInputChange} rows="3" />
              </div>
              <div className="form-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">✅ Create Invoice</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Billing;
