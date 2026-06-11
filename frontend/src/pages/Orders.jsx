import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { ordersAPI, productsAPI, customersAPI } from '../services/api-rbac';
import { useAuth } from '../contexts/AuthContext';
import { PERMISSIONS } from '../services/rbac';
import { toast } from 'react-toastify';
import { safeDate } from '../utils/dateUtils';
import { exportToExcel, exportToPDF } from '../utils/exportToExcel';
import ConfirmModal from '../components/ConfirmModal';
import './Products.css'; // Shared styles

const Orders = () => {
  const { checkPermission } = useAuth();
  const { search: urlSearch } = useLocation();
  const qParam = useMemo(() => new URLSearchParams(urlSearch).get('q') || '', [urlSearch]);
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingOrder, setEditingOrder] = useState(null);
  const [search, setSearch] = useState(qParam);

  useEffect(() => {
    setSearch(qParam);
  }, [qParam]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [expandedItems, setExpandedItems] = useState(null);
  const [formData, setFormData] = useState({
    customerId: '', items: [{ productId: '', quantity: 1 }], notes: ''
  });

  // Close items dropdown on outside click
  useEffect(() => {
    if (!expandedItems) return;
    const handleClick = (e) => {
      if (!e.target.closest('.items-dropdown-wrapper')) setExpandedItems(null);
    };
    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, [expandedItems]);

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    try {
      const [ordersData, productsData, customersData] = await Promise.all([
        ordersAPI.getAll().catch(() => []),
        productsAPI.getAll().catch(() => []),
        customersAPI.getAll().catch(() => [])
      ]);
      setOrders(ordersData);
      setProducts(productsData);
      setCustomers(customersData);
    } catch { toast.error('Failed to load data'); }
    finally { setLoading(false); }
  };

  const filteredOrders = useMemo(() => {
    return orders.filter(o => {
      const q = search.toLowerCase();
      const matchSearch = !q ||
        (o.order_number || o.orderNumber || '').toLowerCase().includes(q) ||
        (o.customer_name || o.customerName || '').toLowerCase().includes(q);
      const matchStatus = statusFilter === 'all' || o.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [orders, search, statusFilter]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleItemChange = (index, field, value) => {
    const newItems = [...formData.items];
    newItems[index] = { ...newItems[index], [field]: value };
    // Auto-fill price from product
    if (field === 'productId') {
      const prod = products.find(p => p.id === value);
      if (prod) newItems[index].price = prod.price;
    }
    setFormData(prev => ({ ...prev, items: newItems }));
  };

  const addItem = () => {
    setFormData(prev => ({ ...prev, items: [...prev.items, { productId: '', quantity: 1 }] }));
  };

  const removeItem = (index) => {
    setFormData(prev => ({ ...prev, items: prev.items.filter((_, i) => i !== index) }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (formData.items.length === 0 || formData.items.some(item => !item.productId)) {
      toast.error('Please add at least one product'); return;
    }
    try {
      // Enrich items with product info
      const enrichedItems = formData.items.map(item => {
        const prod = products.find(p => p.id === item.productId);
        return { ...item, name: prod?.name || '', price: prod?.price || 0 };
      });
      const selectedCustomer = customers.find(c => c.id === formData.customerId);
      const payload = { ...formData, items: enrichedItems, customerName: selectedCustomer?.name || '' };

      if (editingOrder) {
        const updated = await ordersAPI.update(editingOrder.id, payload);
        setOrders(prev => prev.map(o => o.id === editingOrder.id ? { ...o, ...updated } : o));
        toast.success('✅ Order updated');
      } else {
        const created = await ordersAPI.create(payload);
        setOrders(prev => [created, ...prev]);
        // Deep Sync: update product stock locally
        enrichedItems.forEach(item => {
          setProducts(prev => prev.map(p =>
            p.id === item.productId ? { ...p, stock: Math.max(0, p.stock - item.quantity) } : p
          ));
        });
        toast.success('✅ Order created — stock updated');
      }
      handleCloseModal();
    } catch (error) {
      toast.error(error.message || 'Failed to save order');
    }
  };

  const handleEdit = (order) => {
    setEditingOrder(order);
    setFormData({
      customerId: order.customer_id || order.customerId,
      items: order.items?.length > 0 ? order.items.map(i => ({
        productId: i.product_id || i.productId, quantity: i.quantity
      })) : [{ productId: '', quantity: 1 }],
      notes: order.notes || ''
    });
    setShowModal(true);
  };

  const handleStatusChange = async (orderId, newStatus) => {
    if (!checkPermission(PERMISSIONS.EDIT_ORDERS)) {
      toast.error('Permission denied'); return;
    }
    try {
      await ordersAPI.update(orderId, { status: newStatus });
      // Deep Sync: update status instantly
      setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: newStatus } : o));
      toast.success(`✅ Status → ${newStatus}`);
    } catch (error) {
      toast.error(error.message || 'Failed to update status');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      await ordersAPI.delete(deleteTarget.id);
      // Deep Sync: remove from list + restore stock
      setOrders(prev => prev.filter(o => o.id !== deleteTarget.id));
      if (deleteTarget.items) {
        deleteTarget.items.forEach(item => {
          const pid = item.product_id || item.productId;
          if (pid) {
            setProducts(prev => prev.map(p =>
              p.id === pid ? { ...p, stock: p.stock + (item.quantity || 0) } : p
            ));
          }
        });
      }
      toast.success('✅ Order deleted — stock restored');
    } catch (error) {
      toast.error(error.message || 'Failed to delete order');
    } finally {
      setDeleteTarget(null);
    }
  };

  const handleCloseModal = () => {
    setShowModal(false);
    setEditingOrder(null);
    setFormData({ customerId: '', items: [{ productId: '', quantity: 1 }], notes: '' });
  };

  const orderTotal = (items) => {
    return items?.reduce((sum, i) => sum + (parseFloat(i.price || 0) * parseInt(i.quantity || 0, 10)), 0) || 0;
  };


  if (loading) return <div className="loading">Loading orders...</div>;

  // Prepare clean export data — matches exactly what's shown in the table
  const prepareExportData = () => filteredOrders.map(order => ({
    'Order #': order.order_number || order.orderNumber || '',
    'Customer': order.customer_name || order.customerName || '',
    'Items': `${order.items?.length || 0} items`,
    'Total (₹)': (parseFloat(order.total) || 0).toFixed(2),
    'Status': (order.status || '').charAt(0).toUpperCase() + (order.status || '').slice(1),
    'Date': safeDate(order.created_at || order.createdAt, 'MMM dd, yyyy'),
  }));

  return (
    <div className="page container">
      <div className="page-header">
        <div>
          <div className="page-title">Sales Orders</div>
          <div className="breadcrumb">Home / Orders · {orders.length} total</div>
        </div>
        <div className="page-actions">
          <button className="btn btn-secondary btn-excel" onClick={() => exportToExcel(prepareExportData(), 'Orders', statusFilter === 'all' ? 'All-Statuses' : statusFilter)}>📊 Excel</button>
          <button className="btn btn-secondary btn-pdf" onClick={() => exportToPDF(prepareExportData(), 'Orders', statusFilter === 'all' ? 'All-Statuses' : statusFilter)}>📄 PDF</button>
          {checkPermission(PERMISSIONS.CREATE_ORDERS) && (
            <button className="btn btn-primary" onClick={() => setShowModal(true)}>+ Create Order</button>
          )}
        </div>
      </div>

      <div className="filter-bar">
        <input className="input filter-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="🔍 Search by order # or customer..." />
        <select className="select filter-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="all">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="processing">Processing</option>
          <option value="shipped">Shipped</option>
          <option value="delivered">Delivered</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      <div className="card data-table-card">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Order #</th>
                <th>Customer</th>
                <th>Items</th>
                <th>Total</th>
                <th>Status</th>
                <th>Date</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredOrders.length === 0 ? (
                <tr><td colSpan="7" className="empty-state">No orders match your filters</td></tr>
              ) : filteredOrders.map(order => (
                <tr key={order.id}>
                  <td className="mono">{order.order_number || order.orderNumber}</td>
                  <td><strong>{order.customer_name || order.customerName || '—'}</strong></td>
                  <td>
                    <div className="items-dropdown-wrapper">
                      <button
                        className="items-badge-btn"
                        onClick={(e) => { e.stopPropagation(); setExpandedItems(expandedItems === order.id ? null : order.id); }}
                      >
                        <span className="items-badge-count">{order.items?.length || 0}</span>
                        <span className="items-badge-label">{order.items?.length === 1 ? 'product' : 'products'}</span>
                        <span className={`items-badge-arrow ${expandedItems === order.id ? 'open' : ''}`}>▾</span>
                      </button>
                      {expandedItems === order.id && (
                        <div className="items-dropdown-popover">
                          <div className="items-dropdown-header">
                            <span>Product</span>
                            <span>Qty</span>
                            <span>Price</span>
                            <span>Total</span>
                          </div>
                          {order.items?.map((item, idx) => (
                            <div key={idx} className="items-dropdown-row">
                              <span className="items-dropdown-name">{item.name || 'Unknown'}</span>
                              <span className="items-dropdown-qty">×{item.quantity}</span>
                              <span className="items-dropdown-price">₹{parseFloat(item.price || 0).toFixed(2)}</span>
                              <span className="items-dropdown-total">₹{(parseFloat(item.price || 0) * parseInt(item.quantity || 0)).toFixed(2)}</span>
                            </div>
                          ))}
                          <div className="items-dropdown-footer">
                            <span>Total ({order.items?.reduce((s, i) => s + (parseInt(i.quantity) || 0), 0)} units)</span>
                            <span>₹{order.items?.reduce((s, i) => s + (parseFloat(i.price || 0) * parseInt(i.quantity || 0)), 0).toFixed(2)}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </td>
                  <td><strong>₹{(parseFloat(order.total) || 0).toFixed(2)}</strong></td>
                  <td>
                    {checkPermission(PERMISSIONS.EDIT_ORDERS) ? (
                      <select
                        value={order.status}
                        onChange={(e) => handleStatusChange(order.id, e.target.value)}
                        className="status-select"
                      >
                        <option value="pending">Pending</option>
                        <option value="processing">Processing</option>
                        <option value="shipped">Shipped</option>
                        <option value="delivered">Delivered</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    ) : (
                      <span className={`status-pill status-${order.status}`}>{order.status}</span>
                    )}
                  </td>
                  <td>{safeDate(order.created_at || order.createdAt, 'MMM dd, yyyy')}</td>
                  <td>
                    <div className="action-buttons">
                      {checkPermission(PERMISSIONS.EDIT_ORDERS) && (
                        <button className="btn btn-action btn-edit" onClick={() => handleEdit(order)}>✏️ Edit</button>
                      )}
                      {checkPermission(PERMISSIONS.DELETE_ORDERS) && (
                        <button className="btn btn-action btn-delete" onClick={() => setDeleteTarget(order)}>🗑 Delete</button>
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
              <h3>{editingOrder ? '✏️ Edit Order' : '📦 New Order'}</h3>
              <button className="modal-close" onClick={handleCloseModal}>×</button>
            </div>
            <form onSubmit={handleSubmit} className="product-form">
              <div className="form-group">
                <label>Customer *</label>
                <select name="customerId" value={formData.customerId} onChange={handleInputChange} required>
                  <option value="">{customers.length === 0 ? 'No customers' : 'Select customer'}</option>
                  {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Order Items *</label>
                {formData.items.map((item, i) => (
                  <div key={i} className="order-item-row">
                    <select value={item.productId} onChange={(e) => handleItemChange(i, 'productId', e.target.value)} required>
                      <option value="">Select product</option>
                      {products.map(p => <option key={p.id} value={p.id}>{p.name} (Stock: {p.stock})</option>)}
                    </select>
                    <input type="number" min="1" value={item.quantity} onChange={(e) => handleItemChange(i, 'quantity', parseInt(e.target.value))} required placeholder="Qty" />
                    <button type="button" className="btn-remove" onClick={() => removeItem(i)} disabled={formData.items.length === 1}>✕</button>
                  </div>
                ))}
                <button type="button" className="btn-add-item" onClick={addItem}>+ Add Item</button>
              </div>
              <div className="form-group">
                <label>Notes</label>
                <textarea name="notes" value={formData.notes} onChange={handleInputChange} rows="3" />
              </div>
              <div className="form-actions">
                <button type="button" className="btn btn-secondary" onClick={handleCloseModal}>Cancel</button>
                <button type="submit" className="btn btn-primary">{editingOrder ? '💾 Update' : '✅ Create'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={!!deleteTarget}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
        title="Delete Order"
        message={`Are you sure you want to delete order "${deleteTarget?.order_number || deleteTarget?.orderNumber}"? Product stock will be restored.`}
        confirmText="Yes, Delete Order"
        variant="danger"
      />
    </div>
  );
};

export default Orders;
