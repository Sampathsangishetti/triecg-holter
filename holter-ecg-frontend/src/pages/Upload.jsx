import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ecgAPI, reportAPI } from '../services/api';

function Upload() {
  const [file,          setFile]          = useState(null);
  const [sampleRate,    setSampleRate]    = useState(500);
  const [deviceNumber,  setDeviceNumber]  = useState('');
  const [patientFirstName, setPatientFirstName] = useState('');
  const [patientLastName,  setPatientLastName]  = useState('');
  const [patientDob,    setPatientDob]    = useState('');
  const [age,           setAge]           = useState('');
  const [gender,        setGender]        = useState('');
  const [phoneNumber,   setPhoneNumber]   = useState('');
  const [medicalHistory, setMedicalHistory] = useState('');
  const [dragover,      setDragover]      = useState(false);
  const [uploading,     setUploading]     = useState(false);
  const [progress,      setProgress]      = useState('');
  const [error,         setError]         = useState('');
  const fileInputRef = useRef(null);
  const navigate     = useNavigate();

  const handleDrop = (e) => {
    e.preventDefault(); setDragover(false);
    const dropped = e.dataTransfer.files[0];
    if (dropped) { setFile(dropped); setError(''); }
  };
  const handleDragOver  = (e) => { e.preventDefault(); setDragover(true); };
  const handleDragLeave = ()  => setDragover(false);
  const handleFileSelect = (e) => {
    if (e.target.files[0]) { setFile(e.target.files[0]); setError(''); }
  };

  const handleUpload = async () => {
    if (!file) { setError('Please select an ECG file first'); return; }
    setUploading(true); setError(''); setProgress('Uploading ECG file...');
    try {
      setProgress('Processing and analyzing ECG data...');
      const response = await ecgAPI.upload(
        file, 1, sampleRate,
        deviceNumber, patientFirstName, patientLastName, patientDob, 
        age, gender, phoneNumber, medicalHistory
      );
      const result = response.data;
      setProgress('Saving metadata...');
      try {
        await reportAPI.createReport({
          userId: 1, recordId: result.recordId, heartRate: result.heartRate,
          rhythmClassification: result.rhythmClassification, alerts: result.alerts,
        });
      } catch (e) {}
      setProgress('Analysis complete! Redirecting...');
      navigate(`/results/${result.recordId}`);
    } catch (err) {
      console.error(err);
      setError(`Upload Failed: ${err.message}. Server details: ${JSON.stringify(err.response?.data || 'None')}`);
    } finally { setUploading(false); setProgress(''); }
  };

  return (
    <div style={{ padding: 24, maxWidth: 900, margin: '0 auto' }}>
      <div style={{ marginBottom: 30 }}>
        <h1 style={{ margin: 0 }}>🔬 Holter Case Registration</h1>
        <p style={{ color: '#64748b' }}>Complete the clinical profile and upload the digital ECG recording.</p>
      </div>

      {error && <div style={{ background: '#fef2f2', color: '#ef4444', padding: 15, borderRadius: 12, marginBottom: 20 }}>⚠️ {error}</div>}

      <div style={{ background: '#fff', padding: 30, borderRadius: 20, boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)', marginBottom: 24 }}>
         <h3 style={{ marginTop: 0, borderBottom: '1px solid #f1f5f9', paddingBottom: 10 }}>🏥 Patient Demographics</h3>
         <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginTop: 20 }}>
            <div><label style={{fontSize:12, fontWeight:700, color:'#64748b'}}>Patient First Name</label>
            <input value={patientFirstName} onChange={e=>setPatientFirstName(e.target.value)} style={{width:'100%', padding:12, borderRadius:8, border:'1px solid #e2e8f0', marginTop:6}} /></div>
            <div><label style={{fontSize:12, fontWeight:700, color:'#64748b'}}>Patient Last Name</label>
            <input value={patientLastName} onChange={e=>setPatientLastName(e.target.value)} style={{width:'100%', padding:12, borderRadius:8, border:'1px solid #e2e8f0', marginTop:6}} /></div>
            <div><label style={{fontSize:12, fontWeight:700, color:'#64748b'}}>Date of Birth</label>
            <input type="date" value={patientDob} onChange={e=>setPatientDob(e.target.value)} style={{width:'100%', padding:12, borderRadius:8, border:'1px solid #e2e8f0', marginTop:6}} /></div>
            <div><label style={{fontSize:12, fontWeight:700, color:'#64748b'}}>Age</label>
            <input type="number" value={age} onChange={e=>setAge(e.target.value)} style={{width:'100%', padding:12, borderRadius:8, border:'1px solid #e2e8f0', marginTop:6}} /></div>
            <div><label style={{fontSize:12, fontWeight:700, color:'#64748b'}}>Gender</label>
            <select value={gender} onChange={e=>setGender(e.target.value)} style={{width:'100%', padding:12, borderRadius:8, border:'1px solid #e2e8f0', marginTop:6}}>
               <option value="">Select Gender</option><option value="Male">Male</option><option value="Female">Female</option><option value="Other">Other</option>
            </select></div>
            <div><label style={{fontSize:12, fontWeight:700, color:'#64748b'}}>Phone Number</label>
            <input value={phoneNumber} onChange={e=>setPhoneNumber(e.target.value)} style={{width:'100%', padding:12, borderRadius:8, border:'1px solid #e2e8f0', marginTop:6}} /></div>
            <div style={{gridColumn:'span 2'}}><label style={{fontSize:12, fontWeight:700, color:'#64748b'}}>Device ID / Serail No.</label>
            <input value={deviceNumber} onChange={e=>setDeviceNumber(e.target.value)} style={{width:'100%', padding:12, borderRadius:8, border:'1px solid #e2e8f0', marginTop:6}} /></div>
            <div style={{gridColumn:'span 2'}}><label style={{fontSize:12, fontWeight:700, color:'#64748b'}}>Clinical Medical History</label>
            <textarea value={medicalHistory} onChange={e=>setMedicalHistory(e.target.value)} style={{width:'100%', height:80, padding:12, borderRadius:8, border:'1px solid #e2e8f0', marginTop:6, resize:'none'}} placeholder="e.g. Hypertension, Diabetes, previous MI..." /></div>
         </div>
      </div>

      <div style={{ background: '#fff', padding: 30, borderRadius: 20, boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)', marginBottom: 24 }}>
         <h3 style={{ marginTop: 0, borderBottom: '1px solid #f1f5f9', paddingBottom: 10 }}>📤 Technical Parameters</h3>
         <div style={{ marginTop: 20 }}>
            <label style={{fontSize:12, fontWeight:700, color:'#64748b'}}>Sampling Rate (Hz)</label>
            <input type="number" value={sampleRate} onChange={e=>setSampleRate(Number(e.target.value))} style={{width:'100%', padding:12, borderRadius:8, border:'1px solid #e2e8f0', marginTop:6}} />
         </div>
         <div 
           className={`upload-area ${dragover ? 'dragover' : ''}`}
           onDrop={handleDrop} onDragOver={handleDragOver} onDragLeave={handleDragLeave}
           onClick={() => fileInputRef.current?.click()}
           style={{ border: '2px dashed #cbd5e1', borderRadius: 16, padding: 40, textAlign: 'center', marginTop: 24, cursor: 'pointer', transition: '0.2s' }}
         >
           <input ref={fileInputRef} type="file" accept=".scp,.csv,.txt,.edf" onChange={handleFileSelect} style={{ display: 'none' }} />
           <div style={{fontSize:40, marginBottom:10}}>{file ? '✅' : '📁'}</div>
           <h4 style={{margin:0}}>{file ? file.name : 'Click to select or drop ECG recording file'}</h4>
           <p style={{color:'#94a3b8', fontSize:13, marginTop:5}}>Supports EDF, SCP, CSV, and TXT (10mm/mV, 25mm/s standard)</p>
         </div>
      </div>

      <button className="btn btn-primary" onClick={handleUpload} disabled={!file || uploading} style={{width:'100%', padding:18, borderRadius:16, fontSize:16, fontWeight:700}}>
         {uploading ? '⏳ Analyzing Diagnostic Rhythm...' : '🔬 Upload & Start Analysis'}
      </button>
      {progress && <p style={{textAlign:'center', marginTop:15, color:'#2563eb', fontWeight:600}}>{progress}</p>}
    </div>
  );
}

export default Upload;
