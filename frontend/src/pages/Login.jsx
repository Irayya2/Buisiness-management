import React, { useMemo, useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { toast } from 'react-toastify';
import './Login.css';

/* ─── Role → default landing page mapping ─────────────────────────────────── */
const ROLE_REDIRECT = {
  director:        '/',
  assistant:       '/',
  cluster_head:    '/',
  cluster_manager: '/',
  branch_manager:  '/',
  billing_staff:   '/billing',
  salesman:        '/sales',
  accountant:      '/accounting',
};

const ROLE_COLORS = {
  'Director':        '#6366f1',
  'Assistant':       '#8b5cf6',
  'Cluster Head':    '#0ea5e9',
  'Cluster Manager': '#06b6d4',
  'Branch Manager':  '#10b981',
  'Billing Staff':   '#f59e0b',
  'Salesman':        '#ef4444',
  'Accountant':      '#ec4899',
};

const Login = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [formError, setFormError] = useState('');
  const [showQuickAccess, setShowQuickAccess] = useState(false);
  const quickAccessRef = useRef(null);
  const { login } = useAuth();
  const navigate = useNavigate();

  const demoAccounts = [
    { role: 'Director',        username: 'directordirector',       password: 'directordirector',       icon: '👑' },
    { role: 'Assistant',       username: 'assistantassistant',     password: 'assistantassistant',     icon: '🤝' },
    { role: 'Cluster Head',    username: 'clusterheadclusterhead', password: 'clusterheadclusterhead', icon: '🏢' },
    { role: 'Cluster Manager', username: 'clustermgrclustermgr',   password: 'clustermgrclustermgr',   icon: '📊' },
    { role: 'Branch Manager',  username: 'branchmgrbranchmgr',     password: 'branchmgrbranchmgr',     icon: '🏪' },
    { role: 'Billing Staff',   username: 'billingbilling',         password: 'billingbilling',         icon: '🧾' },
    { role: 'Salesman',        username: 'salesmansalesman',       password: 'salesmansalesman',       icon: '💼' },
    { role: 'Accountant',      username: 'accountantaccountant',   password: 'accountantaccountant',   icon: '📒' },
  ];

  // Close quick access dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (quickAccessRef.current && !quickAccessRef.current.contains(e.target)) {
        setShowQuickAccess(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const errors = useMemo(() => {
    const e = {};
    if (!username.trim()) e.username = 'Username is required';
    if (!password) e.password = 'Password is required';
    return e;
  }, [password, username]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (Object.keys(errors).length > 0) {
      toast.error('Please fix the highlighted fields');
      return;
    }

    setLoading(true);

    const result = await login(username, password);

    if (result.success) {
      toast.success('Welcome back! Redirecting to your dashboard…');
      const currentUser = JSON.parse(localStorage.getItem('currentUser') || '{}');
      const targetPath = ROLE_REDIRECT[currentUser.role] || '/';
      navigate(targetPath);
    } else {
      setFormError(result.error || 'Login failed. Please check your credentials.');
      toast.error(result.error || 'Login failed');
    }

    setLoading(false);
  };

  const fillDemoCredentials = (demoUsername, demoPassword) => {
    setUsername(demoUsername);
    setPassword(demoPassword);
    setFormError('');
    setShowQuickAccess(false);
  };

  return (
    <div className="auth-shell">
      {/* Left panel — Logo area */}
      <div className="auth-left">
        <div className="auth-left-inner">
          <div className="auth-logo-area">
            <img src="/logo.png" alt="Prodora Logo" className="auth-logo-img" />
          </div>
          <div className="hero-badge">Business Management System</div>
          <h1 className="auth-title">Enterprise Operations Platform</h1>
          <p className="auth-subtitle">
            Unified dashboard for sales, billing, inventory, and financial management — 
            built with role-based access control for 8 distinct operational roles.
          </p>

          <div className="auth-features">
            <div className="auth-feature">
              <div className="auth-feature-icon">📊</div>
              <div>
                <div className="auth-feature-title">Data-Driven Dashboards</div>
                <div className="auth-feature-text">Real-time KPIs, revenue trends, and conversion analytics.</div>
              </div>
            </div>
            <div className="auth-feature">
              <div className="auth-feature-icon">🔐</div>
              <div>
                <div className="auth-feature-title">8-Role RBAC System</div>
                <div className="auth-feature-text">From Director to Salesman — each role sees only what they need.</div>
              </div>
            </div>
            <div className="auth-feature">
              <div className="auth-feature-icon">⚡</div>
              <div>
                <div className="auth-feature-title">Instant Sync</div>
                <div className="auth-feature-text">Full-circle CRUD with real-time state updates and validation.</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right panel — Login card */}
      <div className="auth-right">
        <div className="auth-card card">
          <div className="auth-card-header">
            <div className="auth-brand">
              <div className="auth-brand-marker">
                <img src="/logo.png" alt="Prodora" className="brand-mark-logo" />
              </div>

              <div>
                <div className="auth-brand-name">Prodora</div>
                <div className="auth-brand-sub">Sign in to your account</div>
              </div>
            </div>
          </div>

          <div className="auth-card-body">
            {formError && (
              <div className="auth-alert" role="alert">
                <span className="auth-alert-icon">⚠️</span>
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="auth-form" noValidate>
              <div className="auth-field">
                <label htmlFor="username" className="auth-label">Username</label>
                <div className="auth-input-wrap">
                  <span className="auth-input-icon">👤</span>
                  <input
                    type="text"
                    id="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Enter your username"
                    className={`input ${errors.username && !username ? 'input-error' : ''}`}
                    aria-invalid={Boolean(errors.username)}
                    autoComplete="username"
                  />
                </div>
              </div>

              <div className="auth-field">
                <label htmlFor="password" className="auth-label">Password</label>
                <div className="auth-password">
                  <span className="auth-input-icon">🔒</span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    id="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className={`input ${errors.password && !password ? 'input-error' : ''}`}
                    aria-invalid={Boolean(errors.password)}
                    autoComplete="current-password"
                  />
                  <button
                    className="btn btn-ghost btn-icon auth-eye"
                    type="button"
                    onClick={() => setShowPassword(v => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? '🙈' : '👁'}
                  </button>
                </div>
              </div>

              <div className="auth-row">
                <label className="auth-check">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                  />
                  <span>Remember me</span>
                </label>
              </div>

              <button type="submit" className="login-btn" disabled={loading}>
                {loading ? (
                  <span className="login-btn-loading">
                    <span className="spinner"></span>
                    Signing in…
                  </span>
                ) : (
                  'Sign in →'
                )}
              </button>
            </form>

            <div className="demo-dropdown-wrapper" ref={quickAccessRef}>
              <button
                type="button"
                className="demo-arrow-btn"
                onClick={() => setShowQuickAccess(!showQuickAccess)}
                title="Toggle Demo Accounts"
              >
                <span className="demo-arrow-icon">{showQuickAccess ? '▲' : '▼'}</span>
                <span className="demo-arrow-text">Demo Accounts</span>
              </button>

              {showQuickAccess && (
                <div className="quick-access-dropdown bottom-aligned">
                  <div className="quick-access-title">Quick Access — Select Role</div>
                  {demoAccounts.map((account) => (
                    <button
                      key={account.username}
                      type="button"
                      className="quick-access-item"
                      onClick={() => fillDemoCredentials(account.username, account.password)}
                      style={{ '--role-color': ROLE_COLORS[account.role] }}
                    >
                      <span className="quick-access-icon">{account.icon}</span>
                      <span className="quick-access-info">
                        <strong>{account.role}</strong>
                        <span className="quick-access-user">{account.username}</span>
                      </span>
                      <span className="quick-access-arrow">→</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
