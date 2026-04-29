package com.triecg.holter.ecgservice.repository;

import com.triecg.holter.ecgservice.entity.EcgRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface EcgRecordRepository extends JpaRepository<EcgRecord, Long> {
    List<EcgRecord> findByUserId(Long userId);
    List<EcgRecord> findByUserIdOrderByUploadTimestampDesc(Long userId);
}
