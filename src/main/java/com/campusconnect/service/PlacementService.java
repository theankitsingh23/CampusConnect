
package com.campusconnect.service;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.campusconnect.entity.Application;
import com.campusconnect.entity.ApplicationStatus;
import com.campusconnect.entity.Drive;
import com.campusconnect.entity.Role;
import com.campusconnect.entity.User;
import com.campusconnect.repository.ApplicationRepository;
import com.campusconnect.repository.DriveRepository;
import com.campusconnect.repository.UserRepository;

@Service
public class PlacementService {

    private final UserRepository userRepository;
    private final DriveRepository driveRepository;
    private final ApplicationRepository applicationRepository;

    public PlacementService(
            UserRepository userRepository,
            DriveRepository driveRepository,
            ApplicationRepository applicationRepository) {
        this.userRepository = userRepository;
        this.driveRepository = driveRepository;
        this.applicationRepository = applicationRepository;
    }

    // Retrieves a student using their authenticated email.
    public User getStudentByEmail(String email) {
        return userRepository.findByEmail(email)
                .filter(user -> user.getRole() == Role.STUDENT)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Student not found"
                ));
    }

    public List<Drive> getAllDrives() {
        return driveRepository.findAllByOrderByDeadlineAsc();
    }

    public List<Application> getStudentApplications(Long studentId) {
        return applicationRepository.findByStudent_IdOrderByAppliedAtDesc(studentId);
    }

    public boolean isEligible(User student, Drive drive) {
        return student.getCgpa() != null
                && student.getCgpa() >= drive.getMinCgpa()
                && !drive.getDeadline().isBefore(LocalDate.now());
    }

    @Transactional
    public Application applyForDrive(Long studentId, Long driveId) {

        User student = userRepository.findById(studentId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Student not found"));

        Drive drive = driveRepository.findById(driveId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Placement drive not found"));

        if (!isEligible(student, drive)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "You are not eligible for this placement drive");
        }

        if (applicationRepository.existsByStudent_IdAndDrive_Id(studentId, driveId)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "You have already applied to this drive");
        }

        Application application = new Application();
        application.setStudent(student);
        application.setDrive(drive);
        application.setStatus(ApplicationStatus.APPLIED);

        try {
            return applicationRepository.saveAndFlush(application);
        } catch (DataIntegrityViolationException e) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "You have already applied to this drive");
        }
    }

    public Drive createDrive(Drive drive) {
        return driveRepository.save(drive);
    }

    @Transactional
    public void deleteDrive(Long driveId) {

        Drive drive = driveRepository.findById(driveId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Placement drive not found"));

        if (applicationRepository.countByDrive_Id(driveId) > 0) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Cannot delete a drive that already has applications");
        }

        driveRepository.delete(drive);
    }

    public List<Application> getDriveApplicants(Long driveId) {

        if (!driveRepository.existsById(driveId)) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND, "Placement drive not found");
        }

        return applicationRepository.findByDrive_IdOrderByAppliedAtDesc(driveId);
    }

    @Transactional
    public Application updateApplicationStatus(
            Long applicationId, ApplicationStatus status) {

        Application application = applicationRepository.findById(applicationId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Application not found"));

        application.setStatus(status);
        return applicationRepository.save(application);
    }

    public Map<String, Object> getDashboardStats() {

        return Map.of(
                "totalDrives", driveRepository.count(),
                "totalApplications", applicationRepository.count(),
                "shortlisted", applicationRepository.countByStatus(ApplicationStatus.SHORTLISTED),
                "rejected", applicationRepository.countByStatus(ApplicationStatus.REJECTED),
                "applied", applicationRepository.countByStatus(ApplicationStatus.APPLIED)
        );
    }

    @Transactional
    public User updateStudentProfile(
            Long studentId, String branch, Double cgpa) {

        User student = userRepository.findById(studentId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Student not found"));

        if (branch == null || branch.trim().isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Branch cannot be empty");
        }

        if (cgpa == null || cgpa < 0 || cgpa > 10) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "CGPA must be between 0 and 10");
        }

        student.setBranch(branch.trim());
        student.setCgpa(cgpa);

        return userRepository.save(student);
    }
}
