
package com.campusconnect.controller;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.campusconnect.entity.Application;
import com.campusconnect.entity.ApplicationStatus;
import com.campusconnect.entity.Drive;
import com.campusconnect.service.PlacementService;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

@RestController
@RequestMapping("/api/coordinator")
public class CoordinatorController {

    private final PlacementService placementService;

    public CoordinatorController(PlacementService placementService) {
        this.placementService = placementService;
    }

    // Request DTO for creating a placement drive
    public record DriveRequest(
            @NotBlank @Size(max = 150) String companyName,
            @NotBlank @Size(max = 150) String roleTitle,
            @NotNull @DecimalMin("0.0") Double packageLpa,
            @NotNull @DecimalMin("0.0") @DecimalMax("10.0") Double minCgpa,
            @NotNull LocalDate deadline,
            @Size(max = 2000) String description
    ) {}

    // Request DTO for updating an application status
    public record StatusUpdateRequest(
            @NotNull ApplicationStatus status
    ) {}

    // Safe response DTO for placement drives
    public record DriveResponse(
            Long id,
            String companyName,
            String roleTitle,
            Double packageLpa,
            Double minCgpa,
            LocalDate deadline,
            String description
    ) {}

    // Safe response DTO for applicants
    public record ApplicantResponse(
            Long applicationId,
            Long studentId,
            String studentName,
            String email,
            String branch,
            Double cgpa,
            String status,
            LocalDateTime appliedAt
    ) {}

    // Get coordinator dashboard statistics
    @GetMapping("/dashboard")
    public ResponseEntity<Map<String, Object>> getDashboard() {
        return ResponseEntity.ok(
                placementService.getDashboardStats()
        );
    }

    // Get all placement drives
    @GetMapping("/drives")
    @Transactional(readOnly = true)
    public ResponseEntity<List<DriveResponse>> getDrives() {

        List<DriveResponse> drives = placementService.getAllDrives()
                .stream()
                .map(this::toDriveResponse)
                .toList();

        return ResponseEntity.ok(drives);
    }

    // Create a new placement drive
    @PostMapping("/drives")
    public ResponseEntity<DriveResponse> createDrive(
            @Valid @RequestBody DriveRequest request) {

        if (request.deadline().isBefore(LocalDate.now())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Deadline cannot be in the past"
            );
        }

        Drive drive = new Drive();

        drive.setCompanyName(request.companyName().trim());
        drive.setRoleTitle(request.roleTitle().trim());
        drive.setPackageLpa(request.packageLpa());
        drive.setMinCgpa(request.minCgpa());
        drive.setDeadline(request.deadline());

        drive.setDescription(
                request.description() == null
                        ? ""
                        : request.description().trim()
        );

        Drive savedDrive = placementService.createDrive(drive);

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(toDriveResponse(savedDrive));
    }

    // Delete a placement drive
    @DeleteMapping("/drives/{driveId}")
    public ResponseEntity<Map<String, String>> deleteDrive(
            @PathVariable Long driveId) {

        placementService.deleteDrive(driveId);

        return ResponseEntity.ok(
                Map.of("message", "Placement drive deleted successfully")
        );
    }

    // Get all applicants for a particular drive
    @GetMapping("/drives/{driveId}/applicants")
    @Transactional(readOnly = true)
    public ResponseEntity<List<ApplicantResponse>> getApplicants(
            @PathVariable Long driveId) {

        List<ApplicantResponse> applicants =
                placementService.getDriveApplicants(driveId)
                        .stream()
                        .map(application -> new ApplicantResponse(
                                application.getId(),
                                application.getStudent().getId(),
                                application.getStudent().getName(),
                                application.getStudent().getEmail(),
                                application.getStudent().getBranch(),
                                application.getStudent().getCgpa(),
                                application.getStatus().name(),
                                application.getAppliedAt()
                        ))
                        .toList();

        return ResponseEntity.ok(applicants);
    }

    // Update an applicant's status
    @PatchMapping("/applications/{applicationId}/status")
    public ResponseEntity<Map<String, String>> updateApplicationStatus(
            @PathVariable Long applicationId,
            @Valid @RequestBody StatusUpdateRequest request) {

        Application updatedApplication =
                placementService.updateApplicationStatus(
                        applicationId,
                        request.status()
                );

        return ResponseEntity.ok(
                Map.of(
                        "message", "Application status updated successfully",
                        "status", updatedApplication.getStatus().name()
                )
        );
    }

    // Convert Drive entity into a safe response DTO
    private DriveResponse toDriveResponse(Drive drive) {
        return new DriveResponse(
                drive.getId(),
                drive.getCompanyName(),
                drive.getRoleTitle(),
                drive.getPackageLpa(),
                drive.getMinCgpa(),
                drive.getDeadline(),
                drive.getDescription()
        );
    }
}
