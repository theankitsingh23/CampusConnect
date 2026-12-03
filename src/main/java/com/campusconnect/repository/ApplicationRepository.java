
package com.campusconnect.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.campusconnect.entity.Application;
import com.campusconnect.entity.ApplicationStatus;

public interface ApplicationRepository extends JpaRepository<Application, Long> {

    boolean existsByStudent_IdAndDrive_Id(Long studentId, Long driveId);

    List<Application> findByStudent_IdOrderByAppliedAtDesc(Long studentId);

    List<Application> findByDrive_IdOrderByAppliedAtDesc(Long driveId);

    long countByStatus(ApplicationStatus status);

    long countByDrive_Id(Long driveId);
}
