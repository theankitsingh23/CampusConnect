
package com.campusconnect.controller;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.campusconnect.entity.Application;
import com.campusconnect.entity.User;
import com.campusconnect.service.PlacementService;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

@RestController
@RequestMapping("/api/student")
public class StudentController {

    private final PlacementService placementService;

    public StudentController(PlacementService placementService) {
        this.placementService = placementService;
    }

    // Student information returned to the frontend
    public record StudentResponse(
            Long id,
            String name,
            String email,
            String branch,
            Double cgpa
    ) {}

    // Placement drive information returned to the frontend
    public record DriveResponse(
            Long id,
            String companyName,
            String roleTitle,
            Double packageLpa,
            Double minCgpa,
            LocalDate deadline,
            String description,
            boolean eligible,
            boolean applied
    ) {}

    // Student application information returned to the frontend
    public record ApplicationResponse(
            Long id,
            Long driveId,
            String companyName,
            String roleTitle,
            String status,
            LocalDateTime appliedAt
    ) {}

    // Profile update request validation
    public record ProfileUpdateRequest(
            @NotBlank @Size(max = 100) String branch,
            @NotNull @DecimalMin("0.0") @DecimalMax("10.0") Double cgpa
    ) {}

    // Get all placement drives with eligibility and application status
    @GetMapping("/drives")
    @Transactional(readOnly = true)
    public ResponseEntity<List<DriveResponse>> getDrives(
            Authentication authentication) {

        User student = placementService.getStudentByEmail(
                authentication.getName());

        List<Application> studentApplications =
                placementService.getStudentApplications(student.getId());

        Set<Long> appliedDriveIds = studentApplications.stream()
                .map(application -> application.getDrive().getId())
                .collect(Collectors.toSet());

        List<DriveResponse> drives = placementService.getAllDrives()
                .stream()
                .map(drive -> new DriveResponse(
                        drive.getId(),
                        drive.getCompanyName(),
                        drive.getRoleTitle(),
                        drive.getPackageLpa(),
                        drive.getMinCgpa(),
                        drive.getDeadline(),
                        drive.getDescription(),
                        placementService.isEligible(student, drive),
                        appliedDriveIds.contains(drive.getId())
                ))
                .toList();

        return ResponseEntity.ok(drives);
    }

    // Apply for a placement drive
    @PostMapping("/drives/{driveId}/apply")
    public ResponseEntity<?> applyForDrive(
            @PathVariable Long driveId,
            Authentication authentication) {

        User student = placementService.getStudentByEmail(
                authentication.getName());

        Application application = placementService.applyForDrive(
                student.getId(), driveId);

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(Map.of(
                        "message", "Application submitted successfully",
                        "applicationId", application.getId(),
                        "status", application.getStatus().name()
                ));
    }

    // Get all applications submitted by the logged-in student
    @GetMapping("/applications")
    @Transactional(readOnly = true)
    public ResponseEntity<List<ApplicationResponse>> getApplications(
            Authentication authentication) {

        User student = placementService.getStudentByEmail(
                authentication.getName());

        List<ApplicationResponse> applications =
                placementService.getStudentApplications(student.getId())
                        .stream()
                        .map(application -> new ApplicationResponse(
                                application.getId(),
                                application.getDrive().getId(),
                                application.getDrive().getCompanyName(),
                                application.getDrive().getRoleTitle(),
                                application.getStatus().name(),
                                application.getAppliedAt()
                        ))
                        .toList();

        return ResponseEntity.ok(applications);
    }

    // Update the logged-in student's profile
    @PutMapping("/profile")
    public ResponseEntity<StudentResponse> updateProfile(
            @Valid @RequestBody ProfileUpdateRequest request,
            Authentication authentication) {

        User student = placementService.getStudentByEmail(
                authentication.getName());

        User updatedStudent = placementService.updateStudentProfile(
                student.getId(),
                request.branch(),
                request.cgpa()
        );

        return ResponseEntity.ok(new StudentResponse(
                updatedStudent.getId(),
                updatedStudent.getName(),
                updatedStudent.getEmail(),
                updatedStudent.getBranch(),
                updatedStudent.getCgpa()
        ));
    }
}
