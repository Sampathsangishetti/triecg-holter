package com.triecg.holter.ecgservice.dto;

/**
 * Request DTO for marking a patient-triggered event (symptom/activity button press)
 * at a specific timestamp in the ECG recording.
 */
public class PatientTriggerRequest {

    private Long recordId;
    private double timestampMs;  // milliseconds from start of recording
    private String label;        // e.g. "Palpitations", "Chest Pain", "Activity"
    private String notes;

    public PatientTriggerRequest() {}

    public Long getRecordId() { return recordId; }
    public void setRecordId(Long recordId) { this.recordId = recordId; }
    public double getTimestampMs() { return timestampMs; }
    public void setTimestampMs(double timestampMs) { this.timestampMs = timestampMs; }
    public String getLabel() { return label; }
    public void setLabel(String label) { this.label = label; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
