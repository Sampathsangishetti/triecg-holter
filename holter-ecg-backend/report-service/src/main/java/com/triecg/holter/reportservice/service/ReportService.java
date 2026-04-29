package com.triecg.holter.reportservice.service;

import com.triecg.holter.reportservice.dto.ReportRequest;
import com.triecg.holter.reportservice.entity.Report;
import com.triecg.holter.reportservice.repository.ReportRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;

@Service
public class ReportService {

    @Autowired
    private ReportRepository reportRepository;

    public Report saveReport(ReportRequest request) {
        Report report = new Report();
        report.setUserId(request.getUserId());
        report.setRecordId(request.getRecordId());
        report.setHeartRate(request.getHeartRate());
        report.setMeanHeartRate(request.getMeanHeartRate());
        report.setMinHeartRate(request.getMinHeartRate());
        report.setMaxHeartRate(request.getMaxHeartRate());
        report.setPrInterval(request.getPrInterval());
        report.setQrsDuration(request.getQrsDuration());
        report.setQtInterval(request.getQtInterval());
        report.setQtcInterval(request.getQtcInterval());
        report.setTotalQrsComplexes(request.getTotalQrsComplexes());
        report.setRhythmClassification(request.getRhythmClassification());
        report.setAfibDetected(request.isAfibDetected());
        report.setVtDetected(request.isVtDetected());
        report.setSvtDetected(request.isSvtDetected());
        report.setBradycardiaDetected(request.isBradycardiaDetected());
        report.setTachycardiaDetected(request.isTachycardiaDetected());
        report.setFirstDegreeAvBlock(request.isFirstDegreeAvBlock());
        report.setSdnn(request.getSdnn());
        report.setRmssd(request.getRmssd());

        if (request.getAlerts() != null) {
            report.setAlerts(String.join("||", request.getAlerts()));
        }

        report.setGeneratedAt(LocalDateTime.now());
        return reportRepository.save(report);
    }

    public List<Report> getReportsByUser(Long userId) {
        return reportRepository.findByUserIdOrderByGeneratedAtDesc(userId);
    }

    public Report getReportById(Long id) {
        return reportRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Report not found: " + id));
    }

    public Report getReportByRecordId(Long recordId) {
        return reportRepository.findByRecordId(recordId)
                .orElseThrow(() -> new RuntimeException("Report not found for record: " + recordId));
    }
}
