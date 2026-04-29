import React from 'react';

/**
 * ManualEditPanel — Context panel for manual beat reclassification.
 * Displays when a QRS peak is selected on the chart.
 */
function ManualEditPanel({ selectedBeat, onClassify, onDelete, onClose, apiLoading }) {
  if (!selectedBeat) return null;

  const beatMap = {
    NORMAL:   { label: 'R — Normal Beat',  icon: '🟢', cls: 'badge-success' },
    PVC:      { label: 'V — PVC',          icon: '🔴', cls: 'badge-danger'  },
    PAC:      { label: 'S — PAC',          icon: '🔵', cls: 'badge-info'    },
    ARTIFACT: { label: 'X — Artifact',     icon: '⚫', cls: 'badge-muted'   },
  };

  return (
    <div className="manual-edit-panel fade-in">
      <div className="manual-edit-header">
        <span>🖊 Manual Beat Correction</span>
        <button className="btn btn-sm btn-secondary" onClick={onClose}>✕</button>
      </div>
      <div className="manual-edit-body">
        <div style={{ marginBottom: 12, color: 'var(--text-muted)', fontSize: 13 }}>
          Beat #{selectedBeat.index} at{' '}
          <strong>{(selectedBeat.timestampMs / 1000).toFixed(3)}s</strong>
          {' '}— Current: <span className={`badge ${beatMap[selectedBeat.currentType]?.cls || 'badge-info'}`}>{selectedBeat.currentType}</span>
        </div>
        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12 }}>
          Reclassify this beat as:
        </p>
        <div className="manual-edit-buttons">
          {Object.entries(beatMap).map(([type, meta]) => (
            <button
              key={type}
              className={`btn btn-secondary btn-sm ${selectedBeat.currentType === type ? 'active' : ''}`}
              style={{ gap: 6 }}
              onClick={() => onClassify(type)}
              disabled={apiLoading}
            >
              {meta.icon} {meta.label}
            </button>
          ))}
        </div>
        <div style={{ marginTop: 12, borderTop: '1px solid var(--border-color)', paddingTop: 12 }}>
          <button
            className="btn btn-danger btn-sm"
            onClick={onDelete}
            disabled={apiLoading}
          >
            🗑 Delete this Beat (Mark as Artifact)
          </button>
        </div>
        {apiLoading && (
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 8 }}>
            Saving correction...
          </p>
        )}
      </div>
    </div>
  );
}

export default ManualEditPanel;
