package com.triecg.holter.reportservice.repository;

import com.triecg.holter.reportservice.entity.Report;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ReportRepository extends JpaRepository<Report, Long> {
    List<Report> findByUserId(Long userId);
    List<Report> findByUserIdOrderByGeneratedAtDesc(Long userId);
    Optional<Report> findByRecordId(Long recordId);
}
