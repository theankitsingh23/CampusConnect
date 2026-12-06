"use strict";

/*
 * CampusConnect v7 — Coordinator ATS & Command Center
 * Single-query consolidated overview (/api/coordinator/overview),
 * MySQL-persisted candidate evaluations (PATCH /evaluation),
 * CSV formula-injection-safe exports, debounced search, Kanban + Table ATS.
 */

(() => {
    const app = window.CampusConnect;
    const $ = id => document.getElementById(id);
    const esc = app.esc;

    const COLS = [
        { key: "APPLIED", label: "Applied", action: "Applied" },
        { key: "SHORTLISTED", label: "Shortlisted", action: "Shortlist" },
        { key: "REJECTED", label: "Rejected", action: "Reject" }
    ];

    const DRIVE_TEMPLATES = {
        sde: {
            role: "Software Development Engineer (SDE-1)", pkg: 12.5, cgpa: 7.5,
            desc: "Tech Stack: Java / Spring Boot, React or TypeScript, MySQL.\nProcess: Online DSA Assessment -> 2 Technical Rounds -> HR.\nLocation: Bengaluru / Hybrid."
        },
        data: {
            role: "Data Analyst", pkg: 8.5, cgpa: 7.0,
            desc: "Skills: Python, SQL, Power BI / Tableau, Statistical Analysis.\nProcess: Aptitude + SQL Test -> Business Case Study -> Hiring Manager."
        },
        get: {
            role: "Graduate Engineer Trainee (GET)", pkg: 6.0, cgpa: 6.5,
            desc: "Structured 6-month engineering rotation across backend, QA, and cloud infrastructure.\nOpen to final-year B.Tech students with zero active backlogs."
        },
        cloud: {
            role: "Cloud & DevOps Engineer", pkg: 11.0, cgpa: 7.0,
            desc: "Skills: Linux, Docker, Kubernetes, CI/CD, AWS/GCP Fundamentals.\nProcess: Technical Screening -> Infrastructure Troubleshooting -> HR."
        }
    };

    const VIEW_META = {
        overview: { title: "Placement Desk", sub: "Operational alerts, KPIs & quick actions" },
        drives: { title: "Manage Drives", sub: "Create, clone & monitor recruitment drives" },
        pipeline: { title: "Applicant Pipeline", sub: "Kanban ATS, MySQL evaluations, bulk actions & CSV export" },
        analytics: { title: "Analytics Studio", sub: "Funnel conversion, branch depth & CGPA bands" }
    };

    const ICONS = {
        overview: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/></svg>`,
        drives: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="20" height="14" x="2" y="7" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>`,
        pipeline: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="6" height="18" x="3" y="3" rx="1"/><rect width="6" height="12" x="10" y="3" rx="1"/><rect width="6" height="15" x="17" y="3" rx="1"/></svg>`,
        analytics: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/></svg>`
    };

    let activeView = "overview";
    let pipeView = "kanban";
    let drives = [];
    let statsCache = {};
    let branchStats = [];
    let cgpaBuckets = [];
    let alertsCache = [];
    let currentDriveId = null;
    let board = [];
    let selectedAppIds = new Set();

    const todayStr = () => {
        const t = new Date();
        return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
    };
    const daysLeft = d => Math.ceil((new Date(`${d}T00:00:00`) - new Date().setHours(0, 0, 0, 0)) / 864e5);
    const formatLpa = v => Number(v).toLocaleString("en-IN", { maximumFractionDigits: 2 });

    if ($("dDeadline")) $("dDeadline").min = todayStr();

    // ==========================================
    // SIDEBAR & VIEW SWITCHING
    // ==========================================
    function renderCoordinatorNav() {
        app.renderSidebarNav([
            {
                title: "Placement Office",
                items: [
                    { key: "overview", label: "Overview", icon: ICONS.overview, badge: alertsCache.length || undefined },
                    { key: "drives", label: "All Drives", icon: ICONS.drives, badge: drives.length },
                    { key: "pipeline", label: "Applicant Pipeline", icon: ICONS.pipeline, badge: statsCache.applied || 0 },
                    { key: "analytics", label: "Analytics Studio", icon: ICONS.analytics }
                ]
            }
        ], activeView, switchView);

        app.setSidebarContextPill("Active Drives", String(drives.filter(d => daysLeft(d.deadline) >= 0).length));
    }

    function switchView(view) {
        if (!VIEW_META[view]) view = "overview";
        activeView = view;
        $("coPanelOverview").classList.toggle("hidden", view !== "overview");
        $("coPanelDrives").classList.toggle("hidden", view !== "drives");
        $("coPanelPipeline").classList.toggle("hidden", view !== "pipeline");
        $("coPanelAnalytics").classList.toggle("hidden", view !== "analytics");

        app.setTopbarHeader(VIEW_META[view].title, VIEW_META[view].sub);
        renderCoordinatorNav();

        if (view === "pipeline" && drives.length && !currentDriveId) {
            selectPipelineDrive(drives[0].id);
        }
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    document.querySelectorAll("[data-co-jump]").forEach(btn => {
        btn.addEventListener("click", () => switchView(btn.dataset.coJump));
    });

    // ==========================================
    // EXECUTIVE KPIs & OPERATIONAL ALERTS
    // ==========================================
    function renderStats(s) {
        statsCache = s || {};
        const totalApps = Number(s.totalApplications) || 0;
        const shortlisted = Number(s.shortlisted) || 0;
        const rate = totalApps ? Math.round((shortlisted / totalApps) * 100) : 0;

        const kpis = [
            { label: "Total Students", val: s.totalStudents || 0, suffix: "", sub: "Registered candidates", color: "var(--accent)" },
            { label: "Total Drives", val: s.totalDrives || 0, suffix: "", sub: `${drives.filter(d => daysLeft(d.deadline) >= 0).length} currently active`, color: "var(--ink)" },
            { label: "Applications", val: totalApps, suffix: "", sub: `${s.applied || 0} pending review`, color: "var(--ochre)" },
            { label: "Shortlisted", val: shortlisted, suffix: "", sub: "Moved forward", color: "var(--teal)" },
            { label: "Shortlist Rate", val: rate, suffix: "%", sub: `${s.rejected || 0} rejected`, color: "var(--teal)" }
        ];

        $("coordStats").innerHTML = kpis.map(k => `
            <div class="kpi-card" style="--kpi-color:${k.color}">
                <span class="kpi-label">${k.label}</span>
                <strong class="kpi-value mono">0</strong>
                <span class="kpi-sub">${k.sub}</span>
            </div>
        `).join("");
        [...$("coordStats").querySelectorAll(".kpi-value")].forEach((el, i) => app.countUp(el, kpis[i].val, kpis[i].suffix));
    }

    function renderInsights() {
        $("coAlertCount").textContent = `${alertsCache.length} alert${alertsCache.length === 1 ? "" : "s"}`;
        $("coAlertCount").className = `badge mono ${alertsCache.length ? "badge-applied" : "badge-shortlisted"}`;

        $("coInsightsList").innerHTML = alertsCache.length
            ? alertsCache.slice(0, 6).map(item => `
                <button type="button" class="ins-row ${esc(item.tone)}" data-ins-drive="${item.driveId}">
                    <span>${esc(item.text)}</span>
                    <span class="ins-cta">Open pipeline &rarr;</span>
                </button>`).join("")
            : `<div class="empty-box" style="padding:26px"><h3>Operations clear</h3><p class="sm">No stalled applications or unreviewed closed drives right now.</p></div>`;
    }

    // ==========================================
    // DRIVES MANAGER
    // ==========================================
    function renderDrives() {
        const q = $("coordDriveSearch").value.trim().toLowerCase();
        const st = $("coordDriveFilter").value;
        const sort = $("coordDriveSort").value;

        let rows = drives.filter(d => {
            const left = daysLeft(d.deadline);
            if (st === "active" && left < 0) return false;
            if (st === "soon" && !(left >= 0 && left <= 7)) return false;
            if (st === "closed" && left >= 0) return false;
            return `${d.companyName} ${d.roleTitle} ${d.description || ""}`.toLowerCase().includes(q);
        });

        rows.sort((a, b) => {
            if (sort === "pay") return Number(b.packageLpa) - Number(a.packageLpa);
            if (sort === "deadline") return daysLeft(a.deadline) - daysLeft(b.deadline);
            return (Number(b.applicantCount) || 0) - (Number(a.applicantCount) || 0);
        });

        const el = $("coordDrivesList");
        if (!rows.length) {
            el.innerHTML = `<div class="empty-box"><h3>${drives.length ? "No drives match these filters" : "No placement drives yet"}</h3><p>Click Publish Drive to create a recruitment opportunity.</p></div>`;
            return;
        }

        el.innerHTML = rows.map(d => {
            const total = Number(d.applicantCount) || 0;
            const shortlisted = Number(d.shortlistedCount) || 0;
            const pct = total ? Math.round((shortlisted / total) * 100) : 0;
            const left = daysLeft(d.deadline);
            const deadlineLabel = left < 0 ? "Closed" : left === 0 ? "Closes today" : `${left}d left · ${app.formatDate(d.deadline)}`;

            return `
            <article class="drive-card">
                <div class="drive-head">
                    <div class="drive-identity">
                        <span class="company-avatar" style="background:${app.avatarColor(d.companyName)}">${esc(app.initials(d.companyName))}</span>
                        <div class="drive-title-group">
                            <h3>${esc(d.companyName)}</h3>
                            <p class="drive-role">${esc(d.roleTitle)}</p>
                        </div>
                    </div>
                    <span class="badge badge-neutral mono">${total} app${total === 1 ? "" : "s"}</span>
                </div>

                <div class="drive-metrics-row">
                    <span class="drive-pkg mono">${formatLpa(d.packageLpa)} <small>LPA</small></span>
                    <span class="drive-cutoff mono">Min ${Number(d.minCgpa).toFixed(2)} CGPA</span>
                </div>

                <div class="fit-block">
                    <div class="meter-track"><span class="meter-fill ok" style="width:${pct}%"></span></div>
                    <div class="fit-caption ok"><span>${shortlisted} shortlisted</span><span class="mono">${pct}%</span></div>
                </div>

                <p class="drive-desc">${esc(d.description || "No description provided.")}</p>

                <div class="drive-footer">
                    <span class="deadline-tag ${left >= 0 && left <= 7 ? "urgent" : ""}">${deadlineLabel}</span>
                    <div class="drive-cta-group">
                        <button type="button" class="btn btn-outline btn-sm" data-dup-drive="${d.id}" title="Clone drive into publish form">Clone</button>
                        <button type="button" class="btn btn-primary btn-sm" data-open-pipe="${d.id}">Pipeline</button>
                        <button type="button" class="btn btn-danger-soft btn-sm" data-del-drive="${d.id}">Delete</button>
                    </div>
                </div>
            </article>`;
        }).join("");
    }

    // ==========================================
    // ATS PIPELINE (ON-DEMAND LOAD + MYSQL EVALUATIONS)
    // ==========================================
    function populateDrivePicker() {
        const sel = $("pipelineDriveSelect");
        if (!drives.length) {
            sel.innerHTML = `<option value="">No drives available</option>`;
            $("pipelineDriveMeta").textContent = "";
            return;
        }
        sel.innerHTML = drives.map(d => `<option value="${d.id}">${esc(d.companyName)} — ${esc(d.roleTitle)} (${d.applicantCount || 0})</option>`).join("");
        if (currentDriveId && drives.some(d => d.id === currentDriveId)) sel.value = String(currentDriveId);
    }

    function populateBranchFilter() {
        const branches = [...new Set(board.map(a => a.branch || "Unknown"))].sort();
        const prev = $("appBranchFilter").value;
        $("appBranchFilter").innerHTML = `<option value="ALL">All branches</option>` + branches.map(b => `<option value="${esc(b)}">${esc(b)}</option>`).join("");
        if (branches.includes(prev)) $("appBranchFilter").value = prev;
    }

    function getFilteredApplicants() {
        const q = $("appSearch").value.trim().toLowerCase();
        const branch = $("appBranchFilter").value;
        const min = Number($("appMin").value) || 0;
        return board.filter(a => {
            if ((Number(a.cgpa) || 0) < min) return false;
            if (branch !== "ALL" && (a.branch || "Unknown") !== branch) return false;
            return `${a.studentName} ${a.email} ${a.branch || ""}`.toLowerCase().includes(q);
        });
    }

    function updateBulkBar() {
        const bar = $("bulkBar");
        if (!selectedAppIds.size) { bar.classList.add("hidden"); return; }
        bar.classList.remove("hidden");
        $("bulkCount").textContent = `${selectedAppIds.size} candidate${selectedAppIds.size === 1 ? "" : "s"} selected`;
    }

    function starsText(n) {
        const r = Number(n) || 0;
        return r > 0 ? `<span class="stars-inline">${"★".repeat(r)}${"☆".repeat(5 - r)}</span>` : `<span class="muted sm">Unrated</span>`;
    }

    function renderPipeline() {
        const rows = getFilteredApplicants();
        $("pipelineFilterCount").textContent = `${rows.length} of ${board.length} shown`;

        $("applicantsBoard").classList.toggle("hidden", pipeView !== "kanban");
        $("applicantsTableWrap").classList.toggle("hidden", pipeView !== "table");

        $("applicantsBoard").innerHTML = COLS.map(col => {
            const items = rows.filter(a => a.status === col.key).sort((x, y) => (Number(y.cgpa) || 0) - (Number(x.cgpa) || 0));
            return `
            <div class="kanban-col" data-col="${col.key}">
                <div class="kanban-col-head">
                    <h3><span class="col-dot ${col.key}"></span>${col.label}</h3>
                    <span class="nav-badge">${items.length}</span>
                </div>
                ${items.length ? items.map(a => `
                    <div class="kcard" draggable="true" data-app-id="${a.applicationId}">
                        <div class="kcard-top">
                            <div>
                                <div class="kcard-name" data-inspect-cand="${a.applicationId}">${esc(a.studentName)}</div>
                                <div class="kcard-email">${esc(a.email)}</div>
                            </div>
                            <input type="checkbox" class="bulk-chk" style="width:16px;height:16px;cursor:pointer" data-chk-id="${a.applicationId}" ${selectedAppIds.has(a.applicationId) ? "checked" : ""}>
                        </div>
                        <div class="kcard-meta">
                            <span>${esc(a.branch || "N/A")} · ${a.rating ? starsText(a.rating) : "Tap name to rate"}</span>
                            <span class="mono">CGPA ${a.cgpa != null ? Number(a.cgpa).toFixed(2) : "N/A"}</span>
                        </div>
                        <div class="kcard-actions">
                            ${COLS.filter(c => c.key !== col.key).map(c => `<button type="button" class="kcard-btn" data-mv-status="${c.key}">${c.action}</button>`).join("")}
                            <button type="button" class="kcard-btn" data-inspect-cand="${a.applicationId}">Evaluate</button>
                        </div>
                    </div>`).join("") : `<p class="muted sm" style="padding:14px 6px;text-align:center">Drop candidates here</p>`}
            </div>`;
        }).join("");

        $("applicantsTableBody").innerHTML = rows.length ? rows.map(a => {
            const bCls = a.status === "SHORTLISTED" ? "badge-shortlisted" : a.status === "REJECTED" ? "badge-rejected" : "badge-applied";
            return `
            <tr>
                <td><input type="checkbox" class="bulk-chk" style="width:16px;height:16px" data-chk-id="${a.applicationId}" ${selectedAppIds.has(a.applicationId) ? "checked" : ""}></td>
                <td><strong class="kcard-name" data-inspect-cand="${a.applicationId}">${esc(a.studentName)}</strong><br><small class="muted">${esc(a.email)}</small></td>
                <td>${esc(a.branch || "N/A")}</td>
                <td class="mono">${a.cgpa != null ? Number(a.cgpa).toFixed(2) : "N/A"}</td>
                <td>${starsText(a.rating)}</td>
                <td class="sm muted">${app.formatDateTime(a.appliedAt)}</td>
                <td><span class="badge ${bCls}">${esc(a.status)}</span></td>
                <td>
                    <select class="table-status-sel" data-sel-id="${a.applicationId}" style="width:auto;padding:5px 8px;font-size:12.5px">
                        <option value="APPLIED" ${a.status === "APPLIED" ? "selected" : ""}>Applied</option>
                        <option value="SHORTLISTED" ${a.status === "SHORTLISTED" ? "selected" : ""}>Shortlisted</option>
                        <option value="REJECTED" ${a.status === "REJECTED" ? "selected" : ""}>Rejected</option>
                    </select>
                </td>
            </tr>`;
        }).join("") : `<tr><td colspan="8" class="muted" style="text-align:center;padding:28px">No applicants match your filters.</td></tr>`;

        updateBulkBar();
    }

    async function persistEvaluation(appId, rating, notes) {
        const res = await app.apiRequest(`/api/coordinator/applications/${encodeURIComponent(appId)}/evaluation`, {
            method: "PATCH",
            body: { rating: rating ?? 0, notes: notes ?? "" }
        });
        const target = board.find(x => x.applicationId === appId);
        if (target) {
            target.rating = res.rating || null;
            target.notes = res.notes || "";
        }
        renderPipeline();
    }

    function openCandidateDrawer(appId) {
        const a = board.find(x => x.applicationId === appId);
        const drive = drives.find(d => d.id === currentDriveId);
        if (!a) return;
        let draftRating = Number(a.rating) || 0;
        const delta = drive && a.cgpa != null ? (Number(a.cgpa) - Number(drive.minCgpa)).toFixed(2) : null;

        const bodyHtml = `
            <div class="detail-kv-grid">
                <div class="detail-kv"><span>Branch</span><strong>${esc(a.branch || "N/A")}</strong></div>
                <div class="detail-kv"><span>CGPA</span><strong class="mono">${a.cgpa != null ? Number(a.cgpa).toFixed(2) : "N/A"} ${delta !== null ? `<small style="color:var(--teal)">(+${delta})</small>` : ""}</strong></div>
                <div class="detail-kv"><span>Current Stage</span><strong>${esc(a.status)}</strong></div>
                <div class="detail-kv"><span>Applied On</span><strong class="sm">${app.formatDateTime(a.appliedAt)}</strong></div>
            </div>

            <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button type="button" id="candCopyEmail" class="btn btn-outline btn-sm">Copy Email</button>
                <a class="btn btn-outline btn-sm" style="text-decoration:none" href="mailto:${encodeURIComponent(a.email)}?subject=${encodeURIComponent(`CampusConnect: ${drive?.companyName || "Placement"} Update`)}">Email Candidate</a>
            </div>

            <div class="field">
                <label>Coordinator Interview Rating (saved to MySQL)</label>
                <div id="candStarGroup" class="rating-stars">
                    ${[1, 2, 3, 4, 5].map(n => `<button type="button" class="rate-star ${n <= draftRating ? "on" : ""}" data-rate="${n}" aria-label="Rate ${n} stars">★</button>`).join("")}
                </div>
            </div>

            <div class="field">
                <label for="candEvalNote">Private Evaluation Notes (Coordinator-only, saved to MySQL)</label>
                <textarea id="candEvalNote" rows="4" maxlength="1000" placeholder="Record technical round scores, communication notes, or recruiter feedback…">${esc(a.notes || "")}</textarea>
                <small class="muted" id="candNoteHint">Persists to MySQL automatically.</small>
            </div>
        `;

        const footerHtml = `
            <button type="button" class="btn btn-danger-soft btn-sm" data-drawer-st="REJECTED" ${a.status === "REJECTED" ? "disabled" : ""}>Reject</button>
            <button type="button" class="btn btn-teal btn-sm" data-drawer-st="SHORTLISTED" ${a.status === "SHORTLISTED" ? "disabled" : ""}>Shortlist Candidate</button>
        `;

        app.openDrawer({ title: a.studentName, subtitle: a.email, avatarSeed: a.studentName, bodyHtml, footerHtml });

        $("candCopyEmail")?.addEventListener("click", async () => {
            try { await navigator.clipboard.writeText(a.email); app.showToast("Email copied to clipboard.", "success"); }
            catch { app.showToast(a.email, "info"); }
        });

        const saveDebounced = app.debounce(async () => {
            const hint = $("candNoteHint");
            if (hint) hint.textContent = "Saving to database…";
            try {
                await persistEvaluation(appId, draftRating, $("candEvalNote")?.value || "");
                if (hint) hint.textContent = "Saved to MySQL ✓";
            } catch (err) {
                if (hint) hint.textContent = "Save failed — retry.";
                app.showToast(err.message || "Unable to save evaluation.", "error");
            }
        }, 450);

        $("candStarGroup")?.addEventListener("click", async (e) => {
            const b = e.target.closest("[data-rate]");
            if (!b) return;
            draftRating = Number(b.dataset.rate);
            [...$("candStarGroup").children].forEach((el, idx) => el.classList.toggle("on", idx < draftRating));
            try {
                await persistEvaluation(appId, draftRating, $("candEvalNote")?.value || "");
                if ($("candNoteHint")) $("candNoteHint").textContent = "Rating saved to MySQL ✓";
            } catch (err) {
                app.showToast(err.message || "Unable to save rating.", "error");
            }
        });

        $("candEvalNote")?.addEventListener("input", saveDebounced);

        $("drawerFooter").querySelectorAll("[data-drawer-st]").forEach(btn => {
            btn.addEventListener("click", async () => {
                await updateStatus(appId, btn.dataset.drawerSt);
                app.closeDrawer();
            });
        });
    }

    async function selectPipelineDrive(driveId) {
        currentDriveId = Number(driveId);
        selectedAppIds.clear();
        const d = drives.find(x => x.id === currentDriveId);
        if (!d) return;

        $("pipelineDriveSelect").value = String(d.id);
        $("pipelineDriveMeta").textContent = `${formatLpa(d.packageLpa)} LPA · Min ${Number(d.minCgpa).toFixed(2)} CGPA · Closes ${app.formatDate(d.deadline)}`;
        $("applicantsBoard").innerHTML = `<p class="muted" style="padding:20px">Loading applicants…</p>`;

        try {
            const list = await app.apiRequest(`/api/coordinator/drives/${encodeURIComponent(d.id)}/applicants`);
            if (currentDriveId !== d.id) return;
            board = list;
            populateBranchFilter();
            renderPipeline();
        } catch (err) {
            app.showToast(err.message || "Unable to load applicants.", "error");
        }
    }

    async function updateStatus(applicationId, newStatus, silent = false) {
        const item = board.find(a => a.applicationId === applicationId);
        if (!item || item.status === newStatus) return;
        const old = item.status;
        item.status = newStatus;
        if (!silent) renderPipeline();

        try {
            await app.apiRequest(`/api/coordinator/applications/${encodeURIComponent(applicationId)}/status`, {
                method: "PATCH", body: { status: newStatus }
            });
            if (!silent) {
                app.showToast(`${item.studentName} moved to ${newStatus.toLowerCase()}.`, "success");
                await loadData(false);
            }
        } catch (err) {
            item.status = old;
            if (!silent) { renderPipeline(); app.showToast(err.message || "Status update failed.", "error"); }
            throw err;
        }
    }

    async function runBulkStatus(ids, newStatus) {
        const targets = board.filter(a => ids.includes(a.applicationId) && a.status !== newStatus);
        if (!targets.length) return app.showToast("Selected candidates already have that status.", "info");
        const res = await Promise.allSettled(targets.map(t => updateStatus(t.applicationId, newStatus, true)));
        const ok = res.filter(r => r.status === "fulfilled").length;
        selectedAppIds.clear();
        renderPipeline();
        await loadData(false);
        app.showToast(`Updated ${ok} of ${targets.length} candidates to ${newStatus.toLowerCase()}.`, "success");
        app.pushNotification("Bulk Pipeline Action", `${ok} candidates moved to ${newStatus}`);
    }

    // ==========================================
    // ANALYTICS STUDIO (DRIVEN BY SINGLE /overview PAYLOAD)
    // ==========================================
    function renderAnalytics() {
        const a = Number(statsCache.applied) || 0;
        const sh = Number(statsCache.shortlisted) || 0;
        const r = Number(statsCache.rejected) || 0;
        const total = a + sh + r;

        const svg = $("statusDonutSvg");
        const radius = 52;
        const circ = 2 * Math.PI * radius;
        const segs = [
            { label: "Shortlisted", val: sh, color: "var(--teal)" },
            { label: "Applied", val: a, color: "var(--ochre)" },
            { label: "Rejected", val: r, color: "var(--danger)" }
        ];

        let offset = 0;
        const arcs = total
            ? segs.map(s => {
                const len = (s.val / total) * circ;
                const el = `<circle cx="70" cy="70" r="${radius}" fill="none" stroke="${s.color}" stroke-width="18" stroke-dasharray="${len} ${circ - len}" stroke-dashoffset="${-offset}" transform="rotate(-90 70 70)"/>`;
                offset += len;
                return el;
            }).join("")
            : `<circle cx="70" cy="70" r="${radius}" fill="none" stroke="var(--border)" stroke-width="18"/>`;

        svg.innerHTML = `${arcs}
            <text x="70" y="67" text-anchor="middle" fill="var(--ink)" font-family="var(--font-mono)" font-size="22" font-weight="700">${total}</text>
            <text x="70" y="85" text-anchor="middle" fill="var(--muted)" font-size="11" font-weight="600">TOTAL</text>`;

        $("donutLegend").innerHTML = segs.map(s => {
            const pct = total ? Math.round((s.val / total) * 100) : 0;
            return `<li><span class="legend-left"><i class="legend-swatch" style="background:${s.color}"></i>${s.label}</span><span class="mono"><strong>${s.val}</strong> <small class="muted">(${pct}%)</small></span></li>`;
        }).join("");

        const bMax = branchStats[0]?.total || 1;
        $("branchBars").innerHTML = branchStats.length
            ? branchStats.map(b => `
                <div class="bar-row">
                    <div class="bar-row-head"><span>${esc(b.branch)}</span><span class="mono">${b.total} apps · <strong style="color:var(--teal)">${b.shortlisted} short</strong></span></div>
                    <div class="bar-track">
                        <div class="bar-fill" style="width:${(b.total / bMax) * 100}%"></div>
                        <div class="bar-fill-inner" style="width:${(b.shortlisted / bMax) * 100}%"></div>
                    </div>
                </div>`).join("")
            : `<p class="muted sm">Applicant branch data will appear once students apply.</p>`;

        const hMax = Math.max(1, ...cgpaBuckets.map(b => Number(b.count) || 0));
        $("cgpaHistogram").innerHTML = cgpaBuckets.map(b => `
            <div class="hist-col">
                <span class="hist-val mono">${b.count}</span>
                <div class="hist-bar" style="height:${Math.max(8, Math.round(((Number(b.count) || 0) / hMax) * 115))}px"></div>
                <span class="hist-lbl mono">${esc(b.label)}</span>
            </div>`).join("");

        const ranked = [...drives]
            .sort((x, y) => (Number(y.applicantCount) || 0) - (Number(x.applicantCount) || 0) || Number(y.packageLpa) - Number(x.packageLpa))
            .slice(0, 6);

        $("topDrivesBody").innerHTML = ranked.length
            ? ranked.map(d => `
                <tr>
                    <td><strong>${esc(d.companyName)}</strong><br><small class="muted">${esc(d.roleTitle)}</small></td>
                    <td class="mono">${formatLpa(d.packageLpa)} LPA</td>
                    <td class="mono">${d.applicantCount || 0}</td>
                    <td class="mono" style="color:var(--teal);font-weight:700">${d.shortlistedCount || 0}</td>
                </tr>`).join("")
            : `<tr><td colspan="4" class="muted" style="text-align:center;padding:20px">No drives published yet.</td></tr>`;
    }

    function exportFullReportCsv() {
        if (!drives.length) return app.showToast("No drives to export yet.", "info");
        const csv = [
            ["Company", "Role", "Package (LPA)", "Min CGPA", "Deadline", "Total Applicants", "Shortlisted", "Rejected", "Pending"],
            ...drives.map(d => [
                d.companyName, d.roleTitle, d.packageLpa, d.minCgpa, d.deadline,
                d.applicantCount || 0, d.shortlistedCount || 0, d.rejectedCount || 0, d.appliedCount || 0
            ])
        ].map(r => r.map(app.sanitizeCsvCell).join(",")).join("\n");
        const link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
        link.download = `CampusConnect-Placement-Report-${todayStr()}.csv`;
        link.click();
        URL.revokeObjectURL(link.href);
        app.showToast("Full placement report exported safely.", "success");
    }

    // ==========================================
    // SINGLE CONSOLIDATED DATA LOAD (NO N+1)
    // ==========================================
    function registerCoordinatorCommands() {
        app.registerCommands(() => [
            { label: "Publish New Placement Drive", hint: "Action", run: () => openPublishModal() },
            { label: "Executive Overview & Alerts", hint: "View", run: () => switchView("overview") },
            { label: "Manage All Drives", hint: "View", run: () => switchView("drives") },
            { label: "Applicant Pipeline (Kanban / Table)", hint: "View", run: () => switchView("pipeline") },
            { label: "Analytics Studio", hint: "View", run: () => switchView("analytics") },
            { label: "Export Full Placement Report (.csv)", hint: "Action", run: exportFullReportCsv },
            ...drives.map(d => ({
                label: `Pipeline: ${d.companyName} (${d.roleTitle})`,
                hint: `${d.applicantCount || 0} apps`,
                run: () => { switchView("pipeline"); selectPipelineDrive(d.id); }
            }))
        ]);
    }

    async function loadData(reloadCurrentPipeline = true) {
        $("coordDrivesList").setAttribute("aria-busy", "true");
        try {
            const overview = await app.apiRequest("/api/coordinator/overview");
            drives = overview.drives || [];
            branchStats = overview.branchStats || [];
            cgpaBuckets = overview.cgpaBuckets || [];
            alertsCache = overview.alerts || [];

            renderStats(overview.stats || {});
            renderInsights();
            renderDrives();
            populateDrivePicker();
            renderAnalytics();
            renderCoordinatorNav();
            registerCoordinatorCommands();

            if (reloadCurrentPipeline && currentDriveId && drives.some(d => d.id === currentDriveId)) {
                await selectPipelineDrive(currentDriveId);
            }
        } finally {
            $("coordDrivesList").setAttribute("aria-busy", "false");
        }
    }

    // ==========================================
    // MODALS & EVENT BINDINGS
    // ==========================================
    const publishDlg = $("publishDriveDlg");
    function openPublishModal(prefill = null) {
        $("createDriveForm").reset();
        $("dDeadline").min = todayStr();
        if (prefill) {
            $("dCompany").value = prefill.companyName || "";
            $("dRole").value = prefill.roleTitle || "";
            $("dPackage").value = prefill.packageLpa ?? "";
            $("dCgpa").value = prefill.minCgpa ?? "";
            $("dDesc").value = prefill.description || "";
            const dt = new Date(); dt.setDate(dt.getDate() + 14);
            $("dDeadline").value = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
        }
        publishDlg.showModal();
    }

    $("openPublishModalBtn").addEventListener("click", () => openPublishModal());
    $("openPublishModalBtn2").addEventListener("click", () => openPublishModal());
    $("qaPublishBtn").addEventListener("click", () => openPublishModal());
    $("qaExportFullBtn").addEventListener("click", exportFullReportCsv);
    $("exportFullAnalyticsBtn").addEventListener("click", exportFullReportCsv);
    $("closePublishDlg").addEventListener("click", () => publishDlg.close());
    $("cancelPublishDlg").addEventListener("click", () => publishDlg.close());

    document.querySelectorAll("[data-drive-tpl]").forEach(btn => {
        btn.addEventListener("click", () => {
            const t = DRIVE_TEMPLATES[btn.dataset.driveTpl];
            if (!t) return;
            $("dRole").value = t.role;
            $("dPackage").value = t.pkg;
            $("dCgpa").value = t.cgpa;
            $("dDesc").value = t.desc;
            const dt = new Date(); dt.setDate(dt.getDate() + 14);
            $("dDeadline").value = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
            $("dCompany").focus();
        });
    });

    $("createDriveForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const btn = $("createDriveSubmitBtn");
        app.setButtonLoading(btn, true, "Publishing…");
        try {
            const payload = {
                companyName: $("dCompany").value.trim(),
                roleTitle: $("dRole").value.trim(),
                packageLpa: Number($("dPackage").value),
                minCgpa: Number($("dCgpa").value),
                deadline: $("dDeadline").value,
                description: $("dDesc").value.trim()
            };
            await app.apiRequest("/api/coordinator/drives", { method: "POST", body: payload });
            $("createDriveForm").reset();
            publishDlg.close();
            app.showToast(`Published ${payload.companyName} — ${payload.roleTitle}.`, "success");
            app.pushNotification("Drive Published", `${payload.companyName} (${payload.packageLpa} LPA)`);
            await loadData(false);
        } catch (err) {
            app.showToast(err.message || "Unable to publish drive.", "error");
        } finally {
            app.setButtonLoading(btn, false);
        }
    });

    $("coInsightsList").addEventListener("click", async (e) => {
        const row = e.target.closest("[data-ins-drive]");
        if (!row) return;
        switchView("pipeline");
        await selectPipelineDrive(Number(row.dataset.insDrive));
    });

    $("coordDriveSearch").addEventListener("input", app.debounce(renderDrives, 160));
    $("coordDriveFilter").addEventListener("change", renderDrives);
    $("coordDriveSort").addEventListener("change", renderDrives);

    $("coordDrivesList").addEventListener("click", async (e) => {
        const dupBtn = e.target.closest("[data-dup-drive]");
        if (dupBtn) {
            const d = drives.find(x => x.id === Number(dupBtn.dataset.dupDrive));
            if (d) openPublishModal(d);
            return;
        }
        const openBtn = e.target.closest("[data-open-pipe]");
        if (openBtn) {
            switchView("pipeline");
            await selectPipelineDrive(Number(openBtn.dataset.openPipe));
            return;
        }
        const delBtn = e.target.closest("[data-del-drive]");
        if (delBtn) {
            const d = drives.find(x => x.id === Number(delBtn.dataset.delDrive));
            if (!d) return;
            const ok = await app.confirmDialog(`Delete ${d.roleTitle} at ${d.companyName}? This cannot be undone.`, "Delete Drive", "Delete Placement Drive");
            if (!ok) return;
            app.setButtonLoading(delBtn, true, "Deleting…");
            try {
                await app.apiRequest(`/api/coordinator/drives/${encodeURIComponent(d.id)}`, { method: "DELETE" });
                if (currentDriveId === d.id) currentDriveId = null;
                app.showToast("Placement drive deleted.", "success");
                app.pushNotification("Drive Deleted", `${d.companyName} — ${d.roleTitle}`);
                await loadData(false);
            } catch (err) {
                app.showToast(err.message || "Unable to delete drive.", "error");
            } finally {
                app.setButtonLoading(delBtn, false);
            }
        }
    });

    $("pipelineDriveSelect").addEventListener("change", (e) => { if (e.target.value) selectPipelineDrive(Number(e.target.value)); });
    $("pipeViewKanban").addEventListener("click", () => { pipeView = "kanban"; $("pipeViewKanban").classList.add("active"); $("pipeViewTable").classList.remove("active"); renderPipeline(); });
    $("pipeViewTable").addEventListener("click", () => { pipeView = "table"; $("pipeViewTable").classList.add("active"); $("pipeViewKanban").classList.remove("active"); renderPipeline(); });
    $("appSearch").addEventListener("input", app.debounce(renderPipeline, 160));
    $("appBranchFilter").addEventListener("change", renderPipeline);
    $("appMin").addEventListener("input", renderPipeline);

    const boardEl = $("applicantsBoard");
    boardEl.addEventListener("click", (e) => {
        const insp = e.target.closest("[data-inspect-cand]");
        if (insp) return openCandidateDrawer(Number(insp.dataset.inspectCand));
        const mv = e.target.closest("[data-mv-status]");
        if (mv) {
            const card = mv.closest(".kcard");
            if (card) updateStatus(Number(card.dataset.appId), mv.dataset.mvStatus);
        }
    });
    boardEl.addEventListener("change", (e) => {
        const chk = e.target.closest(".bulk-chk");
        if (!chk) return;
        const id = Number(chk.dataset.chkId);
        chk.checked ? selectedAppIds.add(id) : selectedAppIds.delete(id);
        updateBulkBar();
    });
    boardEl.addEventListener("dragstart", (e) => { const c = e.target.closest(".kcard"); if (c) e.dataTransfer.setData("text/plain", c.dataset.appId); });
    boardEl.addEventListener("dragover", (e) => { const col = e.target.closest(".kanban-col"); if (col) { e.preventDefault(); col.classList.add("drag-over"); } });
    boardEl.addEventListener("dragleave", (e) => { e.target.closest(".kanban-col")?.classList.remove("drag-over"); });
    boardEl.addEventListener("drop", (e) => {
        const col = e.target.closest(".kanban-col");
        if (!col) return;
        e.preventDefault();
        col.classList.remove("drag-over");
        const id = Number(e.dataTransfer.getData("text/plain"));
        if (id) updateStatus(id, col.dataset.col);
    });

    $("applicantsTableBody").addEventListener("click", (e) => {
        const insp = e.target.closest("[data-inspect-cand]");
        if (insp) openCandidateDrawer(Number(insp.dataset.inspectCand));
    });
    $("applicantsTableBody").addEventListener("change", (e) => {
        const sel = e.target.closest(".table-status-sel");
        if (sel) return updateStatus(Number(sel.dataset.selId), sel.value);
        const chk = e.target.closest(".bulk-chk");
        if (chk) { const id = Number(chk.dataset.chkId); chk.checked ? selectedAppIds.add(id) : selectedAppIds.delete(id); updateBulkBar(); }
    });

    $("selectAllApplicants").addEventListener("change", (e) => {
        const rows = getFilteredApplicants();
        if (e.target.checked) rows.forEach(a => selectedAppIds.add(a.applicationId));
        else selectedAppIds.clear();
        renderPipeline();
    });

    document.querySelectorAll("[data-bulk-status]").forEach(btn => {
        btn.addEventListener("click", () => runBulkStatus([...selectedAppIds], btn.dataset.bulkStatus));
    });
    $("bulkCopyEmailsBtn").addEventListener("click", async () => {
        const emails = board.filter(a => selectedAppIds.has(a.applicationId)).map(a => a.email).join(", ");
        if (!emails) return;
        try { await navigator.clipboard.writeText(emails); app.showToast(`Copied ${selectedAppIds.size} email addresses.`, "success"); }
        catch { app.showToast("Clipboard blocked — check browser permissions.", "error"); }
    });
    $("bulkClearBtn").addEventListener("click", () => { selectedAppIds.clear(); renderPipeline(); });

    const autoDlg = $("autoShortlistDlg");
    function updateAutoPreview() {
        const min = Number($("autoShortlistCgpa").value) || 0;
        const n = board.filter(a => a.status === "APPLIED" && (Number(a.cgpa) || 0) >= min).length;
        $("autoShortlistPreview").textContent = `${n} currently "Applied" candidate${n === 1 ? "" : "s"} will be promoted to Shortlisted.`;
    }
    $("autoShortlistBtn").addEventListener("click", () => {
        if (!board.length) return app.showToast("No applicants in this drive yet.", "info");
        updateAutoPreview(); autoDlg.showModal();
    });
    $("autoShortlistCgpa").addEventListener("input", updateAutoPreview);
    $("closeAutoShortlistDlg").addEventListener("click", () => autoDlg.close());
    $("cancelAutoShortlist").addEventListener("click", () => autoDlg.close());
    $("autoShortlistForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const min = Number($("autoShortlistCgpa").value) || 0;
        const ids = board.filter(a => a.status === "APPLIED" && (Number(a.cgpa) || 0) >= min).map(a => a.applicationId);
        autoDlg.close();
        if (!ids.length) return app.showToast("No Applied candidates meet that threshold.", "info");
        await runBulkStatus(ids, "SHORTLISTED");
    });

    $("exportBtn").addEventListener("click", () => {
        const rows = getFilteredApplicants();
        if (!rows.length) return app.showToast("No applicants to export.", "info");
        const drive = drives.find(d => d.id === currentDriveId);
        const csv = [
            ["Student Name", "Email", "Branch", "CGPA", "Status", "Applied At", "Rating", "Coordinator Notes"],
            ...rows.map(a => [a.studentName, a.email, a.branch, a.cgpa, a.status, a.appliedAt, a.rating || "", a.notes || ""])
        ].map(r => r.map(app.sanitizeCsvCell).join(",")).join("\n");
        const link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
        link.download = `${(drive?.companyName || "CampusConnect").replace(/\s+/g, "-")}-applicants.csv`;
        link.click();
        URL.revokeObjectURL(link.href);
        app.showToast(`Exported ${rows.length} applicants safely to CSV.`, "success");
    });

    app.refreshCoordinatorData = () => loadData(true);
    app.loadCoordinatorDashboard = async () => {
        switchView("overview");
        await loadData(false);
    };
})();
