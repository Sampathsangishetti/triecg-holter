package com.triecg.holter.ecgservice.controller;

import com.triecg.holter.ecgservice.dto.EcgAnalysisResult;
import com.triecg.holter.ecgservice.dto.BeatEditRequest;
import com.triecg.holter.ecgservice.dto.PatientTriggerRequest;
import com.triecg.holter.ecgservice.entity.EcgRecord;
import com.triecg.holter.ecgservice.service.EcgService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/ecg")
@CrossOrigin(origins = {"http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:3000"}, methods = {RequestMethod.GET, RequestMethod.POST, RequestMethod.DELETE, RequestMethod.OPTIONS}, allowedHeaders = "*")
public class EcgController {

    @Autowired
    private EcgService ecgService;

    /**
     * Upload and analyze an ECG file.
     * Supports .scp, .csv, .txt formats.
     */
    @PostMapping("/upload")
    public ResponseEntity<?> uploadEcg(
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "userId", defaultValue = "1") Long userId,
            @RequestParam(value = "sampleRate", defaultValue = "500") double sampleRate,
            @RequestParam(value = "deviceNumber", required = false) String deviceNumber,
            @RequestParam(value = "patientName", required = false) String patientName,
            @RequestParam(value = "patientFirstName", required = false) String patientFirstName,
            @RequestParam(value = "patientLastName", required = false) String patientLastName,
            @RequestParam(value = "age", required = false) String age,
            @RequestParam(value = "gender", required = false) String gender,
            @RequestParam(value = "phoneNumber", required = false) String phoneNumber,
            @RequestParam(value = "medicalHistory", required = false) String medicalHistory,
            @RequestParam(value = "patientDob", required = false) String patientDob) {
        try {
            // Reconstruct full name if missing but first/last are present
            if (patientName == null || patientName.isEmpty()) {
                patientName = (patientFirstName != null ? patientFirstName : "") + " " + (patientLastName != null ? patientLastName : "");
                patientName = patientName.trim();
            }
            EcgAnalysisResult result = ecgService.uploadAndAnalyze(file, userId, sampleRate, deviceNumber, patientName, patientFirstName, patientLastName, patientDob, age, gender, phoneNumber, medicalHistory);
            return ResponseEntity.ok(result);
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseEntity.badRequest().body(Map.of("error", e.toString()));
        }
    }

    /**
     * Get analysis results for an existing record.
     */
    @GetMapping("/analysis/{recordId}")
    public ResponseEntity<?> getAnalysis(@PathVariable("recordId") Long recordId) {
        try {
            EcgAnalysisResult result = ecgService.getAnalysis(recordId);
            return ResponseEntity.ok(result);
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseEntity.badRequest().body(Map.of("error", e.toString()));
        }
    }

    /**
     * Get signal data for a record (with optional downsampling for large files).
     */
    @GetMapping("/signal/{recordId}")
    public ResponseEntity<?> getSignalData(
            @PathVariable("recordId") Long recordId,
            @RequestParam(value = "maxPoints", defaultValue = "10000") int maxPoints) {
        try {
            EcgAnalysisResult result = ecgService.getSignalData(recordId, maxPoints);
            return ResponseEntity.ok(result);
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseEntity.badRequest().body(Map.of("error", e.toString()));
        }
    }

    /**
     * Get all ECG records for a user.
     */
    @GetMapping("/records/{userId}")
    public ResponseEntity<?> getUserRecords(@PathVariable("userId") Long userId) {
        try {
            List<EcgRecord> records = ecgService.getRecordsByUser(userId);
            return ResponseEntity.ok(records);
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseEntity.badRequest().body(Map.of("error", e.toString()));
        }
    }

    /**
     * Manually reclassify a beat: NORMAL(R), PVC(V), PAC(S), ARTIFACT(X), DELETE.
     */
    @PostMapping("/{recordId}/edit-beat")
    public ResponseEntity<?> editBeat(
            @PathVariable Long recordId,
            @RequestBody BeatEditRequest request) {
        try {
            request.setRecordId(recordId);
            Map<String, Object> result = ecgService.editBeat(request);
            return ResponseEntity.ok(result);
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseEntity.badRequest().body(Map.of("error", e.toString()));
        }
    }

    /**
     * Register a patient-triggered event (symptom/activity marker) at a specific timestamp.
     */
    @PostMapping("/{recordId}/patient-trigger")
    public ResponseEntity<?> patientTrigger(
            @PathVariable Long recordId,
            @RequestBody PatientTriggerRequest request) {
        try {
            request.setRecordId(recordId);
            Map<String, Object> result = ecgService.addPatientTrigger(request);
            return ResponseEntity.ok(result);
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseEntity.badRequest().body(Map.of("error", e.toString()));
        }
    }

    /**
     * Delete an ECG record and its associated signal file (POST for highest compatibility).
     */
    @PostMapping("/delete/{recordId}")
    public ResponseEntity<?> deleteRecord(@PathVariable("recordId") Long recordId) {
        try {
            ecgService.deleteRecord(recordId);
            return ResponseEntity.ok(java.util.Map.of("status", "success", "message", "Record deleted"));
        } catch (Exception e) {
            return ResponseEntity.status(500).body(java.util.Map.of("error", e.getMessage() != null ? e.getMessage() : e.toString()));
        }
    }
}
