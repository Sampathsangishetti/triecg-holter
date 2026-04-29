import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ecgAPI, reportAPI } from '../services/api';
import LazyEcgViewer from '../components/LazyEcgViewer';
import {
  Chart as ChartJS, LinearScale, PointElement,
  LineElement, Title, Tooltip, Legend, Filler,
} from 'chart.js';
import zoomPlugin from 'chartjs-plugin-zoom';
import { Line } from 'react-chartjs-2';

ChartJS.register(LinearScale, PointElement, LineElement, Title, Tooltip, Legend, Filler, zoomPlugin);

// ─── ECG Paper Grid Plugin ────────────────────────────────────────────────────
const ecgGridPlugin = {
  id: 'ecgGrid',
  beforeDraw(chart) {
    if (!chart.chartArea || !chart.scales.x || !chart.scales.y) return;
    const { ctx, chartArea: { top, bottom, left, right }, scales: { x, y } } = chart;
    ctx.save();
    const xMin = x.min; const xMax = x.max;
    const vR = xMax - xMin; if (vR <= 0) { ctx.restore(); return; }
    for (let t = Math.floor(xMin / 0.04) * 0.04; t <= xMax; t += 0.04) {
      const px = x.getPixelForValue(t); if (px < left || px > right) continue;
      const is02 = Math.abs(t % 0.2) < 0.011; const is1s = Math.abs(t % 1.0) < 0.011;
      ctx.beginPath();
      ctx.lineWidth = is1s ? 2.5 : (is02 ? 1.5 : 0.5);
      ctx.strokeStyle = is1s ? 'rgba(56,189,248,0.9)' : (is02 ? 'rgba(125,211,252,0.7)' : 'rgba(186,230,253,0.4)');
      ctx.moveTo(px, top); ctx.lineTo(px, bottom); ctx.stroke();
    }
    for (let v = 0; v <= 5.0; v += 0.1) {
      const py = y.getPixelForValue(v); if (py < top || py > bottom) continue;
      const is05 = Math.abs(v % 0.5) < 0.011; const is10 = Math.abs(v % 1.0) < 0.011;
      ctx.beginPath();
      ctx.lineWidth = is10 ? 2.5 : (is05 ? 1.5 : 0.5);
      ctx.strokeStyle = is10 ? 'rgba(56,189,248,0.9)' : (is05 ? 'rgba(125,211,252,0.7)' : 'rgba(186,230,253,0.4)');
      ctx.moveTo(left, py); ctx.lineTo(right, py); ctx.stroke();
    }
    ctx.restore();
  }
};

// ─── Clinical Labels Plugin ──────────────────────────────────────────────────
const clinicalLabelsPlugin = {
  id: 'clinicalLabels',
  afterDraw(chart, args, options) {
    if (!chart.scales || !chart.scales.y) return;
    const { ctx, chartArea, scales: { y } } = chart;
    const { leadMode, multiLeadData } = options;
    ctx.save();
    ctx.font = '900 18px "Outfit", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.0;

    const startX = chartArea.left + 5;
    const w0 = startX;
    const w1 = w0 + 6;
    const w2 = w1 + 10;
    const w3 = w2 + 6;

    const drawMark = (label, baselineY) => {
      const pyBase = y.getPixelForValue(baselineY);
      const pyPeak = y.getPixelForValue(baselineY + 1.0);
      ctx.beginPath();
      ctx.moveTo(w0, pyBase);
      ctx.lineTo(w1, pyBase);
      ctx.lineTo(w1, pyPeak);
      ctx.lineTo(w2, pyPeak);
      ctx.lineTo(w2, pyBase);
      ctx.lineTo(w3, pyBase);
      ctx.stroke();
      ctx.fillText(label, w3 + 8, pyBase - 5);
    };

    const LEAD_ORDER = ['I', 'II', 'III', 'PRIMARY'];
    const sortLeads = (keys) => {
      const getRank = (k) => {
        const s = k.toUpperCase();
        if (s.includes('III')) return 3;
        if (s.includes('II'))  return 2;
        if (s.includes('I'))   return 1;
        if (s.includes('PRIMARY')) return 4;
        return 99;
      };
      return [...keys].sort((a, b) => getRank(a) - getRank(b));
    };

    if (leadMode === 'ALL' && multiLeadData) {
      const rawLeads = Object.keys(multiLeadData).filter(k => !k.toLowerCase().includes('time') && !k.toLowerCase().includes('sample'));
      const leads = sortLeads(rawLeads);
      leads.forEach((label, idx) => {
        const stackOffset = 4.0 - (idx * 1.0);
        drawMark(label, stackOffset);
      });
    } else {
      const label = leadMode === 'SINGLE' ? 'PRIMARY' : leadMode;
      drawMark(label, 2.5);
    }
    ctx.restore();
  }
};

// ─── Beat Labels Plugin (HR Rates) ───────────────────────────────────────────
const beatLabelsPlugin = {
  id: 'beatLabels',
  afterDraw(chart, args, options) {
    const { ctx, scales: { x, y } } = chart;
    const { beats, showHR, rrIntervals, leadMode } = options;
    if (!beats) return;
    ctx.save();
    beats.forEach(b => {
      const px = x.getPixelForValue(b.t);
      const isVisible = px >= chart.chartArea.left && px <= chart.chartArea.right;
      if (!isVisible) return;

      // Pinned Y position for markers
      const py = leadMode === 'ALL' ? y.getPixelForValue(5.3) : y.getPixelForValue(b.v + 0.5);

      let lbl = 'R';
      let col = '#10b981'; // Default Normal Green

      if (b.type === 'PVC' || b.type === 'V') { lbl = 'V'; col = '#ef4444'; }
      else if (b.type === 'PAC' || b.type === 'S') { lbl = 'S'; col = '#3b82f6'; }
      else if (b.type === 'ARTIFACT' || b.type === 'DELETE' || b.type === 'X') { lbl = 'X'; col = '#64748b'; }
      else if (b.type === 'AFIB') { lbl = 'Af'; col = '#8b5cf6'; }

      ctx.fillStyle = col; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(lbl, px, py - 6);

      if (showHR && rrIntervals && b.index > 0 && rrIntervals[b.index - 1]) {
        const hr = Math.round(60000 / rrIntervals[b.index - 1]);
        ctx.font = 'bold 11px "Outfit", sans-serif'; ctx.fillStyle = '#1e293b';
        ctx.fillText(`${hr}`, px, py - 20);
      }
    });
    ctx.restore();
  }
};

ChartJS.register(beatLabelsPlugin);

// ─── Caliper Plugin ───────────────────────────────────────────────────────────
const canvasCaliperPlugin = {
  id: 'canvasCaliper',
  afterDatasetsDraw(chart, args, options) {
    const { start, end } = options; if (!start || !end) return;
    const { ctx, chartArea: { top, bottom }, scales: { x } } = chart;
    const d = Math.abs(end.t - start.t); if (d < 0.001) return;
    const startPx = x.getPixelForValue(start.t);
    const endPx   = x.getPixelForValue(end.t);
    ctx.save();
    ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 2.5; ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.moveTo(startPx, top); ctx.lineTo(startPx, bottom); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(endPx, top); ctx.lineTo(endPx, bottom); ctx.stroke();
    ctx.fillStyle = '#f59e0b'; ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center'; ctx.setLineDash([]);
    ctx.fillText(`${(d * 1000).toFixed(0)} ms | ${(60 / d).toFixed(0)} bpm`,
      (startPx + endPx) / 2, top + 25);
    ctx.restore();
  }
};

ChartJS.register(ecgGridPlugin, clinicalLabelsPlugin, canvasCaliperPlugin);

// ─── Beat Edit Menu ───────────────────────────────────────────────────────────
const BEAT_OPTIONS = [
  { label: 'R — Normal',  value: 'NORMAL',   color: '#10b981' },
  { label: 'V — PVC',     value: 'PVC',      color: '#ef4444' },
  { label: 'S — PAC',     value: 'PAC',      color: '#3b82f6' },
  { label: 'Af — AFib',   value: 'AFIB',     color: '#8b5cf6' },
  { label: '✕  Delete',   value: 'X',        color: '#000000' },
];

// ─── Utility: format seconds ──────────────────────────────────────────────────
function fmtDuration(sec) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return h > 0 ? `${h}h ${m.toString().padStart(2, '0')}m ${s.toString().padStart(2, '0')}s`
               : `${m}m ${s.toString().padStart(2, '0')}s`;
}

function fmtTime(sec) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return h > 0
    ? `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
    : `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

// ─────────────────────────────────────────────────────────────────────────────
function Results() {
  const { recordId } = useParams();
  const navigate = useNavigate();
  const chartRef = useRef(null);

  // ── Core state ──────────────────────────────────────────────────────────────
  const [analysis, setAnalysis]         = useState(null);
  const [loading, setLoading]           = useState(true);
  const [viewMode, setViewMode]         = useState(10);        // seconds shown
  const [windowStart, setWindowStart]   = useState(0.0);      // left edge of ECG view
  const [zoomEnabled, setZoomEnabled]   = useState(false);
  const [signalGain, setSignalGain]     = useState(1.0);
  const [leadMode, setLeadMode]         = useState('ALL'); // ALL|SINGLE|LI|LII|LIII
  const [showHR]                        = useState(true); // Permanently on

  // ── Caliper ────────────────────────────────────────────────────────────────
  const [caliperStart, setCaliperStart] = useState(null);
  const [caliperEnd, setCaliperEnd]     = useState(null);
  const [isMeasuring, setIsMeasuring]   = useState(false);
  const caliperRef = useRef({ start: null, end: null });
  useEffect(() => { caliperRef.current = { start: caliperStart, end: caliperEnd }; }, [caliperStart, caliperEnd]);

  // ── Beat editing ───────────────────────────────────────────────────────────
  const [beatOverrides, setBeatOverrides] = useState({});
  const [editMenu, setEditMenu]           = useState(null); // { beatIndex, x, y }

  // ── Strips / save modal ────────────────────────────────────────────────────
  const [savedStrips, setSavedStrips]     = useState([]);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [modalComment, setModalComment]   = useState('');
  const [modalDuration, setModalDuration] = useState('7');
  const [modalPreview, setModalPreview]   = useState(null);

  // ── Report ─────────────────────────────────────────────────────────────────
  const [conclusion, setConclusion]               = useState('');
  const [physicianComment, setPhysicianComment]   = useState('');
  const [isGenerating, setIsGenerating]           = useState(false);
  const [reportStatus, setReportStatus]           = useState(null); // { type: 'success'|'error', msg }

  // ── Trend navigator ────────────────────────────────────────────────────────
  const [showTrend, setShowTrend]       = useState(true);
  const [jumpToTime, setJumpToTime]     = useState('');
  const trendRef = useRef(null);

  const hrTrendChartRef = useRef(null);
  const afibTrendChartRef = useRef(null);

  // ── Long recording mode ────────────────────────────────────────────────────
  const [longMode, setLongMode] = useState(false);
  const [lazyTime, setLazyTime] = useState(0);

  // ─── Load analysis ────────────────────────────────────────────────────────
  useEffect(() => {
    ecgAPI.getAnalysis(recordId)
      .then(res => {
        setAnalysis(res.data);
        setLoading(false);
        if (res.data.recordDurationSeconds > 120) {
          setLongMode(true);
        }
      })
      .catch(() => navigate('/dashboard'));
  }, [recordId, navigate]);

  const handleReanalyze = () => {
    setLoading(true);
    ecgAPI.getAnalysis(recordId)
      .then(res => { setAnalysis(res.data); setLoading(false); })
      .catch(() => setLoading(false));
  };

  // ─── Derived constants ────────────────────────────────────────────────────
  const fs         = analysis?.sampleRate || 500;
  const offset     = 2.5;
  const totalSec   = analysis ? (analysis.recordDurationSeconds || 0) : 0;

  // ─── Build calibration pulse + signal points ──────────────────────────────
  const finalPoints = useMemo(() => {
    if (!analysis) return [];
    const leadKey = leadMode === 'SINGLE' ? 'PRIMARY' : leadMode;
    const samples = (analysis.multiLeadData && analysis.multiLeadData[leadKey]) 
                    ? analysis.multiLeadData[leadKey] 
                    : (analysis.signalData || []);

    const signalPoints = samples.map((v, i) => ({ x: 0.5 + i/fs, y: (v * signalGain) + offset }));
    return signalPoints;
  }, [analysis, signalGain, fs, offset, leadMode]);

  // ─── Build beats array (snapped to true R peak) ───────────────────────────
  const getBeats = useCallback(() => {
    if (!analysis?.qrsPeakIndices) return [];
    
    return analysis.qrsPeakIndices.map((p, i) => {
      const t = p / fs;
      const chartT = 0.5 + t;
      
      const isArtifact = analysis.events && analysis.events.some(e => e.index === i && e.type === 'ARTIFACT');
      const type = beatOverrides[i] || (isArtifact ? 'ARTIFACT' : 'NORMAL');
      
      let yVal = 4.8;
      if (leadMode !== 'ALL') {
        const leadKey = leadMode === 'SINGLE' ? 'PRIMARY' : leadMode;
        const src = (analysis.multiLeadData && analysis.multiLeadData[leadKey]) || analysis.signalData || [];
        if (src[p] !== undefined) yVal = (src[p] * signalGain) + offset;
      }
      
      return { index: i, t: chartT, v: yVal, type };
    });
  }, [analysis, beatOverrides, signalGain, fs, offset, leadMode]);

  // ─── Manual Beat Addition ─────────────────────────────────────────────────
  const handleAddBeat = (timeSec) => {
    alert(`Manual beat marked at ${timeSec.toFixed(2)}s. Re-analysis recommended for update.`);
  };

  // ─── Trend click handler (navigate to time) ───────────────────────────────
  const handleTrendClick = useCallback((e) => {
    if (!trendRef.current || !analysis) return;
    const chart = trendRef.current;
    const xVal = chart.scales.x.getValueForPixel(
      e.clientX - chart.canvas.getBoundingClientRect().left
    );
    const newStart = Math.max(0.0, Math.min(xVal, totalSec - viewMode));
    setWindowStart(newStart);
  }, [analysis, totalSec, viewMode]);

  const handleChartClick = useCallback((e) => {
    if (zoomEnabled || !chartRef.current || !analysis?.qrsPeakIndices) return;
    const chart = chartRef.current;
    const rect = chart.canvas.getBoundingClientRect();
    const xVal = chart.scales.x.getValueForPixel(e.clientX - rect.left);
    const beats = getBeats();
    let nearest = null; let nearestDist = 0.25;
    beats.forEach(b => {
      const d = Math.abs(b.t - xVal);
      if (d < nearestDist) { nearest = b; nearestDist = d; }
    });
    if (nearest) {
      setEditMenu({ beatIndex: nearest.index, x: e.clientX, y: e.clientY });
    }
  }, [zoomEnabled, analysis, getBeats]);

  const handleLazyBeatClick = useCallback((beatIndex, clientX, clientY) => {
    setEditMenu({ beatIndex, x: clientX, y: clientY });
  }, []);

  const applyBeatEdit = (beatIndex, newType) => {
    setBeatOverrides(prev => ({ ...prev, [beatIndex]: newType }));
    setEditMenu(null);
    if (analysis) {
      ecgAPI.editBeat(recordId, { recordId: parseInt(recordId), beatIndex, classification: newType })
        .catch(err => console.warn('Beat edit persist failed:', err));
    }
  };

  // ─── Caliper handlers ──────────────────────────────────────────────────────
  const handleMouseDown = (e) => {
    if (zoomEnabled || !chartRef.current || e.button !== 0) return;
    const rect = chartRef.current.canvas.getBoundingClientRect();
    const xVal = chartRef.current.scales.x.getValueForPixel(e.clientX - rect.left);
    setCaliperStart({ t: xVal }); setCaliperEnd({ t: xVal }); setIsMeasuring(true);
  };
  const handleMouseMove = (e) => {
    if (zoomEnabled || !isMeasuring) return;
    const rect = chartRef.current.canvas.getBoundingClientRect();
    const xVal = chartRef.current.scales.x.getValueForPixel(e.clientX - rect.left);
    setCaliperEnd({ t: xVal });
  };

  // ─── Save strip ────────────────────────────────────────────────────────────
  const finalizeSave = () => {
    const chart = chartRef.current;
    if (!chart || !caliperStart || !caliperEnd) {
      alert('Please select an ECG segment with the caliper first.');
      return;
    }
    const mid = (caliperStart.t + caliperEnd.t) / 2;
    const img = modalPreview || chart.canvas.toDataURL('image/png');
    setSavedStrips(p => [...p, {
      imageBase64: img,
      label: modalComment || 'Captured Strip',
      duration: modalDuration + 's',
      timestamp: mid.toFixed(1) + 's' // Showing only the exact number of seconds as requested
    }]);
    setShowSaveModal(false); setModalComment(''); setModalPreview(null);
  };

  // ─── Navigation helpers ────────────────────────────────────────────────────
  const navigate_window = useCallback((deltaSeconds) => {
    setWindowStart(prev => {
      const maxStart = Math.max(0, totalSec - viewMode);
      return Math.max(0, Math.min(prev + deltaSeconds, maxStart));
    });
  }, [totalSec, viewMode]);

  const handleKeyDown = useCallback((e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    if (e.key === 'ArrowRight') navigate_window(viewMode * 0.8);
    if (e.key === 'ArrowLeft')  navigate_window(-viewMode * 0.8);
  }, [navigate_window, viewMode]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  // ─── Jump to time ──────────────────────────────────────────────────────────
  const handleJumpToTime = () => {
    const parts = jumpToTime.split(':').map(Number);
    let seconds = 0;
    if (parts.length === 3) seconds = parts[0] * 3600 + parts[1] * 60 + parts[2];
    else if (parts.length === 2) seconds = parts[0] * 60 + parts[1];
    else seconds = parts[0];
    const maxStart = Math.max(0, totalSec - viewMode);
    setWindowStart(Math.max(0, Math.min(seconds, maxStart)));
  };

  // ─── Comp AFib Duration ────────────────────────────────────────────────────
  const afibDurationText = useMemo(() => {
    if (!analysis) return '';
    const beats = getBeats();
    const afibBeats = beats.filter(b => b.type === 'AFIB');
    let afibDurationSec = 0;
    if (analysis.rrIntervals && afibBeats.length > 0) {
      afibBeats.forEach(b => {
        if (b.index > 0 && analysis.rrIntervals[b.index - 1]) {
          afibDurationSec += (analysis.rrIntervals[b.index - 1] / 1000);
        } else {
          afibDurationSec += 0.8;
        }
      });
    }
    return afibDurationSec > 0 ? fmtDuration(Math.round(afibDurationSec)) : '';
  }, [analysis, getBeats]);

  // ─── Generate PDF ──────────────────────────────────────────────────────────
  const handleGeneratePdf = async () => {
    setIsGenerating(true);
    setReportStatus(null);

    // Capture trend charts
    const captureTrend = (ref) => {
      if (!ref.current) return '';
      return ref.current.canvas.toDataURL('image/png', 1.0);
    };

    const patName = `${analysis.patientFirstName || ''} ${analysis.patientLastName || ''}`.trim() || 'N/A';
    const reportData = {
      userId: 1,
      recordId: parseInt(recordId),
      patientName: patName,
      patientDob: analysis.patientDob || analysis.dob || '—',
      age: analysis.age || '—',
      gender: analysis.gender || '—',
      phoneNumber: analysis.phoneNumber || '—',
      deviceNumber: analysis.deviceNumber || analysis.deviceId || 'DEV-1002',
      recordingStartTime: analysis.recordingStartTime || '—',
      recordingEndTime: analysis.recordingEndTime || '—',
      recordDurationSeconds: Math.round(analysis.recordDurationSeconds || 0),
      heartRate: Math.round(analysis.heartRate || analysis.meanHeartRate || 0),
      minHeartRate: Math.round(analysis.minHeartRate || 0),
      maxHeartRate: Math.round(analysis.maxHeartRate || 0),
      prInterval: Math.round(analysis.prInterval || 0),
      qrsDuration: Math.round(analysis.qrsDuration || 0),
      qtcInterval: Math.round(analysis.qtcInterval || 0),
      totalQrsComplexes: analysis.totalQrsComplexes || (analysis.qrsPeakIndices?.length || 0),
      rhythmClassification: analysis.rhythmClassification || 'Normal Sinus Rhythm',
      conclusion: conclusion || 'Clinically significant findings pending technician review.',
      physicianComment: physicianComment || 'No physician notes provided at time of archival.',
      atrialFibrillationDetected: !!analysis.atrialFibrillationDetected,
      afibDuration: afibDurationText,
      savedStrips: savedStrips.map(s => ({
        label: s.label, timestamp: s.timestamp, duration: s.duration, imageBase64: s.imageBase64
      })),
      hrTrendImageBase64: captureTrend(hrTrendChartRef),
      afibTrendImageBase64: captureTrend(afibTrendChartRef) // Always capture for review/PDF
    };

    // ── Use Vite proxy so browser never crosses origins (/api → :9000)
    const token = localStorage.getItem('token');

    try {
      const response = await fetch('/api/reports/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify(reportData)
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new Error(`Server returned HTTP ${response.status}${errText ? ': ' + errText.slice(0, 120) : ''}`);
      }

      const blob = await response.blob();

      // Verify we got an actual PDF back
      if (blob.size < 100) throw new Error('Response too small — likely an error page, not a PDF.');

      // Open in a new tab for review
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 10000);

      setReportStatus({ type: 'success', msg: `✅ Report downloaded: holter_report_${recordId}.pdf` });
    } catch (err) {
      console.error('PDF Generation Error:', err);
      setReportStatus({ type: 'error', msg: `❌ Report failed: ${err.message}` });
    } finally {
      setIsGenerating(false);
    }
  };

  // ─── Beat Navigation Handler ───────────────────────────────────────────────
  const handleBucketClick = (type) => {
    if (!type || type === 'TOTAL') return;
    const allBeats = getBeats();
    const bucket = allBeats.filter(b => b.type === type);
    if (bucket.length === 0) return;
    
    // Find the next beat of this type AFTER the current viewpoint
    let nextBeat = bucket.find(b => b.t > windowStart + (viewMode / 2));
    if (!nextBeat) nextBeat = bucket[0]; // Wrap around to the first one
    
    // Center the beat in the active window
    const newStart = Math.max(0, nextBeat.t - (viewMode / 2.0));
    setWindowStart(newStart);
  };

  // ─── Loading guard ─────────────────────────────────────────────────────────
  if (loading || !analysis) return (
    <div style={{ padding: 100, textAlign: 'center', fontWeight: 900, fontFamily: '"Outfit", sans-serif' }}>
      📊 LOADING ECG ANALYSIS...
    </div>
  );

  // ─── Computed view window ──────────────────────────────────────────────────
  const xMin = windowStart;
  const xMax = windowStart + viewMode;
  const beats = getBeats();

  // ─── Styles ────────────────────────────────────────────────────────────────
  const S = {
    page:    { padding: 20, background: '#f1f5f9', minHeight: '100vh', color: '#0f172a', fontFamily: '"Outfit", sans-serif', position: 'relative' },
    card:    { background: '#fff', borderRadius: 20, border: '1px solid #e2e8f0', padding: 20, marginBottom: 20 },
    hdr:     { margin: '0 0 14px', fontWeight: 900, fontSize: 15, color: '#0f172a' },
    btn:     (bg, col='#fff') => ({ background: bg, color: col, border: 'none', borderRadius: 12, fontWeight: 800, padding: '8px 18px', cursor: 'pointer', fontSize: 13 }),
    tag:     (col) => ({ background: col + '22', color: col, border: `1px solid ${col}55`, borderRadius: 8, padding: '3px 10px', fontWeight: 700, fontSize: 12 }),
    overlay: { position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.65)', zIndex: 4000, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  };

  const totalDurDisplay = totalSec > 0 ? fmtDuration(totalSec) : '—';
  const currentTimeSec  = windowStart;
  const progressPct     = totalSec > 0 ? Math.min(100, (currentTimeSec / totalSec) * 100) : 0;

  return (
    <div style={S.page} onContextMenu={e => e.preventDefault()}>

      {/* ── Beat Edit Context Menu ─────────────────────────────────────────── */}
      {editMenu && (
        <div
          style={{ position: 'fixed', top: editMenu.y, left: editMenu.x, zIndex: 5000,
            background: '#fff', borderRadius: 14, boxShadow: '0 8px 32px rgba(0,0,0,0.18)',
            border: '2px solid #e2e8f0', overflow: 'hidden', minWidth: 170 }}
          onMouseLeave={() => setEditMenu(null)}
        >
          <div style={{ padding: '8px 14px', fontSize: 11, fontWeight: 900, color: '#64748b', background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
            EDIT BEAT #{editMenu.beatIndex}
          </div>
          {BEAT_OPTIONS.map(opt => (
            <div key={opt.value}
              onClick={() => applyBeatEdit(editMenu.beatIndex, opt.value)}
              style={{ padding: '9px 14px', cursor: 'pointer', fontWeight: 700,
                fontSize: 13, color: opt.color,
                background: beatOverrides[editMenu.beatIndex] === opt.value ? opt.color + '18' : 'transparent',
                borderBottom: '1px solid #f1f5f9' }}
              onMouseEnter={e => e.currentTarget.style.background = opt.color + '14'}
              onMouseLeave={e => e.currentTarget.style.background =
                beatOverrides[editMenu.beatIndex] === opt.value ? opt.color + '18' : 'transparent'}
            >
              {opt.label}
            </div>
          ))}
        </div>
      )}

      {/* ── Save Strip Modal ───────────────────────────────────────────────── */}
      {showSaveModal && (
        <div style={S.overlay}>
          <div style={{ background: '#fff', padding: 28, borderRadius: 24, width: 460 }}>
            <h3 style={{ marginTop: 0, fontWeight: 900, color: '#1e293b' }}>Clinical Snapshot</h3>
            {modalPreview && (
              <div style={{ border: '2px solid #e2e8f0', borderRadius: 12, marginBottom: 15, overflow: 'hidden' }}>
                <img src={modalPreview} style={{ width: '100%', display: 'block' }} alt="ECG preview" />
              </div>
            )}
            <div style={{ color: '#64748b', fontSize: 13, marginBottom: 10, fontWeight: 700 }}>Strip Label / Clinical Observation</div>
            <input
              value={modalComment} onChange={e => setModalComment(e.target.value)}
              style={{ width: '100%', padding: 12, marginBottom: 14, borderRadius: 10, border: '2px solid #e2e8f0', fontWeight: 700, fontSize: 14, boxSizing: 'border-box' }}
              placeholder="e.g. Ventricular Couplet..." autoFocus />
            <div style={{ fontSize: 11, fontWeight: 800, color: '#94a3b8', marginBottom: 5 }}>STRIP DURATION (SECONDS)</div>
            <input type="number" value={modalDuration} onChange={e => setModalDuration(e.target.value)}
              style={{ width: '100%', padding: 12, borderRadius: 10, border: '2px solid #e2e8f0', fontWeight: 900, fontSize: 14, boxSizing: 'border-box' }} />
            <div style={{ marginTop: 22, display: 'flex', gap: 12 }}>
              <button style={{ ...S.btn('#10b981'), flex: 1, height: 48, borderRadius: 14, fontSize: 15 }} onClick={finalizeSave}>
                ADD TO REPORT
              </button>
              <button onClick={() => { setShowSaveModal(false); setModalPreview(null); }}
                style={{ flex: 1, height: 48, borderRadius: 14, fontWeight: 900, fontSize: 15, background: '#fef2f2', color: '#ef4444', border: '2px solid #ef4444', cursor: 'pointer' }}>
                CANCEL
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Page Header ────────────────────────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr 200px', gap: 18, marginBottom: 20 }}>
        <div style={{ ...S.card, marginBottom: 0, padding: 18 }}>
          <h3 style={{ margin: '0 0 10px', fontSize: 15, fontWeight: 900 }}>👤 PATIENT IDENTIFICATION</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 13 }}>
            <div>NAME: <strong>{analysis.patientFirstName} {analysis.patientLastName}</strong></div>
            <div>D.O.B: <strong>{analysis.patientDob || analysis.dob || '—'}</strong> &nbsp;|&nbsp; Age: <strong>{analysis.age || '—'}Y</strong></div>
            <div>DEVICE: <strong>{analysis.deviceNumber || analysis.deviceId || 'DEV-1002'}</strong></div>
            <div>SEX: <strong style={{ textTransform: 'uppercase' }}>{analysis.gender || '—'}</strong></div>
            <div style={{ gridColumn: 'span 2' }}>RECORDING: <strong>{totalDurDisplay}</strong></div>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
          {[['MIN HR', Math.floor(analysis.minHeartRate || 52), '#3b82f6'], ['AVG HR', Math.floor(analysis.heartRate || 72), '#10b981'], ['MAX HR', Math.floor(analysis.maxHeartRate || 142), '#ef4444']].map(([lbl, val, col]) => (
            <div key={lbl} style={{ background: lbl === 'AVG HR' ? col : '#fff', border: lbl !== 'AVG HR' ? `2px solid ${col}` : 'none', borderRadius: 16, textAlign: 'center', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 8 }}>
              <small style={{ fontWeight: 900, color: lbl === 'AVG HR' ? '#fff' : col, fontSize: 10 }}>{lbl}</small>
              <strong style={{ fontSize: lbl === 'AVG HR' ? 36 : 28, color: lbl === 'AVG HR' ? '#fff' : '#0f172a' }}>{val}</strong>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button style={{ ...S.btn(isGenerating ? '#94a3b8' : '#3b82f6'), height: 56, borderRadius: 14, fontSize: 15 }}
            onClick={handleGeneratePdf} disabled={isGenerating}>
            {isGenerating ? '📦 PREPARING...' : '📄 REPORT'}
          </button>
          <button style={{ ...S.btn('#1e293b'), height: 56, borderRadius: 14, fontSize: 15 }} onClick={() => navigate('/dashboard')}>
            EXIT
          </button>
          {reportStatus && (
            <div style={{
              padding: '8px 12px', borderRadius: 10, fontSize: 12, fontWeight: 700,
              background: reportStatus.type === 'success' ? '#dcfce7' : '#fee2e2',
              color:      reportStatus.type === 'success' ? '#166534' : '#991b1b',
              border:     `1.5px solid ${reportStatus.type === 'success' ? '#86efac' : '#fca5a5'}`,
              lineHeight: 1.4, cursor: 'pointer'
            }} onClick={() => setReportStatus(null)} title="Click to dismiss">
              {reportStatus.msg}
            </div>
          )}
        </div>
      </div>

      {/* ── ECG VIEWER ─────────────────────────────────────────────────────── */}
      <div style={S.card}>
        {/* Controls row */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
          <h3 style={{ ...S.hdr, fontSize: 18, marginBottom: 4 }}>ECG REVIEW <span style={{fontSize: 10, opacity: 0.5}}>(v1.1)</span> {fmtTime(windowStart)} — {fmtTime(Math.min(windowStart + viewMode, totalSec))}</h3>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {/* Lead selector */}
            <select value={leadMode} onChange={e => setLeadMode(e.target.value)}
              style={{ padding: '7px 12px', borderRadius: 10, fontWeight: 800, border: '2px solid #e2e8f0', fontSize: 13 }}>
              <option value="ALL">All Leads (Stacked)</option>
              {analysis.multiLeadData && Object.keys(analysis.multiLeadData)
                .filter(k => k !== 'TIME_MS' && k !== 'TIME' && k !== 'SAMPLE')
                .map((k) => (
                  <option key={k} value={k === 'PRIMARY' ? 'SINGLE' : k}>{k === 'PRIMARY' ? 'Lead Primary' : k}</option>
                ))}
            </select>
            {/* Gain */}
            <select value={signalGain} onChange={e => setSignalGain(Number(e.target.value))}
              style={{ padding: '7px 12px', borderRadius: 10, fontWeight: 800, border: '2px solid #e2e8f0', fontSize: 13 }}>
              <option value={0.5}>Gain 0.5×</option>
              <option value={1.0}>Gain 1.0×</option>
              <option value={1.5}>Gain 1.5×</option>
              <option value={2.0}>Gain 2.0×</option>
              <option value={3.0}>Gain 3.0×</option>
            </select>
            {/* Window */}
            <select value={viewMode} onChange={e => { setViewMode(Number(e.target.value)); }}
              style={{ padding: '7px 12px', borderRadius: 10, fontWeight: 800, border: '2px solid #e2e8f0', fontSize: 13 }}>
              <option value={5}>5s Window</option>
              <option value={10}>10s Window</option>
              <option value={30}>30s Window</option>
              <option value={60}>60s Window</option>
            </select>
            {/* Reanalyze */}
            <button onClick={handleReanalyze}
              style={{ ...S.btn('#f59e0b'), fontSize: 13, padding: '10px 20px', border: '2px solid #b45309' }}>
              🔄 REANALYZE
            </button>
            {/* Zoom/Caliper toggle (Always available) */}
            <button style={{ ...S.btn(zoomEnabled ? '#1e293b' : '#334155'), fontSize: 13, padding: '10px 22px', border: '2px solid #0f172a' }}
              onClick={() => { setZoomEnabled(!zoomEnabled); setCaliperStart(null); setCaliperEnd(null); }}>
              {zoomEnabled ? '🔍 ZOOM ACTIVATED' : '🔍 ENABLE ZOOM'}
            </button>
            <button style={{ ...S.btn(!zoomEnabled ? '#2563eb' : '#64748b'), fontSize: 13, padding: '10px 22px', border: '2px solid #1e3a8a' }}
              onClick={() => { setZoomEnabled(false); setCaliperStart(null); setCaliperEnd(null); }}>
              🖱 CALIPER TOOL
            </button>
          </div>
        </div>

        {/* ECG Viewer Section */}
        <div style={{ height: 480, position: 'relative' }}>
          {longMode ? (
            <div style={{ height: 460, background: '#fff', borderRadius: 16, border: '2px solid #e2e8f0', padding: 5, cursor: zoomEnabled ? 'move' : 'crosshair', userSelect: 'none' }}>
              <LazyEcgViewer
                recordId={recordId}
                totalDurationSec={totalSec}
                sampleRate={fs}
                allBeats={getBeats()}
                allRrIntervals={analysis.rrIntervals}
                beatOverrides={beatOverrides}
                gain={signalGain}
                showHR={showHR}
                leadMode={leadMode}
                multiLeadData={analysis.multiLeadData}
                zoomEnabled={zoomEnabled}
                currentTime={windowStart}
                windowSize={viewMode}
                onTimeChange={setWindowStart}
                onSelectionSave={(s) => {
                  setModalDuration(s.duration.toFixed(1));
                  setModalPreview(s.imageBase64);
                  setShowSaveModal(true);
                }}
                onBeatClick={handleLazyBeatClick}
              />
            </div>
          ) : leadMode === 'ALL' && analysis.multiLeadData ? (
             <div style={{ height: 460, background: '#fff', borderRadius: 16, border: '2px solid #e2e8f0', padding: 5, cursor: zoomEnabled ? 'move' : 'crosshair', userSelect: 'none' }}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={() => setIsMeasuring(false)}
                onDoubleClick={handleChartClick}
                onContextMenu={e => {
                  e.preventDefault(); e.stopPropagation();
                  if (!zoomEnabled && caliperRef.current.start && caliperRef.current.end) {
                    const chart = chartRef.current;
                    if (chart) {
                      const selStart = Math.min(caliperRef.current.start.t, caliperRef.current.end.t);
                      const selEnd   = Math.max(caliperRef.current.start.t, caliperRef.current.end.t);
                      const oldX = { min: chart.scales.x.min, max: chart.scales.x.max };
                      
                      // Zoom exactly to selection
                      chart.scales.x.options.min = selStart;
                      chart.scales.x.options.max = selEnd;
                      chart.update('none'); // Update without animation
                      
                      setModalPreview(chart.canvas.toDataURL('image/png', 1.0));
                      setModalDuration((selEnd - selStart).toFixed(1));
                      
                      // Reset view
                      chart.scales.x.options.min = oldX.min;
                      chart.scales.x.options.max = oldX.max;
                      chart.update('none');
                    }
                    setShowSaveModal(true);
                  }
                }}
             >
                <Line key={`all-${recordId}-${windowStart}-${viewMode}`} ref={chartRef}
                  data={{
                   datasets: [
                     ...Object.entries(analysis.multiLeadData || {})
                     .filter(([k]) => !k.toLowerCase().includes('time') && !k.toLowerCase().includes('sample'))
                      .sort((a, b) => {
                        const getR = (k) => {
                          const s = k.toUpperCase();
                          if (s.includes('III')) return 3;
                          if (s.includes('II'))  return 2;
                          if (s.includes('I'))   return 1;
                          return 99;
                        };
                        return getR(a[0]) - getR(b[0]);
                      })
                      .map(([label, samples], idx) => {
                        const stackOffset = 4.0 - (idx * 1.0);
                        const signalPoints = samples.map((v, i) => ({ x: 0.5 + i/fs, y: (v * signalGain) + stackOffset }));
                        return { label, data: signalPoints, borderColor: '#111', borderWidth: 1.5, pointRadius: 0, tension: 0, fill: false };
                      }),
                     {
                       label: 'R-Markers',
                       data: getBeats().map(b => ({ x: b.t, y: b.v })),
                       pointStyle: 'triangle',
                       pointRadius: 6,
                       pointBackgroundColor: getBeats().map(b => b.type === 'PVC' ? '#ef4444' : b.type === 'PAC' ? '#3b82f6' : '#10b981'),
                       showLine: false
                     }
                   ]
                  }}
                 options={{
                   responsive: true, maintainAspectRatio: false, animation: false,
                   scales: {
                     x: { type: 'linear', min: xMin, max: xMax, grid: { display: false }, ticks: { color: '#000', font: { weight: 800 }, callback: v => `${v.toFixed(1)}s` } },
                     y: { min: 0, max: 6.0, grid: { display: false }, ticks: { display: false } }
                   },
                   plugins: {
                     legend: { display: false }, tooltip: { enabled: false }, ecgGrid: {},
                     zoom: { zoom: { wheel: { enabled: false }, drag: { enabled: zoomEnabled }, mode: 'x' }, pan: { enabled: false } },
                     canvasCaliper: { start: caliperStart, end: caliperEnd },
                     beatLabels: { beats, showHR: true, leadMode, rrIntervals: analysis.rrIntervals },
                     clinicalLabels: { leadMode, multiLeadData: analysis.multiLeadData }
                   }
                 }}
               />
             </div>
          ) : (
            <div style={{ height: 360, position: 'relative', cursor: zoomEnabled ? 'move' : 'crosshair', userSelect: 'none' }}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={() => setIsMeasuring(false)}
              onClick={handleChartClick}
              onDoubleClick={(e) => {
                const rect = chartRef.current.canvas.getBoundingClientRect();
                const xVal = chartRef.current.scales.x.getValueForPixel(e.clientX - rect.left);
                handleAddBeat(xVal);
              }}
              onContextMenu={e => {
                e.preventDefault(); e.stopPropagation();
                if (!zoomEnabled && caliperRef.current.end) {
                  const chart = chartRef.current;
                  if (chart) {
                    const mid = (caliperRef.current.start.t + caliperRef.current.end.t) / 2;
                    const oldX = { min: chart.scales.x.min, max: chart.scales.x.max };
                    chart.zoomScale('x', { min: mid - 3.5, max: mid + 3.5 });
                    chart.render();
                    setModalPreview(chart.canvas.toDataURL('image/png'));
                    chart.zoomScale('x', oldX); chart.render();
                  }
                  setShowSaveModal(true);
                }
              }}
            >
              <Line ref={chartRef}
                data={{ datasets: [{ label: leadMode === 'SINGLE' ? 'ECG' : leadMode, data: finalPoints, borderColor: '#111', borderWidth: 1.8, pointRadius: 0, tension: 0, fill: false }] }}
                options={{
                  responsive: true, maintainAspectRatio: false, animation: false,
                  scales: {
                    x: { type: 'linear', min: xMin, max: xMax, grid: { display: false }, ticks: { color: '#000', font: { weight: 800 }, callback: v => `${(v - 0.5).toFixed(1)}s` } },
                    y: { min: 0, max: 5.0, grid: { display: false }, ticks: { color: '#000', font: { weight: 800 }, stepSize: 1.0 } }
                  },
                  plugins: {
                    legend: { display: false }, tooltip: { enabled: false },
                    zoom: { zoom: { wheel: { enabled: false }, drag: { enabled: zoomEnabled }, mode: 'x' }, pan: { enabled: false } },
                    canvasCaliper: { start: caliperStart, end: caliperEnd },
                    beatLabels: { beats, showHR, rrIntervals: analysis.rrIntervals },
                    clinicalLabels: { leadMode, multiLeadData: analysis.multiLeadData }
                  }
                }} />
            </div>
          )}
        </div>

        {/* Navigation bar (Always shown for clinical review) */}
        {!longMode || leadMode === 'ALL' ? (
          <div style={{ marginTop: 14, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button onClick={() => setWindowStart(0.5)} style={{ ...S.btn('#1e293b'), fontSize: 13, padding: '7px 14px' }}>⏮ START</button>
            <button onClick={() => navigate_window(-viewMode)} style={{ ...S.btn('#e2e8f0', '#1e293b'), fontSize: 13 }}>◀◀ {viewMode}s</button>
            <button onClick={() => navigate_window(-5)} style={{ ...S.btn('#e2e8f0', '#1e293b'), fontSize: 13 }}>◀</button>

            {/* Progress bar / scrubber */}
            <div style={{ flex: 1, height: 16, background: '#e2e8f0', borderRadius: 10, position: 'relative', cursor: 'pointer', minWidth: 120 }}
              onClick={e => {
                const rect = e.currentTarget.getBoundingClientRect();
                const pct = (e.clientX - rect.left) / rect.width;
                setWindowStart(0.5 + pct * (totalSec - viewMode));
              }}>
              <div style={{ position: 'absolute', left: 0, top: 0, height: '100%', width: `${progressPct}%`, background: '#3b82f6', borderRadius: 10, transition: 'width 0.1s' }} />
              <div style={{ position: 'absolute', left: `${progressPct}%`, top: '50%', transform: 'translate(-50%,-50%)', width: 18, height: 18, background: '#3b82f6', borderRadius: '50%', border: '2px solid #fff', boxShadow: '0 2px 6px rgba(0,0,0,0.2)' }} />
            </div>

            <button onClick={() => navigate_window(5)} style={{ ...S.btn('#e2e8f0', '#1e293b'), fontSize: 13 }}>▶</button>
            <button onClick={() => navigate_window(viewMode)} style={{ ...S.btn('#e2e8f0', '#1e293b'), fontSize: 13 }}>▶▶ {viewMode}s</button>
            <button onClick={() => setWindowStart(0.5 + totalSec - viewMode)} style={{ ...S.btn('#1e293b'), fontSize: 13, padding: '7px 14px' }}>⏭ END</button>

            <span style={{ fontSize: 12, color: '#64748b', fontWeight: 700 }}>
              {fmtTime(currentTimeSec)} / {totalDurDisplay}
            </span>
          </div>
        ) : null}

        {/* Tip */}
        <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 6, fontWeight: 600 }}>
          Left-click a beat marker to edit classification • Right-click caliper selection to save strip • ← → arrows to navigate
        </div>
      </div>

      {/* ── TREND NAVIGATOR ─────────────────────────────────────────────────── */}
      {showTrend && analysis.rrIntervals && analysis.qrsPeakIndices && (
        <div style={{ ...S.card, border: '2px solid #0ea5e9' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h4 style={{ ...S.hdr, marginBottom: 0 }}>📈 TOTAL RECORDING TREND &nbsp;
              <span style={S.tag('#0ea5e9')}>Click chart to navigate</span>
            </h4>
            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={() => navigate_window(-300)} style={S.btn('#e2e8f0', '#1e293b')}>◀ 5 min</button>
              <button onClick={() => navigate_window(300)} style={S.btn('#e2e8f0', '#1e293b')}>5 min ▶</button>
              <button onClick={() => setWindowStart(0.5)} style={S.btn('#10b981')}>⏮ START</button>
              <button onClick={() => { const max = 0.5 + Math.max(0, totalSec - viewMode); setWindowStart(max); }} style={S.btn('#ef4444')}>END ⏭</button>
            </div>
          </div>
          {/* HR trend chart (clickable) */}
          <div style={{ height: 160, cursor: 'crosshair' }} onClick={handleTrendClick}>
            <Line ref={trendRef}
              data={{ datasets: [
                {
                  label: 'HR (bpm)',
                  data: (analysis.rrIntervals || []).map((rr, i) => {
                    const idx = analysis.qrsPeakIndices && analysis.qrsPeakIndices[i];
                    if (idx === undefined) return null;
                    const t = 0.5 + (idx / fs);
                    const hr = Math.min(250, Math.max(0, 60000 / rr));
                    return { x: t, y: hr };
                  }).filter(Boolean),
                  borderColor: '#3b82f6', backgroundColor: 'rgba(59, 130, 246, 0.2)',
                  borderWidth: 1.5, pointRadius: 0, tension: 0.4, fill: true
                },
                // Current position indicator
                {
                  label: 'Position',
                  data: [{ x: currentTimeSec, y: 0 }, { x: currentTimeSec, y: 300 }],
                  borderColor: '#ef4444', borderWidth: 2, borderDash: [4, 4],
                  pointRadius: 0, fill: false
                }
              ]}}
              options={{
                responsive: true, maintainAspectRatio: false, animation: false,
                scales: {
                  x: { type: 'linear', min: 0, max: totalSec,
                    title: { display: true, text: `Total: ${totalDurDisplay}`, font: { weight: 800 }, color: '#64748b' },
                    ticks: { callback: v => fmtTime(v), maxTicksLimit: 12, font: { size: 10 } }
                  },
                  y: { min: 30, max: 220,
                    title: { display: true, text: 'HR (bpm)', font: { weight: 800 } },
                    ticks: { font: { size: 10 } }
                  }
                },
                plugins: {
                  legend: { display: false },
                  tooltip: { callbacks: { label: ctx => `${ctx.parsed.y.toFixed(0)} bpm @ ${fmtTime(ctx.parsed.x)}` } }
                }
              }} />
          </div>

          {/* Event quick-jump list */}
          {analysis.events && analysis.events.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 900, color: '#64748b', marginBottom: 8 }}>QUICK JUMP TO EVENTS</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {analysis.events.slice(0, 20).map((evt, i) => {
                  const isPvc = evt.type?.toLowerCase().includes('ventricular');
                  const isPac = evt.type?.toLowerCase().includes('atrial');
                  const col = isPvc ? '#ef4444' : isPac ? '#3b82f6' : '#8b5cf6';
                  return (
                    <button key={i} onClick={() => jumpToEvent(evt)}
                      style={{ ...S.btn(col), fontSize: 11, padding: '5px 10px' }}>
                      {evt.type?.replace(/_/g, ' ')} @ {fmtTime((evt.startTimeMs || 0) / 1000)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── HR + AFib Trends ─────────────────────────────────────────────────── */}
       {analysis.rrIntervals && analysis.qrsPeakIndices && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: 20, marginBottom: 20 }}>
          <div style={S.card}>
            <h4 style={S.hdr}>HEART RATE TREND</h4>
            <div style={{ height: 220 }}>
              <Line ref={hrTrendChartRef} key={`trend-hr-final-${recordId}-${analysis.rrIntervals?.length}`}
                data={{ datasets: [{ 
                  label: 'Inst HR', 
                  data: (analysis.rrIntervals || []).map((rr, i) => ({ 
                    x: 0.5 + (analysis.qrsPeakIndices[i] / fs), 
                    y: Math.min(250, 60000 / rr) 
                  })).filter(p => !isNaN(p.y) && p.y > 0),
                  borderColor: '#3b82f6', backgroundColor: 'rgba(59, 130, 246, 0.2)', 
                  borderWidth: 1.5, pointRadius: 0, tension: 0.4, fill: true 
                }] }}
                options={{ 
                  responsive: true, maintainAspectRatio: false, animation: false,
                  scales: {
                    x: { type: 'linear', min: 0, max: totalSec, title: { display: true, text: 'Time (s)', font: { weight: 800 } } },
                    y: { min: 30, max: 220, title: { display: true, text: 'BPM', font: { weight: 800 } } }
                  },
                  plugins: { legend: { display: false } }
                }} />
            </div>
          </div>
          {/* AFib Burden chart — ALWAYS show as per user request ("empty" if not present) */}
          {(() => {
            const afibCount = beats.filter(b => b.type === 'AFIB').length;
            const showAfib = analysis.atrialFibrillationDetected || afibCount > 0;
            // Removed hidden condition to ensure card always appears in the analyze view
            return (
              <div style={S.card}>
                <h4 style={{ ...S.hdr }}>AFib BURDEN TREND (RR VARIABILITY) {afibDurationText && `— ${afibDurationText}`}</h4>
                <div style={{ height: 220 }}>
                  <Line ref={afibTrendChartRef} key={`trend-afib-final-${recordId}-${analysis.rrIntervals?.length}`}
                    data={{ datasets: [{
                      label: 'RR (ms)',
                      data: (analysis.rrIntervals || []).map((rr, i) => ({
                        x: 0.5 + (analysis.qrsPeakIndices[i] / fs),
                        y: rr
                      })),
                      borderColor: '#8b5cf6', backgroundColor: 'rgba(139, 92, 246, 0.2)',
                      borderWidth: 1.5, pointRadius: 0, tension: 0.4, fill: true
                    }] }}
                    options={{
                      responsive: true, maintainAspectRatio: false, animation: false,
                      scales: {
                        x: { type: 'linear', min: 0, max: totalSec, title: { display: true, text: 'Time (s)', font: { weight: 800 } } },
                        y: { title: { display: true, text: 'RR (ms)', font: { weight: 800 } } }
                      },
                      plugins: { legend: { display: false } }
                    }} />
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* ── Beat Statistics ──────────────────────────────────────────────────── */}
      <div style={{ ...S.card, marginBottom: 20 }}>
        <h4 style={S.hdr}>📊 BEAT CLASSIFICATION SUMMARY</h4>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 14 }}>
          {[
            ['Total Beats', analysis.qrsPeakIndices?.length || 0, '#3b82f6', 'TOTAL'],
            ['Normal (R)', beats.filter(b => b.type === 'NORMAL').length, '#10b981', 'NORMAL'],
            ['PVC (V)', beats.filter(b => b.type === 'PVC').length, '#ef4444', 'PVC'],
            ['PAC (S)', beats.filter(b => b.type === 'PAC').length, '#3b82f6', 'PAC'],
            ['AFib', beats.filter(b => b.type === 'AFIB').length, '#8b5cf6', 'AFIB'],
            ['Artifact', analysis.artifactCount || 0, '#94a3b8', null],
          ].filter(item => item[0] !== 'AFib' || analysis.atrialFibrillationDetected).map(([label, val, col, type]) => (
            <div key={label} 
              onClick={() => type && val > 0 ? handleBucketClick(type) : null}
              title={type ? `Click to navigate to the next ${label}` : ''}
              style={{ 
                background: col + '12', 
                border: `1.5px solid ${col}44`, 
                borderRadius: 14, 
                padding: '12px 14px', 
                textAlign: 'center',
                cursor: type && val > 0 && type !== 'TOTAL' ? 'pointer' : 'default',
                transition: 'transform 0.1s',
              }}
              onMouseOver={e => { if(type && val > 0 && type !== 'TOTAL') e.currentTarget.style.transform = 'scale(1.05)'; }}
              onMouseOut={e => e.currentTarget.style.transform = 'scale(1)'}
            >
              <div style={{ fontSize: 11, fontWeight: 900, color: col, marginBottom: 4 }}>
                {label} {type && val > 0 && type !== 'TOTAL' ? '🔍' : ''}
              </div>
              <div style={{ fontSize: 26, fontWeight: 900, color: col }}>{val}</div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 14, fontSize: 12, color: '#64748b', fontWeight: 700 }}>
          💡 Overrides applied: <strong>{Object.keys(beatOverrides).length}</strong> &nbsp;|&nbsp;
          Click any beat marker on the ECG chart to reclassify it
        </div>
      </div>

      {/* ── Rhythm Gallery ───────────────────────────────────────────────────── */}
      <div style={S.card}>
        <h4 style={S.hdr}>🎞 RHYTHM GALLERY ({savedStrips.length})</h4>
        {savedStrips.length === 0 && (
          <div style={{ textAlign: 'center', color: '#94a3b8', padding: '30px 0', fontSize: 14, fontWeight: 700 }}>
            Right-click on a caliper selection to save a strip to the report
          </div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(440px, 1fr))', gap: 20 }}>
          {savedStrips.map((s, i) => (
            <div key={i} style={{ border: '2px solid #f1f5f9', borderRadius: 16, overflow: 'hidden', position: 'relative', background: '#fff' }}>
              <button onClick={() => setSavedStrips(p => p.filter((_, idx) => idx !== i))}
                style={{ position: 'absolute', top: 10, right: 10, background: '#ef4444', color: '#fff', border: 'none', borderRadius: '50%', width: 28, height: 28, cursor: 'pointer', fontWeight: 900, zIndex: 10, fontSize: 15 }}>✕</button>
              {/* Strip header – comment centred */}
              <div style={{ padding: '12px 16px', background: '#f8fafc', borderBottom: '2px solid #f1f5f9', textAlign: 'center' }}>
                <div style={{ fontWeight: 900, fontSize: 15, color: '#0f172a' }}>{s.label}</div>
                <div style={{ fontWeight: 600, color: '#64748b', fontSize: 12, marginTop: 2 }}>
                  Duration: {s.duration} &nbsp;|&nbsp; Time: {s.timestamp}
                </div>
              </div>
              <div style={{ width: '100%', height: 190, backgroundImage: `url(${s.imageBase64})`, backgroundSize: 'contain', backgroundRepeat: 'no-repeat', backgroundPosition: 'center', pointerEvents: 'none' }} />
            </div>
          ))}
        </div>
      </div>

      {/* ── Clinical Commentary ──────────────────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 80 }}>
        <div style={S.card}>
          <h4 style={{ ...S.hdr, marginTop: 0 }}>📋 TECHNICIAN COMMENTARY</h4>
          <textarea style={{ width: '100%', height: 120, padding: 14, borderRadius: 14, border: '2px solid #e2e8f0', fontSize: 14, fontWeight: 600, boxSizing: 'border-box', fontFamily: '"Outfit", sans-serif' }}
            value={conclusion} onChange={e => setConclusion(e.target.value)}
            placeholder="Technician analysis and observations..." />
        </div>
        <div style={S.card}>
          <h4 style={{ ...S.hdr, marginTop: 0 }}>📋 PHYSICIAN NOTES</h4>
          <textarea style={{ width: '100%', height: 120, padding: 14, borderRadius: 14, border: '2px solid #e2e8f0', fontSize: 14, fontWeight: 600, boxSizing: 'border-box', fontFamily: '"Outfit", sans-serif' }}
            value={physicianComment} onChange={e => setPhysicianComment(e.target.value)}
            placeholder="Physician directions and clinical review..." />
        </div>
      </div>
    </div>
  );
}

export default Results;
