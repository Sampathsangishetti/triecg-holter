package com.triecg.holter.ecgservice.processing;

import java.io.*;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/**
 * Parser for SCP-ECG (Standard Communication Protocol for ECG) files.
 * 
 * SCP-ECG is defined by ISO/EN 11073-91064 and consists of sections:
 * Section 0: Pointer section
 * Section 1: Header information
 * Section 2: Huffman tables
 * Section 3: Lead definition
 * Section 5/6: Reference beat and rhythm data
 * 
 * This implementation handles the binary format and extracts
 * ECG waveform data from sections 5 and 6.
 */
public class ScpFileParser {

    private double sampleRate = 500.0;
    private int numberOfLeads = 1;
    private List<double[]> leadData = new ArrayList<>();
    private String patientName = "";
    private String recordingDate = "";

    /**
     * Parse an SCP-ECG file and extract waveform data, de-interleaving 3 leads.
     * 
     * @param filePath path to the .scp file
     * @return map of Leads
     */
    public java.util.Map<String, double[]> parse(Path filePath) throws IOException {
        byte[] fileBytes = Files.readAllBytes(filePath);

        if (fileBytes.length < 6) {
            throw new IOException("File too small to be a valid SCP-ECG file");
        }

        // Check for SCP-ECG magic bytes or just try to parse
        ByteBuffer buffer = ByteBuffer.wrap(fileBytes).order(ByteOrder.LITTLE_ENDIAN);

        try {
            // Try SCP-ECG standard format
            return deinterleave(parseSCPFormat(buffer, fileBytes));
        } catch (Exception e) {
            // Fallback: try to parse as raw binary 16-bit samples
            return deinterleave(parseRawBinary(fileBytes));
        }
    }

    private java.util.Map<String, double[]> deinterleave(double[] rawInterleaved) {
        // AI Signal Heuristics: determine if it's 1, 2, 3, or 4-lead interleaved.
        // TZ Medical Trident often uses 2-channel or 3-channel uncompressed 16-bit structures!
        int bestChannels = 1;
        double bestSmoothness = Double.MAX_VALUE;
        
        for (int c = 1; c <= 4; c++) {
            double smoothness = 0;
            int testFrames = Math.min(rawInterleaved.length / c, 1000); // Test first segment
            if (testFrames < 10) continue;
            for (int ch = 0; ch < c; ch++) {
                double diffSum = 0;
                for (int i = 1; i < testFrames; i++) {
                    diffSum += Math.abs(rawInterleaved[i * c + ch] - rawInterleaved[(i - 1) * c + ch]);
                }
                smoothness += diffSum;
            }
            smoothness /= c; // Average noise per channel
            
            if (smoothness < bestSmoothness) {
                bestSmoothness = smoothness;
                bestChannels = c;
            }
        }
        
        int numLeads = bestChannels;
        int frames = rawInterleaved.length / numLeads;
        
        double[][] extracted = new double[numLeads][frames];
        for (int i = 0; i < frames; i++) {
            for (int ch = 0; ch < numLeads; ch++) {
                extracted[ch][i] = rawInterleaved[i * numLeads + ch];
            }
        }
        
        java.util.Map<String, double[]> map = new java.util.LinkedHashMap<>();
        for (int ch = 0; ch < numLeads; ch++) {
            autoNormalize(extracted[ch]);
            String name = (ch == 0) ? "Lead I" : (ch == 1) ? "Lead II" : (ch == 2) ? "Lead III" : ("V" + ch);
            map.put(name, extracted[ch]);
        }
        
        // TZ Medical Trident Pro (2 channel mode): synthesize Lead III if missing
        if (numLeads == 2) {
            double[] lead3 = new double[frames];
            for (int i = 0; i < frames; i++) {
                lead3[i] = extracted[1][i] - extracted[0][i]; // LIII = LII - LI
            }
            autoNormalize(lead3);
            map.put("Lead III", lead3);
        } else if (numLeads == 1) {
            map.put("Lead II", extracted[0]);
            map.put("Lead III", extracted[0]);
        }

        return map;
    }

    private double[] parseSCPFormat(ByteBuffer buffer, byte[] fileBytes) throws IOException {
        // SCP-ECG Header: CRC (2 bytes) + Record Length (4 bytes)
        int crc = buffer.getShort() & 0xFFFF;
        long recordLength = buffer.getInt() & 0xFFFFFFFFL;

        // Section 0: Pointer section - tells us where each section starts
        // Section ID (2) + Section Length (4) + Section Version (1) + Protocol Version (1) + Reserved (6)
        int section0Id = buffer.getShort() & 0xFFFF;
        long section0Length = buffer.getInt() & 0xFFFFFFFFL;
        buffer.position(buffer.position() + 8); // skip version + reserved

        // Read section pointers
        int numPointers = (int)((section0Length - 16) / 10);
        int[] sectionIds = new int[numPointers];
        long[] sectionOffsets = new long[numPointers];
        long[] sectionLengths = new long[numPointers];

        for (int i = 0; i < numPointers && buffer.remaining() >= 10; i++) {
            sectionIds[i] = buffer.getShort() & 0xFFFF;
            sectionLengths[i] = buffer.getInt() & 0xFFFFFFFFL;
            sectionOffsets[i] = buffer.getInt() & 0xFFFFFFFFL;
        }

        // Find section 6 (rhythm data) or section 5 (reference beat)
        long dataOffset = -1;
        long dataLength = 0;

        for (int i = 0; i < numPointers; i++) {
            if (sectionIds[i] == 6 && sectionOffsets[i] > 0) {
                dataOffset = sectionOffsets[i];
                dataLength = sectionLengths[i];
                break;
            }
        }

        if (dataOffset < 0) {
            // Try section 5
            for (int i = 0; i < numPointers; i++) {
                if (sectionIds[i] == 5 && sectionOffsets[i] > 0) {
                    dataOffset = sectionOffsets[i];
                    dataLength = sectionLengths[i];
                    break;
                }
            }
        }

        if (dataOffset < 0 || dataOffset >= fileBytes.length) {
            // Cannot find data sections, fall back to raw parsing
            return parseRawBinary(fileBytes);
        }

        // Parse data section header (skip 16 bytes of section header)
        int pos = (int) dataOffset + 16;
        // Samples are typically stored as 16-bit signed integers
        int numSamples = (int) ((dataLength - 16) / 2);
        double[] samples = new double[numSamples];
        double scaleFactor = 1.0 / 1000.0; // Convert µV to mV

        ByteBuffer dataBuffer = ByteBuffer.wrap(fileBytes, pos, (int)(dataLength - 16)).order(ByteOrder.LITTLE_ENDIAN);
        for (int i = 0; i < numSamples && dataBuffer.remaining() >= 2; i++) {
            short rawValue = dataBuffer.getShort();
            samples[i] = rawValue * scaleFactor;
        }

        return samples;
    }

    /**
     * Fallback parser for raw binary ECG formats with AI-Heuristic Endianness 
     * and Encoding detection.
     */
    private double[] parseRawBinary(byte[] fileBytes) {
        int numSamples = fileBytes.length / 2;
        double[] leSamples = new double[numSamples];
        double[] beSamples = new double[numSamples];
        
        ByteBuffer leBuffer = ByteBuffer.wrap(fileBytes).order(ByteOrder.LITTLE_ENDIAN);
        ByteBuffer beBuffer = ByteBuffer.wrap(fileBytes).order(ByteOrder.BIG_ENDIAN);
        
        double leDiffSum = 0;
        double beDiffSum = 0;
        
        for (int i = 0; i < numSamples; i++) {
            leSamples[i] = leBuffer.getShort();
            beSamples[i] = beBuffer.getShort();
            
            if (i > 0) {
                leDiffSum += Math.abs(leSamples[i] - leSamples[i-1]);
                beDiffSum += Math.abs(beSamples[i] - beSamples[i-1]);
            }
        }
        
        // Correct endianness produces a smooth signal (low high-frequency noise difference jump)
        double[] bestSamples = (leDiffSum < beDiffSum) ? leSamples : beSamples;
        
        // Check if it's pure difference encoded (derivated).
        // If it's difference encoded, integrating it will produce a physiological ECG.
        double[] integrated = new double[numSamples];
        double runningSum = 0;
        double intDiffSum = 0;
        for (int i = 0; i < numSamples; i++) {
            runningSum += bestSamples[i];
            integrated[i] = runningSum;
            if (i > 0) intDiffSum += Math.abs(integrated[i] - integrated[i-1]);
        }
        
        // If the integral is wildly unbound (e.g., drifts infinitely), it wasn't a difference array.
        double intMax = -1e9, intMin = 1e9;
        for (double v : integrated) {
            if (v > intMax) intMax = v;
            if (v < intMin) intMin = v;
        }
        
        // Final heuristic choice
        double[] finalData = bestSamples;
        if (intMax - intMin < 1000000 && intDiffSum < leDiffSum) {
            finalData = integrated;
        }
        
        // We do NOT auto-normalize here, because it happens in deinterleave / final step
        return finalData;
    }

    /**
     * Parse a CSV file containing ECG data.
     * Supports multi-column CSVs (e.g. time, LI, LII, LIII).
     * @return Map of Lead Label -> Samples
     */
    public static java.util.Map<String, double[]> parseCsvMultiLead(Path filePath) throws IOException {
        java.util.Map<String, List<Double>> leadLists = new java.util.LinkedHashMap<>();
        List<String> leadLabels = new ArrayList<>();

        try (BufferedReader reader = Files.newBufferedReader(filePath, StandardCharsets.UTF_8)) {
            String line;
            boolean firstLine = true;

            while ((line = reader.readLine()) != null) {
                line = line.trim();
                if (line.isEmpty()) continue;

                String[] parts = line.split("[,;\\t]+");
                
                if (firstLine) {
                    firstLine = false;
                    // Check if first line is a header
                    if (Character.isLetter(line.charAt(0)) || line.contains("Lead")) {
                        for (int i = 0; i < parts.length; i++) {
                            String lbl = parts[i].trim().toUpperCase();
                            if (lbl.equals("TIME") || lbl.equals("SAMPLE")) {
                                leadLabels.add("SKIP");
                            } else {
                                leadLabels.add(lbl);
                                leadLists.put(lbl, new ArrayList<>());
                            }
                        }
                        continue; // skip header line
                    } else {
                        // No header, generate generic labels
                        for (int i = 0; i < parts.length; i++) {
                            String lbl = "LEAD_" + (i + 1);
                            leadLabels.add(lbl);
                            leadLists.put(lbl, new ArrayList<>());
                        }
                    }
                }

                try {
                   for (int i = 0; i < parts.length; i++) {
                       if (i < leadLabels.size()) {
                           String label = leadLabels.get(i);
                           if (!"SKIP".equals(label)) {
                               leadLists.get(label).add(Double.parseDouble(parts[i].trim()));
                           }
                       }
                   }
                } catch (NumberFormatException e) {
                    // Skip non-numeric lines
                }
            }
        }

        java.util.Map<String, double[]> result = new java.util.LinkedHashMap<>();
        leadLists.forEach((label, samplesList) -> {
            double[] arr = new double[samplesList.size()];
            for (int i = 0; i < samplesList.size(); i++) arr[i] = samplesList.get(i);
            autoNormalize(arr);
            result.put(label, arr);
        });
        return result;
    }

    /**
     * Intelligently centers and scales the signal to physiological ECG ranges (e.g., ~3mV p-p).
     * Fixes broken ADC unit scales in external Holter files so detectors don't fail.
     */
    private static void autoNormalize(double[] samples) {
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

    public double getSampleRate() { return sampleRate; }
    public void setSampleRate(double sampleRate) { this.sampleRate = sampleRate; }
}
