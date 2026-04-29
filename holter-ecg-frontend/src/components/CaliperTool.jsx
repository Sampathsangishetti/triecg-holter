import React, { useState, useRef, useEffect } from 'react';

/**
 * CaliperTool - Implements drag-to-measure functionality for ECG intervals.
 * Metrics (Δt and Heart Rate) are displayed live while dragging.
 */
function CaliperTool({ isActive, chartRef, timeData, onClose }) {
  const [point1, setPoint1] = useState(null);
  const [point2, setPoint2] = useState(null);
  const [measurement, setMeasurement] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (!isActive) {
      reset();
    }
  }, [isActive]);

  const reset = () => {
    setPoint1(null);
    setPoint2(null);
    setMeasurement(null);
    setIsDragging(false);
  };

  const getChartX = (e) => {
    if (!chartRef.current) return null;
    const rect = chartRef.current.canvas.getBoundingClientRect();
    return e.clientX - rect.left;
  };

  const getTimeAtIndex = (x) => {
    if (!chartRef.current || !timeData) return null;
    const xScale = chartRef.current.scales.x;
    const idx = Math.round(xScale.getValueForPixel(x));
    if (idx < 0 || idx >= timeData.length) return null;
    return { timeMs: timeData[idx], x };
  };

  const handleMouseDown = (e) => {
    const x = getChartX(e);
    const pt = getTimeAtIndex(x);
    if (pt) {
      setPoint1(pt);
      setPoint2(null);
      setMeasurement(null);
      setIsDragging(true);
    }
  };

  const handleMouseMove = (e) => {
    if (!isDragging || !point1) return;
    const x = getChartX(e);
    const pt = getTimeAtIndex(x);
    if (pt) {
      setPoint2(pt);
      const diffMs = Math.abs(pt.timeMs - point1.timeMs);
      setMeasurement({
        diffMs: diffMs.toFixed(1),
        diffSec: (diffMs / 1000).toFixed(3),
        hr: diffMs > 0 ? (60000 / diffMs).toFixed(1) : '—'
      });
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  if (!isActive) return null;

  return (
    <div className="caliper-overlay" onMouseUp={handleMouseUp} onMouseLeave={handleMouseUp}>
      <div className="caliper-header">
        <span>📐 Caliper Tool — Click and Drag to measure intervals</span>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-sm btn-secondary" onClick={reset}>Reset</button>
          <button className="btn btn-sm btn-secondary" onClick={onClose}>✕ Close</button>
        </div>
      </div>

      <div 
        className="caliper-canvas-overlay" 
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        style={{ cursor: 'crosshair' }}
      >
        {point1 && (
          <div className="caliper-line" style={{ left: `${point1.x}px` }}>
            <div className="caliper-label">A: {(point1.timeMs / 1000).toFixed(3)}s</div>
          </div>
        )}
        {point2 && (
          <div className="caliper-line caliper-line-b" style={{ left: `${point2.x}px` }}>
            <div className="caliper-label caliper-label-b">B: {(point2.timeMs / 1000).toFixed(3)}s</div>
          </div>
        )}
        {point1 && point2 && (
            <div className="caliper-active-area" style={{ 
                left: Math.min(point1.x, point2.x), 
                width: Math.abs(point2.x - point1.x),
                background: 'rgba(59, 130, 246, 0.1)',
                borderTop: '1px dashed #3b82f6',
                borderBottom: '1px dashed #3b82f6',
                height: '100%',
                position: 'absolute',
                top: 0
            }} />
        )}
      </div>

      {measurement && (
        <div className="caliper-result fade-in">
          <span>⟷ <strong>Δt: {measurement.diffMs} ms</strong> ({measurement.diffSec}s)</span>
          <span>  |  HR equivalent: <strong>{measurement.hr} bpm</strong></span>
        </div>
      )}

      {!point1 && (
        <div className="caliper-hint">🖱️ <strong>Click and drag</strong> on the chart to start measuring</div>
      )}
    </div>
  );
}

export default CaliperTool;
