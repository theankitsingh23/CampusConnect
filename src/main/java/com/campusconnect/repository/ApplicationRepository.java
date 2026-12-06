package com.campusconnect.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import com.campusconnect.entity.Application;
import com.campusconnect.entity.ApplicationStatus;

public interface ApplicationRepository extends JpaRepository<Application, Long> {

    boolean existsByStudent_IdAndDrive_Id(Long studentId, Long driveId);

    List<Application> findByStudent_IdOrderByAppliedAtDesc(Long studentId);

    List<Application> findByDrive_IdOrderByAppliedAtDesc(Long driveId);

    @Query("SELECT a FROM Application a JOIN FETCH a.student JOIN FETCH a.drive")
    List<Application> findAllWithStudentAndDrive();

    long countByStatus(ApplicationStatus status);

    long countByDrive_Id(Long driveId);
}
