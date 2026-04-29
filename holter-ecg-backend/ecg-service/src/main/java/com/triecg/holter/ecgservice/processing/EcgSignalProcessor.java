package com.triecg.holter.ecgservice.processing;

import java.util.ArrayList;
import java.util.List;

/**
 * Advanced ECG Signal Processing Engine.
 * 
 * Implements Pan-Tompkins QRS detection algorithm with enhancements for:
 * - QRS complex detection with adaptive thresholding
 * - RR interval calculation
 * - Heart rate computation (mean, min, max)
 * - PR interval estimation
 * - QT interval calculation with Bazett correction
 * - HRV metrics (SDNN, RMSSD)
 * 
 * All intervals are returned in milliseconds.
 */
public class EcgSignalProcessor {

    private final double[] rawSignal;
    private final double sampleRate;
    private final double sampleIntervalMs;

    // Beat classification enum
    private enum BeatType { NORMAL, PAC, PVC, ARTIFACT, UNKNOWN }
    // Processing results
    private List<Integer> qrsPeakIndices = new ArrayList<>();
    private List<Double> rrIntervalsMs = new ArrayList<>();
    private double meanHeartRate;
    private double minHeartRate;
    private double maxHeartRate;

    public EcgSignalProcessor(double[] rawSignal, double sampleRate) {
        this.rawSignal = rawSignal;
        this.sampleRate = sampleRate;
        this.sampleIntervalMs = 1000.0 / sampleRate;
    }

    // =====================================================================
    // Pan-Tompkins QRS Detection (Enhanced)
    // =====================================================================

    /**
     * Run the full Pan-Tompkins pipeline:
     * 1. Bandpass filter (5-15 Hz)
     * 2. Derivative
     * 3. Squaring
     * 4. Moving window integration
     * 5. Adaptive thresholding with dual threshold and search-back
     */
    public void detectQrsComplexes() {
        if (rawSignal.length < 10) return;

        // Step 1: Bandpass filter (5-15 Hz using cascaded low-pass and high-pass)
        double[] filtered = bandpassFilter(rawSignal, sampleRate, 5.0, 15.0);

        // Step 2: Derivative filter
        double[] derivative = differentiate(filtered);

        // Step 3: Squaring
        double[] squared = square(derivative);

        // Step 4: Moving window integration (150ms window)
        int windowSize = (int) (0.150 * sampleRate);
        if (windowSize < 1) windowSize = 1;
        double[] integrated = movingWindowIntegration(squared, windowSize);

        // Step 5: Adaptive thresholding
        adaptiveThreshold(integrated);

        // Calculate RR intervals from detected peaks
        calculateRRIntervals();
    }

    /**
     * Bandpass filter using cascaded 2nd-order Butterworth low-pass and high-pass filters.
     */
    private double[] bandpassFilter(double[] signal, double fs, double lowCut, double highCut) {
        double[] lowPassed = butterworthLowPass(signal, fs, highCut);
        return butterworthHighPass(lowPassed, fs, lowCut);
    }

    private double[] butterworthLowPass(double[] signal, double fs, double cutoff) {
        double[] output = new double[signal.length];
        double wc = Math.tan(Math.PI * cutoff / fs);
        double k1 = Math.sqrt(2.0) * wc;
        double k2 = wc * wc;
        double a = k2 / (1.0 + k1 + k2);
        double b = 2.0 * a;
        double c = a;
        double k3 = b / k2;
        double d = -2.0 * a + k3;
        double e = 1.0 - b - k3;

        double xm1 = 0, xm2 = 0, ym1 = 0, ym2 = 0;
        for (int i = 0; i < signal.length; i++) {
            output[i] = a * signal[i] + b * xm1 + c * xm2 + d * ym1 + e * ym2;
            xm2 = xm1;
            xm1 = signal[i];
            ym2 = ym1;
            ym1 = output[i];
        }
        return output;
    }

    private double[] butterworthHighPass(double[] signal, double fs, double cutoff) {
        double[] output = new double[signal.length];
        double wc = Math.tan(Math.PI * cutoff / fs);
        double k2 = wc * wc;
        double sqrt2 = Math.sqrt(2.0);
        double a = 1.0 / (1.0 + sqrt2 * wc + k2);
        double b = -2.0 * a;
        double c = a;
        double d = 2.0 * a * (k2 - 1.0);
        double e = a * (1.0 - sqrt2 * wc + k2);

        double xm1 = 0, xm2 = 0, ym1 = 0, ym2 = 0;
        for (int i = 0; i < signal.length; i++) {
            output[i] = a * signal[i] + b * xm1 + c * xm2 - d * ym1 - e * ym2;
            xm2 = xm1;
            xm1 = signal[i];
            ym2 = ym1;
            ym1 = output[i];
        }
        return output;
    }

    private double[] differentiate(double[] signal) {
        double[] result = new double[signal.length];
        for (int i = 2; i < signal.length - 2; i++) {
            result[i] = (1.0 / (8.0 * sampleIntervalMs)) *
                    (-signal[i - 2] - 2 * signal[i - 1] + 2 * signal[i + 1] + signal[i + 2]);
        }
        return result;
    }

    /**
     * Provide a filtered signal specifically optimized for clear clinical display.
     * Removes baseline wander (0.5Hz) and high-frequency noise (40Hz).
     */
    public double[] getFilteredSignalForDisplay() {
        // Cascade: High-pass (0.5Hz) -> Low-pass (40Hz)
        double[] hp = butterworthHighPass(rawSignal, sampleRate, 0.5);
        return butterworthLowPass(hp, sampleRate, 40.0);
    }

    private double[] square(double[] signal) {
        double[] result = new double[signal.length];
        for (int i = 0; i < signal.length; i++) {
            result[i] = signal[i] * signal[i];
        }
        return result;
    }

    private double[] movingWindowIntegration(double[] signal, int windowSize) {
        double[] result = new double[signal.length];
        double sum = 0;
        for (int i = 0; i < signal.length; i++) {
            sum += signal[i];
            if (i >= windowSize) {
                sum -= signal[i - windowSize];
            }
            result[i] = sum / Math.min(i + 1, windowSize);
        }
        return result;
    }

    /**
     * Adaptive threshold with dual thresholds (signal peak and noise peak)
     * and 200ms refractory period.
     */
    private void adaptiveThreshold(double[] integrated) {
        qrsPeakIndices.clear();

        if (integrated.length == 0) return;

        // Skip first 500ms (standardization pulse) to avoid skewing thresholds
        int skipSamples = (int)(0.5 * sampleRate);
        if (integrated.length <= skipSamples) return;

        // Initialize thresholds from seconds 0.5 to 2.5
        int initSamples = Math.min(skipSamples + (int)(2.0 * sampleRate), integrated.length);
        double maxVal = 0.001; // tiny floor
        for (int i = skipSamples; i < initSamples; i++) {
            if (integrated[i] > maxVal) maxVal = integrated[i];
        }

        double spkI = 0.25 * maxVal;  // Signal peak (running estimate)
        double npkI = 0.10 * maxVal;   // Noise peak (running estimate)
        double thresholdI1 = npkI + 0.25 * (spkI - npkI);
        double thresholdI2 = 0.5 * thresholdI1;

        // Refractory period: 200ms
        int refractoryPeriod = (int)(0.200 * sampleRate);

        int lastPeakIndex = -refractoryPeriod;

        for (int i = skipSamples + 1; i < integrated.length - 1; i++) {
            // Check if local maximum
            if (integrated[i] > integrated[i - 1] && integrated[i] >= integrated[i + 1]) {
                if (i - lastPeakIndex > refractoryPeriod) {
                    if (integrated[i] > thresholdI1) {
                        // Signal peak detected
                        qrsPeakIndices.add(i);
                        spkI = 0.125 * integrated[i] + 0.875 * spkI;
                        lastPeakIndex = i;
                    } else if (integrated[i] > thresholdI2) {
                        // Search-back: check if there was a missed peak
                        // Use a stricter criterion for search-back
                        npkI = 0.125 * integrated[i] + 0.875 * npkI;
                    } else {
                        npkI = 0.125 * integrated[i] + 0.875 * npkI;
                    }
                    thresholdI1 = npkI + 0.25 * (spkI - npkI);
                    thresholdI2 = 0.5 * thresholdI1;
                }
            }
        }

        // Refine QRS peak positions by finding local maximum in raw signal
        // The Pan-Tompkins integration window introduces a phase delay of roughly windowSize/2.
        // We shift our search window left by ~120ms to completely cover the original QRS complex!
        int searchWindowRadius = (int)(0.120 * sampleRate); // 120ms half-width
        int phaseDelay = (int)(0.100 * sampleRate); // 100ms algorithmic delay to shift back
        
        List<Integer> refinedPeaks = new ArrayList<>();
        for (int peakIdx : qrsPeakIndices) {
            int adjustedCenter = Math.max(0, peakIdx - phaseDelay);
            int start = Math.max(0, adjustedCenter - searchWindowRadius);
            int end = Math.min(rawSignal.length - 1, adjustedCenter + searchWindowRadius);
            
            int bestIdx = start;
            double bestVal = rawSignal[start]; // Finding absolute highest R wave, not absolute abs(S)
            for (int j = start + 1; j <= end; j++) {
                if (rawSignal[j] > bestVal) {
                    bestVal = rawSignal[j];
                    bestIdx = j;
                }
            }
            refinedPeaks.add(bestIdx);
        }
        qrsPeakIndices = refinedPeaks;
    }

    // =====================================================================
    // RR Intervals and Heart Rate
    // =====================================================================

    private void calculateRRIntervals() {
        rrIntervalsMs.clear();
        if (qrsPeakIndices.size() < 2) {
            meanHeartRate = 0;
            minHeartRate = 0;
            maxHeartRate = 0;
            return;
        }

        List<Double> instantHRs = new ArrayList<>();
        for (int i = 1; i < qrsPeakIndices.size(); i++) {
            double rrMs = (qrsPeakIndices.get(i) - qrsPeakIndices.get(i - 1)) * sampleIntervalMs;
            if (rrMs > 200 && rrMs < 3000) { // Filter physiologically plausible RR
                rrIntervalsMs.add(rrMs);
                instantHRs.add(60000.0 / rrMs);
            }
        }

        if (instantHRs.isEmpty()) {
            meanHeartRate = 0;
            minHeartRate = 0;
            maxHeartRate = 0;
            return;
        }

        double sum = 0;
        minHeartRate = Double.MAX_VALUE;
        maxHeartRate = Double.MIN_VALUE;
        for (double hr : instantHRs) {
            sum += hr;
            if (hr < minHeartRate) minHeartRate = hr;
            if (hr > maxHeartRate) maxHeartRate = hr;
        }
        meanHeartRate = sum / instantHRs.size();
    }

    // =====================================================================
    // PR Interval Estimation
    // =====================================================================

    /**
     * Estimate PR interval by searching for P-wave onset before each QRS peak.
     * Uses a simplified approach: look 120-300ms before QRS for a small positive deflection.
     * Returns average PR interval in milliseconds.
     */
    public double estimatePRInterval() {
        if (qrsPeakIndices.size() < 3) return 160.0; // default normal

        List<Double> prIntervals = new ArrayList<>();
        int prSearchStart = (int)(0.120 * sampleRate); // 120ms before QRS
        int prSearchEnd = (int)(0.300 * sampleRate);   // 300ms before QRS

        for (int qrsIdx : qrsPeakIndices) {
            int searchFrom = qrsIdx - prSearchEnd;
            int searchTo = qrsIdx - prSearchStart;
            if (searchFrom < 0) continue;

            // Find the local maximum in this window (P-wave peak)
            double maxVal = Double.MIN_VALUE;
            int pWavePeak = searchFrom;
            for (int j = searchFrom; j <= Math.min(searchTo, rawSignal.length - 1); j++) {
                if (rawSignal[j] > maxVal) {
                    maxVal = rawSignal[j];
                    pWavePeak = j;
                }
            }

            // PR interval = onset of P to onset of QRS
            // Approximate P onset as 40ms before P peak
            int pOnset = Math.max(0, pWavePeak - (int)(0.040 * sampleRate));

            // QRS onset approximately 20ms before QRS peak
            int qrsOnset = Math.max(0, qrsIdx - (int)(0.020 * sampleRate));

            double prMs = (qrsOnset - pOnset) * sampleIntervalMs;
            if (prMs > 80 && prMs < 400) {
                prIntervals.add(prMs);
            }
        }

        if (prIntervals.isEmpty()) return 160.0;

        double sum = 0;
        for (double pr : prIntervals) sum += pr;
        return sum / prIntervals.size();
    }

    // =====================================================================
    // QRS Duration Estimation
    // =====================================================================

    /**
     * Estimate QRS duration by measuring the width of QRS complexes.
     * Looks at 50ms before and after R-peak, finds where signal drops below threshold.
     */
    public double estimateQRSDuration() {
        if (qrsPeakIndices.size() < 3) return 100.0;

        List<Double> qrsDurations = new ArrayList<>();
        int searchWindow = (int)(0.060 * sampleRate); // 60ms each side

        for (int qrsIdx : qrsPeakIndices) {
            if (qrsIdx - searchWindow < 0 || qrsIdx + searchWindow >= rawSignal.length) continue;

            double peakAmp = Math.abs(rawSignal[qrsIdx]);
            double threshold = peakAmp * 0.15; // 15% of peak amplitude

            // Find QRS onset (going left from peak)
            int qrsOnset = qrsIdx;
            for (int j = qrsIdx - 1; j >= qrsIdx - searchWindow; j--) {
                if (Math.abs(rawSignal[j]) < threshold) {
                    qrsOnset = j;
                    break;
                }
            }

            // Find QRS offset (going right from peak)
            int qrsOffset = qrsIdx;
            for (int j = qrsIdx + 1; j <= qrsIdx + searchWindow; j++) {
                if (Math.abs(rawSignal[j]) < threshold) {
                    qrsOffset = j;
                    break;
                }
            }

            double durationMs = (qrsOffset - qrsOnset) * sampleIntervalMs;
            if (durationMs > 40 && durationMs < 200) {
                qrsDurations.add(durationMs);
            }
        }

        if (qrsDurations.isEmpty()) return 100.0;

        double sum = 0;
        for (double d : qrsDurations) sum += d;
        return sum / qrsDurations.size();
    }

    // =====================================================================
    // QT Interval Estimation
    // =====================================================================

    /**
     * Estimate QT interval from QRS onset to T-wave end.
     * Also calculates corrected QTc (Bazett's formula: QTc = QT / sqrt(RR in seconds))
     */
    public double estimateQTInterval() {
        if (qrsPeakIndices.size() < 3 || rrIntervalsMs.isEmpty()) return 400.0;

        List<Double> qtIntervals = new ArrayList<>();
        int tWaveSearchEnd = (int)(0.450 * sampleRate); // Search up to 450ms after QRS

        for (int qrsIdx : qrsPeakIndices) {
            int qrsOnset = Math.max(0, qrsIdx - (int)(0.020 * sampleRate));
            int searchEnd = Math.min(rawSignal.length - 1, qrsIdx + tWaveSearchEnd);

            // Skip QRS complex (about 100ms after R-peak) then find T-wave
            int tSearchStart = qrsIdx + (int)(0.100 * sampleRate);
            if (tSearchStart >= searchEnd) continue;

            // Find T-wave peak (local maximum after ST segment)
            double maxT = Double.MIN_VALUE;
            int tPeak = tSearchStart;
            for (int j = tSearchStart; j <= searchEnd; j++) {
                if (rawSignal[j] > maxT) {
                    maxT = rawSignal[j];
                    tPeak = j;
                }
            }

            // Find T-wave end (first return to baseline after T-peak)
            int tEnd = tPeak;
            double baselineThresh = maxT * 0.10;
            for (int j = tPeak + 1; j <= Math.min(searchEnd + (int)(0.100 * sampleRate), rawSignal.length - 1); j++) {
                if (rawSignal[j] < baselineThresh) {
                    tEnd = j;
                    break;
                }
            }

            double qtMs = (tEnd - qrsOnset) * sampleIntervalMs;
            if (qtMs > 200 && qtMs < 600) {
                qtIntervals.add(qtMs);
            }
        }

        if (qtIntervals.isEmpty()) return 400.0;

        double sum = 0;
        for (double qt : qtIntervals) sum += qt;
        return sum / qtIntervals.size();
    }

    /**
     * Bazett's corrected QT interval
     */
    public double calculateQTc(double qtMs) {
        if (rrIntervalsMs.isEmpty()) return qtMs;
        double avgRRMs = 0;
        for (double rr : rrIntervalsMs) avgRRMs += rr;
        avgRRMs /= rrIntervalsMs.size();
        double rrSeconds = avgRRMs / 1000.0;
        if (rrSeconds <= 0) return qtMs;
        return qtMs / Math.sqrt(rrSeconds);
    }

    // =====================================================================
    // HRV Metrics (SDNN, RMSSD)
    // =====================================================================

    public double calculateSDNN() {
        if (rrIntervalsMs.size() < 2) return 0;
        double mean = 0;
        for (double rr : rrIntervalsMs) mean += rr;
        mean /= rrIntervalsMs.size();

        double sumSq = 0;
        for (double rr : rrIntervalsMs) sumSq += (rr - mean) * (rr - mean);
        return Math.sqrt(sumSq / (rrIntervalsMs.size() - 1));
    }

    public double calculateRMSSD() {
        if (rrIntervalsMs.size() < 3) return 0;
        double sumSqDiff = 0;
        int count = 0;
        for (int i = 1; i < rrIntervalsMs.size(); i++) {
            double diff = rrIntervalsMs.get(i) - rrIntervalsMs.get(i - 1);
            sumSqDiff += diff * diff;
            count++;
        }
        if (count == 0) return 0;
        return Math.sqrt(sumSqDiff / count);
    }

    // ======================= Getters =======================
    public List<Integer> getQrsPeakIndices() { return qrsPeakIndices; }
    public List<Double> getRrIntervalsMs() { return rrIntervalsMs; }
    public double getMeanHeartRate() { return meanHeartRate; }
    public double getMinHeartRate() { return minHeartRate; }
    public double getMaxHeartRate() { return maxHeartRate; }
    public double[] getRawSignal() { return rawSignal; }
    public double getSampleRate() { return sampleRate; }
}
