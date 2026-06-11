import React, { useState, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { productsAPI } from '../services/api-rbac';
import { useAuth } from '../contexts/AuthContext';
import { PERMISSIONS } from '../services/rbac';
import { toast } from 'react-toastify';
import { exportToExcel, exportToPDF } from '../utils/exportToExcel';
import ConfirmModal from '../components/ConfirmModal';
import './Products.css';

const Products = () => {
  const { checkPermission } = useAuth();
  const { search: urlSearch } = useLocation();
  const qParam = useMemo(() => new URLSearchParams(urlSearch).get('q') || '', [urlSearch]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [search, setSearch] = useState(qParam);

  useEffect(() => {
    setSearch(qParam);
  }, [qParam]);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState('all');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [formData, setFormData] = useState({
    name: '', sku: '', category: '', price: '', cost: '',
    stock: '', minStock: '', unit: 'pcs', batch: '', expiryDate: '', description: ''
  });

  useEffect(() => { loadProducts(); }, []);

  const loadProducts = async () => {
    try {
      const data = await productsAPI.getAll();
      setProducts(data);
    } catch (error) {
      toast.error('Failed to load products');
    } finally {
      setLoading(false);
    }
  };

  const categories = useMemo(() => {
    const cats = [...new Set(products.map(p => p.category).filter(Boolean))];
    return cats.sort();
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter(p => {
      const q = search.toLowerCase();
      const matchesSearch = !q ||
        (p.name || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q);
      const matchesCat = categoryFilter === 'all' || p.category === categoryFilter;
      const matchesStock = stockFilter === 'all' ||
        (stockFilter === 'low' && p.stock <= (p.min_stock ?? p.minStock ?? 0)) ||
        (stockFilter === 'ok' && p.stock > (p.min_stock ?? p.minStock ?? 0));
      return matchesSearch && matchesCat && matchesStock;
    });
  }, [products, search, categoryFilter, stockFilter]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (editingProduct && !checkPermission(PERMISSIONS.EDIT_PRODUCTS)) {
      toast.error('Permission denied'); return;
    }
    if (!editingProduct && !checkPermission(PERMISSIONS.CREATE_PRODUCTS)) {
      toast.error('Permission denied'); return;
    }
    try {
      const productData = {
        ...formData,
        price: parseFloat(formData.price),
        cost: parseFloat(formData.cost),
        stock: parseInt(formData.stock),
        minStock: parseInt(formData.minStock)
      };
      if (editingProduct) {
        const updated = await productsAPI.update(editingProduct.id, productData);
        // Deep Sync: update state instantly
        setProducts(prev => prev.map(p => p.id === editingProduct.id ? { ...p, ...updated } : p));
        toast.success('✅ Product updated successfully');
      } else {
        const created = await productsAPI.create(productData);
        // Deep Sync: add to state instantly
        setProducts(prev => [created, ...prev]);
        toast.success('✅ Product created successfully');
      }
      handleCloseModal();
    } catch (error) {
      toast.error(error.message || 'Failed to save product');
    }
  };

  const handleEdit = (product) => {
    setEditingProduct(product);
    setFormData({
      name: product.name,
      sku: product.sku,
      category: product.category,
      price: product.price,
      cost: product.cost,
      stock: product.stock,
      minStock: product.min_stock ?? product.minStock ?? 0,
      unit: product.unit,
      batch: product.batch || '',
      expiryDate: product.expiry_date || product.expiryDate || '',
      description: product.description || ''
    });
    setShowModal(true);
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      await productsAPI.delete(deleteTarget.id);
      // Deep Sync: remove from state instantly
      setProducts(prev => prev.filter(p => p.id !== deleteTarget.id));
      toast.success('✅ Product deleted successfully');
    } catch (error) {
      toast.error(error.message || 'Failed to delete product');
    } finally {
      setDeleteTarget(null);
    }
  };

  const handleCloseModal = () => {
    setShowModal(false);
    setEditingProduct(null);
    setFormData({
      name: '', sku: '', category: '', price: '', cost: '',
      stock: '', minStock: '', unit: 'pcs', batch: '', expiryDate: '', description: ''
    });
  };

  if (loading) {
    return <div className="loading">Loading products...</div>;
  }

  const lowStockCount = products.filter(p => p.stock <= (p.min_stock ?? p.minStock ?? 0)).length;

  // Prepare clean export data — matches exactly what's shown in the table
  const prepareExportData = () => filteredProducts.map(product => {
    const isLow = product.stock <= (product.min_stock ?? product.minStock ?? 0);
    return {
      'SKU': product.sku || '',
      'Product Name': product.name || '',
      'Category': product.category || '',
      'Price (₹)': (parseFloat(product.price) || 0).toFixed(2),
      'Cost (₹)': (parseFloat(product.cost) || 0).toFixed(2),
      'Stock': `${product.stock} ${product.unit || 'pcs'}`,
      'Min Stock': product.min_stock ?? product.minStock ?? 0,
      'Status': isLow ? 'Low Stock' : 'In Stock',
    };
  });

  return (
    <div className="page container">
      <div className="page-header">
        <div>
          <div className="page-title">Product Management</div>
          <div className="breadcrumb">Home / Products · {products.length} total · {lowStockCount} low stock</div>
        </div>
        <div className="page-actions">
          <button className="btn btn-secondary btn-excel" onClick={() => {
            const catLabel = categoryFilter === 'all' ? 'All-Categories' : categoryFilter;
            const stockLabel = stockFilter === 'all' ? '' : (stockFilter === 'low' ? 'Low-Stock' : 'In-Stock');
            const filterLabel = stockLabel ? `${catLabel}_${stockLabel}` : catLabel;
            exportToExcel(prepareExportData(), 'Products', filterLabel);
          }}>
            📊 Excel
          </button>
          <button className="btn btn-secondary btn-pdf" onClick={() => {
            const catLabel = categoryFilter === 'all' ? 'All-Categories' : categoryFilter;
            const stockLabel = stockFilter === 'all' ? '' : (stockFilter === 'low' ? 'Low-Stock' : 'In-Stock');
            const filterLabel = stockLabel ? `${catLabel}_${stockLabel}` : catLabel;
            exportToPDF(prepareExportData(), 'Products', filterLabel);
          }}>
            📄 PDF
          </button>
          {checkPermission(PERMISSIONS.CREATE_PRODUCTS) && (
            <button className="btn btn-primary" onClick={() => setShowModal(true)}>
              + Add Product
            </button>
          )}
        </div>
      </div>

      {/* Filter bar */}
      <div className="filter-bar">
        <input
          className="input filter-search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="🔍 Search by name, SKU, or category..."
        />
        <select className="select filter-select" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
          <option value="all">All Categories</option>
          {categories.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <select className="select filter-select" value={stockFilter} onChange={(e) => setStockFilter(e.target.value)}>
          <option value="all">All Stock</option>
          <option value="ok">In Stock</option>
          <option value="low">Low Stock</option>
        </select>
      </div>

      {/* Table */}
      <div className="card data-table-card">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>SKU</th>
                <th>Product Name</th>
                <th>Category</th>
                <th>Price</th>
                <th>Cost</th>
                <th>Stock</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.length === 0 ? (
                <tr><td colSpan="8" className="empty-state">No products match your filters</td></tr>
              ) : (
                filteredProducts.map(product => {
                  const isLow = product.stock <= (product.min_stock ?? product.minStock ?? 0);
                  return (
                    <tr key={product.id} className={isLow ? 'row-warning' : ''}>
                      <td className="mono">{product.sku}</td>
                      <td><strong>{product.name}</strong></td>
                      <td><span className="table-badge">{product.category}</span></td>
                      <td>₹{(parseFloat(product.price) || 0).toFixed(2)}</td>
                      <td className="muted">₹{(parseFloat(product.cost) || 0).toFixed(2)}</td>
                      <td>
                        <span className={isLow ? 'stock-low' : 'stock-ok'}>
                          {product.stock} {product.unit}
                        </span>
                      </td>
                      <td>
                        <span className={`status-pill ${isLow ? 'status-warning' : 'status-success'}`}>
                          {isLow ? '⚠ Low' : '✓ OK'}
                        </span>
                      </td>
                      <td>
                        <div className="action-buttons">
                          {checkPermission(PERMISSIONS.EDIT_PRODUCTS) && (
                            <button className="btn btn-action btn-edit" onClick={() => handleEdit(product)} title="Edit">
                              ✏️ Edit
                            </button>
                          )}
                          {checkPermission(PERMISSIONS.DELETE_PRODUCTS) && (
                            <button className="btn btn-action btn-delete" onClick={() => setDeleteTarget(product)} title="Delete">
                              🗑 Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create/Edit Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={handleCloseModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editingProduct ? '✏️ Edit Product' : '➕ New Product'}</h3>
              <button className="modal-close" onClick={handleCloseModal}>×</button>
            </div>
            <form onSubmit={handleSubmit} className="product-form">
              <div className="form-row">
                <div className="form-group">
                  <label>Product Name *</label>
                  <input type="text" name="name" value={formData.name} onChange={handleInputChange} required autoFocus />
                </div>
                <div className="form-group">
                  <label>SKU *</label>
                  <input type="text" name="sku" value={formData.sku} onChange={handleInputChange} required />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Category *</label>
                  <input type="text" name="category" value={formData.category} onChange={handleInputChange} required />
                </div>
                <div className="form-group">
                  <label>Unit *</label>
                  <select name="unit" value={formData.unit} onChange={handleInputChange} required>
                    <option value="pcs">Pieces</option>
                    <option value="kg">Kilograms</option>
                    <option value="l">Liters</option>
                    <option value="box">Box</option>
                  </select>
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Price (₹) *</label>
                  <input type="number" step="0.01" name="price" value={formData.price} onChange={handleInputChange} required />
                </div>
                <div className="form-group">
                  <label>Cost (₹) *</label>
                  <input type="number" step="0.01" name="cost" value={formData.cost} onChange={handleInputChange} required />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Stock *</label>
                  <input type="number" name="stock" value={formData.stock} onChange={handleInputChange} required />
                </div>
                <div className="form-group">
                  <label>Min Stock *</label>
                  <input type="number" name="minStock" value={formData.minStock} onChange={handleInputChange} required />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Batch Number</label>
                  <input type="text" name="batch" value={formData.batch} onChange={handleInputChange} />
                </div>
                <div className="form-group">
                  <label>Expiry Date</label>
                  <input type="date" name="expiryDate" value={formData.expiryDate} onChange={handleInputChange} />
                </div>
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea name="description" value={formData.description} onChange={handleInputChange} rows="3" />
              </div>
              <div className="form-actions">
                <button type="button" className="btn btn-secondary" onClick={handleCloseModal}>Cancel</button>
                <button type="submit" className="btn btn-primary">{editingProduct ? '💾 Update' : '✅ Create'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmModal
        isOpen={!!deleteTarget}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
        title="Delete Product"
        message={`Are you sure you want to delete "${deleteTarget?.name}"? This action cannot be undone and will affect all related orders.`}
        confirmText="Yes, Delete Product"
        variant="danger"
      />
    </div>
  );
};

export default Products;
