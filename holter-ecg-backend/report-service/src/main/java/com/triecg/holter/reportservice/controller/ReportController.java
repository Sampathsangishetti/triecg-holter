package com.triecg.holter.reportservice.controller;

import com.triecg.holter.reportservice.service.PdfReportGenerator;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * REST controller for the report-service.
 * Optimized for Raw Binary PDF Streaming.
 */
@RestController
@RequestMapping("/api/reports")
@CrossOrigin(origins = {"http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:3000", "http://127.0.0.1:3000"})
public class ReportController {

    @Autowired
    private PdfReportGenerator pdfReportGenerator;

    @PostMapping("/generate")
    public ResponseEntity<byte[]> generateReport(@RequestBody Map<String, Object> reportData) {
        try {
            System.out.println("Processing Clinical Export Request for Record: " + reportData.getOrDefault("recordId", "N/A"));
            byte[] pdfBytes = pdfReportGenerator.generateReport(reportData);
            
            String filename = "holter_report_" + reportData.getOrDefault("recordId", "export") + ".pdf";

            return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .header(HttpHeaders.CACHE_CONTROL, "no-cache, no-store, must-revalidate")
                .contentType(MediaType.APPLICATION_PDF)
                .contentLength(pdfBytes.length)
                .body(pdfBytes);
                
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseEntity.internalServerError().build();
        }
    }

    @GetMapping("/health")
    public ResponseEntity<String> health() {
        return ResponseEntity.ok("REPORT-SERVICE IS ONLINE");
    }
}
