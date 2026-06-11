import React, { useState, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { salesAPI, productsAPI, customersAPI } from '../services/api-rbac';
import { useAuth } from '../contexts/AuthContext';
import { PERMISSIONS, ROLES } from '../services/rbac';
import { toast } from 'react-toastify';
import { safeDate } from '../utils/dateUtils';
import { exportToExcel, exportToPDF } from '../utils/exportToExcel';
import './Products.css';

const Sales = () => {
  const { user, checkPermission } = useAuth();
  const { search: urlSearch } = useLocation();
  const qParam = useMemo(() => new URLSearchParams(urlSearch).get('q') || '', [urlSearch]);
  const [sales, setSales] = useState([]);
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [search, setSearch] = useState(qParam);

  useEffect(() => {
    setSearch(qParam);
  }, [qParam]);
  const [formData, setFormData] = useState({
    productId: '', customerId: '', quantity: 1, price: '', notes: ''
  });

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    try {
      const [s, p, c] = await Promise.all([
        salesAPI.getAll().catch(() => []),
        productsAPI.getAll().catch(() => []),
        customersAPI.getAll().catch(() => [])
      ]);
      setSales(s); setProducts(p); setCustomers(c);
    } catch { toast.error('Failed to load data'); }
    finally { setLoading(false); }
  };

  const filteredSales = useMemo(() => {
    const q = search.toLowerCase();
    if (!q) return sales;
    return sales.filter(s =>
      (s.salesmanName || s.salesman_name || '').toLowerCase().includes(q) ||
      products.find(p => p.id === (s.product_id || s.productId))?.name?.toLowerCase().includes(q) ||
      customers.find(c => c.id === (s.customer_id || s.customerId))?.name?.toLowerCase().includes(q)
    );
  }, [sales, search, products, customers]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleProductChange = (e) => {
    const productId = e.target.value;
    const product = products.find(p => p.id === productId);
    setFormData(prev => ({ ...prev, productId, price: product ? product.price : '' }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!checkPermission(PERMISSIONS.CREATE_SALES)) { toast.error('Permission denied'); return; }
    if (user.role === ROLES.SALESMAN && !user.salesId && !user.sales_id) {
      toast.error('Sales ID not assigned. Contact admin.'); return;
    }
    try {
      const created = await salesAPI.create({
        productId: formData.productId,
        customerId: formData.customerId,
        quantity: parseInt(formData.quantity),
        price: parseFloat(formData.price),
        notes: formData.notes
      });
      setSales(prev => [created, ...prev]);
      // Deep Sync: update product stock
      setProducts(prev => prev.map(p =>
        p.id === formData.productId ? { ...p, stock: Math.max(0, p.stock - parseInt(formData.quantity)) } : p
      ));
      toast.success('✅ Sale recorded');
      setShowModal(false);
      setFormData({ productId: '', customerId: '', quantity: 1, price: '', notes: '' });
    } catch (error) { toast.error(error.message || 'Failed to record sale'); }
  };

  if (loading) return <div className="loading">Loading sales data...</div>;

  const isSalesman = user?.role === ROLES.SALESMAN;
  const totalSales = sales.reduce((sum, s) => sum + (parseFloat(s.total) || 0), 0);

  // Prepare clean export data — matches exactly what's shown in the table
  const prepareExportData = () => filteredSales.map(sale => {
    const items = sale.items || [];
    const productNames = items.map(i => i.name || 'N/A').join(', ') || 'N/A';
    const totalQty = items.reduce((s, i) => s + (parseInt(i.quantity) || 0), 0);
    const cust = customers.find(c => c.id === (sale.customer_id || sale.customerId));
    return {
      'ID': sale.id,
      'Sales ID': sale.sales_id || sale.salesId || '',
      'Salesman': sale.salesman_name || sale.salesmanName || 'N/A',
      'Product': productNames,
      'Customer': sale.customer_name || cust?.name || 'N/A',
      'Quantity': totalQty,
      'Price (₹)': items.length === 1 ? (parseFloat(items[0]?.price) || 0).toFixed(2) : '—',
      'Total (₹)': (parseFloat(sale.total) || 0).toFixed(2),
      'Date': safeDate(sale.created_at || sale.createdAt, 'MMM dd, yyyy HH:mm'),
    };
  });

  return (
    <div className="page container">
      <div className="page-header">
        <div>
          <div className="page-title">Sales Records</div>
          <div className="breadcrumb">
            Home / Sales · {sales.length} records · ₹{totalSales.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})} total
            {isSalesman && <> · <span className="sales-id-badge">Sales ID: <strong>{user.salesId || user.sales_id}</strong></span></>}
          </div>
        </div>
        <div className="page-actions">
          <button className="btn btn-secondary btn-excel" onClick={() => exportToExcel(prepareExportData(), 'Sales', search ? 'Filtered' : 'All-Records')}>📊 Excel</button>
          <button className="btn btn-secondary btn-pdf" onClick={() => exportToPDF(prepareExportData(), 'Sales', search ? 'Filtered' : 'All-Records')}>📄 PDF</button>
          {checkPermission(PERMISSIONS.CREATE_SALES) && (
            <button className="btn btn-primary" onClick={() => setShowModal(true)}>+ Record Sale</button>
          )}
        </div>
      </div>

      <div className="filter-bar">
        <input className="input filter-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="🔍 Search by salesman, product, or customer..." />
      </div>

      <div className="card data-table-card">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>ID</th><th>Sales ID</th><th>Salesman</th><th>Product</th><th>Customer</th><th>Qty</th><th>Price</th><th>Total</th><th>Date</th>
              </tr>
            </thead>
            <tbody>
              {filteredSales.length === 0 ? (
                <tr><td colSpan="9" className="empty-state">No sales records found</td></tr>
              ) : filteredSales.map(sale => {
                const items = sale.items || [];
                const cust = customers.find(c => c.id === (sale.customer_id || sale.customerId));
                const totalQty = items.reduce((s, i) => s + (parseInt(i.quantity) || 0), 0);
                const productName = items.length === 1
                  ? (items[0]?.name || 'N/A')
                  : items.length > 1
                    ? `${items.length} products`
                    : 'N/A';
                const unitPrice = items.length === 1 ? (parseFloat(items[0]?.price) || 0) : 0;
                return (
                  <tr key={sale.id}>
                    <td className="mono">{sale.id}</td>
                    <td><strong className="table-badge">{sale.sales_id || sale.salesId || '—'}</strong></td>
                    <td>{sale.salesman_name || sale.salesmanName || 'N/A'}</td>
                    <td>{productName}</td>
                    <td>{sale.customer_name || cust?.name || 'N/A'}</td>
                    <td>{totalQty || '—'}</td>
                    <td>₹{items.length === 1 ? unitPrice.toFixed(2) : (parseFloat(sale.total) || 0).toFixed(2)}</td>
                    <td><strong>₹{(parseFloat(sale.total) || 0).toFixed(2)}</strong></td>
                    <td>{safeDate(sale.created_at || sale.createdAt, 'MMM dd, yyyy HH:mm')}</td>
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
              <h3>💰 Record Sale</h3>
              <button className="modal-close" onClick={() => setShowModal(false)}>×</button>
            </div>
            <form onSubmit={handleSubmit} className="product-form">
              {isSalesman && (
                <div className="info-box">
                  <strong>Sales ID:</strong> {user.salesId || user.sales_id}
                </div>
              )}
              <div className="form-group">
                <label>Product *</label>
                <select name="productId" value={formData.productId} onChange={handleProductChange} required>
                  <option value="">{products.length === 0 ? 'No products' : 'Select product'}</option>
                  {products.map(p => (
                    <option key={p.id} value={p.id}>{p.name} (Stock: {p.stock}, ₹{p.price})</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Customer *</label>
                <select name="customerId" value={formData.customerId} onChange={handleInputChange} required>
                  <option value="">{customers.length === 0 ? 'No customers' : 'Select customer'}</option>
                  {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Quantity *</label>
                  <input type="number" name="quantity" min="1" value={formData.quantity} onChange={handleInputChange} required />
                </div>
                <div className="form-group">
                  <label>Price (₹) *</label>
                  <input type="number" step="0.01" name="price" value={formData.price} onChange={handleInputChange} required />
                </div>
              </div>
              <div className="form-group">
                <label>Notes</label>
                <textarea name="notes" value={formData.notes} onChange={handleInputChange} rows="3" />
              </div>
              <div className="form-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">✅ Record Sale</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Sales;
