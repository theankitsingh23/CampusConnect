package com.campusconnect.service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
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

    @Transactional
    public Application updateApplicationEvaluation(
            Long applicationId, Integer rating, String notes) {

        Application application = applicationRepository.findById(applicationId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Application not found"));

        if (rating != null && (rating < 0 || rating > 5)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Rating must be between 0 and 5");
        }

        if (notes != null && notes.length() > 1000) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Notes cannot exceed 1000 characters");
        }

        application.setCoordinatorRating(rating != null && rating == 0 ? null : rating);
        application.setCoordinatorNotes(notes == null ? null : notes.trim());
        return applicationRepository.save(application);
    }

    public Map<String, Object> getDashboardStats() {
        return Map.of(
                "totalStudents", userRepository.countByRole(Role.STUDENT),
                "totalDrives", driveRepository.count(),
                "totalApplications", applicationRepository.count(),
                "shortlisted", applicationRepository.countByStatus(ApplicationStatus.SHORTLISTED),
                "rejected", applicationRepository.countByStatus(ApplicationStatus.REJECTED),
                "applied", applicationRepository.countByStatus(ApplicationStatus.APPLIED)
        );
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getCoordinatorOverview() {
        List<Drive> drives = driveRepository.findAllByOrderByDeadlineAsc();
        List<Application> allApps = applicationRepository.findAllWithStudentAndDrive();
        LocalDate today = LocalDate.now();
        LocalDateTime fiveDaysAgo = LocalDateTime.now().minusDays(5);

        Map<Long, List<Application>> byDrive = new HashMap<>();
        long appliedCount = 0;
        long shortlistedCount = 0;
        long rejectedCount = 0;

        Map<String, long[]> branchMap = new HashMap<>();
        int[] cgpaBuckets = new int[4]; // <7, 7-7.99, 8-8.99, 9+

        for (Application a : allApps) {
            byDrive.computeIfAbsent(a.getDrive().getId(), k -> new ArrayList<>()).add(a);

            if (a.getStatus() == ApplicationStatus.APPLIED) appliedCount++;
            else if (a.getStatus() == ApplicationStatus.SHORTLISTED) shortlistedCount++;
            else if (a.getStatus() == ApplicationStatus.REJECTED) rejectedCount++;

            String branch = (a.getStudent().getBranch() == null || a.getStudent().getBranch().isBlank())
                    ? "Unknown"
                    : a.getStudent().getBranch().trim();
            long[] bCounts = branchMap.computeIfAbsent(branch, k -> new long[2]);
            bCounts[0]++;
            if (a.getStatus() == ApplicationStatus.SHORTLISTED) bCounts[1]++;

            Double cgpa = a.getStudent().getCgpa();
            if (cgpa != null) {
                if (cgpa < 7.0) cgpaBuckets[0]++;
                else if (cgpa < 8.0) cgpaBuckets[1]++;
                else if (cgpa < 9.0) cgpaBuckets[2]++;
                else cgpaBuckets[3]++;
            }
        }

        List<Map<String, Object>> driveSummaries = new ArrayList<>();
        List<Map<String, Object>> alerts = new ArrayList<>();

        for (Drive d : drives) {
            List<Application> list = byDrive.getOrDefault(d.getId(), List.of());
            long dApp = list.stream().filter(a -> a.getStatus() == ApplicationStatus.APPLIED).count();
            long dShort = list.stream().filter(a -> a.getStatus() == ApplicationStatus.SHORTLISTED).count();
            long dRej = list.stream().filter(a -> a.getStatus() == ApplicationStatus.REJECTED).count();
            long stale = list.stream()
                    .filter(a -> a.getStatus() == ApplicationStatus.APPLIED
                            && a.getAppliedAt() != null
                            && a.getAppliedAt().isBefore(fiveDaysAgo))
                    .count();

            Map<String, Object> summary = new LinkedHashMap<>();
            summary.put("id", d.getId());
            summary.put("companyName", d.getCompanyName());
            summary.put("roleTitle", d.getRoleTitle());
            summary.put("packageLpa", d.getPackageLpa());
            summary.put("minCgpa", d.getMinCgpa());
            summary.put("deadline", d.getDeadline());
            summary.put("description", d.getDescription());
            summary.put("applicantCount", list.size());
            summary.put("appliedCount", dApp);
            summary.put("shortlistedCount", dShort);
            summary.put("rejectedCount", dRej);
            driveSummaries.add(summary);

            long daysLeft = ChronoUnit.DAYS.between(today, d.getDeadline());
            if (daysLeft >= 0 && daysLeft <= 3 && list.isEmpty()) {
                alerts.add(Map.of(
                        "driveId", d.getId(),
                        "tone", "warn",
                        "text", d.getCompanyName() + " (" + d.getRoleTitle() + ") closes "
                                + (daysLeft == 0 ? "today" : "in " + daysLeft + "d")
                                + " with 0 applicants."
                ));
            }
            if (stale > 0) {
                alerts.add(Map.of(
                        "driveId", d.getId(),
                        "tone", "info",
                        "text", stale + " applicant" + (stale == 1 ? "" : "s")
                                + " at " + d.getCompanyName()
                                + " waiting over 5 days for a decision."
                ));
            }
            if (daysLeft < 0 && dApp > 0) {
                alerts.add(Map.of(
                        "driveId", d.getId(),
                        "tone", "danger",
                        "text", d.getCompanyName() + " is closed with "
                                + dApp + " unreviewed candidate" + (dApp == 1 ? "" : "s") + "."
                ));
            }
        }

        List<Map<String, Object>> branchStats = branchMap.entrySet().stream()
                .sorted((a, b) -> Long.compare(b.getValue()[0], a.getValue()[0]))
                .limit(6)
                .map(e -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("branch", e.getKey());
                    m.put("total", e.getValue()[0]);
                    m.put("shortlisted", e.getValue()[1]);
                    return m;
                })
                .toList();

        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalStudents", userRepository.countByRole(Role.STUDENT));
        stats.put("totalDrives", drives.size());
        stats.put("totalApplications", allApps.size());
        stats.put("applied", appliedCount);
        stats.put("shortlisted", shortlistedCount);
        stats.put("rejected", rejectedCount);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("stats", stats);
        result.put("drives", driveSummaries);
        result.put("branchStats", branchStats);
        result.put("cgpaBuckets", List.of(
                Map.of("label", "< 7.0", "count", cgpaBuckets[0]),
                Map.of("label", "7.0-7.9", "count", cgpaBuckets[1]),
                Map.of("label", "8.0-8.9", "count", cgpaBuckets[2]),
                Map.of("label", "9.0+", "count", cgpaBuckets[3])
        ));
        result.put("alerts", alerts);
        return result;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getPublicSummary() {
        LocalDate today = LocalDate.now();
        List<Drive> activeDrives = driveRepository.findAllByOrderByDeadlineAsc().stream()
                .filter(d -> !d.getDeadline().isBefore(today))
                .toList();

        List<Map<String, Object>> featured = activeDrives.stream()
                .sorted(Comparator.comparing(Drive::getPackageLpa).reversed())
                .limit(4)
                .map(d -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("companyName", d.getCompanyName());
                    m.put("roleTitle", d.getRoleTitle());
                    m.put("packageLpa", d.getPackageLpa());
                    m.put("minCgpa", d.getMinCgpa());
                    m.put("deadline", d.getDeadline());
                    return m;
                })
                .toList();

        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalStudents", userRepository.countByRole(Role.STUDENT));
        stats.put("activeDrives", activeDrives.size());
        stats.put("totalApplications", applicationRepository.count());
        stats.put("shortlisted", applicationRepository.countByStatus(ApplicationStatus.SHORTLISTED));

        return Map.of(
                "stats", stats,
                "featuredDrives", featured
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
