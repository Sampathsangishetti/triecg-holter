import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { reportAPI } from '../services/api';

function Reports() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedReport, setSelectedReport] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    loadReports();
  }, []);

  const loadReports = async () => {
    try {
      const response = await reportAPI.getUserReports(1);
      setReports(response.data);
    } catch (err) {
      console.log('No reports yet');
      setReports([]);
    } finally {
      setLoading(false);
    }
  };

  const parseAlerts = (alertsStr) => {
    if (!alertsStr) return [];
    return alertsStr.split('||');
  };

  const getStatusBadge = (report) => {
    if (report.vtDetected) return <span className="badge badge-danger">VT Detected</span>;
    if (report.afibDetected) return <span className="badge badge-danger">AFib Detected</span>;
    if (report.svtDetected) return <span className="badge badge-danger">SVT Detected</span>;
    if (report.firstDegreeAvBlock) return <span className="badge badge-warning">1° AV Block</span>;
    if (report.bradycardiaDetected) return <span className="badge badge-warning">Bradycardia</span>;
    if (report.tachycardiaDetected) return <span className="badge badge-warning">Tachycardia</span>;
    return <span className="badge badge-success">Normal</span>;
  };

  if (loading) {
    return (
      <div className="loading-overlay">
        <div className="spinner"></div>
        <p className="loading-text">Loading reports...</p>
      </div>
    );
  }

  return (
    <div className="fade-in">
      <div className="page-header">
        <h1 className="page-title">Reports History</h1>
        <p className="page-subtitle">View all previous ECG analysis reports</p>
      </div>

      {reports.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '60px 20px' }}>
          <div style={{ fontSize: '48px', marginBottom: '16px', opacity: 0.5 }}>📋</div>
          <h3 style={{ marginBottom: '8px', color: 'var(--text-secondary)' }}>No Reports Yet</h3>
          <p style={{ color: 'var(--text-muted)', marginBottom: '24px' }}>
            Upload and analyze an ECG file to generate your first report
          </p>
          <button className="btn btn-primary" onClick={() => navigate('/upload')}>
            📤 Upload ECG File
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: '24px', flexWrap: 'wrap' }}>
          {/* Reports List */}
          <div style={{ flex: '1', minWidth: '400px' }}>
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">All Reports ({reports.length})</h3>
              </div>
              <div className="table-container">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>HR</th>
                      <th>Rhythm</th>
                      <th>Findings</th>
                      <th>Date</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reports.map((report) => (
                      <tr
                        key={report.id}
                        style={{
                          cursor: 'pointer',
                          background:
                            selectedReport?.id === report.id
                              ? 'rgba(59, 130, 246, 0.05)'
                              : 'transparent',
                        }}
                        onClick={() => setSelectedReport(report)}
                      >
                        <td>#{report.id}</td>
                        <td style={{ fontWeight: 600 }}>{report.heartRate?.toFixed(0)} bpm</td>
                        <td style={{ fontSize: '12px' }}>{report.rhythmClassification}</td>
                        <td>{getStatusBadge(report)}</td>
                        <td style={{ fontSize: '12px' }}>
                          {new Date(report.generatedAt).toLocaleDateString()}
                        </td>
                        <td>
                          <button
                            className="btn btn-primary btn-sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/results/${report.recordId}`);
                            }}
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Report Detail Panel */}
          {selectedReport && (
            <div style={{ flex: '1', minWidth: '350px' }}>
              <div className="card">
                <div className="card-header">
                  <h3 className="card-title">Report #{selectedReport.id} Details</h3>
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => setSelectedReport(null)}
                  >
                    ✕
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '20px' }}>
                  <div style={{ padding: '12px', background: 'var(--bg-glass)', borderRadius: '8px' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Heart Rate</div>
                    <div style={{ fontSize: '20px', fontWeight: 700 }}>{selectedReport.heartRate?.toFixed(0)} bpm</div>
                  </div>
                  <div style={{ padding: '12px', background: 'var(--bg-glass)', borderRadius: '8px' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>PR Interval</div>
                    <div style={{ fontSize: '20px', fontWeight: 700, color: selectedReport.prInterval > 200 ? '#ef4444' : 'inherit' }}>
                      {selectedReport.prInterval?.toFixed(1)} ms
                    </div>
                  </div>
                  <div style={{ padding: '12px', background: 'var(--bg-glass)', borderRadius: '8px' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>QRS Duration</div>
                    <div style={{ fontSize: '20px', fontWeight: 700 }}>{selectedReport.qrsDuration?.toFixed(1)} ms</div>
                  </div>
                  <div style={{ padding: '12px', background: 'var(--bg-glass)', borderRadius: '8px' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>QTc</div>
                    <div style={{ fontSize: '20px', fontWeight: 700 }}>{selectedReport.qtcInterval?.toFixed(1)} ms</div>
                  </div>
                  <div style={{ padding: '12px', background: 'var(--bg-glass)', borderRadius: '8px' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>SDNN</div>
                    <div style={{ fontSize: '20px', fontWeight: 700 }}>{selectedReport.sdnn?.toFixed(1)} ms</div>
                  </div>
                  <div style={{ padding: '12px', background: 'var(--bg-glass)', borderRadius: '8px' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>RMSSD</div>
                    <div style={{ fontSize: '20px', fontWeight: 700 }}>{selectedReport.rmssd?.toFixed(1)} ms</div>
                  </div>
                </div>

                <h4 style={{ fontSize: '14px', fontWeight: 600, marginBottom: '12px' }}>Rhythm</h4>
                <div
                  className={`badge ${
                    selectedReport.rhythmClassification === 'Normal Sinus Rhythm'
                      ? 'badge-success'
                      : 'badge-danger'
                  }`}
                  style={{ marginBottom: '16px', display: 'inline-flex' }}
                >
                  {selectedReport.rhythmClassification}
                </div>

                {selectedReport.alerts && (
                  <>
                    <h4 style={{ fontSize: '14px', fontWeight: 600, marginBottom: '12px' }}>Alerts</h4>
                    {parseAlerts(selectedReport.alerts).map((alert, i) => (
                      <div key={i} style={{ fontSize: '13px', padding: '6px 0', color: 'var(--text-secondary)' }}>
                        {alert}
                      </div>
                    ))}
                  </>
                )}

                <div style={{ marginTop: '16px' }}>
                  <button
                    className="btn btn-primary"
                    onClick={() => navigate(`/results/${selectedReport.recordId}`)}
                  >
                    View Full Analysis →
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default Reports;
