package com.triecg.holter.reportservice.service;

import com.lowagie.text.*;
import com.lowagie.text.Font;
import com.lowagie.text.Image;
import com.lowagie.text.Rectangle;
import com.lowagie.text.pdf.*;
import org.springframework.stereotype.Service;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.util.Base64;
import java.util.List;
import java.util.Map;

/**
 * Service to generate professional clinical Holter ECG reports.
 * Uses OpenPDF (stable LGPL fork of iText).
 */
@Service
public class PdfReportGenerator {

    private static final Color PRIMARY_BLUE = new Color(0, 51, 153);
    private static final Color SECONDARY_BLUE = new Color(230, 240, 255);
    private static final Color TEXT_GRAY = new Color(64, 64, 64);
    private static final Color GRID_RED = new Color(255, 200, 200);

    static {
        System.setProperty("java.awt.headless", "true");
    }

    public byte[] generateReport(Map<String, Object> reportData) {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        Document document = new Document(PageSize.A4, 36, 36, 90, 50);
        
        try {
            PdfWriter writer = PdfWriter.getInstance(document, baos);
            writer.setPdfVersion(PdfWriter.VERSION_1_5);
            writer.setPageEvent(new ClinicalHeaderFooter(reportData));
            
            document.addTitle("Clinical Holter ECG Report");
            document.addAuthor("TRIECG Analysis Software");
            
            document.open();

            // 0. MAIN HEADING
            Font mainTitleFont = new Font(Font.HELVETICA, 22, Font.BOLD, PRIMARY_BLUE);
            Paragraph mainTitle = new Paragraph("HOLTER REPORT", mainTitleFont);
            mainTitle.setAlignment(Element.ALIGN_CENTER);
            mainTitle.setSpacingAfter(10f);
            document.add(mainTitle);

            // 1. SUMMARY SECTION
            addSectionHeader(document, "1. RHYTHM INTERPRETATION SUMMARY");

            PdfPTable summaryTable = new PdfPTable(2);
            summaryTable.setWidthPercentage(100);
            summaryTable.setSpacingBefore(10f);
            summaryTable.setSpacingAfter(20f);

            // Resolve field names — support both frontend camelCase and legacy short keys
            String deviceId   = reportData.getOrDefault("deviceNumber",    reportData.getOrDefault("deviceId", "N/A")).toString();
            String avgHr      = reportData.getOrDefault("heartRate",        reportData.getOrDefault("avgHr", "N/A")).toString();
            String maxHr      = reportData.getOrDefault("maxHeartRate",     reportData.getOrDefault("maxHr", "N/A")).toString();
            String minHr      = reportData.getOrDefault("minHeartRate",     reportData.getOrDefault("minHr", "N/A")).toString();
            String rhythm     = reportData.getOrDefault("rhythmClassification", "N/A").toString();
            String prInterval = reportData.getOrDefault("prInterval", "N/A").toString();
            String qrsDur     = reportData.getOrDefault("qrsDuration", "N/A").toString();
            String qtc        = reportData.getOrDefault("qtcInterval", "N/A").toString();
            String totalQrs   = reportData.getOrDefault("totalQrsComplexes", "N/A").toString();

            // Round values for display
            try { avgHr = String.valueOf(Math.round(Double.parseDouble(avgHr))); } catch (Exception e) {}
            try { maxHr = String.valueOf(Math.round(Double.parseDouble(maxHr))); } catch (Exception e) {}
            try { minHr = String.valueOf(Math.round(Double.parseDouble(minHr))); } catch (Exception e) {}
            try { prInterval = String.valueOf(Math.round(Double.parseDouble(prInterval))); } catch (Exception e) {}
            try { qrsDur = String.valueOf(Math.round(Double.parseDouble(qrsDur))); } catch (Exception e) {}
            try { qtc = String.valueOf(Math.round(Double.parseDouble(qtc))); } catch (Exception e) {}

            // Format duration: prefer pre-formatted string, else convert seconds
            String duration;
            Object durObj = reportData.get("duration");
            if (durObj != null && !durObj.toString().isEmpty() && !durObj.toString().equals("N/A")) {
                duration = durObj.toString();
            } else {
                Object secObj = reportData.get("recordDurationSeconds");
                if (secObj != null) {
                    try {
                        long secs = Math.round(Double.parseDouble(secObj.toString()));
                        long h = secs / 3600; long m = (secs % 3600) / 60; long s = secs % 60;
                        duration = h > 0 ? String.format("%dh %02dm %02ds", h, m, s) : String.format("%dm %02ds", m, s);
                    } catch (NumberFormatException e) { duration = secObj.toString() + "s"; }
                } else { duration = "N/A"; }
            }

            boolean afibDetected = Boolean.TRUE.equals(reportData.get("atrialFibrillationDetected"));
            String afibDuration  = reportData.getOrDefault("afibDuration", "").toString();

            addSummaryRow(summaryTable, "Device ID",              deviceId);
            addSummaryRow(summaryTable, "Recording Duration",     duration);
            addSummaryRow(summaryTable, "Rhythm Classification",  rhythm);
            addSummaryRow(summaryTable, "Average Heart Rate",     avgHr + " BPM");
            addSummaryRow(summaryTable, "Max Heart Rate",         maxHr + " BPM");
            addSummaryRow(summaryTable, "Min Heart Rate",         minHr + " BPM");
            addSummaryRow(summaryTable, "Total QRS Complexes",    totalQrs);
            addSummaryRow(summaryTable, "PR Interval",            prInterval.equals("N/A") || prInterval.equals("0") ? "N/A" : prInterval + " ms");
            addSummaryRow(summaryTable, "QRS Duration",           qrsDur.equals("N/A")     || qrsDur.equals("0")     ? "N/A" : qrsDur + " ms");
            addSummaryRow(summaryTable, "QTc Interval",           qtc.equals("N/A")        || qtc.equals("0")        ? "N/A" : qtc + " ms");
            if (afibDetected) {
                String afibCell = afibDuration.isEmpty() ? "Detected" : "Detected — Duration: " + afibDuration;
                addSummaryRow(summaryTable, "Atrial Fibrillation", afibCell);
            }

            document.add(summaryTable);

            // 2. ECG TREND VISUALIZATION
            String trendBase64 = (String) reportData.get("hrTrendImageBase64");
            if (trendBase64 != null && !trendBase64.isEmpty()) {
                addSectionHeader(document, "2. HEART RATE TREND VISUALIZATION");
                Image img = decodeBase64Image(trendBase64);
                img.scaleToFit(PageSize.A4.getWidth() - 72, 200);
                img.setAlignment(Element.ALIGN_CENTER);
                document.add(img);
                document.add(new Paragraph(" "));
            }

            // 2.1 AFIB BURDEN TREND — ALWAYS rendered in the report (shows data if present, empty notice otherwise)
            String afibTrendBase64 = (String) reportData.get("afibTrendImageBase64");
            String sectionTitle = "2.1 ATRIAL FIBRILLATION BURDEN TREND (RR Variability)";
            if (!afibDuration.isEmpty()) sectionTitle += " — Duration: " + afibDuration;
            addSectionHeader(document, sectionTitle);

            if (afibTrendBase64 != null && !afibTrendBase64.isEmpty()) {
                Image afibImg = decodeBase64Image(afibTrendBase64);
                afibImg.scaleToFit(PageSize.A4.getWidth() - 72, 200);
                afibImg.setAlignment(Element.ALIGN_CENTER);
                document.add(afibImg);
            } else {
                // Placeholder when chart image was not captured
                Font noticeFont = new Font(Font.HELVETICA, 10, Font.ITALIC, TEXT_GRAY);
                Paragraph notice = new Paragraph("AFib burden chart not available for this recording.", noticeFont);
                notice.setSpacingBefore(8f);
                document.add(notice);
            }
            document.add(new Paragraph(" "));

            // 3. CAPTURED ECG STRIPS
            List<Map<String, Object>> strips = (List<Map<String, Object>>) reportData.get("savedStrips");
            if (strips != null && !strips.isEmpty()) {
                addSectionHeader(document, "3. DIAGNOSTIC ECG STRIPS");
                for (Map<String, Object> strip : strips) {
                    document.add(new Paragraph("Strip: " + strip.get("label") + " | Timestamp: " + strip.get("timestamp"), 
                        new Font(Font.HELVETICA, 10, Font.BOLD, TEXT_GRAY)));
                    
                    String stripBase64 = (String) strip.get("imageBase64");
                    if (stripBase64 != null && !stripBase64.isEmpty()) {
                        Image stripImg = decodeBase64Image(stripBase64);
                        stripImg.scaleToFit(PageSize.A4.getWidth() - 72, 200);
                        stripImg.setSpacingAfter(20f);
                        document.add(stripImg);
                    }
                    
                    if (writer.getVerticalPosition(false) < 200) {
                        document.newPage();
                    }
                }
            }

            // 4. CLINICAL COMMENTARY
            document.newPage();
            addSectionHeader(document, "4. CLINICAL INTERPRETATION");

            Font labelFont = new Font(Font.HELVETICA, 10, Font.BOLD, PRIMARY_BLUE);
            Font textFont = new Font(Font.HELVETICA, 10, Font.NORMAL, Color.BLACK);

            document.add(new Paragraph("TECHNICIAN'S SUMMARY / OBSERVATIONS:", labelFont));
            Paragraph techNotes = new Paragraph(reportData.getOrDefault("conclusion", "No technician notes provided.").toString(), textFont);
            techNotes.setSpacingBefore(5f);
            techNotes.setSpacingAfter(20f);
            document.add(techNotes);

            document.add(new Paragraph("PHYSICIAN'S CLINICAL IMPRESSION / NOTES:", labelFont));
            Paragraph physNotes = new Paragraph(reportData.getOrDefault("physicianComment", "No physician comments provided.").toString(), textFont);
            physNotes.setSpacingBefore(5f);
            physNotes.setSpacingAfter(20f);
            document.add(physNotes);

            document.close();
            return baos.toByteArray();
        } catch (Exception e) {
            e.printStackTrace();
            throw new RuntimeException("Clinical Layout Error: " + e.getMessage());
        }
    }

    private void addSectionHeader(Document document, String text) throws DocumentException {
        Font headerFont = new Font(Font.HELVETICA, 12, Font.BOLD, PRIMARY_BLUE);
        Paragraph p = new Paragraph(text, headerFont);
        p.setSpacingBefore(15f);
        p.setSpacingAfter(10f);
        document.add(p);
        
        // Horizontal line
        PdfPTable line = new PdfPTable(1);
        line.setWidthPercentage(100);
        PdfPCell cell = new PdfPCell();
        cell.setBorder(Rectangle.BOTTOM);
        cell.setBorderColor(PRIMARY_BLUE);
        cell.setPaddingBottom(5f);
        line.addCell(cell);
        document.add(line);
    }

    private void addSummaryRow(PdfPTable table, String label, String value) {
        Font labelFont = new Font(Font.HELVETICA, 10, Font.BOLD, TEXT_GRAY);
        Font valueFont = new Font(Font.HELVETICA, 10, Font.NORMAL, Color.BLACK);
        
        PdfPCell c1 = new PdfPCell(new Phrase(label, labelFont));
        c1.setBackgroundColor(SECONDARY_BLUE);
        c1.setPadding(8f);
        c1.setBorderColor(Color.WHITE);
        
        PdfPCell c2 = new PdfPCell(new Phrase(value, valueFont));
        c2.setPadding(8f);
        c2.setBorderColor(SECONDARY_BLUE);
        
        table.addCell(c1);
        table.addCell(c2);
    }

    private Image decodeBase64Image(String base64) throws Exception {
        if (base64.contains(",")) base64 = base64.split(",")[1];
        byte[] bytes = Base64.getDecoder().decode(base64.replaceAll("\\s", ""));
        return Image.getInstance(bytes);
    }

    /**
     * Inner class to handle professional headers/footers with patient identification.
     */
    private static class ClinicalHeaderFooter extends PdfPageEventHelper {
        private final Map<String, Object> data;
        private final Font headerFont = new Font(Font.HELVETICA, 10, Font.BOLD, Color.WHITE);
        private final Font footerFont = new Font(Font.HELVETICA, 8, Font.NORMAL, TEXT_GRAY);

        public ClinicalHeaderFooter(Map<String, Object> data) {
            this.data = data;
        }

        @Override
        public void onEndPage(PdfWriter writer, Document document) {
            PdfContentByte cb = writer.getDirectContent();
            Rectangle page = document.getPageSize();

            // Header Banner
            cb.saveState();
            cb.setColorFill(PRIMARY_BLUE);
            cb.rectangle(36, page.getHeight() - 70, page.getWidth() - 72, 40);
            cb.fill();
            cb.restoreState();

            // Header Content (Patient Identity)
            ColumnText.showTextAligned(cb, Element.ALIGN_LEFT,
                new Phrase("PATIENT REPORT: " + data.getOrDefault("patientName", "NAME NOT SPECIFIED"), headerFont), 50, page.getHeight() - 50, 0);
            ColumnText.showTextAligned(cb, Element.ALIGN_RIGHT,
                new Phrase("DOB: " + data.getOrDefault("patientDob", data.getOrDefault("dob", "N/A")) + " | AGE: " + data.getOrDefault("age", "N/A"), headerFont), page.getWidth() - 50, page.getHeight() - 50, 0);

            // Footer
            ColumnText.showTextAligned(cb, Element.ALIGN_CENTER, 
                new Phrase("TRIECG Holter Analysis System | Digital Forensic Clinical Export | Page " + writer.getPageNumber(), footerFont), page.getWidth() / 2, 30, 0);
        }
    }
}
