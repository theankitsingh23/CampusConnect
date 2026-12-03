package com.campusconnect.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.campusconnect.entity.Drive;

public interface DriveRepository extends JpaRepository<Drive, Long> {

    List<Drive> findAllByOrderByDeadlineAsc();
}