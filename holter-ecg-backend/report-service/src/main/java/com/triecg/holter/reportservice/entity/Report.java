package com.triecg.holter.reportservice.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "reports")
public class Report {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "record_id", nullable = false)
    private Long recordId;

    @Column(name = "heart_rate")
    private double heartRate;

    @Column(name = "mean_heart_rate")
    private double meanHeartRate;

    @Column(name = "min_heart_rate")
    private double minHeartRate;

    @Column(name = "max_heart_rate")
    private double maxHeartRate;

    @Column(name = "pr_interval")
    private double prInterval;

    @Column(name = "qrs_duration")
    private double qrsDuration;

    @Column(name = "qt_interval")
    private double qtInterval;

    @Column(name = "qtc_interval")
    private double qtcInterval;

    @Column(name = "total_qrs_complexes")
    private int totalQrsComplexes;

    @Column(name = "rhythm_classification")
    private String rhythmClassification;

    @Column(name = "afib_detected")
    private boolean afibDetected;

    @Column(name = "vt_detected")
    private boolean vtDetected;

    @Column(name = "svt_detected")
    private boolean svtDetected;

    @Column(name = "bradycardia_detected")
    private boolean bradycardiaDetected;

    @Column(name = "tachycardia_detected")
    private boolean tachycardiaDetected;

    @Column(name = "first_degree_av_block")
    private boolean firstDegreeAvBlock;

    @Column(name = "alerts", columnDefinition = "TEXT")
    private String alerts;

    @Column(name = "sdnn")
    private double sdnn;

    @Column(name = "rmssd")
    private double rmssd;

    @Column(name = "generated_at")
    private LocalDateTime generatedAt = LocalDateTime.now();

    public Report() {}

    // ---- Getters and Setters ----
    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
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
    public String getAlerts() { return alerts; }
    public void setAlerts(String alerts) { this.alerts = alerts; }
    public double getSdnn() { return sdnn; }
    public void setSdnn(double sdnn) { this.sdnn = sdnn; }
    public double getRmssd() { return rmssd; }
    public void setRmssd(double rmssd) { this.rmssd = rmssd; }
    public LocalDateTime getGeneratedAt() { return generatedAt; }
    public void setGeneratedAt(LocalDateTime generatedAt) { this.generatedAt = generatedAt; }
}
