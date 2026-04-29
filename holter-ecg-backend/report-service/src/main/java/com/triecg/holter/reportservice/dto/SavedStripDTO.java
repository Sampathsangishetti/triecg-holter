package com.triecg.holter.reportservice.dto;

public class SavedStripDTO {
    private String label;
    private String timestamp;
    private String duration;
    private String imageBase64;

    public SavedStripDTO() {}

    public String getLabel() { return label; }
    public void setLabel(String label) { this.label = label; }
    public String getTimestamp() { return timestamp; }
    public void setTimestamp(String timestamp) { this.timestamp = timestamp; }
    public String getDuration() { return duration; }
    public void setDuration(String duration) { this.duration = duration; }
    public String getImageBase64() { return imageBase64; }
    public void setImageBase64(String imageBase64) { this.imageBase64 = imageBase64; }
}
