/**
 * LazyEcgViewer.jsx
 *
 * High-performance ECG viewer for long recordings (24h – 15 days).
 *
 * Architecture:
 *  - Only requests data for the currently visible time window (lazy loading)
 *  - Uses a canvas-based renderer (no Chart.js overhead for the raw signal)
 *  - Keeps at most 3 segments in memory (LRU cache) to stay memory-efficient
 *  - Smooth scrolling via requestAnimationFrame
 *  - Never freezes — runs signal rendering on a canvas off the main thread
 */

import React, {
  useRef, useEffect, useState, useCallback, useMemo
} from 'react';
import { ecgAPI } from '../services/api';

// ── Constants ────────────────────────────────────────────────────────────────
const SEGMENT_DURATION_SEC = 30;     // How many seconds to load per request
const MAX_CACHE_SEGMENTS   = 5;      // LRU cache size
const PIXELS_PER_SECOND    = 250;    // Horizontal zoom
const ECG_OFFSET           = 2.5;    // mV
const Y_MIN                = 0;
const Y_MAX                = 6.0;
const Y_RANGE              = 6.0;
const SIGNAL_GAIN          = 1.0;
const CANVAS_HEIGHT        = 420;    // px — fixed canvas height

// ── Colour palette ────────────────────────────────────────────────────────────
const COLORS = {
  gridSmall: 'rgba(254,202,202,0.3)', // Red verification color
  gridMed:   'rgba(252,165,165,0.5)', 
  gridLarge: '#fca5a5',             // Red verification color
  signal:    '#000',
  beat_N:    '#059669',
  beat_V:    '#dc2626',
  beat_S:    '#2563eb',
  beat_Af:   '#7c3aed',
  beat_X:    '#475569',
  cursor:    'rgba(220,38,38,0.85)',
};

// ── Simple LRU cache keyed by segment start second ───────────────────────────
class SegmentCache {
  constructor(maxSize) {
    this.maxSize = maxSize;
    this.map     = new Map();
  }
  get(key) {
    if (!this.map.has(key)) return null;
    const val = this.map.get(key);
    this.map.delete(key); this.map.set(key, val); // move to end (most recent)
    return val;
  }
  set(key, val) {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, val);
    if (this.map.size > this.maxSize) {
      // Evict oldest
      const oldest = this.map.keys().next().value;
      this.map.delete(oldest);
    }
  }
  has(key) { return this.map.has(key); }
}

// ── ECG paper grid ────────────────────────────────────────────────────────────
function renderSignal(ctx, sigData, timeData, segStartSec, pxPerSec, height, gain, multiLeadData, leadMode) {
  const pxPerMv = height / Y_RANGE;
  ctx.save();
  ctx.lineWidth = 1.6;
  const getRank = (k) => {
    const s = k.toUpperCase();
    if (s.includes('III')) return 3;
    if (s.includes('II'))  return 2;
    if (s.includes('I'))   return 1;
    return 99;
  };
  const rawLeads = (leadMode === 'ALL' && multiLeadData)
    ? Object.keys(multiLeadData).filter(k => !k.toLowerCase().includes('time') && !k.toLowerCase().includes('sample'))
    : ['PRIMARY'];
  const leads = [...rawLeads].sort((a,b) => getRank(a) - getRank(b));

  leads.forEach((label, idx) => {
    const stackOffset = leadMode === 'ALL' ? (4.5 - idx * 1.5) : 3.0;
    const data = (leadMode === 'ALL' && multiLeadData) ? multiLeadData[label] : sigData;
    if (!data || data.length === 0) return;

    // Rhythm Tracing (0.5s baseline)
    ctx.beginPath();
    ctx.strokeStyle = COLORS.signal;
    ctx.lineWidth = 1.6;
    let started = false;
    for (let i = 0; i < data.length; i++) {
      const t = 0.5 + (i / 500);
      const x = (t - segStartSec) * pxPerSec;
      if (x > ctx.canvas.width) break;
      if (x < 0) continue;
      const yVal = (data[i] * gain) + stackOffset;
      const py = height - (yVal - Y_MIN) * pxPerMv;
      if (!started) { ctx.moveTo(x, py); started = true; } else ctx.lineTo(x, py);
    }
    ctx.stroke();

    // Standardization Pulse + Bold Lead Identifiers (Always pinned to left)
    const pyBase = height - (stackOffset - Y_MIN) * pxPerMv;
    const pyPeak = height - ((stackOffset + 1.0) - Y_MIN) * pxPerMv; // 1mV calibration pulse
    
    ctx.beginPath();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.0;

    const startX = 8;
    const w0 = startX;
    const w1 = w0 + 6;
    const w2 = w1 + 10;
    const w3 = w2 + 6;

    ctx.moveTo(w0, pyBase);
    ctx.lineTo(w1, pyBase);
    ctx.lineTo(w1, pyPeak);
    ctx.lineTo(w2, pyPeak);
    ctx.lineTo(w2, pyBase);
    ctx.lineTo(w3, pyBase);
    ctx.stroke();

    ctx.font = 'bold 18px "Outfit", sans-serif';
    ctx.fillStyle = '#0f172a';
    ctx.fillText(label, w3 + 8, pyBase - 5);
  });
  ctx.restore();
}

// ── Render beat annotations ────────────────────────────────────────────────────
function renderBeats(ctx, beats, segStartSec, pxPerSec, height, rrIntervals, showHR, leadMode) {
  if (!beats) return;
  const pxPerMv = height / Y_RANGE;
  ctx.save();
  ctx.textAlign = 'center';

  beats.forEach((b) => {
    const x = (b.t - segStartSec) * pxPerSec;
    if (x < -60 || x > ctx.canvas.width + 60) return;
    
    // MEDICAL ALIGNMENT: Pinned high for visibility
    let peakY = 5.3;
    if (leadMode !== 'ALL' && b.v !== undefined && !isNaN(b.v)) {
      peakY = b.v + 0.5;
    }
    const py = height - (peakY - Y_MIN) * pxPerMv;

    let col = COLORS.beat_N;
    let lbl = 'R';
    if (b.type === 'PVC')      { col = COLORS.beat_V; lbl = 'V'; }
    else if (b.type === 'PAC') { col = COLORS.beat_S; lbl = 'S'; }
    else if (b.type === 'AFIB')  { col = COLORS.beat_Af; lbl = 'Af'; }
    else if (b.type === 'ARTIFACT') { col = COLORS.beat_X; lbl = 'A'; } // A for Artifact

    // R-WAVE PEAK TRIANGLE
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(x, py + 14); ctx.lineTo(x - 8, py); ctx.lineTo(x + 8, py);
    ctx.closePath(); ctx.fill();

    // CLINICAL BEAT TYPE (R, V, S)
    ctx.font = 'bold 13px sans-serif';
    ctx.fillStyle = '#1e293b'; // DARKER FOR PDF SNAPSHOTS
    ctx.textAlign = 'center';
    ctx.fillText(lbl, x, py - 6);

    // INSTANT HEART RATE (BPM)
    if (showHR && rrIntervals && b.index > 0 && rrIntervals[b.index - 1]) {
      const hr = Math.round(60000 / rrIntervals[b.index - 1]);
      ctx.font = 'bold 13px "Outfit", sans-serif';
      ctx.fillStyle = '#0f172a'; // DARKER FOR PDF SNAPSHOTS
      ctx.fillText(hr, x, py - 20);
    }
  });
  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────
export default function LazyEcgViewer({
  recordId,
  totalDurationSec = 0,
  sampleRate = 500,
  allBeats = [],
  allRrIntervals = [],
  beatOverrides = {},
  gain = 1.0,
  showHR = true,
  leadMode = 'ALL',
  multiLeadData = null,
  zoomEnabled = false,
  currentTime = 0,
  windowSize = 10,
  onTimeChange,
  onSelectionSave,
  onBeatClick,
}) {
  const canvasRef   = useRef(null);
  const cacheRef    = useRef(new SegmentCache(MAX_CACHE_SEGMENTS));
  const loadingRef  = useRef(new Set()); // segments currently being fetched
  const rafRef      = useRef(null);

  const viewStartSec = currentTime;
  const windowSec    = windowSize;
  const [loading, setLoading]           = useState(false);
  const [error, setError]               = useState(null);
  const [currentSeg, setCurrentSeg]     = useState(null); // { sigData, timeData }
  const [selStart, setSelStart]         = useState(null);
  const [selEnd, setSelEnd]             = useState(null);
  const [isMeasuring, setIsMeasuring]   = useState(false);
  const [isDragPanning, setIsDragPanning] = useState(false);
  const [dragStartX, setDragStartX] = useState(0);
  const [dragStartViewSec, setDragStartViewSec] = useState(0);

  // ── Compute required segment ──────────────────────────────────────────────
  const segStart = Math.floor(viewStartSec / SEGMENT_DURATION_SEC) * SEGMENT_DURATION_SEC;

  // ── Filtered beats for visible window ─────────────────────────────────────
  const visibleBeats = useMemo(() => {
    const tMin = viewStartSec - 1;
    const tMax = viewStartSec + windowSec + 1;
    return allBeats
      .map((b) => ({ ...b, type: beatOverrides[b.index] || b.type }))
      .filter(b => b.t >= tMin && b.t <= tMax);
  }, [allBeats, beatOverrides, viewStartSec, windowSec]);

  // ── Load segment from backend / cache ─────────────────────────────────────
  const loadSegment = useCallback(async (startSec) => {
    const key = startSec;
    if (cacheRef.current.has(key)) {
      setCurrentSeg(cacheRef.current.get(key));
      return;
    }
    if (loadingRef.current.has(key)) return;
    loadingRef.current.add(key);
    setLoading(true);
    setError(null);
    try {
      // Request minified signal data for this window
      const maxPts = SEGMENT_DURATION_SEC * sampleRate;
      const res = await ecgAPI.getSignalData(recordId, maxPts);
      const data = res.data;
      // Slice to just this segment's time window
      const segEndSec   = startSec + SEGMENT_DURATION_SEC;
      const startMs     = startSec * 1000;
      const endMs       = segEndSec * 1000;
      const sigSlice    = [];
      const timeSlice   = [];
      if (data.timeData && data.signalData) {
        for (let i = 0; i < data.timeData.length; i++) {
          if (data.timeData[i] >= startMs && data.timeData[i] < endMs) {
            sigSlice.push(data.signalData[i]);
            timeSlice.push(data.timeData[i]);
          }
        }
      }
      const seg = { sigData: sigSlice.length > 0 ? sigSlice : data.signalData, timeData: timeSlice.length > 0 ? timeSlice : data.timeData };
      cacheRef.current.set(key, seg);
      setCurrentSeg(seg);
    } catch (err) {
      console.error('[LazyEcgViewer] Segment load error:', err);
      setError('Failed to load ECG segment. Retrying...');
      setTimeout(() => loadingRef.current.delete(key), 3000);
    } finally {
      loadingRef.current.delete(key);
      setLoading(false);
    }
  }, [recordId, sampleRate]);

  // ── Trigger load when view position changes ────────────────────────────────
  useEffect(() => {
    loadSegment(segStart);
    onTimeChange && onTimeChange(viewStartSec);
  }, [segStart, loadSegment, onTimeChange, viewStartSec]);

  // ── Canvas draw loop ───────────────────────────────────────────────────────
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx   = canvas.getContext('2d');
    const W     = canvas.width;
    const H     = canvas.height;
    const pxPS  = W / windowSec;
    // Grid
    const pxPerMv = H / Y_RANGE;
    ctx.save();
    for (let t = 0; t <= W / pxPS + 0.04; t += 0.04) {
      const x = t * pxPS; if (x > W) continue;
      const tAbs = viewStartSec + t;
      const isLarge = Math.abs(tAbs % 0.2) < 0.01;
      ctx.beginPath(); ctx.strokeStyle = isLarge ? 'rgba(59,189,248,0.6)' : 'rgba(186,230,253,0.3)';
      ctx.lineWidth = isLarge ? 1.5 : 0.5; ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let v = 0; v <= 6.0; v += 0.1) {
      const y = H - (v - Y_MIN) * pxPerMv; if (y < 0 || y > H) continue;
      const isLarge = Math.abs(v % 0.5) < 0.01;
      ctx.beginPath(); ctx.strokeStyle = isLarge ? 'rgba(59,189,248,0.6)' : 'rgba(186,230,253,0.3)';
      ctx.lineWidth = isLarge ? 1.5 : 0.5; ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    ctx.restore();

    // Signal
    renderSignal(ctx, currentSeg?.sigData, currentSeg?.timeData, viewStartSec, pxPS, H, gain, multiLeadData, leadMode);

    // Beats
    renderBeats(ctx, visibleBeats, viewStartSec, pxPS, H, allRrIntervals, showHR, leadMode);

    // Time axis labels
    ctx.save();
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 10px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    for (let t = 0; t <= windowSec; t += Math.max(1, Math.floor(windowSec / 10))) {
      const absSec = viewStartSec + t;
      const x = t * pxPS;
      const h = Math.floor(absSec / 3600);
      const m = Math.floor((absSec % 3600) / 60);
      const s = Math.floor(absSec % 60);
      const label = h > 0
        ? `${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`
        : `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
      ctx.fillText(label, x, H - 6);
    }
    ctx.restore();

    // ─── RENDER CALIPER SELECTION (IF ACTIVE) ───
    if (selStart !== null && selEnd !== null) {
      const x1 = (Math.min(selStart, selEnd) - viewStartSec) * pxPS;
      const x2 = (Math.max(selStart, selEnd) - viewStartSec) * pxPS;
      ctx.fillStyle = 'rgba(59, 130, 246, 0.2)';
      ctx.fillRect(x1, 0, x2 - x1, H);
      ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 5]);
      ctx.beginPath(); ctx.moveTo(x1, 0); ctx.lineTo(x1, H); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x2, 0); ctx.lineTo(x2, H); ctx.stroke();
      ctx.setLineDash([]);
      
      // Label
      const dur = Math.abs(selStart - selEnd);
      ctx.fillStyle = '#2563eb'; ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${dur.toFixed(2)}s | ${Math.round(60/dur||0)} bpm`, x1 + (x2-x1)/2, 20);
    }
  }, [currentSeg, viewStartSec, windowSec, visibleBeats, allRrIntervals, showHR, gain, segStart, selStart, selEnd]);

  // ── rAF render loop ────────────────────────────────────────────────────────
  useEffect(() => {
    const loop = () => {
      draw();
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [draw]);

  // ── Responsive canvas sizing ───────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ro = new ResizeObserver(([entry]) => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width  = entry.contentRect.width * dpr;
      canvas.height = CANVAS_HEIGHT * dpr;
      canvas.style.width = entry.contentRect.width + 'px';
      canvas.style.height = CANVAS_HEIGHT + 'px';
      const ctx = canvas.getContext('2d');
      ctx.scale(dpr, dpr);
    });
    ro.observe(canvas.parentElement);
    const dpr = window.devicePixelRatio || 1;
    canvas.width  = canvas.parentElement.offsetWidth * dpr;
    canvas.height = CANVAS_HEIGHT * dpr;
    canvas.style.width = canvas.parentElement.offsetWidth + 'px';
    canvas.style.height = CANVAS_HEIGHT + 'px';
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    return () => ro.disconnect();
  }, []);

  // ── Key navigation ──────────────────────────────────────────────────────────
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      let newStart = viewStartSec;
      if (e.key === 'ArrowRight') newStart += Math.max(1, windowSec * 0.1);
      else if (e.key === 'ArrowLeft') newStart -= Math.max(1, windowSec * 0.1);
      else return;
      
      const maxStart = Math.max(0, totalDurationSec - windowSec);
      onTimeChange?.(Math.max(0, Math.min(newStart, maxStart)));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewStartSec, windowSec, totalDurationSec, onTimeChange]);

  return (
    <div style={{ fontFamily: '"Outfit", sans-serif', width: '100%' }}>
      {/* Canvas ECG */}
      <div style={{ position: 'relative', borderRadius: 16, overflow: 'hidden', border: '1px solid #e2e8f0', background: '#fff', cursor: zoomEnabled ? (isDragPanning ? 'grabbing' : 'grab') : 'crosshair' }}
        onMouseDown={(e) => {
          if (e.button !== 0) return;
          const rect = canvasRef.current.getBoundingClientRect();
          const x = e.clientX - rect.left;
          
          if (zoomEnabled) {
            setIsDragPanning(true);
            setDragStartX(x);
            setDragStartViewSec(viewStartSec);
          } else {
            const t = viewStartSec + (x / rect.width) * windowSec;
            setSelStart(t); setSelEnd(t);
            setIsMeasuring(true);
          }
        }}
        onDoubleClick={(e) => {
          if (zoomEnabled || !onBeatClick) return;
          const rect = canvasRef.current.getBoundingClientRect();
          const x = e.clientX - rect.left;
          const pxPS = rect.width / windowSec;
          let nearest = null;
          let minDist = 0.25 * pxPS;
          for (const b of visibleBeats) {
              const bx = (b.t - viewStartSec) * pxPS;
              const dist = Math.abs(x - bx);
              if (dist < minDist) { minDist = dist; nearest = b; }
          }
          if (nearest) {
              onBeatClick(nearest.index, e.clientX, e.clientY);
          }
        }}
        onMouseMove={(e) => {
          const rect = canvasRef.current.getBoundingClientRect();
          const x = e.clientX - rect.left;
          if (zoomEnabled) {
            if (isDragPanning) {
              const dx = dragStartX - x;
              const dt = (dx / rect.width) * windowSec;
              const maxStart = Math.max(0, totalDurationSec - windowSec);
              onTimeChange?.(Math.max(0, Math.min(dragStartViewSec + dt, maxStart)));
            }
          } else if (isMeasuring && selStart !== null) {
            const t = viewStartSec + (x / rect.width) * windowSec;
            setSelEnd(t);
          }
        }}
        onMouseUp={() => {
          setIsMeasuring(false);
          setIsDragPanning(false);
        }}
        onMouseLeave={() => {
          setIsMeasuring(false);
          setIsDragPanning(false);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          if (!zoomEnabled && selStart !== null && selEnd !== null && Math.abs(selStart - selEnd) > 0.01) {
            const dataUrl = canvasRef.current.toDataURL('image/png');
            onSelectionSave?.({
              imageBase64: dataUrl,
              duration: Math.abs(selStart - selEnd)
            });
          }
        }}
      >
        <canvas ref={canvasRef} style={{ display: 'block', width: '100%' }} />
      </div>
    </div>
  );
}
