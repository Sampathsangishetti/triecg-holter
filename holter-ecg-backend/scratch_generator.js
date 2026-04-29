const fs = require('fs');
const path = require('path');

const sampleRate = 250;
const durationSec = 60;
const totalSamples = sampleRate * durationSec;
const outPath = 'C:\\Users\\Sampa\\OneDrive\\Desktop\\Clinical_Test_Ectopics.csv';

// Base heartbeat lengths
const normalRR = 200; // 0.8s
let samples = new Array(totalSamples).fill(0);
let time = 0;

// Basic P-QRS-T synthesis function
function insertBeat(index, type, amplitudeMultiplier=1.0) {
    if (index < 50 || index > totalSamples - 150) return;
    
    // Baseline wander
    let baseline = Math.sin(index * 0.005) * 0.2;
    
    // P wave (missing in PVC)
    if (type !== 'PVC') {
        for(let i=0; i<20; i++) {
            let t = i / 20 * Math.PI;
            samples[index - 40 + i] += Math.sin(t) * 0.15 * amplitudeMultiplier;
        }
    }
    
    // QRS complex
    let qrsMult = type === 'PVC' ? 1.8 : 1.0;
    let width = type === 'PVC' ? 24 : 12; // PVC is wider
    
    // Q
    for(let i=0; i<width/3; i++) samples[index - width/2 + i] -= 0.2 * qrsMult;
    // R
    for(let i=0; i<width; i++) {
        let t = i / width * Math.PI;
        samples[index - width/2 + i + width/3] += Math.sin(t) * 1.5 * amplitudeMultiplier * qrsMult;
    }
    // S
    for(let i=0; i<width/3; i++) samples[index + width/2 + i] -= 0.3 * qrsMult;

    // T wave
    let tOffset = type === 'PVC' ? parseInt(index+80) : parseInt(index+65);
    let tMult = type === 'PVC' ? -0.4 : 0.25; // Inverted T for PVC
    for(let i=0; i<30; i++) {
        let t = i / 30 * Math.PI;
        samples[tOffset + i] += Math.sin(t) * tMult;
    }
}

let idx = 200;
let beatCount = 0;
while (idx < totalSamples - 250) {
    let beatType = 'NORMAL';
    let nextRR = normalRR;
    
    // Inject PACs and PVCs deterministically
    if (beatCount === 10 || beatCount === 35) { // PVCs at beat 10, 35
        beatType = 'PVC';
        nextRR = normalRR * 1.5; // Compensatory pause
    } else if (beatCount === 22 || beatCount === 48) { // PACs at beat 22, 48
        beatType = 'PAC';
        nextRR = normalRR * 0.7; // Early beat
    } else {
        // slight normal variation
        nextRR = normalRR + (Math.random() * 10 - 5);
    }
    
    insertBeat(Math.floor(idx), beatType);
    idx += nextRR;
    beatCount++;
}

// Add baseline smoothing
let header = "Time,Lead I,Lead II,Lead III\n";
let csvData = header;

for(let i=0; i<totalSamples; i++) {
    // Add realistic high freq noise
    let noise = (Math.random() - 0.5) * 0.05;
    let l2 = samples[i] + noise + (Math.sin(i * 0.008) * 0.1); 
    // Synthesize other leads mathematically
    let l1 = l2 * 0.6 + noise;
    let l3 = l2 - l1;
    
    csvData += `${(i/sampleRate).toFixed(3)},${l1.toFixed(4)},${l2.toFixed(4)},${l3.toFixed(4)}\n`;
}

try {
    fs.writeFileSync(outPath, csvData);
    console.log("Successfully wrote clinical test file to Desktop.");
} catch(e) {
    console.error(e);
}
