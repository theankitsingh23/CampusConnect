
"use strict";

/*
 * CampusConnect
 * Coordinator dashboard module.
 *
 * Responsibilities:
 * - Display dashboard statistics
 * - Create placement drives
 * - Display and manage placement drives
 * - Delete placement drives
 * - View applicants
 * - Update application statuses
 */

(() => {

    const app = window.CampusConnect;


    // ==========================================
    // DOM ELEMENTS
    // ==========================================

    const coordStats = document.getElementById("coordStats");

    const createDriveForm = document.getElementById("createDriveForm");
    const createDriveSubmitBtn = document.getElementById("createDriveSubmitBtn");

    const dCompany = document.getElementById("dCompany");
    const dRole = document.getElementById("dRole");
    const dPackage = document.getElementById("dPackage");
    const dCgpa = document.getElementById("dCgpa");
    const dDeadline = document.getElementById("dDeadline");
    const dDesc = document.getElementById("dDesc");

    const coordinatorDriveCount = document.getElementById("coordinatorDriveCount");
    const coordDrivesList = document.getElementById("coordDrivesList");

    const applicantsSection = document.getElementById("applicantsSection");
    const applicantsTitle = document.getElementById("applicantsTitle");
    const closeApplicantsBtn = document.getElementById("closeApplicantsBtn");
    const applicantsTable = document.getElementById("applicantsTable");


    // ==========================================
    // HELPERS
    // ==========================================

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


    function getTodayLocalDate() {

        const today = new Date();

        const year = today.getFullYear();

        const month = String(today.getMonth() + 1).padStart(2, "0");

        const day = String(today.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
    }


    // Set minimum deadline using local time.
    dDeadline.min = getTodayLocalDate();


    // ==========================================
    // DASHBOARD STATISTICS
    // ==========================================

    function createStatCard(label, value) {

        const card = createElement("div", "stat-card");

        const statLabel = createElement(
            "p",
            "stat-label",
            label
        );

        const statValue = createElement(
            "p",
            "stat-value",
            String(value ?? 0)
        );

        card.append(statLabel, statValue);

        return card;
    }


    function renderDashboardStats(stats) {

        coordStats.replaceChildren();

        const statItems = [
            { label: "Total Drives", value: stats.totalDrives },
            { label: "Applications", value: stats.totalApplications },
            { label: "Applied", value: stats.applied },
            { label: "Shortlisted", value: stats.shortlisted },
            { label: "Rejected", value: stats.rejected }
        ];

        statItems.forEach(item => {
            coordStats.appendChild(
                createStatCard(item.label, item.value)
            );
        });
    }


    // ==========================================
    // APPLICATION STATUS BADGE
    // ==========================================

    function createStatusBadge(status) {

        const normalizedStatus = String(status || "").toUpperCase();

        const badge = createElement("span", "status-badge");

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
    // PLACEMENT DRIVE CARD
    // ==========================================

    function createDriveCard(drive) {

        const card = createElement("article", "drive-card");

        const heading = createElement("div");

        const company = createElement(
            "h3",
            "text-xl font-bold text-slate-900",
            drive.companyName || "Unknown Company"
        );

        const role = createElement(
            "p",
            "mt-1 text-sm font-medium text-indigo-600",
            drive.roleTitle || "Position not specified"
        );

        heading.append(company, role);


        // Drive details.
        const details = createElement(
            "div",
            "mt-4 grid gap-2 text-sm text-slate-600 sm:grid-cols-2"
        );

        details.append(
            createElement(
                "p",
                "",
                `Package: ${formatPackage(drive.packageLpa)}`
            ),

            createElement(
                "p",
                "",
                `Minimum CGPA: ${formatCgpa(drive.minCgpa)}`
            ),

            createElement(
                "p",
                "",
                `Deadline: ${app.formatDate(drive.deadline)}`
            )
        );


        // Description.
        const description = createElement(
            "p",
            "mt-3 text-sm leading-relaxed text-slate-500",
            drive.description || "No additional description provided."
        );


        // Action buttons.
        const actions = createElement(
            "div",
            "mt-5 flex flex-wrap gap-3 border-t border-slate-100 pt-4"
        );


        const applicantsButton = createElement(
            "button",
            "action-btn action-btn-secondary",
            "View Applicants"
        );

        applicantsButton.type = "button";

        applicantsButton.addEventListener("click", () => {
            loadApplicants(drive);
        });


        const deleteButton = createElement(
            "button",
            "action-btn action-btn-danger",
            "Delete Drive"
        );

        deleteButton.type = "button";

        deleteButton.addEventListener("click", () => {
            handleDeleteDrive(drive, deleteButton);
        });


        actions.append(applicantsButton, deleteButton);

        card.append(heading, details, description, actions);

        return card;
    }


    // ==========================================
    // RENDER PLACEMENT DRIVES
    // ==========================================

    function renderDrives(drives) {

        coordDrivesList.replaceChildren();

        coordinatorDriveCount.textContent =
            `${drives.length} ${drives.length === 1 ? "Drive" : "Drives"}`;


        if (!drives.length) {

            coordDrivesList.appendChild(
                createElement(
                    "div",
                    "empty-state",
                    "No placement drives have been created yet."
                )
            );

            return;
        }


        drives.forEach(drive => {
            coordDrivesList.appendChild(createDriveCard(drive));
        });
    }


    // ==========================================
    // LOAD COORDINATOR DASHBOARD DATA
    // ==========================================

    async function loadCoordinatorData() {

        coordStats.setAttribute("aria-busy", "true");
        coordDrivesList.setAttribute("aria-busy", "true");

        try {

            const [stats, drives] = await Promise.all([

                app.apiRequest("/api/coordinator/dashboard"),

                app.apiRequest("/api/coordinator/drives")

            ]);

            renderDashboardStats(stats);
            renderDrives(drives);

        } finally {

            coordStats.setAttribute("aria-busy", "false");
            coordDrivesList.setAttribute("aria-busy", "false");
        }
    }


    // ==========================================
    // CREATE PLACEMENT DRIVE
    // ==========================================

    async function handleCreateDrive(event) {

        event.preventDefault();

        const payload = {

            companyName: dCompany.value.trim(),

            roleTitle: dRole.value.trim(),

            packageLpa: Number(dPackage.value),

            minCgpa: Number(dCgpa.value),

            deadline: dDeadline.value,

            description: dDesc.value.trim()

        };


        app.setButtonLoading(
            createDriveSubmitBtn,
            true,
            "Publishing..."
        );


        try {

            await app.apiRequest("/api/coordinator/drives", {
                method: "POST",
                body: payload
            });


            createDriveForm.reset();

            dDeadline.min = getTodayLocalDate();

            app.showToast(
                "Placement drive published successfully.",
                "success"
            );


            await loadCoordinatorData();

        } catch (error) {

            console.error("Create drive error:", error);

            app.showToast(
                error.message || "Unable to create placement drive.",
                "error"
            );

        } finally {

            app.setButtonLoading(createDriveSubmitBtn, false);
        }
    }


    // ==========================================
    // DELETE PLACEMENT DRIVE
    // ==========================================

    async function handleDeleteDrive(drive, button) {

        if (!drive || !drive.id) {
            return;
        }


        const confirmed = window.confirm(
            `Are you sure you want to delete the placement drive for ${drive.companyName} (${drive.roleTitle})?`
        );

        if (!confirmed) {
            return;
        }


        app.setButtonLoading(button, true, "Deleting...");


        try {

            await app.apiRequest(
                `/api/coordinator/drives/${encodeURIComponent(drive.id)}`,
                {
                    method: "DELETE"
                }
            );


            if (applicantsSection.dataset.driveId === String(drive.id)) {
                closeApplicants();
            }


            app.showToast(
                "Placement drive deleted successfully.",
                "success"
            );


            await loadCoordinatorData();

        } catch (error) {

            console.error("Delete drive error:", error);

            app.showToast(
                error.message || "Unable to delete placement drive.",
                "error"
            );

        } finally {

            app.setButtonLoading(button, false);
        }
    }


    // ==========================================
    // VIEW APPLICANTS
    // ==========================================

    async function loadApplicants(drive) {

        if (!drive || !drive.id) {
            return;
        }


        applicantsTitle.textContent =
            `Applicants: ${drive.companyName} - ${drive.roleTitle}`;

        applicantsSection.dataset.driveId = String(drive.id);

        applicantsSection.classList.remove("hidden");

        applicantsTable.replaceChildren();

        applicantsTable.appendChild(
            createTableMessage("Loading applicants...")
        );


        applicantsSection.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });


        try {

            const applicants = await app.apiRequest(
                `/api/coordinator/drives/${encodeURIComponent(drive.id)}/applicants`
            );


            // Ignore stale responses if another drive was selected.
            if (applicantsSection.dataset.driveId !== String(drive.id)) {
                return;
            }


            renderApplicants(applicants);

        } catch (error) {

            console.error("Load applicants error:", error);

            applicantsTable.replaceChildren();

            applicantsTable.appendChild(
                createTableMessage(
                    error.message || "Unable to load applicants."
                )
            );

            app.showToast(
                error.message || "Unable to load applicants.",
                "error"
            );
        }
    }


    // ==========================================
    // APPLICANT TABLE MESSAGE
    // ==========================================

    function createTableMessage(message) {

        const row = createElement("tr");

        const cell = createElement(
            "td",
            "px-5 py-8 text-center text-slate-400",
            message
        );

        cell.colSpan = 5;

        row.appendChild(cell);

        return row;
    }


    // ==========================================
    // RENDER APPLICANTS
    // ==========================================

    function renderApplicants(applicants) {

        applicantsTable.replaceChildren();


        if (!applicants.length) {

            applicantsTable.appendChild(
                createTableMessage(
                    "No students have applied to this placement drive yet."
                )
            );

            return;
        }


        applicants.forEach(applicant => {

            const row = createElement("tr");


            // Student name and email.
            const studentCell = createElement("td", "px-5 py-4");

            const studentName = createElement(
                "p",
                "font-semibold text-slate-800",
                applicant.studentName || "Unknown Student"
            );

            const studentEmail = createElement(
                "p",
                "mt-1 text-xs text-slate-500",
                applicant.email || "N/A"
            );

            studentCell.append(studentName, studentEmail);


            // Branch.
            const branchCell = createElement(
                "td",
                "px-5 py-4 text-slate-600",
                applicant.branch || "N/A"
            );


            // CGPA.
            const cgpaCell = createElement(
                "td",
                "px-5 py-4 font-medium text-slate-700",
                formatCgpa(applicant.cgpa)
            );


            // Current status.
            const statusCell = createElement("td", "px-5 py-4");

            statusCell.appendChild(
                createStatusBadge(applicant.status)
            );


            // Status update controls.
            const actionsCell = createElement("td", "px-5 py-4");

            const actions = createElement(
                "div",
                "flex min-w-[190px] items-center gap-2"
            );


            const statusSelect = createElement(
                "select",
                "applicant-select"
            );

            statusSelect.setAttribute(
                "aria-label",
                `Update status for ${applicant.studentName || "student"}`
            );


            const statuses = [
                { value: "APPLIED", label: "Applied" },
                { value: "SHORTLISTED", label: "Shortlisted" },
                { value: "REJECTED", label: "Rejected" }
            ];


            statuses.forEach(status => {

                const option = createElement(
                    "option",
                    "",
                    status.label
                );

                option.value = status.value;

                statusSelect.appendChild(option);
            });


            statusSelect.value = applicant.status;


            const updateButton = createElement(
                "button",
                "action-btn action-btn-primary",
                "Update"
            );

            updateButton.type = "button";


            updateButton.addEventListener("click", () => {

                handleStatusUpdate(
                    applicant,
                    statusSelect,
                    updateButton
                );

            });


            actions.append(statusSelect, updateButton);

            actionsCell.appendChild(actions);


            row.append(
                studentCell,
                branchCell,
                cgpaCell,
                statusCell,
                actionsCell
            );


            applicantsTable.appendChild(row);
        });
    }


    // ==========================================
    // UPDATE APPLICATION STATUS
    // ==========================================

    async function handleStatusUpdate(
        applicant,
        statusSelect,
        updateButton
    ) {

        if (!applicant || !applicant.applicationId) {
            return;
        }


        const newStatus = statusSelect.value;

        const currentStatus = String(applicant.status).toUpperCase();


        if (newStatus === currentStatus) {

            app.showToast(
                "The application already has this status.",
                "info"
            );

            return;
        }


        app.setButtonLoading(
            updateButton,
            true,
            "Updating..."
        );

        statusSelect.disabled = true;


        try {

            await app.apiRequest(
                `/api/coordinator/applications/${encodeURIComponent(applicant.applicationId)}/status`,
                {
                    method: "PATCH",
                    body: {
                        status: newStatus
                    }
                }
            );


            app.showToast(
                `Application status updated to ${newStatus}.`,
                "success"
            );


            const currentDriveId = applicantsSection.dataset.driveId;


            await Promise.all([

                loadCoordinatorData(),

                reloadCurrentApplicants(currentDriveId)

            ]);

        } catch (error) {

            console.error("Status update error:", error);

            app.showToast(
                error.message || "Unable to update application status.",
                "error"
            );

        } finally {

            statusSelect.disabled = false;

            app.setButtonLoading(updateButton, false);
        }
    }


    // ==========================================
    // REFRESH CURRENT APPLICANTS
    // ==========================================

    async function reloadCurrentApplicants(driveId) {

        if (!driveId) {
            return;
        }


        const applicants = await app.apiRequest(
            `/api/coordinator/drives/${encodeURIComponent(driveId)}/applicants`
        );


        // Do not replace the table if another drive is selected.
        if (applicantsSection.dataset.driveId !== String(driveId)) {
            return;
        }


        renderApplicants(applicants);
    }


    // ==========================================
    // CLOSE APPLICANTS SECTION
    // ==========================================

    function closeApplicants() {

        applicantsSection.classList.add("hidden");

        delete applicantsSection.dataset.driveId;

        applicantsTable.replaceChildren();
    }


    // ==========================================
    // LOAD COORDINATOR DASHBOARD
    // ==========================================

    async function loadCoordinatorDashboard() {

        await loadCoordinatorData();
    }


    // ==========================================
    // EVENT LISTENERS
    // ==========================================

    createDriveForm.addEventListener(
        "submit",
        handleCreateDrive
    );


    closeApplicantsBtn.addEventListener(
        "click",
        closeApplicants
    );


    // ==========================================
    // EXPOSE DASHBOARD LOADER
    // ==========================================

    app.loadCoordinatorDashboard = loadCoordinatorDashboard;


})();
