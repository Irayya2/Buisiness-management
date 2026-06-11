import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useNotifications } from '../contexts/NotificationContext';
import { PERMISSIONS } from '../services/rbac';
import { productsAPI, ordersAPI, customersAPI, suppliersAPI, invoicesAPI } from '../services/api-rbac';
import ConfirmModal from './ConfirmModal';
import './Layout.css';

const ROLE_BADGES = {
  director:        { label: 'Admin',      color: '#6366f1', icon: '👑' },
  assistant:       { label: 'Admin',      color: '#8b5cf6', icon: '🤝' },
  cluster_head:    { label: 'Oversight',  color: '#0ea5e9', icon: '🏢' },
  cluster_manager: { label: 'Oversight',  color: '#06b6d4', icon: '📊' },
  branch_manager:  { label: 'Operations', color: '#10b981', icon: '🏪' },
  billing_staff:   { label: 'Specialist', color: '#f59e0b', icon: '🧾' },
  salesman:        { label: 'Specialist', color: '#ef4444', icon: '💼' },
  accountant:      { label: 'Finance',    color: '#ec4899', icon: '📒' },
};

const Layout = () => {
  const { user, logout, checkPermission, getRoleName } = useAuth();
  const { unreadCount, notifications, markAsRead, markAllAsRead } = useNotifications();
  const location = useLocation();
  const navigate = useNavigate();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const notifRef = useRef(null);
  const accountRef = useRef(null);

  // Search Results States
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState({
    products: [],
    orders: [],
    customers: [],
    suppliers: [],
    invoices: []
  });

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setShowNotifications(false);
      }
      if (accountRef.current && !accountRef.current.contains(e.target)) {
        setShowAccountMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = async () => {
    setShowLogoutConfirm(false);
    await logout();
    navigate('/login');
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    const query = searchQuery.trim().toLowerCase();
    if (!query) return;

    setSearching(true);
    setShowSearchModal(true);

    try {
      const [prods, ords, custs, supps, invs] = await Promise.all([
        checkPermission(PERMISSIONS.VIEW_PRODUCTS) ? productsAPI.getAll().catch(() => []) : Promise.resolve([]),
        checkPermission(PERMISSIONS.VIEW_ORDERS) ? ordersAPI.getAll().catch(() => []) : Promise.resolve([]),
        checkPermission(PERMISSIONS.VIEW_CUSTOMERS) ? customersAPI.getAll().catch(() => []) : Promise.resolve([]),
        checkPermission(PERMISSIONS.VIEW_SUPPLIERS) ? suppliersAPI.getAll().catch(() => []) : Promise.resolve([]),
        checkPermission(PERMISSIONS.VIEW_BILLING) ? invoicesAPI.getAll().catch(() => []) : Promise.resolve([]),
      ]);

      const matchedProducts = prods.filter(p => 
        (p.name || '').toLowerCase().includes(query) || 
        (p.sku || '').toLowerCase().includes(query) || 
        (p.category || '').toLowerCase().includes(query)
      );

      const matchedOrders = ords.filter(o => 
        (o.order_number || o.orderNumber || '').toLowerCase().includes(query) ||
        (o.customer_name || o.customerName || '').toLowerCase().includes(query)
      );

      const matchedCustomers = custs.filter(c => 
        (c.name || '').toLowerCase().includes(query) || 
        (c.email || '').toLowerCase().includes(query) || 
        (c.phone || '').toLowerCase().includes(query)
      );

      const matchedSuppliers = supps.filter(s => 
        (s.name || '').toLowerCase().includes(query) || 
        (s.contact_person || '').toLowerCase().includes(query) ||
        (s.email || '').toLowerCase().includes(query)
      );

      const matchedInvoices = invs.filter(i => 
        (i.invoice_number || i.invoiceNumber || '').toLowerCase().includes(query) ||
        (i.customer_name || i.customerName || '').toLowerCase().includes(query)
      );

      setSearchResults({
        products: matchedProducts,
        orders: matchedOrders,
        customers: matchedCustomers,
        suppliers: matchedSuppliers,
        invoices: matchedInvoices
      });
    } catch (err) {
      console.error('Search error:', err);
    } finally {
      setSearching(false);
    }
  };

  const handleResultClick = (path, searchVal) => {
    setShowSearchModal(false);
    setSearchQuery('');
    navigate(`${path}?q=${encodeURIComponent(searchVal)}`);
  };

  const totalMatches = useMemo(() => {
    return searchResults.products.length +
      searchResults.orders.length +
      searchResults.customers.length +
      searchResults.suppliers.length +
      searchResults.invoices.length;
  }, [searchResults]);

  const isActive = (path) => location.pathname === path;

  const roleBadge = ROLE_BADGES[user?.role] || { label: 'User', color: '#64748b', icon: '👤' };

  const navSections = [
    {
      title: 'Overview',
      items: [
        { path: '/', label: 'Dashboard', icon: '📊', permission: PERMISSIONS.VIEW_DASHBOARD },
        { path: '/analytics', label: 'Analytics', icon: '📈', permission: PERMISSIONS.VIEW_ANALYTICS },
      ]
    },
    {
      title: 'Operations',
      items: [
        { path: '/orders', label: 'Orders', icon: '📦', permission: PERMISSIONS.VIEW_ORDERS },
        { path: '/products', label: 'Products', icon: '🏷️', permission: PERMISSIONS.VIEW_PRODUCTS },
        { path: '/customers', label: 'Customers', icon: '👥', permission: PERMISSIONS.VIEW_CUSTOMERS },
        { path: '/suppliers', label: 'Suppliers', icon: '🏭', permission: PERMISSIONS.VIEW_SUPPLIERS },
      ]
    },
    {
      title: 'Finance',
      items: [
        { path: '/billing', label: 'Billing', icon: '🧾', permission: PERMISSIONS.VIEW_BILLING },
        { path: '/sales', label: 'Sales', icon: '💰', permission: PERMISSIONS.VIEW_SALES },
        { path: '/accounting', label: 'Accounting', icon: '📒', permission: PERMISSIONS.VIEW_ACCOUNTS },
      ]
    },
    {
      title: 'System',
      items: [
        { path: '/settings', label: 'Settings', icon: '⚙️', permission: PERMISSIONS.VIEW_SETTINGS },
      ]
    }
  ].map(section => ({
    ...section,
    items: section.items.filter(item => !item.permission || checkPermission(item.permission))
  })).filter(section => section.items.length > 0);

  return (
    <div className={`layout ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      <nav className="sidebar">
        <div className="sidebar-header">
          <div className="sidebar-brand" onClick={() => navigate('/')} role="button" tabIndex={0}>
            <div className="brand-mark" aria-hidden="true">BM</div>
            {!sidebarCollapsed && (
              <div className="brand-text">
                <div className="brand-name">Business Manager</div>
                <div className="brand-subtitle" style={{ color: roleBadge.color }}>{getRoleName()}</div>
              </div>
            )}
          </div>
          <button 
            className="sidebar-toggle" 
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)} 
            type="button"
            aria-label="Toggle sidebar"
          >
            {sidebarCollapsed ? '→' : '←'}
          </button>
        </div>

        {/* Role badge */}
        {!sidebarCollapsed && (
          <div className="sidebar-role-badge" style={{ '--badge-color': roleBadge.color }}>
            <span className="role-badge-icon">{roleBadge.icon}</span>
            <div className="role-badge-info">
              <span className="role-badge-name">{getRoleName()}</span>
              <span className="role-badge-level">{roleBadge.label} Access</span>
            </div>
          </div>
        )}

        <div className="sidebar-nav">
          {navSections.map(section => (
            <div className="nav-section" key={section.title}>
              {!sidebarCollapsed && <div className="nav-section-title">{section.title}</div>}
              <ul className="sidebar-menu">
                {section.items.map(item => (
                  <li key={item.path}>
                    <Link 
                      to={item.path} 
                      className={isActive(item.path) ? 'active' : ''}
                      title={sidebarCollapsed ? item.label : undefined}
                    >
                      <span className="nav-icon" aria-hidden="true">{item.icon}</span>
                      {!sidebarCollapsed && <span className="nav-label">{item.label}</span>}
                      {isActive(item.path) && <span className="nav-active-indicator" />}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="sidebar-footer">
          <button 
            className="sidebar-footer-link danger" 
            onClick={() => setShowLogoutConfirm(true)} 
            type="button"
          >
            <span className="nav-icon" aria-hidden="true">🚪</span>
            {!sidebarCollapsed && <span className="nav-label">Logout</span>}
          </button>
        </div>
      </nav>

      <div className="main-content">
        <header className="topbar">
          <div className="topbar-left">
            <div className="topbar-title">
              <div className="topbar-title-text">
                {location.pathname === '/' ? 'Dashboard' :
                 location.pathname.slice(1).charAt(0).toUpperCase() + location.pathname.slice(2)}
              </div>
              <div className="topbar-title-subtext">
                <span className="topbar-role-dot" style={{ background: roleBadge.color }} />
                {getRoleName()}
              </div>
            </div>
          </div>

          <div className="topbar-center">
            <form className="search-bar" onSubmit={handleSearch}>
              <span className="search-icon">🔍</span>
              <input
                type="text"
                placeholder="Search products, orders, customers..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="search-input input"
              />
            </form>
          </div>

          <div className="topbar-right">
            <div className="notification-dropdown" ref={notifRef}>
              <button
                className="btn btn-ghost btn-icon notification-btn"
                onClick={() => {
                  setShowNotifications(!showNotifications);
                  setShowAccountMenu(false);
                }}
                aria-label="Notifications"
              >
                <span aria-hidden="true">🔔</span>
                {unreadCount > 0 && <span className="badge">{unreadCount}</span>}
              </button>
              {showNotifications && (
                <div className="notification-panel">
                  <div className="notification-header">
                    <h3>Notifications</h3>
                    {unreadCount > 0 && (
                      <button className="btn btn-primary btn-sm" onClick={markAllAsRead} type="button">
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="notification-list">
                    {notifications.length === 0 ? (
                      <p className="no-notifications">No notifications</p>
                    ) : (
                      notifications.slice(0, 10).map(notif => (
                        <div
                          key={notif.id}
                          className={`notification-item ${notif.read ? '' : 'unread'}`}
                          onClick={() => {
                            markAsRead(notif.id);
                            if (notif.link) navigate(notif.link);
                            setShowNotifications(false);
                          }}
                        >
                          <div className="notification-type">{notif.type === 'warning' ? '⚠️' : 'ℹ️'}</div>
                          <div className="notification-content">
                            <strong>{notif.title}</strong>
                            <p>{notif.message}</p>
                            <small>{new Date(notif.createdAt).toLocaleString()}</small>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="account-dropdown" ref={accountRef}>
              <button
                className="account-btn"
                onClick={() => {
                  setShowAccountMenu(!showAccountMenu);
                  setShowNotifications(false);
                }}
                type="button"
              >
                <div className="account-avatar" style={{ background: `linear-gradient(135deg, ${roleBadge.color}, ${roleBadge.color}88)` }}>
                  {user?.name?.charAt(0)?.toUpperCase() || user?.username?.charAt(0)?.toUpperCase() || 'U'}
                </div>
                <div className="account-info">
                  <span className="account-name">{user?.name || user?.username}</span>
                  <span className="account-role">{getRoleName()}</span>
                </div>
                <span className="account-arrow">▼</span>
              </button>
              {showAccountMenu && (
                <div className="account-menu">
                  <div className="account-menu-header">
                    <div className="account-avatar-large" style={{ background: `linear-gradient(135deg, ${roleBadge.color}, ${roleBadge.color}88)` }}>
                      {user?.name?.charAt(0)?.toUpperCase() || user?.username?.charAt(0)?.toUpperCase() || 'U'}
                    </div>
                    <div>
                      <div className="account-menu-name">{user?.name || user?.username}</div>
                      <div className="account-menu-email">{user?.email}</div>
                    </div>
                  </div>
                  <div className="account-menu-divider"></div>
                  <div className="account-menu-item" onClick={() => { navigate('/settings'); setShowAccountMenu(false); }}>
                    <span className="menu-icon">⚙️</span>
                    <span>Settings</span>
                  </div>
                  <div className="account-menu-item danger" onClick={() => { setShowAccountMenu(false); setShowLogoutConfirm(true); }}>
                    <span className="menu-icon">🚪</span>
                    <span>Logout</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="content-area">
          <Outlet />
        </main>
      </div>

      <ConfirmModal
        isOpen={showLogoutConfirm}
        onConfirm={handleLogout}
        onCancel={() => setShowLogoutConfirm(false)}
        title="Sign Out"
        message="Are you sure you want to sign out? You'll need to log in again to access the dashboard."
        confirmText="Sign Out"
        cancelText="Stay"
        variant="warning"
      />

      {showSearchModal && (
        <div className="search-modal-overlay" onClick={() => setShowSearchModal(false)}>
          <div className="search-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="search-modal-header">
              <h3>🔍 Search Results for &ldquo;{searchQuery}&rdquo;</h3>
              <button className="search-modal-close" onClick={() => setShowSearchModal(false)}>&times;</button>
            </div>
            <div className="search-modal-body">
              {searching ? (
                <div className="search-loading">
                  <div className="search-spinner" />
                  <p>Searching database...</p>
                </div>
              ) : totalMatches === 0 ? (
                <div className="search-no-results">
                  <p>No results found for &ldquo;{searchQuery}&rdquo;.</p>
                </div>
              ) : (
                <div className="search-results-grid">
                  {/* Products */}
                  {searchResults.products.length > 0 && (
                    <div className="search-category-section">
                      <div className="search-category-title">
                        <span>Products</span>
                        <span className="search-category-count">{searchResults.products.length}</span>
                      </div>
                      <div className="search-results-list">
                        {searchResults.products.map(p => (
                          <div
                            key={p.id}
                            className="search-result-card"
                            onClick={() => handleResultClick('/products', p.name)}
                          >
                            <div className="search-result-title">
                              <span>{p.name}</span>
                              <span className="mono font-sm">{p.sku}</span>
                            </div>
                            <div className="search-result-subtext">
                              <span>{p.category || 'No Category'}</span>
                              <strong>₹{(parseFloat(p.price) || 0).toFixed(2)}</strong>
                            </div>
                            <div className="search-result-subtext" style={{ fontSize: '11px' }}>
                              <span>Stock: {p.stock} {p.unit}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Orders */}
                  {searchResults.orders.length > 0 && (
                    <div className="search-category-section">
                      <div className="search-category-title">
                        <span>Orders</span>
                        <span className="search-category-count">{searchResults.orders.length}</span>
                      </div>
                      <div className="search-results-list">
                        {searchResults.orders.map(o => (
                          <div
                            key={o.id}
                            className="search-result-card"
                            onClick={() => handleResultClick('/orders', o.order_number || o.orderNumber)}
                          >
                            <div className="search-result-title">
                              <span>{o.order_number || o.orderNumber}</span>
                              <span className={`status-pill status-${o.status}`} style={{ fontSize: '10px', padding: '2px 6px' }}>{o.status}</span>
                            </div>
                            <div className="search-result-subtext">
                              <span>{o.customer_name || o.customerName || 'N/A'}</span>
                              <strong>₹{(parseFloat(o.total) || 0).toFixed(2)}</strong>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Invoices */}
                  {searchResults.invoices.length > 0 && (
                    <div className="search-category-section">
                      <div className="search-category-title">
                        <span>Invoices</span>
                        <span className="search-category-count">{searchResults.invoices.length}</span>
                      </div>
                      <div className="search-results-list">
                        {searchResults.invoices.map(i => (
                          <div
                            key={i.id}
                            className="search-result-card"
                            onClick={() => handleResultClick('/billing', i.invoice_number || i.invoiceNumber)}
                          >
                            <div className="search-result-title">
                              <span>{i.invoice_number || i.invoiceNumber}</span>
                              <span className={`status-pill status-${i.status}`} style={{ fontSize: '10px', padding: '2px 6px' }}>{i.status}</span>
                            </div>
                            <div className="search-result-subtext">
                              <span>{i.customer_name || i.customerName || 'N/A'}</span>
                              <strong>₹{(parseFloat(i.total || i.amount) || 0).toFixed(2)}</strong>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Customers */}
                  {searchResults.customers.length > 0 && (
                    <div className="search-category-section">
                      <div className="search-category-title">
                        <span>Customers</span>
                        <span className="search-category-count">{searchResults.customers.length}</span>
                      </div>
                      <div className="search-results-list">
                        {searchResults.customers.map(c => (
                          <div
                            key={c.id}
                            className="search-result-card"
                            onClick={() => handleResultClick('/customers', c.name)}
                          >
                            <div className="search-result-title">
                              <span>{c.name}</span>
                              <span className="text-muted" style={{ fontSize: '11px' }}>{c.type}</span>
                            </div>
                            <div className="search-result-subtext">
                              <span>{c.email || 'No email'}</span>
                              <span>{c.phone || 'No phone'}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Suppliers */}
                  {searchResults.suppliers.length > 0 && (
                    <div className="search-category-section">
                      <div className="search-category-title">
                        <span>Suppliers</span>
                        <span className="search-category-count">{searchResults.suppliers.length}</span>
                      </div>
                      <div className="search-results-list">
                        {searchResults.suppliers.map(s => (
                          <div
                            key={s.id}
                            className="search-result-card"
                            onClick={() => handleResultClick('/suppliers', s.name)}
                          >
                            <div className="search-result-title">
                              <span>{s.name}</span>
                            </div>
                            <div className="search-result-subtext">
                              <span>{s.contact_person || 'No contact'}</span>
                              <span>{s.email || 'No email'}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Layout;
