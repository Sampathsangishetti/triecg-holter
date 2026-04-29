import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ecgAPI } from '../services/api';

function Dashboard() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    loadRecords();
  }, []);

  const loadRecords = async () => {
    try {
      const response = await ecgAPI.getUserRecords(1);
      setRecords(response.data);
    } catch (err) {
      console.log('No records yet');
      setRecords([]);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteClick = (e, recordId) => {
    e.stopPropagation();
    setDeletingId(recordId);
  };

  const confirmDelete = async () => {
    if (!deletingId) return;
    try {
      await ecgAPI.deleteRecord(deletingId);
      setDeletingId(null);
      loadRecords(); // Refresh list
    } catch (err) {
      const errorMsg = err.response?.data?.error || err.message || 'Unknown network error';
      alert('Action Failed: ' + errorMsg);
      console.error('Delete Error:', err);
      setDeletingId(null);
    }
  };

  const totalRecords = records.length;
  const completedRecords = records.filter((r) => r.status === 'COMPLETED').length;
  const lastUpload = records.length > 0 ? new Date(records[0].uploadTimestamp).toLocaleDateString() : 'N/A';

  return (
    <div className="fade-in">
      <div className="page-header">
        <h1 className="page-title">Dashboard</h1>
        <p className="page-subtitle">Welcome to TRIECG Holter ECG Analysis Platform</p>
      </div>

      {/* Metrics */}
      <div className="metrics-grid">
        <div className="metric-card info">
          <div className="metric-label">Total Records</div>
          <div className="metric-value">
            {totalRecords}
            <span className="metric-unit">files</span>
          </div>
          <div className="metric-icon">📁</div>
        </div>

        <div className="metric-card success">
          <div className="metric-label">Analyzed</div>
          <div className="metric-value">
            {completedRecords}
            <span className="metric-unit">complete</span>
          </div>
          <div className="metric-icon">✅</div>
        </div>

        <div className="metric-card">
          <div className="metric-label">Last Upload</div>
          <div className="metric-value" style={{ fontSize: '18px' }}>
            {lastUpload}
          </div>
          <div className="metric-icon">📅</div>
        </div>

        <div className="metric-card warning">
          <div className="metric-label">Quick Action</div>
          <button
            className="btn btn-primary btn-sm"
            onClick={() => navigate('/upload')}
            style={{ marginTop: '4px' }}
          >
            📤 Upload ECG
          </button>
          <div className="metric-icon">⚡</div>
        </div>
      </div>

      {/* Recent Records Table */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Recent ECG Records</h3>
            <p className="card-subtitle">Your latest uploaded ECG files and analysis results</p>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={() => navigate('/upload')}>
            + Upload New
          </button>
        </div>

        {deletingId && (
          <div style={{
            background: '#fef2f2',
            padding: '12px 20px',
            borderBottom: '1px solid #fee2e2',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            animation: 'fadeIn 0.3s'
          }}>
            <div style={{ color: '#991b1b', fontSize: '13px', fontWeight: 600 }}>
              🚨 Permanent Delete Record #{deletingId}? Are you sure?
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button className="btn btn-primary btn-sm" onClick={confirmDelete} style={{ background: '#ef4444' }}>
                Confirm Delete
              </button>
              <button className="btn btn-secondary btn-sm" onClick={() => setDeletingId(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <div className="loading-overlay">
            <div className="spinner"></div>
            <p className="loading-text">Loading records...</p>
          </div>
        ) : records.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px 20px' }}>
            <div style={{ fontSize: '48px', marginBottom: '16px', opacity: 0.5 }}>📂</div>
            <h3 style={{ marginBottom: '8px', color: 'var(--text-secondary)' }}>No Records Yet</h3>
            <p style={{ color: 'var(--text-muted)', marginBottom: '24px' }}>
              Upload your first ECG file to get started with analysis
            </p>
            <button className="btn btn-primary" onClick={() => navigate('/upload')}>
              📤 Upload ECG File
            </button>
          </div>
        ) : (
          <div className="table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Filename</th>
                  <th>Type</th>
                  <th>Duration</th>
                  <th>Status</th>
                  <th>Uploaded</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record.id}>
                    <td>#{record.id}</td>
                    <td style={{ fontWeight: 500 }}>{record.filename}</td>
                    <td>
                      <span className="badge badge-info">{record.fileType || '.csv'}</span>
                    </td>
                    <td>{record.durationSeconds ? `${record.durationSeconds.toFixed(1)}s` : 'N/A'}</td>
                    <td>
                      <span className={`badge ${record.status === 'COMPLETED' ? 'badge-success' : 'badge-warning'}`}>
                        {record.status}
                      </span>
                    </td>
                    <td>{new Date(record.uploadTimestamp).toLocaleString()}</td>
                     <td>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => navigate(`/results/${record.id}`)}
                        >
                          View Analysis
                        </button>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={(e) => handleDeleteClick(e, record.id)}
                          style={{ background: '#fef2f2', color: '#ef4444', border: '1px solid #fee2e2' }}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default Dashboard;
