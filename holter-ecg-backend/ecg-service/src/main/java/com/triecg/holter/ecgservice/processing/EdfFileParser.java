package com.triecg.holter.ecgservice.processing;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/**
 * Parser for EDF (European Data Format) and EDF+ files.
 * 
 * EDF is a standard file format for medical time-series data.
 * It consists of:
 * - A fixed-length header (256 bytes)
 * - Variable-length signal headers (numSignals * 256 bytes)
 * - Data records containing interleaved samples
 */
public class EdfFileParser {

    private double sampleRate = 0;
    private int numSignals = 0;
    private long numDataRecords = 0;
    private double recordDuration = 0;

    public double[] parse(Path filePath) throws IOException {
        byte[] fileBytes = Files.readAllBytes(filePath);
        if (fileBytes.length < 512) {
            throw new IOException("File too small to be a valid EDF file");
        }

        ByteBuffer buffer = ByteBuffer.wrap(fileBytes).order(ByteOrder.LITTLE_ENDIAN);

        // --- 1. Main Header (First 256 bytes) ---
        String version = readString(buffer, 8);
        String patientInfo = readString(buffer, 80);
        String recordInfo = readString(buffer, 80);
        String startDate = readString(buffer, 8);
        String startTime = readString(buffer, 8);
        int headerBytes = Integer.parseInt(readString(buffer, 8).trim());
        buffer.position(buffer.position() + 44); // Skip reserved
        numDataRecords = Long.parseLong(readString(buffer, 8).trim());
        recordDuration = Double.parseDouble(readString(buffer, 8).trim());
        numSignals = Integer.parseInt(readString(buffer, 4).trim());

        // --- 2. Signal Headers (numSignals * 256 bytes) ---
        String[] labels = readStringArray(buffer, numSignals, 16);
        readStringArray(buffer, numSignals, 80); // Transducer
        String[] physicalDims = readStringArray(buffer, numSignals, 8);
        double[] physMin = readDoubleArray(buffer, numSignals, 8);
        double[] physMax = readDoubleArray(buffer, numSignals, 8);
        double[] digMin = readDoubleArray(buffer, numSignals, 8);
        double[] digMax = readDoubleArray(buffer, numSignals, 8);
        readStringArray(buffer, numSignals, 80); // Prefiltering
        int[] samplesPerRecord = readIntArray(buffer, numSignals, 8);
        readStringArray(buffer, numSignals, 32); // Reserved

        // Find the ECG signal (usually labeled "ECG", "Lead I", etc.)
        int ecgSignalIndex = -1;
        for (int i = 0; i < numSignals; i++) {
            String label = labels[i].toUpperCase();
            if (label.contains("ECG") || label.contains("LEAD") || label.contains("EKG")) {
                ecgSignalIndex = i;
                break;
            }
        }
        // Fallback to first signal if nothing labeled ECG
        if (ecgSignalIndex == -1) ecgSignalIndex = 0;

        // Calculate sample rate for selected signal
        this.sampleRate = samplesPerRecord[ecgSignalIndex] / recordDuration;

        // --- 3. Parse Data Records ---
        int totalSamples = (int) (numDataRecords * samplesPerRecord[ecgSignalIndex]);
        double[] resultSamples = new double[totalSamples];

        // Sensitivity = (PhysMax - PhysMin) / (DigMax - DigMin)
        double sensitivity = (physMax[ecgSignalIndex] - physMin[ecgSignalIndex]) / (digMax[ecgSignalIndex] - digMin[ecgSignalIndex]);
        double offset = physMin[ecgSignalIndex] - sensitivity * digMin[ecgSignalIndex];

        // Move buffer to start of data
        buffer.position(headerBytes);

        int sampleIdx = 0;
        for (int r = 0; r < numDataRecords; r++) {
            // For each record, data for all signals are present sequentially
            for (int s = 0; s < numSignals; s++) {
                int samplesInThisRecord = samplesPerRecord[s];
                if (s == ecgSignalIndex) {
                    for (int i = 0; i < samplesInThisRecord; i++) {
                        if (buffer.remaining() < 2) break;
                        short rawValue = buffer.getShort();
                        if (sampleIdx < totalSamples) {
                            resultSamples[sampleIdx++] = rawValue * sensitivity + offset;
                        }
                    }
                } else {
                    // Skip data for other signals
                    int bytesToSkip = samplesInThisRecord * 2;
                    buffer.position(Math.min(buffer.limit(), buffer.position() + bytesToSkip));
                }
            }
        }

        autoNormalize(resultSamples);
        return resultSamples;
    }

    private void autoNormalize(double[] samples) {
        if (samples.length == 0) return;
        double sum = 0;
        for (double v : samples) sum += v;
        double mean = sum / samples.length;
        
        double max = -Double.MAX_VALUE;
        double min = Double.MAX_VALUE;
        for (int i = 0; i < samples.length; i++) {
            samples[i] -= mean; // Clean baseline offset
            if (samples[i] > max) max = samples[i];
            if (samples[i] < min) min = samples[i];
        }
        
        double peakToPeak = max - min;
        // If wildly out of range (e.g. raw ADC instead of uV), scale it properly
        if (peakToPeak > 20.0 || (peakToPeak < 0.2 && peakToPeak > 0)) {
            double scale = 3.0 / peakToPeak;
            for (int i = 0; i < samples.length; i++) {
                samples[i] *= scale;
            }
        }
    }

    private String readString(ByteBuffer buffer, int len) {
        byte[] bytes = new byte[len];
        buffer.get(bytes);
        return new String(bytes, StandardCharsets.US_ASCII).trim();
    }

    private String[] readStringArray(ByteBuffer buffer, int ns, int len) {
        String[] arr = new String[ns];
        for (int i = 0; i < ns; i++) arr[i] = readString(buffer, len);
        return arr;
    }

    private double[] readDoubleArray(ByteBuffer buffer, int ns, int len) {
        double[] arr = new double[ns];
        for (int i = 0; i < ns; i++) {
            String s = readString(buffer, len);
            try {
                arr[i] = Double.parseDouble(s);
            } catch (NumberFormatException e) {
                arr[i] = 0.0;
            }
        }
        return arr;
    }

    private int[] readIntArray(ByteBuffer buffer, int ns, int len) {
        int[] arr = new int[ns];
        for (int i = 0; i < ns; i++) {
            String s = readString(buffer, len);
            try {
                arr[i] = Integer.parseInt(s);
            } catch (NumberFormatException e) {
                arr[i] = 0;
            }
        }
        return arr;
    }

    public double getSampleRate() { return sampleRate; }
}
