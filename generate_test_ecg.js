const fs = require('fs');
const path = require('path');

const sampleRate = 250; 
const durationMs = 300000; // 300 seconds (5 minutes)
const points = (durationMs / 1000) * sampleRate;

// Adding multi-lead support: time, LI, LII, LIII
let csv = "time_ms,LI,LII,LIII\n";
const bpm = 75;
const beatInterval = 60 / bpm; 

console.log('Generating 5-minute multi-lead test ECG file...');

for(let i=0; i<points; i++) {
    const t = i / sampleRate;
    const timeMs = Math.round(t * 1000);
    
    // Phase calculation for beat
    const phase = t % beatInterval;
    
    // Baseline wander
    const baseline = 0.05 * Math.sin(2 * Math.PI * 0.1 * t);
    
    // Base ECG Morphology (R-wave oriented)
    let v = baseline;
    if (phase > 0.1 && phase < 0.15) v += 0.12 * Math.sin((phase - 0.1) * (Math.PI / 0.05)); // P
    else if (phase > 0.20 && phase <= 0.22) v -= 0.10 * Math.sin((phase - 0.20) * (Math.PI / 0.02)); // Q
    else if (phase > 0.22 && phase <= 0.25) v += 1.5 * Math.sin((phase - 0.22) * (Math.PI / 0.03)); // R
    else if (phase > 0.25 && phase <= 0.28) v -= 0.3 * Math.sin((phase - 0.25) * (Math.PI / 0.03)); // S
    else if (phase > 0.40 && phase < 0.55) v += 0.25 * Math.sin((phase - 0.40) * (Math.PI / 0.15)); // T
    
    // Add noise
    v += (Math.random() - 0.5) * 0.015;
    
    // Simulate Einthoven's Triangle (roughly)
    // Lead II is typically the strongest/clearest
    const LII = v;
    const LI  = v * 0.7 + (Math.random() - 0.5) * 0.02; // Lead I is smaller
    const LIII = LII - LI; // LII = LI + LIII
    
    csv += `${timeMs},${LI.toFixed(4)},${LII.toFixed(4)},${LIII.toFixed(4)}\n`;
}

const outputPath = path.join(__dirname, 'sample_5min_multilead_ecg.csv');
fs.writeFileSync(outputPath, csv);

console.log(`\n✅ Created 5-minute test file at: ${outputPath}`);
console.log('Features included:');
console.log('- Total 5 Minutes (demonstrates Lazy Loading/High-Perf View)');
console.log('- Triple Leads: LI, LII, LIII');
console.log('- Fixed 75 BPM rhythm (for accuracy validation)');
