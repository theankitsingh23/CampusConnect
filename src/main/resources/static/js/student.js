
"use strict";

/*
 * CampusConnect
 * Student dashboard module.
 *
 * Responsibilities:
 * - Load student profile
 * - Display placement drives
 * - Check eligibility
 * - Apply for placement drives
 * - Update academic profile
 * - Display application history
 */

(() => {

    const app = window.CampusConnect;


    // ==========================================
    // DOM ELEMENTS
    // ==========================================

    const profileForm = document.getElementById("profileForm");

    const profName = document.getElementById("profName");
    const profEmail = document.getElementById("profEmail");
    const profBranch = document.getElementById("profBranch");
    const profCgpa = document.getElementById("profCgpa");

    const profileSubmitBtn = document.getElementById("profileSubmitBtn");

    const studentDriveCount = document.getElementById("studentDriveCount");
    const studentDrivesList = document.getElementById("studentDrivesList");

    const studentAppsTable = document.getElementById("studentAppsTable");


    // ==========================================
    // FORMATTING HELPERS
    // ==========================================

    function formatPackage(value) {

        const amount = Number(value);

        if (!Number.isFinite(amount)) {
            return "N/A";
        }

        return `${amount.toLocaleString("en-IN", {
            maximumFractionDigits: 2
        })} LPA`;
    }


    function formatCgpa(value) {

        const cgpa = Number(value);

        if (!Number.isFinite(cgpa)) {
            return "N/A";
        }

        return cgpa.toFixed(2);
    }


    function createElement(tag, className = "", text = "") {

        const element = document.createElement(tag);

        if (className) {
            element.className = className;
        }

        if (text !== "") {
            element.textContent = text;
        }

        return element;
    }


    // ==========================================
    // PROFILE MANAGEMENT
    // ==========================================

    function populateProfile(user) {

        profName.value = user.name || "";
        profEmail.value = user.email || "";
        profBranch.value = user.branch || "";

        profCgpa.value = user.cgpa ?? "";
    }


    async function handleProfileUpdate(event) {

        event.preventDefault();

        const payload = {
            branch: profBranch.value.trim(),
            cgpa: Number(profCgpa.value)
        };

        app.setButtonLoading(
            profileSubmitBtn,
            true,
            "Updating profile..."
        );

        try {

            const updatedStudent = await app.apiRequest(
                "/api/student/profile",
                {
                    method: "PUT",
                    body: payload
                }
            );

            // Update the currently stored user information.
            const currentUser = app.getCurrentUser();

            if (currentUser) {
                Object.assign(currentUser, updatedStudent);
            }

            populateProfile(updatedStudent);

            app.showToast(
                "Academic profile updated successfully.",
                "success"
            );

            // CGPA changes can affect placement eligibility.
            await loadStudentData();

        } catch (error) {

            console.error("Profile update error:", error);

            app.showToast(
                error.message || "Unable to update your profile.",
                "error"
            );

        } finally {

            app.setButtonLoading(profileSubmitBtn, false);
        }
    }


    // ==========================================
    // PLACEMENT DRIVE CARD
    // ==========================================

    function createDriveCard(drive) {

        const card = createElement("article", "drive-card");

        // Company name.
        const companyName = createElement(
            "h3",
            "text-xl font-bold text-slate-900",
            drive.companyName || "Unknown Company"
        );

        // Job role.
        const roleTitle = createElement(
            "p",
            "mt-1 text-sm font-medium text-indigo-600",
            drive.roleTitle || "Position not specified"
        );

        // Package.
        const packageInfo = createElement(
            "p",
            "text-sm text-slate-700",
            `Package: ${formatPackage(drive.packageLpa)}`
        );

        // Minimum CGPA.
        const cgpaInfo = createElement(
            "p",
            "text-sm text-slate-700",
            `Minimum CGPA: ${formatCgpa(drive.minCgpa)}`
        );

        // Deadline.
        const deadlineInfo = createElement(
            "p",
            "text-sm text-slate-700",
            `Deadline: ${app.formatDate(drive.deadline)}`
        );

        // Description.
        const description = createElement(
            "p",
            "mt-3 text-sm leading-relaxed text-slate-500",
            drive.description || "No additional description provided."
        );

        // Eligibility badge.
        const eligibilityBadge = createElement(
            "span",
            "status-badge"
        );

        if (drive.applied) {

            eligibilityBadge.classList.add("status-shortlisted");
            eligibilityBadge.textContent = "Already Applied";

        } else if (drive.eligible) {

            eligibilityBadge.classList.add("status-applied");
            eligibilityBadge.textContent = "Eligible";

        } else {

            eligibilityBadge.classList.add("status-rejected");
            eligibilityBadge.textContent = "Not Eligible";
        }

        // Card header.
        const header = createElement("div", "mb-4");

        header.append(
            companyName,
            roleTitle
        );

        // Drive details.
        const details = createElement("div", "space-y-2");

        details.append(
            packageInfo,
            cgpaInfo,
            deadlineInfo
        );

        // Status and action section.
        const footer = createElement(
            "div",
            "mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4"
        );

        footer.appendChild(eligibilityBadge);

        const applyButton = createElement(
            "button",
            "primary-btn",
            drive.applied
                ? "Application Submitted"
                : "Apply Now"
        );

        applyButton.type = "button";

        applyButton.disabled = Boolean(
            drive.applied || !drive.eligible
        );

        if (applyButton.disabled) {
            applyButton.setAttribute("aria-disabled", "true");
        } else {
            applyButton.addEventListener("click", () => {
                handleApply(drive, applyButton);
            });
        }

        footer.appendChild(applyButton);

        card.append(
            header,
            details,
            description,
            footer
        );

        return card;
    }


    // ==========================================
    // LOAD PLACEMENT DRIVES
    // ==========================================

    function renderDrives(drives) {

        studentDrivesList.replaceChildren();

        studentDriveCount.textContent =
            `${drives.length} ${drives.length === 1 ? "Drive" : "Drives"}`;

        if (!drives.length) {

            const emptyState = createElement(
                "div",
                "empty-state md:col-span-2 xl:col-span-3",
                "No placement drives are currently available."
            );

            studentDrivesList.appendChild(emptyState);

            return;
        }

        drives.forEach(drive => {

            studentDrivesList.appendChild(
                createDriveCard(drive)
            );
        });
    }


    // ==========================================
    // APPLY FOR PLACEMENT DRIVE
    // ==========================================

    async function handleApply(drive, button) {

        if (!drive || !drive.id) {
            return;
        }

        if (drive.applied || !drive.eligible) {
            return;
        }

        const confirmed = window.confirm(
            `Are you sure you want to apply for ${drive.roleTitle} at ${drive.companyName}?`
        );

        if (!confirmed) {
            return;
        }

        app.setButtonLoading(
            button,
            true,
            "Applying..."
        );

        try {

            await app.apiRequest(
                `/api/student/drives/${encodeURIComponent(drive.id)}/apply`,
                {
                    method: "POST"
                }
            );

            // Immediately update the current drive object.
            drive.applied = true;

            app.showToast(
                "Your application has been submitted successfully.",
                "success"
            );

            // Refresh drives and application history.
            try {

                await loadStudentData();

            } catch (refreshError) {

                console.error(
                    "Application refresh error:",
                    refreshError
                );

                app.showToast(
                    "Application submitted, but the dashboard could not refresh. Reload the page.",
                    "info"
                );
            }

        } catch (error) {

            console.error("Application submission error:", error);

            app.showToast(
                error.message || "Unable to submit your application.",
                "error"
            );

        } finally {

            app.setButtonLoading(button, false);
        }
    }


    // ==========================================
    // APPLICATION STATUS BADGE
    // ==========================================

    function createStatusBadge(status) {

        const normalizedStatus = String(status || "")
            .toUpperCase();

        const badge = createElement(
            "span",
            "status-badge"
        );

        switch (normalizedStatus) {

            case "APPLIED":

                badge.classList.add("status-applied");
                badge.textContent = "Applied";
                break;

            case "SHORTLISTED":

                badge.classList.add("status-shortlisted");
                badge.textContent = "Shortlisted";
                break;

            case "REJECTED":

                badge.classList.add("status-rejected");
                badge.textContent = "Rejected";
                break;

            default:

                badge.classList.add("status-applied");
                badge.textContent = normalizedStatus || "Unknown";
        }

        return badge;
    }


    // ==========================================
    // APPLICATION HISTORY TABLE
    // ==========================================

    function renderApplications(applications) {

        studentAppsTable.replaceChildren();

        if (!applications.length) {

            const row = createElement("tr");

            const cell = createElement(
                "td",
                "px-5 py-8 text-center text-slate-400",
                "You haven't applied to any placement drives yet."
            );

            cell.colSpan = 4;

            row.appendChild(cell);

            studentAppsTable.appendChild(row);

            return;
        }

        applications.forEach(application => {

            const row = createElement("tr");

            // Company.
            const companyCell = createElement(
                "td",
                "px-5 py-4 font-semibold text-slate-800",
                application.companyName || "N/A"
            );

            // Role.
            const roleCell = createElement(
                "td",
                "px-5 py-4 text-slate-600",
                application.roleTitle || "N/A"
            );

            // Applied date.
            const dateCell = createElement(
                "td",
                "px-5 py-4 text-slate-600",
                app.formatDateTime(application.appliedAt)
            );

            // Application status.
            const statusCell = createElement(
                "td",
                "px-5 py-4"
            );

            statusCell.appendChild(
                createStatusBadge(application.status)
            );

            row.append(
                companyCell,
                roleCell,
                dateCell,
                statusCell
            );

            studentAppsTable.appendChild(row);
        });
    }


    // ==========================================
    // LOAD STUDENT DATA
    // ==========================================

    async function loadStudentData() {

        studentDrivesList.setAttribute("aria-busy", "true");
        studentAppsTable.setAttribute("aria-busy", "true");

        try {

            const [drives, applications] = await Promise.all([

                app.apiRequest("/api/student/drives"),

                app.apiRequest("/api/student/applications")

            ]);

            /*
             * IMPORTANT:
             *
             * Derive applied status from application history.
             * This protects the frontend even if the drives
             * response does not include the "applied" property.
             */

            const appliedDriveIds = new Set(
                applications.map(application =>
                    String(application.driveId)
                )
            );

            drives.forEach(drive => {

                drive.applied =
                    Boolean(drive.applied) ||
                    appliedDriveIds.has(String(drive.id));

            });

            renderDrives(drives);

            renderApplications(applications);

        } finally {

            studentDrivesList.setAttribute("aria-busy", "false");
            studentAppsTable.setAttribute("aria-busy", "false");
        }
    }


    // ==========================================
    // LOAD STUDENT DASHBOARD
    // ==========================================

    async function loadStudentDashboard(user) {

        populateProfile(user);

        await loadStudentData();
    }


    // ==========================================
    // EVENT LISTENERS
    // ==========================================

    profileForm.addEventListener(
        "submit",
        handleProfileUpdate
    );


    // ==========================================
    // EXPOSE DASHBOARD LOADER
    // app.js calls this after authentication.
    // ==========================================

    app.loadStudentDashboard = loadStudentDashboard;


})();
