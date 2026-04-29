package com.triecg.holter.ecgservice.processing;

import com.triecg.holter.ecgservice.dto.ArrhythmiaEvent;
import java.util.ArrayList;
import java.util.List;

/**
 * Advanced Arrhythmia Detection Engine.
 * 
 * Detects:
 * - PACs and PVCs (individual beat classification)
 * - Atrial / Ventricular Bigeminy (1:1), Trigeminy (2:1), Quadrigeminy (3:1)
 * - SVE Runs / VT (>= 3 consecutive premature beats)
 * - Atrial Fibrillation (AFib)
 * - Bradycardia / Tachycardia / 1st Degree AV Block
 * 
 * Also provides rhythm classification and generates precise ArrhythmiaEvents for the UI to highlight.
 */
public class ArrhythmiaDetector {

    private final List<Double> rrIntervalsMs;
    private final double meanHeartRate;
    private final double avgQrsDurationMs;
    private final double prIntervalMs;
    private final double sampleRate;
    private final double[] rawSignal;
    private final List<Integer> qrsPeakIndices;

    // Detection results
    private boolean afibDetected = false;
    private boolean vtDetected = false;
    private boolean svtDetected = false;
    private boolean bradycardiaDetected = false;
    private boolean tachycardiaDetected = false;
    private boolean firstDegreeAvBlock = false;
    private boolean secondDegreeAvBlock = false;
    private boolean thirdDegreeAvBlock = false;
    private boolean wpwSyndromeDetected = false;
    private boolean pausesDetected = false;
    private boolean ventricularFibrillationDetected = false;

    private String rhythmClassification = "Normal Sinus Rhythm";
    private List<String> alerts = new ArrayList<>();
    private List<ArrhythmiaEvent> events = new ArrayList<>();
    private int pvcCount = 0;
    private int pacCount = 0;
    private int artifactCount = 0;

    // Beat classification enum
    private enum BeatType { NORMAL, PAC, PVC, ARTIFACT, UNKNOWN }

    public ArrhythmiaDetector(List<Double> rrIntervalsMs, double meanHeartRate,
                               double avgQrsDurationMs, double prIntervalMs,
                               double sampleRate, double[] rawSignal,
                               List<Integer> qrsPeakIndices) {
        this.rrIntervalsMs = rrIntervalsMs;
        this.meanHeartRate = meanHeartRate;
        this.avgQrsDurationMs = avgQrsDurationMs;
        this.prIntervalMs = prIntervalMs;
        this.sampleRate = sampleRate;
        this.rawSignal = rawSignal;
        this.qrsPeakIndices = qrsPeakIndices;
    }

    public void analyze() {
        detectBradycardia();
        detectTachycardia();
        detectAdvancedAvBlocks();
        detectAtrialFibrillation();
        detectPauses();
        detectWPW();
        detectVfAndVs();
        
        // Advanced Beat-by-Beat Analysis for PAC/PVC and Patterns
        analyzeComplexEvents();

        classifyRhythm();
    }

    private void analyzeComplexEvents() {
        if (qrsPeakIndices.size() < 4) return;

        BeatType[] beatTypes = new BeatType[qrsPeakIndices.size()];
        double[] individualQrsDurations = new double[qrsPeakIndices.size()];
        
        // Calculate moving average RR
        double[] smoothRR = new double[qrsPeakIndices.size()];
        for (int i = 1; i < qrsPeakIndices.size(); i++) {
            double currentRR = (qrsPeakIndices.get(i) - qrsPeakIndices.get(i-1)) * (1000.0 / sampleRate);
            double sum = 0;
            int count = 0;
            for(int j = Math.max(1, i-5); j < i; j++) {
                sum += (qrsPeakIndices.get(j) - qrsPeakIndices.get(j-1)) * (1000.0 / sampleRate);
                count++;
            }
            double avgRR = (count > 0) ? sum / count : currentRR;
            smoothRR[i] = avgRR;
            
            // Estimate QRS width for this individual beat
            individualQrsDurations[i] = estimateIndividualQrsDuration(qrsPeakIndices.get(i));

            // Classify Beat
            // ARTIFACT DETECTION: If RR is physiologically impossible (< 200ms), bucket as Artifact
            if (currentRR < 200.0) {
                beatTypes[i] = BeatType.ARTIFACT;
                artifactCount++;
            } else if (currentRR < 0.85 * avgRR) {
                if (individualQrsDurations[i] >= 120.0) {
                    beatTypes[i] = BeatType.PVC;
                    pvcCount++;
                } else {
                    beatTypes[i] = BeatType.PAC;
                    pacCount++;
                }
            } else {
                beatTypes[i] = BeatType.NORMAL;
            }
        }
        
        // First beat is usually UNKNOWN or NORMAL
        beatTypes[0] = BeatType.NORMAL;

        // Detect Patterns
        detectVentricularPatterns(beatTypes);
        detectAtrialPatterns(beatTypes);
    }

    private double estimateIndividualQrsDuration(int qrsIdx) {
        int searchWindow = (int)(0.080 * sampleRate); // 80ms each side
        if (qrsIdx - searchWindow < 0 || qrsIdx + searchWindow >= rawSignal.length) return 100.0;
        
        double peakAmp = Math.abs(rawSignal[qrsIdx]);
        double threshold = peakAmp * 0.15; 
        
        int onset = qrsIdx;
        for (int j = qrsIdx - 1; j >= qrsIdx - searchWindow; j--) {
            if (Math.abs(rawSignal[j]) < threshold) { onset = j; break; }
        }
        int offset = qrsIdx;
        for (int j = qrsIdx + 1; j <= qrsIdx + searchWindow; j++) {
            if (Math.abs(rawSignal[j]) < threshold) { offset = j; break; }
        }
        return (offset - onset) * (1000.0 / sampleRate);
    }

    private void detectVentricularPatterns(BeatType[] types) {
        // Run logic (>= 3 PVCs)
        int consecutivePVCs = 0;
        int runStartIdx = -1;
        
        for (int i = 1; i < types.length; i++) {
            if (types[i] == BeatType.PVC) {
                if (consecutivePVCs == 0) runStartIdx = i;
                consecutivePVCs++;
            } else {
                if (consecutivePVCs >= 3) {
                    vtDetected = true;
                    double startMs = qrsPeakIndices.get(runStartIdx) * (1000.0 / sampleRate);
                    double endMs = qrsPeakIndices.get(i-1) * (1000.0 / sampleRate);
                    events.add(new ArrhythmiaEvent("Ventricular Tachycardia (Run)", startMs, endMs, consecutivePVCs + " consecutive PVCs"));
                    alerts.add("🚨 VENTRICULAR TACHYCARDIA (Run): " + consecutivePVCs + " consecutive PVCs");
                }
                consecutivePVCs = 0;
            }
        }
        if (consecutivePVCs >= 3) {
            vtDetected = true;
            double startMs = qrsPeakIndices.get(runStartIdx) * (1000.0 / sampleRate);
            double endMs = qrsPeakIndices.get(types.length-1) * (1000.0 / sampleRate);
            events.add(new ArrhythmiaEvent("Ventricular Tachycardia (Run)", startMs, endMs, consecutivePVCs + " consecutive PVCs"));
            alerts.add("🚨 VENTRICULAR TACHYCARDIA (Run): " + consecutivePVCs + " consecutive PVCs");
        }

        // Pattern logic: N-V Bigeminy, N-N-V Trigeminy, N-N-N-V Quadrigeminy
        checkPattern(types, BeatType.PVC, 1, "Ventricular Bigeminy");
        checkPattern(types, BeatType.PVC, 2, "Ventricular Trigeminy");
        checkPattern(types, BeatType.PVC, 3, "Ventricular Quadrigeminy");
    }

    private void detectAtrialPatterns(BeatType[] types) {
        // Run logic (>= 3 PACs = SVE Run)
        int consecutivePACs = 0;
        int runStartIdx = -1;
        
        for (int i = 1; i < types.length; i++) {
            if (types[i] == BeatType.PAC) {
                if (consecutivePACs == 0) runStartIdx = i;
                consecutivePACs++;
            } else {
                if (consecutivePACs >= 3) {
                    svtDetected = true;
                    double startMs = qrsPeakIndices.get(runStartIdx) * (1000.0 / sampleRate);
                    double endMs = qrsPeakIndices.get(i-1) * (1000.0 / sampleRate);
                    events.add(new ArrhythmiaEvent("SVE Run", startMs, endMs, consecutivePACs + " consecutive PACs"));
                    alerts.add("🚨 SVE RUN DETECTED: " + consecutivePACs + " consecutive PACs");
                }
                consecutivePACs = 0;
            }
        }
        if (consecutivePACs >= 3) {
            svtDetected = true;
            double startMs = qrsPeakIndices.get(runStartIdx) * (1000.0 / sampleRate);
            double endMs = qrsPeakIndices.get(types.length-1) * (1000.0 / sampleRate);
            events.add(new ArrhythmiaEvent("SVE Run", startMs, endMs, consecutivePACs + " consecutive PACs"));
            alerts.add("🚨 SVE RUN DETECTED: " + consecutivePACs + " consecutive PACs");
        }

        // Pattern logic: N-P Bigeminy, N-N-P Trigeminy, N-N-N-P Quadrigeminy
        checkPattern(types, BeatType.PAC, 1, "Atrial Bigeminy");
        checkPattern(types, BeatType.PAC, 2, "Atrial Trigeminy");
        checkPattern(types, BeatType.PAC, 3, "Atrial Quadrigeminy");
    }

    private void checkPattern(BeatType[] types, BeatType prematureType, int normalCount, String eventName) {
        int patternLength = normalCount + 1;
        int consecutivePatterns = 0;
        int patternStartIdx = -1;
        
        int i = 0;
        while (i <= types.length - patternLength) {
            boolean matches = true;
            for(int j=0; j<normalCount; j++) {
                if (types[i+j] != BeatType.NORMAL) matches = false;
            }
            if (types[i + normalCount] != prematureType) matches = false;
            
            if (matches) {
                if (consecutivePatterns == 0) patternStartIdx = i;
                consecutivePatterns++;
                i += patternLength; // Jump ahead to next cycle
            } else {
                if (consecutivePatterns >= 3) {
                    double startMs = qrsPeakIndices.get(patternStartIdx) * (1000.0 / sampleRate);
                    double endMs = qrsPeakIndices.get(i-1) * (1000.0 / sampleRate);
                    events.add(new ArrhythmiaEvent(eventName, startMs, endMs, consecutivePatterns + " consecutive cycles"));
                    alerts.add("⚠ " + eventName.toUpperCase() + ": " + consecutivePatterns + " cycles detected.");
                }
                consecutivePatterns = 0;
                i++;
            }
        }
        if (consecutivePatterns >= 3) {
            double startMs = qrsPeakIndices.get(patternStartIdx) * (1000.0 / sampleRate);
            double endMs = qrsPeakIndices.get(types.length-1) * (1000.0 / sampleRate);
            events.add(new ArrhythmiaEvent(eventName, startMs, endMs, consecutivePatterns + " consecutive cycles"));
            alerts.add("⚠ " + eventName.toUpperCase() + ": " + consecutivePatterns + " cycles detected.");
        }
    }

    private void detectBradycardia() {
        if (meanHeartRate > 0 && meanHeartRate < 60) {
            bradycardiaDetected = true;
            alerts.add("⚠ BRADYCARDIA DETECTED: Heart rate " + String.format("%.0f", meanHeartRate) + " bpm (< 60 bpm)");
            if (meanHeartRate < 40) {
                alerts.add("🚨 SEVERE BRADYCARDIA: Heart rate " + String.format("%.0f", meanHeartRate) + " bpm (< 40 bpm) — Immediate attention required");
            }
        }
    }

    private void detectTachycardia() {
        if (meanHeartRate > 100) {
            tachycardiaDetected = true;
            alerts.add("⚠ TACHYCARDIA DETECTED: Heart rate " + String.format("%.0f", meanHeartRate) + " bpm (> 100 bpm)");
        }
    }

    private void detectAdvancedAvBlocks() {
        if (prIntervalMs > 200.0) {
            firstDegreeAvBlock = true;
            alerts.add("🚨 PR INTERVAL PROLONGED: " + String.format("%.1f", prIntervalMs) + " ms (> 200 ms) — 1st Degree AV Block suspected");
        }
        
        for (int i = 1; i < rrIntervalsMs.size(); i++) {
            double prev = rrIntervalsMs.get(i-1);
            double curr = rrIntervalsMs.get(i);
            if (curr > prev * 1.8 && curr < prev * 2.2) {
                secondDegreeAvBlock = true;
                alerts.add("🚨 2nd DEGREE AV BLOCK SUSPECTED: Sudden dropped beat detected");
                break;
            }
        }
        
        if (meanHeartRate < 45 && prIntervalMs > 300) {
            thirdDegreeAvBlock = true;
            alerts.add("🚨 3rd DEGREE COMPLETE HEART BLOCK SUSPECTED");
        }
    }

    private void detectPauses() {
        for (int i = 0; i < rrIntervalsMs.size(); i++) {
            if (rrIntervalsMs.get(i) >= 2000.0) {
                pausesDetected = true;
                alerts.add("🚨 SIGNIFICANT PAUSE DETECTED: > 2.0 seconds");
                if (i > 0 && i < qrsPeakIndices.size()) {
                    double startMs = qrsPeakIndices.get(i-1) * (1000.0 / sampleRate);
                    double endMs = qrsPeakIndices.get(i) * (1000.0 / sampleRate);
                    events.add(new ArrhythmiaEvent("Asystole / Pause", startMs, endMs, "No QRS for " + String.format("%.1f", rrIntervalsMs.get(i)/1000.0) + "s"));
                }
            }
        }
    }

    private void detectWPW() {
        if (prIntervalMs > 0 && prIntervalMs < 120.0 && avgQrsDurationMs > 100.0 && meanHeartRate > 60) {
            wpwSyndromeDetected = true;
            alerts.add("⚠ WPW PATTERN SUSPECTED: PR < 120ms and widened QRS");
        }
    }

    private void detectVfAndVs() {
        if (qrsPeakIndices.isEmpty() && rawSignal.length > sampleRate * 3) {
            alerts.add("🚨 VENTRICULAR STANDSTILL / ASYSTOLE: No QRS detected");
            rhythmClassification = "Ventricular Standstill";
            return;
        }
        
        if (meanHeartRate > 250 && rrIntervalsMs.size() > 5) {
            ventricularFibrillationDetected = true;
            alerts.add("🚨 VENTRICULAR FIBRILLATION SUSPECTED: Chaotic extremely rapid rate"); 
        }
    }

    private void detectAtrialFibrillation() {
        if (rrIntervalsMs.size() < 8) return;

        double mean = 0;
        for (double rr : rrIntervalsMs) mean += rr;
        mean /= rrIntervalsMs.size();

        double variance = 0;
        for (double rr : rrIntervalsMs) variance += (rr - mean) * (rr - mean);
        variance /= (rrIntervalsMs.size() - 1);
        double cv = Math.sqrt(variance) / mean;

        int nnDiff50 = 0;
        for (int i = 1; i < rrIntervalsMs.size(); i++) {
            if (Math.abs(rrIntervalsMs.get(i) - rrIntervalsMs.get(i - 1)) > 50) {
                nnDiff50++;
            }
        }
        double pnn50 = (double) nnDiff50 / (rrIntervalsMs.size() - 1);

        boolean rrIrregular = cv > 0.18; // Increased from 0.15 to reduce false positives
        boolean frequentRRChanges = pnn50 > 0.60; // Increased from 0.50

        if (rrIrregular && frequentRRChanges) {
            afibDetected = true;
            alerts.add("🚨 ATRIAL FIBRILLATION DETECTED (Intermittent):");
            alerts.add("   • RR Irregularity CV: " + String.format("%.3f", cv) + " (ABNORMAL > 0.15)");
        }
    }

    private void classifyRhythm() {
        if (ventricularFibrillationDetected) {
            rhythmClassification = "Ventricular Fibrillation";
        } else if (thirdDegreeAvBlock) {
            rhythmClassification = "3rd Degree AV Block";
        } else if (secondDegreeAvBlock) {
            rhythmClassification = "2nd Degree AV Block";
        } else if (qrsPeakIndices.isEmpty()) {
            rhythmClassification = "Ventricular Standstill";
        } else if (afibDetected) {
            rhythmClassification = "Atrial Fibrillation (Intermittent)";
        } else if (vtDetected) {
            rhythmClassification = "Ventricular Tachycardia";
        } else if (svtDetected) {
            rhythmClassification = "SVT / SVE Runs Detected";
        } else if (wpwSyndromeDetected) {
            rhythmClassification = "WPW Syndrome Pattern";
        } else if (bradycardiaDetected && firstDegreeAvBlock) {
            rhythmClassification = "Sinus Bradycardia with 1st Degree AV Block";
        } else if (bradycardiaDetected) {
            rhythmClassification = "Sinus Bradycardia";
        } else if (tachycardiaDetected) {
            rhythmClassification = "Sinus Tachycardia";
        } else if (firstDegreeAvBlock) {
            rhythmClassification = "Normal Sinus Rhythm with 1st Degree AV Block";
        } else {
            rhythmClassification = "Normal Sinus Rhythm";
        }

        if (meanHeartRate >= 40 && meanHeartRate <= 60 && prIntervalMs < 50 && avgQrsDurationMs < 120) {
            rhythmClassification = "Junctional Rhythm (Escape)";
        } else if (meanHeartRate > 0 && meanHeartRate < 40 && avgQrsDurationMs > 120 && prIntervalMs < 50) {
            rhythmClassification = "Idioventricular Rhythm (Escape)";
        }
    }

    public boolean isAfibDetected() { return afibDetected; }
    public boolean isVtDetected() { return vtDetected; }
    public boolean isSvtDetected() { return svtDetected; }
    public boolean isBradycardiaDetected() { return bradycardiaDetected; }
    public boolean isTachycardiaDetected() { return tachycardiaDetected; }
    public boolean isFirstDegreeAvBlock() { return firstDegreeAvBlock; }
    public boolean isSecondDegreeAvBlock() { return secondDegreeAvBlock; }
    public boolean isThirdDegreeAvBlock() { return thirdDegreeAvBlock; }
    public boolean isWpwSyndromeDetected() { return wpwSyndromeDetected; }
    public boolean isPausesDetected() { return pausesDetected; }
    public boolean isVentricularFibrillationDetected() { return ventricularFibrillationDetected; }
    public String getRhythmClassification() { return rhythmClassification; }
    public List<String> getAlerts() { return alerts; }
    public List<ArrhythmiaEvent> getEvents() { return events; }
    public int getPvcCount() { return pvcCount; }
    public int getPacCount() { return pacCount; }
    public int getArtifactCount() { return artifactCount; }
}
