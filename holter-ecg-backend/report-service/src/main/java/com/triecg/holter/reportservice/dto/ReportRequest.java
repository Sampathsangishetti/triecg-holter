package com.triecg.holter.reportservice.dto;

import java.util.List;

public class ReportRequest {
    private Long userId;
    private Long recordId;
    private double heartRate;
    private double meanHeartRate;
    private double minHeartRate;
    private double maxHeartRate;
    private double prInterval;
    private double qrsDuration;
    private double qtInterval;
    private double qtcInterval;
    private int totalQrsComplexes;
    private String rhythmClassification;
    private boolean afibDetected;
    private boolean vtDetected;
    private boolean svtDetected;
    private boolean bradycardiaDetected;
    private boolean tachycardiaDetected;
    private boolean firstDegreeAvBlock;
    private List<String> alerts;
    private double sdnn;
    private double rmssd;
    private int artifactCount;
    private int pvcCount;
    private int pacCount;
    private String conclusion;
    private String physicianComment;
    private List<SavedStripDTO> savedStrips;

    public ReportRequest() {}

    public String getConclusion() { return conclusion; }
    public void setConclusion(String conclusion) { this.conclusion = conclusion; }
    public String getPhysicianComment() { return physicianComment; }
    public void setPhysicianComment(String physicianComment) { this.physicianComment = physicianComment; }
    public List<SavedStripDTO> getSavedStrips() { return savedStrips; }
    public void setSavedStrips(List<SavedStripDTO> savedStrips) { this.savedStrips = savedStrips; }

    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }
    public Long getRecordId() { return recordId; }
    public void setRecordId(Long recordId) { this.recordId = recordId; }
    public double getHeartRate() { return heartRate; }
    public void setHeartRate(double heartRate) { this.heartRate = heartRate; }
    public double getMeanHeartRate() { return meanHeartRate; }
    public void setMeanHeartRate(double meanHeartRate) { this.meanHeartRate = meanHeartRate; }
    public double getMinHeartRate() { return minHeartRate; }
    public void setMinHeartRate(double minHeartRate) { this.minHeartRate = minHeartRate; }
    public double getMaxHeartRate() { return maxHeartRate; }
    public void setMaxHeartRate(double maxHeartRate) { this.maxHeartRate = maxHeartRate; }
    public double getPrInterval() { return prInterval; }
    public void setPrInterval(double prInterval) { this.prInterval = prInterval; }
    public double getQrsDuration() { return qrsDuration; }
    public void setQrsDuration(double qrsDuration) { this.qrsDuration = qrsDuration; }
    public double getQtInterval() { return qtInterval; }
    public void setQtInterval(double qtInterval) { this.qtInterval = qtInterval; }
    public double getQtcInterval() { return qtcInterval; }
    public void setQtcInterval(double qtcInterval) { this.qtcInterval = qtcInterval; }
    public int getTotalQrsComplexes() { return totalQrsComplexes; }
    public void setTotalQrsComplexes(int totalQrsComplexes) { this.totalQrsComplexes = totalQrsComplexes; }
    public String getRhythmClassification() { return rhythmClassification; }
    public void setRhythmClassification(String rhythmClassification) { this.rhythmClassification = rhythmClassification; }
    public boolean isAfibDetected() { return afibDetected; }
    public void setAfibDetected(boolean afibDetected) { this.afibDetected = afibDetected; }
    public boolean isVtDetected() { return vtDetected; }
    public void setVtDetected(boolean vtDetected) { this.vtDetected = vtDetected; }
    public boolean isSvtDetected() { return svtDetected; }
    public void setSvtDetected(boolean svtDetected) { this.svtDetected = svtDetected; }
    public boolean isBradycardiaDetected() { return bradycardiaDetected; }
    public void setBradycardiaDetected(boolean bradycardiaDetected) { this.bradycardiaDetected = bradycardiaDetected; }
    public boolean isTachycardiaDetected() { return tachycardiaDetected; }
    public void setTachycardiaDetected(boolean tachycardiaDetected) { this.tachycardiaDetected = tachycardiaDetected; }
    public boolean isFirstDegreeAvBlock() { return firstDegreeAvBlock; }
    public void setFirstDegreeAvBlock(boolean firstDegreeAvBlock) { this.firstDegreeAvBlock = firstDegreeAvBlock; }
    public List<String> getAlerts() { return alerts; }
    public void setAlerts(List<String> alerts) { this.alerts = alerts; }
    public double getSdnn() { return sdnn; }
    public void setSdnn(double sdnn) { this.sdnn = sdnn; }
    public double getRmssd() { return rmssd; }
    public void setRmssd(double rmssd) { this.rmssd = rmssd; }
    public int getArtifactCount() { return artifactCount; }
    public void setArtifactCount(int artifactCount) { this.artifactCount = artifactCount; }
    public int getPvcCount() { return pvcCount; }
    public void setPvcCount(int pvcCount) { this.pvcCount = pvcCount; }
    public int getPacCount() { return pacCount; }
    public void setPacCount(int pacCount) { this.pacCount = pacCount; }
}
