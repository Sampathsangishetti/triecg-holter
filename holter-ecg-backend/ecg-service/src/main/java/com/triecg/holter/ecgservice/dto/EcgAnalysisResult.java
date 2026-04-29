package com.triecg.holter.ecgservice.dto;

import java.util.List;
import java.util.Map;
import java.util.ArrayList;

/**
 * Comprehensive ECG analysis result DTO containing all detected parameters
 * and clinical alerts.
 */
public class EcgAnalysisResult {

    private Long recordId;

    // Basic parameters
    private double heartRate;
    private double meanHeartRate;
    private double minHeartRate;
    private double maxHeartRate;

    // Intervals
    private double prInterval;       // ms
    private double qrsDuration;      // ms
    private double qtInterval;       // ms
    private double qtcInterval;      // Corrected QT (Bazett's formula)

    // Detection results
    private int totalQrsComplexes;
    private List<Integer> qrsPeakIndices;
    private List<Double> rrIntervals;  // ms

    // Arrhythmia detection
    private String rhythmClassification;
    private boolean atrialFibrillationDetected;
    private boolean ventricularTachycardiaDetected;
    private boolean supraventricularTachycardiaDetected;
    private boolean bradycardiaDetected;
    private boolean tachycardiaDetected;
    private boolean firstDegreeAvBlockDetected;  // PR > 200ms
    private boolean secondDegreeAvBlockDetected;
    private boolean thirdDegreeAvBlockDetected;
    private boolean wpwSyndromeDetected;
    private boolean pausesDetected;
    private boolean ventricularFibrillationDetected;
    private int artifactCount;
    private int pvcCount;
    private int pacCount;

    // Clinical alerts
    // Clinical alerts and granular events
    private List<String> alerts;
    private List<ArrhythmiaEvent> events = new ArrayList<>();

    // Waveform data (downsampled for frontend rendering)
    private List<Double> signalData;
    private Map<String, List<Double>> multiLeadData; // Map of Lead Label -> Signal Samples
    private List<Double> timeData;
    private double sampleRate;

    // RR interval variability (HRV)
    private double sdnn;   // Standard deviation of NN intervals
    private double rmssd;  // Root mean square of successive differences
    private double recordDurationSeconds; // Total length of recording

    // Patient / Recording metadata
    private String deviceNumber;
    private String patientName;
    private String patientFirstName;
    private String patientLastName;
    private String age;
    private String gender;
    private String phoneNumber;
    private String medicalHistory;
    private String patientDob;
    private String recordingStartTime;
    private String recordingEndTime;

    public EcgAnalysisResult() {}

    // ---- Getters and Setters ----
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
    public List<Integer> getQrsPeakIndices() { return qrsPeakIndices; }
    public void setQrsPeakIndices(List<Integer> qrsPeakIndices) { this.qrsPeakIndices = qrsPeakIndices; }
    public List<Double> getRrIntervals() { return rrIntervals; }
    public void setRrIntervals(List<Double> rrIntervals) { this.rrIntervals = rrIntervals; }
    public String getRhythmClassification() { return rhythmClassification; }
    public void setRhythmClassification(String rhythmClassification) { this.rhythmClassification = rhythmClassification; }
    public boolean isAtrialFibrillationDetected() { return atrialFibrillationDetected; }
    public void setAtrialFibrillationDetected(boolean atrialFibrillationDetected) { this.atrialFibrillationDetected = atrialFibrillationDetected; }
    public boolean isVentricularTachycardiaDetected() { return ventricularTachycardiaDetected; }
    public void setVentricularTachycardiaDetected(boolean ventricularTachycardiaDetected) { this.ventricularTachycardiaDetected = ventricularTachycardiaDetected; }
    public boolean isSupraventricularTachycardiaDetected() { return supraventricularTachycardiaDetected; }
    public void setSupraventricularTachycardiaDetected(boolean supraventricularTachycardiaDetected) { this.supraventricularTachycardiaDetected = supraventricularTachycardiaDetected; }
    public boolean isBradycardiaDetected() { return bradycardiaDetected; }
    public void setBradycardiaDetected(boolean bradycardiaDetected) { this.bradycardiaDetected = bradycardiaDetected; }
    public boolean isTachycardiaDetected() { return tachycardiaDetected; }
    public void setTachycardiaDetected(boolean tachycardiaDetected) { this.tachycardiaDetected = tachycardiaDetected; }
    public boolean isFirstDegreeAvBlockDetected() { return firstDegreeAvBlockDetected; }
    public void setFirstDegreeAvBlockDetected(boolean firstDegreeAvBlockDetected) { this.firstDegreeAvBlockDetected = firstDegreeAvBlockDetected; }
    public boolean isSecondDegreeAvBlockDetected() { return secondDegreeAvBlockDetected; }
    public void setSecondDegreeAvBlockDetected(boolean secondDegreeAvBlockDetected) { this.secondDegreeAvBlockDetected = secondDegreeAvBlockDetected; }
    public boolean isThirdDegreeAvBlockDetected() { return thirdDegreeAvBlockDetected; }
    public void setThirdDegreeAvBlockDetected(boolean thirdDegreeAvBlockDetected) { this.thirdDegreeAvBlockDetected = thirdDegreeAvBlockDetected; }
    public boolean isWpwSyndromeDetected() { return wpwSyndromeDetected; }
    public void setWpwSyndromeDetected(boolean wpwSyndromeDetected) { this.wpwSyndromeDetected = wpwSyndromeDetected; }
    public boolean isPausesDetected() { return pausesDetected; }
    public void setPausesDetected(boolean pausesDetected) { this.pausesDetected = pausesDetected; }
    public boolean isVentricularFibrillationDetected() { return ventricularFibrillationDetected; }
    public void setVentricularFibrillationDetected(boolean ventricularFibrillationDetected) { this.ventricularFibrillationDetected = ventricularFibrillationDetected; }
    public List<String> getAlerts() { return alerts; }
    public void setAlerts(List<String> alerts) { this.alerts = alerts; }
    public List<Double> getSignalData() { return signalData; }
    public void setSignalData(List<Double> signalData) { this.signalData = signalData; }
    public Map<String, List<Double>> getMultiLeadData() { return multiLeadData; }
    public void setMultiLeadData(Map<String, List<Double>> multiLeadData) { this.multiLeadData = multiLeadData; }
    public List<Double> getTimeData() { return timeData; }
    public void setTimeData(List<Double> timeData) { this.timeData = timeData; }
    public double getSampleRate() { return sampleRate; }
    public void setSampleRate(double sampleRate) { this.sampleRate = sampleRate; }
    public double getSdnn() { return sdnn; }
    public void setSdnn(double sdnn) { this.sdnn = sdnn; }
    public double getRmssd() { return rmssd; }
    public void setRmssd(double rmssd) { this.rmssd = rmssd; }
    public double getRecordDurationSeconds() { return recordDurationSeconds; }
    public void setRecordDurationSeconds(double recordDurationSeconds) { this.recordDurationSeconds = recordDurationSeconds; }
    public List<ArrhythmiaEvent> getEvents() { return events; }
    public void setEvents(List<ArrhythmiaEvent> events) { this.events = events; }
    public String getDeviceNumber() { return deviceNumber; }
    public void setDeviceNumber(String deviceNumber) { this.deviceNumber = deviceNumber; }
    public String getPatientName() { return patientName; }
    public void setPatientName(String patientName) { this.patientName = patientName; }
    public String getPatientFirstName() { return patientFirstName; }
    public void setPatientFirstName(String patientFirstName) { this.patientFirstName = patientFirstName; }
    public String getPatientLastName() { return patientLastName; }
    public void setPatientLastName(String patientLastName) { this.patientLastName = patientLastName; }
    public String getAge() { return age; }
    public void setAge(String age) { this.age = age; }
    public String getGender() { return gender; }
    public void setGender(String gender) { this.gender = gender; }
    public String getPhoneNumber() { return phoneNumber; }
    public void setPhoneNumber(String phoneNumber) { this.phoneNumber = phoneNumber; }
    public String getMedicalHistory() { return medicalHistory; }
    public void setMedicalHistory(String medicalHistory) { this.medicalHistory = medicalHistory; }
    public String getPatientDob() { return patientDob; }
    public void setPatientDob(String patientDob) { this.patientDob = patientDob; }
    /** Alias used by frontend (analysis.dob) */
    public String getDob() { return patientDob; }
    /** Alias used by frontend (analysis.deviceId) */
    public String getDeviceId() { return deviceNumber; }
    public String getRecordingStartTime() { return recordingStartTime; }
    public void setRecordingStartTime(String recordingStartTime) { this.recordingStartTime = recordingStartTime; }
    public String getRecordingEndTime() { return recordingEndTime; }
    public void setRecordingEndTime(String recordingEndTime) { this.recordingEndTime = recordingEndTime; }
    public int getArtifactCount() { return artifactCount; }
    public void setArtifactCount(int artifactCount) { this.artifactCount = artifactCount; }
    public int getPvcCount() { return pvcCount; }
    public void setPvcCount(int pvcCount) { this.pvcCount = pvcCount; }
    public int getPacCount() { return pacCount; }
    public void setPacCount(int pacCount) { this.pacCount = pacCount; }
}
