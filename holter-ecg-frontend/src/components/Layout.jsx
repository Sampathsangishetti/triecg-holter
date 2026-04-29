import React from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';

function Layout({ user, onLogout }) {
  const navigate = useNavigate();

  const handleLogout = () => {
    onLogout();
    navigate('/login');
  };

  return (
    <div className="app-layout">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="sidebar-header">
          <div className="sidebar-logo">
            <div className="sidebar-logo-icon">💓</div>
            <div>
              <h1>TRIECG</h1>
              <span>Holter ECG Analysis</span>
            </div>
          </div>
        </div>

        <nav className="sidebar-nav">
          <NavLink
            to="/dashboard"
            className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
          >
            <span className="nav-item-icon">📊</span>
            Dashboard
          </NavLink>

          <NavLink
            to="/upload"
            className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
          >
            <span className="nav-item-icon">📤</span>
            Upload ECG
          </NavLink>

          <NavLink
            to="/reports"
            className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
          >
            <span className="nav-item-icon">📋</span>
            Reports History
          </NavLink>
        </nav>

        <div className="sidebar-footer">
          <div className="nav-item" style={{ marginBottom: '8px', cursor: 'default' }}>
            <span className="nav-item-icon">👤</span>
            <span>{user?.username || 'User'}</span>
          </div>
          <button className="nav-item" onClick={handleLogout} style={{ color: '#ef4444' }}>
            <span className="nav-item-icon">🚪</span>
            Logout
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="main-content fade-in">
        <Outlet />
      </main>
    </div>
  );
}

export default Layout;
