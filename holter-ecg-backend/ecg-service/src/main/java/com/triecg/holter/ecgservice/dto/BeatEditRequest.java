package com.triecg.holter.ecgservice.dto;

/**
 * Request DTO for manually editing/reclassifying a beat in the ECG recording.
 * Supports: NORMAL (R), PVC (V), PAC (S), ARTIFACT (X), DELETE
 */
public class BeatEditRequest {

    private Long recordId;
    private int beatIndex;          // index into qrsPeakIndices
    private double timestampMs;     // time of beat in milliseconds
    private String classification;  // "NORMAL" | "PVC" | "PAC" | "ARTIFACT" | "DELETE"

    public BeatEditRequest() {}

    public Long getRecordId() { return recordId; }
    public void setRecordId(Long recordId) { this.recordId = recordId; }
    public int getBeatIndex() { return beatIndex; }
    public void setBeatIndex(int beatIndex) { this.beatIndex = beatIndex; }
    public double getTimestampMs() { return timestampMs; }
    public void setTimestampMs(double timestampMs) { this.timestampMs = timestampMs; }
    public String getClassification() { return classification; }
    public void setClassification(String classification) { this.classification = classification; }
}
