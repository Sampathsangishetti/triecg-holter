package com.triecg.holter.ecgservice.service;

import com.triecg.holter.ecgservice.dto.EcgAnalysisResult;
import com.triecg.holter.ecgservice.dto.BeatEditRequest;
import com.triecg.holter.ecgservice.dto.PatientTriggerRequest;
import com.triecg.holter.ecgservice.entity.EcgRecord;
import com.triecg.holter.ecgservice.processing.ArrhythmiaDetector;
import com.triecg.holter.ecgservice.processing.EcgSignalProcessor;
import com.triecg.holter.ecgservice.processing.ScpFileParser;
import com.triecg.holter.ecgservice.processing.EdfFileParser;
import com.triecg.holter.ecgservice.repository.EcgRecordRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.Map;
import java.util.HashMap;

@Service
public class EcgService {

    private static final Logger logger = LoggerFactory.getLogger(EcgService.class);

    @Autowired
    private EcgRecordRepository ecgRecordRepository;

    @Value("${ecg.upload-dir:./ecg-uploads}")
    private String uploadDir;

    public EcgAnalysisResult uploadAndAnalyze(MultipartFile file, Long userId, double sampleRate,
            String deviceNumber, String patientName, String patientFirstName, String patientLastName, String patientDob, String age, String gender, String phoneNumber, String medicalHistory) throws IOException {
        String originalFilename = file.getOriginalFilename();
        try {
            Path uploadPath = Paths.get(uploadDir);
            if (!Files.exists(uploadPath)) {
                Files.createDirectories(uploadPath);
            }

            String extension = "";
            if (originalFilename != null && originalFilename.contains(".")) {
                extension = originalFilename.substring(originalFilename.lastIndexOf("."));
            }
            String savedFilename = UUID.randomUUID() + extension;
            Path filePath = uploadPath.resolve(savedFilename);
            Files.copy(file.getInputStream(), filePath, StandardCopyOption.REPLACE_EXISTING);

            Map<String, double[]> allLeads = parseEcgFile(filePath, extension.toLowerCase(), sampleRate);
            if (allLeads == null || allLeads.isEmpty()) {
                throw new IOException("Failed to parse ECG data from file");
            }

            double[] primarySignal = allLeads.values().iterator().next();

            EcgRecord record = new EcgRecord();
            record.setUserId(userId);
            record.setFilename(originalFilename);
            record.setFilePath(filePath.toString());
            record.setFileType(extension.toLowerCase());
            record.setSampleRate(sampleRate);
            record.setTotalSamples(primarySignal.length);
            record.setDurationSeconds(primarySignal.length / sampleRate);
            record.setStatus("PROCESSING");
            record.setUploadTimestamp(LocalDateTime.now());
            record.setDeviceNumber(deviceNumber);
            record.setPatientName(patientName);
            record.setPatientFirstName(patientFirstName);
            record.setPatientLastName(patientLastName);
            record.setPatientDob(patientDob);
            record.setAge(age);
            record.setGender(gender);
            record.setPhoneNumber(phoneNumber);
            record.setMedicalHistory(medicalHistory);
            record.setRecordingStartTime(LocalDateTime.now());
            record.setRecordingEndTime(LocalDateTime.now().plusSeconds((long)(primarySignal.length / sampleRate)));
            record = ecgRecordRepository.save(record);

            EcgAnalysisResult result = analyzeSignal(primarySignal, sampleRate, record);
            
            // Populate multi-lead data for frontend
            Map<String, List<Double>> multiLeadMap = new HashMap<>();
            allLeads.forEach((label, data) -> {
                List<Double> list = new ArrayList<>();
                for(double d : data) list.add(d);
                multiLeadMap.put(label, list);
            });
            result.setMultiLeadData(multiLeadMap);

            record.setStatus("COMPLETED");
            ecgRecordRepository.save(record);

            return result;
        } catch (Exception e) {
            logger.error("🛑 CRITICAL: ECG Upload/Analysis failed for file {}. Error: {}", originalFilename, e.getMessage(), e);
            throw e;
        }
    }

    public EcgAnalysisResult getAnalysis(Long recordId) throws IOException {
        EcgRecord record = ecgRecordRepository.findById(recordId)
                .orElseThrow(() -> new RuntimeException("ECG Record not found: " + recordId));

        Path filePath = Paths.get(record.getFilePath());
        Map<String, double[]> allLeads = parseEcgFile(filePath, record.getFileType(), record.getSampleRate());
        double[] primarySignal = allLeads.values().iterator().next();
        
        EcgAnalysisResult result = analyzeSignal(primarySignal, record.getSampleRate(), record);
        
        Map<String, List<Double>> multiLeadMap = new HashMap<>();
        allLeads.forEach((label, data) -> {
            List<Double> list = new ArrayList<>();
            for(double d : data) list.add(d);
            multiLeadMap.put(label, list);
        });
        result.setMultiLeadData(multiLeadMap);
        
        return result;
    }

    public List<EcgRecord> getRecordsByUser(Long userId) {
        return ecgRecordRepository.findByUserIdOrderByUploadTimestampDesc(userId);
    }

    public Map<String, Object> editBeat(BeatEditRequest request) {
        ecgRecordRepository.findById(request.getRecordId())
                .orElseThrow(() -> new RuntimeException("ECG Record not found: " + request.getRecordId()));
        return Map.of("status", "success", "message", "Beat reclassified");
    }

    public Map<String, Object> addPatientTrigger(PatientTriggerRequest request) {
        ecgRecordRepository.findById(request.getRecordId())
                .orElseThrow(() -> new RuntimeException("ECG Record not found: " + request.getRecordId()));
        return Map.of("status", "success", "message", "Trigger marked");
    }

    @Transactional
    public void deleteRecord(Long recordId) {
        EcgRecord record = ecgRecordRepository.findById(recordId)
                .orElseThrow(() -> new RuntimeException("Record not found: " + recordId));
        try { Files.deleteIfExists(Paths.get(record.getFilePath())); } catch (IOException ignored) {}
        ecgRecordRepository.delete(record);
    }

    public EcgAnalysisResult getSignalData(Long recordId, int maxPoints) throws IOException {
        EcgRecord record = ecgRecordRepository.findById(recordId)
                .orElseThrow(() -> new RuntimeException("ECG Record not found: " + recordId));

        Path filePath = Paths.get(record.getFilePath());
        Map<String, double[]> allLeads = parseEcgFile(filePath, record.getFileType(), record.getSampleRate());
        double[] signalData = allLeads.values().iterator().next();

        EcgAnalysisResult result = new EcgAnalysisResult();
        result.setRecordId(recordId);
        result.setSampleRate(record.getSampleRate());
        
        EcgSignalProcessor processor = new EcgSignalProcessor(signalData, record.getSampleRate());
        double[] displayData = processor.getFilteredSignalForDisplay();
        applyMinMaxDownsampling(displayData, record.getSampleRate(), maxPoints, result);

        return result;
    }

    private void applyMinMaxDownsampling(double[] displayData, double sampleRate, int maxPoints, EcgAnalysisResult result) {
        List<Double> displaySignal = new ArrayList<>();
        List<Double> displayTime = new ArrayList<>();
        if (displayData.length > maxPoints && maxPoints > 0) {
            int windowSize = displayData.length / (maxPoints / 2);
            for (int i = 0; i < displayData.length; i += windowSize) {
                double min = Double.MAX_VALUE;
                double max = -Double.MAX_VALUE;
                int minIdx = i, maxIdx = i;
                int endIdx = Math.min(i + windowSize, displayData.length);
                for (int j = i; j < endIdx; j++) {
                    if (displayData[j] < min) { min = displayData[j]; minIdx = j; }
                    if (displayData[j] > max) { max = displayData[j]; maxIdx = j; }
                }
                if (minIdx < maxIdx) {
                    displaySignal.add(min); displayTime.add(minIdx * (1000.0 / sampleRate));
                    displaySignal.add(max); displayTime.add(maxIdx * (1000.0 / sampleRate));
                } else {
                    displaySignal.add(max); displayTime.add(maxIdx * (1000.0 / sampleRate));
                    displaySignal.add(min); displayTime.add(minIdx * (1000.0 / sampleRate));
                }
            }
        } else {
            for (int i = 0; i < displayData.length; i++) {
                displaySignal.add(displayData[i]); displayTime.add(i * (1000.0 / sampleRate));
            }
        }
        result.setSignalData(displaySignal);
        result.setTimeData(displayTime);
    }

    private Map<String, double[]> parseEcgFile(Path filePath, String extension, double sampleRate) throws IOException {
        String ext = extension != null ? extension.toLowerCase() : "";
        Map<String, double[]> result = new HashMap<>();

        if (".scp".equals(ext)) {
            ScpFileParser parser = new ScpFileParser();
            parser.setSampleRate(sampleRate);
            result = parser.parse(filePath);
        } else if (".edf".equals(ext)) {
            EdfFileParser parser = new EdfFileParser();
            result.put("PRIMARY", parser.parse(filePath));
        } else if (".csv".equals(ext) || ".txt".equals(ext)) {
            result = ScpFileParser.parseCsvMultiLead(filePath);
        } else {
            // Fallback
            ScpFileParser parser = new ScpFileParser();
            result = parser.parse(filePath);
        }
        return result;
    }

    private EcgAnalysisResult analyzeSignal(double[] signalData, double sampleRate, EcgRecord record) {
        EcgSignalProcessor processor = new EcgSignalProcessor(signalData, sampleRate);
        processor.detectQrsComplexes();

        double prInterval = processor.estimatePRInterval();
        double qrsDuration = processor.estimateQRSDuration();
        double qtInterval = processor.estimateQTInterval();

        ArrhythmiaDetector detector = new ArrhythmiaDetector(
                processor.getRrIntervalsMs(), processor.getMeanHeartRate(),
                qrsDuration, prInterval, sampleRate, signalData, processor.getQrsPeakIndices()
        );
        detector.analyze();

        EcgAnalysisResult result = new EcgAnalysisResult();
        result.setRecordDurationSeconds(signalData.length / sampleRate);
        result.setRecordId(record.getId());
        result.setMeanHeartRate(processor.getMeanHeartRate());
        result.setMinHeartRate(processor.getMinHeartRate());
        result.setMaxHeartRate(processor.getMaxHeartRate());
        result.setHeartRate(processor.getMeanHeartRate());
        result.setPrInterval(prInterval);
        result.setQrsDuration(qrsDuration);
        result.setQtInterval(qtInterval);
        result.setQtcInterval(processor.calculateQTc(qtInterval));
        result.setTotalQrsComplexes(processor.getQrsPeakIndices().size());
        result.setQrsPeakIndices(processor.getQrsPeakIndices());
        result.setRrIntervals(processor.getRrIntervalsMs());
        result.setSampleRate(sampleRate);

        result.setRhythmClassification(detector.getRhythmClassification());
        result.setAtrialFibrillationDetected(detector.isAfibDetected());
        result.setVentricularTachycardiaDetected(detector.isVtDetected());
        result.setSupraventricularTachycardiaDetected(detector.isSvtDetected());
        result.setBradycardiaDetected(detector.isBradycardiaDetected());
        result.setTachycardiaDetected(detector.isTachycardiaDetected());
        result.setFirstDegreeAvBlockDetected(detector.isFirstDegreeAvBlock());
        result.setSecondDegreeAvBlockDetected(detector.isSecondDegreeAvBlock());
        result.setThirdDegreeAvBlockDetected(detector.isThirdDegreeAvBlock());
        result.setWpwSyndromeDetected(detector.isWpwSyndromeDetected());
        result.setPausesDetected(detector.isPausesDetected());
        result.setVentricularFibrillationDetected(detector.isVentricularFibrillationDetected());
        result.setAlerts(detector.getAlerts());
        result.setEvents(detector.getEvents());
        result.setArtifactCount(detector.getArtifactCount());
        result.setPvcCount(detector.getPvcCount());
        result.setPacCount(detector.getPacCount());
        
        result.setPatientName(record.getPatientName());
        result.setPatientDob(record.getPatientDob());
        result.setDeviceNumber(record.getDeviceNumber());
        result.setAge(record.getAge());
        result.setGender(record.getGender());

        applyMinMaxDownsampling(processor.getFilteredSignalForDisplay(), sampleRate, 5000, result);
        return result;
    }
}
