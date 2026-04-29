package com.triecg.holter.ecgservice.dto;

public class ArrhythmiaEvent {
    private String type;         // e.g., "Atrial Bigeminy", "SVT Run", "VT"
    private double startTimeMs;
    private double endTimeMs;
    private String description;

    public ArrhythmiaEvent() {}

    public ArrhythmiaEvent(String type, double startTimeMs, double endTimeMs, String description) {
        this.type = type;
        this.startTimeMs = startTimeMs;
        this.endTimeMs = endTimeMs;
        this.description = description;
    }

    public String getType() { return type; }
    public void setType(String type) { this.type = type; }
    public double getStartTimeMs() { return startTimeMs; }
    public void setStartTimeMs(double startTimeMs) { this.startTimeMs = startTimeMs; }
    public double getEndTimeMs() { return endTimeMs; }
    public void setEndTimeMs(double endTimeMs) { this.endTimeMs = endTimeMs; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
}
