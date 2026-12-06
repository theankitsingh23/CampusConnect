"use strict";

/*
 * CampusConnect v5 — Student Atelier Module
 * Unified reactive state (zero duplicate API calls), 5 sidebar views:
 * Overview (Top Picks + Readiness Breakdown + Shortlist Confetti),
 * Explore Drives (Min LPA Slider + Compare Winner Highlights + CTC In-Hand Drawer + Prep Notes),
 * My Applications (Funnel + Stepper + Dossier Export),
 * Prep Planner (Interactive Calendar + Custom Tasks + 14-Day Streak + SVG Focus Timer),
 * CGPA Lab & Profile (What-If Simulator + Next-Semester SGPA Calculator).
 */

(() => {
    const app = window.CampusConnect;
    const $ = id => document.getElementById(id);
    const esc = app.esc;

    let user = null;
    let drives = [];
    let apps = [];
    let activeView = "overview";
    let filter = "all";
    let layoutMode = "grid";

    let saved = new Set();
    let compareIds = new Set();
    let prepNotes = {};
    let prepTasks = [];
    let practiceDays = [];
    let focusSessionsToday = 0;

    let calMonth = new Date();
    calMonth.setDate(1);
    let selectedCalDate = null;

    const DEFAULT_TASKS = [
        { id: "t1", text: "Resume ATS-checked & reviewed by a senior", done: false },
        { id: "t2", text: "DSA: Arrays, Strings & Two Pointers (25 problems)", done: false },
        { id: "t3", text: "DSA: Trees, Graphs & Dynamic Programming", done: false },
        { id: "t4", text: "Core CS: OS, DBMS, SQL Joins & Computer Networks", done: false },
        { id: "t5", text: "2-minute pitch ready for top full-stack project", done: false },
        { id: "t6", text: "Completed at least 1 timed mock interview", done: false }
    ];

    const isoDate = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const daysLeft = d => Math.ceil((new Date(`${d}T00:00:00`) - new Date().setHours(0, 0, 0, 0)) / 864e5);
    const formatLpa = v => Number(v).toLocaleString("en-IN", { maximumFractionDigits: 2 });
    const myCgpa = () => Number(user?.cgpa) || 0;

    const FILTERS = [
        ["all", "All"],
        ["open", "Eligible Now"],
        ["soon", "Closing ≤ 7d"],
        ["high", "10+ LPA"],
        ["dream", "Dream 15+ LPA"],
        ["saved", "Saved"],
        ["applied", "Applied"]
    ];

    const filterPredicates = {
        all: () => true,
        open: d => d.eligible && !d.applied,
        soon: d => { const l = daysLeft(d.deadline); return l >= 0 && l <= 7; },
        high: d => Number(d.packageLpa) >= 10,
        dream: d => Number(d.packageLpa) >= 15,
        saved: d => saved.has(d.id),
        applied: d => d.applied
    };

    const VIEW_META = {
        overview: { title: "Overview", sub: "Placement pulse, top picks & readiness" },
        drives: { title: "Explore Drives", sub: "Filter, compare & apply to campus opportunities" },
        applications: { title: "My Applications", sub: "Real-time submission tracker & dossier" },
        planner: { title: "Prep Planner", sub: "Deadline calendar, streak & deep-work timer" },
        profile: { title: "CGPA Lab & Profile", sub: "Academic record, What-If & SGPA calculator" }
    };

    const ICONS = {
        overview: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/></svg>`,
        drives: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="20" height="14" x="2" y="7" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>`,
        applications: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`,
        planner: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="18" height="18" x="3" y="4" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
        profile: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20V10"/><path d="M18 20V4"/><path d="M6 20v-4"/></svg>`
    };

    function loadUserPrefs() {
        saved = new Set(app.loadPref("saved", []));
        prepNotes = app.loadPref("prep_notes", {});
        prepTasks = app.loadPref("prep_tasks", null) || DEFAULT_TASKS.map(t => ({ ...t }));
        practiceDays = app.loadPref("practice_days", []);
        const sessMap = app.loadPref("focus_sessions", {});
        focusSessionsToday = Number(sessMap[isoDate(new Date())]) || 0;
    }

    function persistSaved() { app.savePref("saved", [...saved]); }
    function persistNotes() { app.savePref("prep_notes", prepNotes); }
    function persistTasks() { app.savePref("prep_tasks", prepTasks); }
    function persistPractice() { app.savePref("practice_days", [...new Set(practiceDays)]); }

    // ==========================================
    // SIDEBAR & VIEW SWITCHING
    // ==========================================
    function renderStudentNav() {
        const openCount = drives.filter(filterPredicates.open).length;
        app.renderSidebarNav([
            {
                title: "Placement Workspace",
                items: [
                    { key: "overview", label: "Overview", icon: ICONS.overview },
                    { key: "drives", label: "Explore Drives", icon: ICONS.drives, badge: openCount },
                    { key: "applications", label: "My Applications", icon: ICONS.applications, badge: apps.length }
                ]
            },
            {
                title: "Preparation & Growth",
                items: [
                    { key: "planner", label: "Prep Planner", icon: ICONS.planner },
                    { key: "profile", label: "CGPA Lab & Profile", icon: ICONS.profile }
                ]
            }
        ], activeView, switchView);

        app.setSidebarContextPill(user?.branch || "Branch", `CGPA ${myCgpa().toFixed(2)}`);
    }

    function switchView(view) {
        if (!VIEW_META[view]) view = "overview";
        activeView = view;
        $("stPanelOverview").classList.toggle("hidden", view !== "overview");
        $("stPanelDrives").classList.toggle("hidden", view !== "drives");
        $("stPanelApplications").classList.toggle("hidden", view !== "applications");
        $("stPanelPlanner").classList.toggle("hidden", view !== "planner");
        $("stPanelProfile").classList.toggle("hidden", view !== "profile");

        app.setTopbarHeader(VIEW_META[view].title, VIEW_META[view].sub);
        renderStudentNav();

        if (view === "planner") { renderCalendar(); renderChecklist(); renderTimerDisplay(); }
        if (view === "profile") { renderWhatIf(); renderSgpaCalculator(); }
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    document.querySelectorAll("[data-st-jump]").forEach(btn => {
        btn.addEventListener("click", () => switchView(btn.dataset.stJump));
    });

    // ==========================================
    // READINESS SCORE & OVERVIEW BENTO
    // ==========================================
    function calculateReadiness() {
        const activeDrives = drives.filter(d => daysLeft(d.deadline) >= 0);
        const eligPct = activeDrives.length ? activeDrives.filter(d => d.eligible).length / activeDrives.length : 0.6;
        const doneTasks = prepTasks.filter(t => t.done).length;
        const taskPct = prepTasks.length ? doneTasks / prepTasks.length : 0;

        const breakdown = [
            { label: "Academic CGPA Standing", pts: Math.min(35, Math.round((myCgpa() / 10) * 35)), max: 35 },
            { label: "Profile Completeness", pts: user?.branch ? 15 : 5, max: 15 },
            { label: "Open Drive Eligibility", pts: Math.round(eligPct * 20), max: 20 },
            { label: "Active Application Momentum", pts: apps.length >= 2 ? 15 : apps.length === 1 ? 10 : 0, max: 15 },
            { label: "Prep Checklist Completion", pts: Math.round(taskPct * 15), max: 15 }
        ];
        const total = Math.min(100, breakdown.reduce((s, x) => s + x.pts, 0));
        return { total, breakdown };
    }

    function checkShortlistCelebration() {
        const seen = app.loadPref("seen_app_statuses", null);
        const banner = $("stShortlistBanner");
        const shortlistedApps = apps.filter(a => a.status === "SHORTLISTED");

        if (seen) {
            const newlyWon = shortlistedApps.filter(a => seen[a.id] !== "SHORTLISTED");
            if (newlyWon.length) {
                app.launchConfetti();
                const names = newlyWon.map(a => a.companyName).join(", ");
                app.showToast(`Congratulations! Shortlisted by ${names}.`, "success");
                app.pushNotification("Shortlisted!", `${names} moved your application to Shortlisted`);
            }
        }
        app.savePref("seen_app_statuses", Object.fromEntries(apps.map(a => [a.id, a.status])));

        if (shortlistedApps.length) {
            banner.classList.remove("hidden");
            banner.innerHTML = `
                <div>
                    <strong>You are shortlisted at ${esc(shortlistedApps.map(a => a.companyName).join(", "))}!</strong>
                    <div style="font-size:13px;opacity:0.9">Keep your prep notes sharp and check My Applications for updates.</div>
                </div>
                <button type="button" class="btn btn-outline btn-sm" style="background:rgba(255,255,255,0.14);color:#fff;border-color:rgba(255,255,255,0.35)" id="bannerAppsBtn">View Shortlists</button>
            `;
            $("bannerAppsBtn")?.addEventListener("click", () => switchView("applications"));
        } else {
            banner.classList.add("hidden");
        }
    }

    function renderOverview() {
        const now = new Date();
        const h = now.getHours();
        const part = h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
        const firstName = (user?.name || "Student").split(" ")[0];

        $("stDateBadge").textContent = now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
        $("stHello").textContent = `Good ${part}, ${firstName}`;

        const openEligible = drives.filter(filterPredicates.open);
        const shortlisted = apps.filter(a => a.status === "SHORTLISTED").length;
        const maxEligPkg = openEligible.reduce((m, d) => Math.max(m, Number(d.packageLpa) || 0), 0);

        $("stSub").textContent = openEligible.length
            ? `${openEligible.length} eligible drive${openEligible.length === 1 ? "" : "s"} open to you — peak offer ${formatLpa(maxEligPkg)} LPA.`
            : "No unapplied eligible drives right now. Explore the CGPA Lab or Prep Planner.";

        // Readiness Ring
        const { total } = calculateReadiness();
        const circ = 2 * Math.PI * 36;
        $("readinessArc").style.strokeDashoffset = String(circ - (total / 100) * circ);
        app.countUp($("readinessScore"), total, "%");
        $("readinessText").textContent = total >= 80
            ? "Interview-ready momentum. Click for breakdown."
            : total >= 55
                ? "Good progress — finish prep items or apply."
                : "Click to see how to boost your score.";

        // Next Closing Eligible Drive Ticker
        const nextUrgent = openEligible
            .map(d => ({ d, left: daysLeft(d.deadline) }))
            .filter(x => x.left >= 0 && x.left <= 5)
            .sort((a, b) => a.left - b.left)[0];

        const ticker = $("stUrgentTicker");
        if (nextUrgent) {
            const { d, left } = nextUrgent;
            ticker.classList.remove("hidden");
            ticker.innerHTML = `
                <span><strong>Closing ${left === 0 ? "today" : `in ${left} day${left === 1 ? "" : "s"}`}:</strong> ${esc(d.companyName)} — ${esc(d.roleTitle)} (${formatLpa(d.packageLpa)} LPA)</span>
                <button type="button" class="btn btn-primary btn-sm" id="tickerInspectBtn">Inspect &amp; Apply</button>
            `;
            $("tickerInspectBtn")?.addEventListener("click", () => openDriveDetail(d));
        } else {
            ticker.classList.add("hidden");
        }

        // KPI Cards
        const kpis = [
            { label: "Eligible Open", val: openEligible.length, sub: "Ready for 1-click apply", color: "var(--teal)" },
            { label: "Applications", val: apps.length, sub: "Submitted this season", color: "var(--accent)" },
            { label: "Shortlisted", val: shortlisted, sub: apps.length ? `${Math.round((shortlisted / apps.length) * 100)}% shortlist rate` : "Awaiting reviews", color: "var(--ochre)" },
            { label: "Saved Drives", val: saved.size, sub: "Bookmarked shortlist", color: "var(--ink-2)" }
        ];
        $("stStats").innerHTML = kpis.map(k => `
            <div class="kpi-card" style="--kpi-color:${k.color}">
                <span class="kpi-label">${k.label}</span>
                <strong class="kpi-value mono">0</strong>
                <span class="kpi-sub">${k.sub}</span>
            </div>
        `).join("");
        [...$("stStats").querySelectorAll(".kpi-value")].forEach((el, i) => app.countUp(el, kpis[i].val));

        // Top Picks (scored by package + urgency)
        const picks = [...openEligible]
            .sort((a, b) => (Number(b.packageLpa) - Number(a.packageLpa)) || (daysLeft(a.deadline) - daysLeft(b.deadline)))
            .slice(0, 3);

        $("stTopPicks").innerHTML = picks.length
            ? picks.map(d => {
                const l = daysLeft(d.deadline);
                const est = app.estimateCtcBreakdown(d.packageLpa);
                return `
                <article class="pick-card">
                    <div class="drive-identity">
                        <span class="company-avatar" style="background:${app.avatarColor(d.companyName)}">${esc(app.initials(d.companyName))}</span>
                        <div class="drive-title-group">
                            <h3 style="font-size:15px">${esc(d.companyName)}</h3>
                            <p class="drive-role">${esc(d.roleTitle)}</p>
                        </div>
                    </div>
                    <div>
                        <div class="pick-pkg mono">${formatLpa(d.packageLpa)} LPA</div>
                        <small class="muted mono">Est. ${app.formatInr(est.monthlyInHand)}/mo · ${l === 0 ? "Closes today" : `${l}d left`}</small>
                    </div>
                    <div class="pick-actions">
                        <button type="button" class="btn btn-outline btn-sm" style="flex:1" data-pick-detail="${d.id}">Inspect</button>
                        <button type="button" class="btn btn-primary btn-sm" style="flex:1" data-pick-apply="${d.id}">Apply</button>
                    </div>
                </article>`;
            }).join("")
            : `<div class="empty-box" style="padding:28px">
                   <h3>No open picks right now</h3>
                   <p class="sm">Either you've applied to every eligible drive or no drives match your current CGPA.</p>
               </div>`;

        // Recent Applications Mini Timeline
        const recent = [...apps].slice(0, 5);
        $("stRecentApps").innerHTML = recent.length
            ? recent.map(a => {
                const st = a.status;
                const bCls = st === "SHORTLISTED" ? "badge-shortlisted" : st === "REJECTED" ? "badge-rejected" : "badge-applied";
                return `
                <div class="tl-item">
                    <div style="min-width:0">
                        <strong style="font-size:13.5px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(a.companyName)}</strong>
                        <small class="muted">${esc(a.roleTitle)}</small>
                    </div>
                    <span class="badge ${bCls}">${esc(st === "APPLIED" ? "Review" : st)}</span>
                </div>`;
            }).join("")
            : `<p class="muted sm" style="padding:10px 0">Your recent submissions will appear here once you apply.</p>`;
    }

    function openReadinessBreakdown() {
        const { total, breakdown } = calculateReadiness();
        const bodyHtml = `
            <div class="detail-kv" style="text-align:center;padding:18px">
                <span>Overall Readiness Index</span>
                <strong class="mono" style="font-size:32px;color:var(--teal)">${total}%</strong>
            </div>
            <div class="bars-list">
                ${breakdown.map(b => `
                    <div class="bar-row">
                        <div class="bar-row-head"><span>${b.label}</span><span class="mono">${b.pts} / ${b.max}</span></div>
                        <div class="bar-track"><div class="bar-fill-inner" style="position:static;width:${Math.round((b.pts / b.max) * 100)}%"></div></div>
                    </div>
                `).join("")}
            </div>
            <p class="muted sm">Tip: Complete checklist items in <strong>Prep Planner</strong> and apply to open eligible drives to reach 100%.</p>
        `;
        app.openDrawer({
            title: "Readiness Breakdown",
            subtitle: "How your placement score is calculated",
            avatarSeed: user?.name || "R",
            bodyHtml,
            footerHtml: `<button type="button" class="btn btn-primary btn-sm" id="drawerGoPlanner">Open Prep Planner</button>`
        });
        $("drawerGoPlanner")?.addEventListener("click", () => { app.closeDrawer(); switchView("planner"); });
    }

    // ==========================================
    // EXPLORE DRIVES + COMPARE + CTC DRAWER
    // ==========================================
    function computeFit(d) {
        const gap = Number(d.minCgpa) - myCgpa();
        const left = daysLeft(d.deadline);
        if (d.applied) return { text: "Application submitted", ok: true, pct: 100 };
        if (left < 0) return { text: "Applications closed", ok: false, pct: 100 };
        if (gap > 0) return { text: `Needs +${gap.toFixed(2)} CGPA`, ok: false, pct: Math.min(95, Math.round((myCgpa() / (d.minCgpa || 1)) * 100)) };
        return { text: `Clears cutoff by +${Math.abs(gap).toFixed(2)}`, ok: true, pct: 100 };
    }

    function driveCardHtml(d) {
        const fit = computeFit(d);
        const left = daysLeft(d.deadline);
        const isSaved = saved.has(d.id);
        const isCmp = compareIds.has(d.id);
        const est = app.estimateCtcBreakdown(d.packageLpa);
        const deadlineLabel = left < 0 ? "Closed" : left === 0 ? "Closes today" : `${left}d left · ${app.formatDate(d.deadline)}`;

        return `
        <article class="drive-card ${d.applied ? "is-applied" : ""}">
            <div class="drive-head">
                <div class="drive-identity">
                    <span class="company-avatar" style="background:${app.avatarColor(d.companyName)}">${esc(app.initials(d.companyName))}</span>
                    <div class="drive-title-group">
                        <h3>${esc(d.companyName)}</h3>
                        <p class="drive-role">${esc(d.roleTitle)}</p>
                    </div>
                </div>
                <div class="drive-head-actions">
                    <button type="button" class="compare-check ${isCmp ? "on" : ""}" data-compare="${d.id}">${isCmp ? "✓ Compare" : "+ Compare"}</button>
                    <button type="button" class="star-btn ${isSaved ? "on" : ""}" data-save="${d.id}" aria-pressed="${isSaved}" aria-label="Bookmark drive">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="${isSaved ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                    </button>
                </div>
            </div>

            <div class="drive-metrics-row">
                <div>
                    <span class="drive-pkg mono">${formatLpa(d.packageLpa)} <small>LPA</small></span>
                    <span class="drive-inhand mono">Est. ${app.formatInr(est.monthlyInHand)}/mo in-hand</span>
                </div>
                <span class="drive-cutoff mono">Min ${Number(d.minCgpa).toFixed(2)}<br><small class="muted">CGPA</small></span>
            </div>

            <div class="fit-block">
                <div class="meter-track"><span class="meter-fill ${fit.ok ? "ok" : "bad"}" style="width:${fit.pct}%"></span></div>
                <div class="fit-caption ${fit.ok ? "ok" : "bad"}">
                    <span>${fit.text}</span>
                    <span class="mono">You: ${myCgpa().toFixed(2)}</span>
                </div>
            </div>

            <p class="drive-desc">${esc(d.description || "No detailed role description provided.")}</p>

            <div class="drive-footer">
                <span class="deadline-tag ${left >= 0 && left <= 7 ? "urgent" : ""}">${deadlineLabel}</span>
                <div class="drive-cta-group">
                    <button type="button" class="btn btn-outline btn-sm" data-detail="${d.id}">Inspect</button>
                    <button type="button" class="btn ${d.applied ? "btn-teal" : "btn-primary"} btn-sm" data-apply="${d.id}" ${d.applied || !d.eligible ? "disabled" : ""}>
                        ${d.applied ? "Applied ✓" : "Apply"}
                    </button>
                </div>
            </div>
        </article>`;
    }

    function renderDrives() {
        const q = $("driveSearch").value.trim().toLowerCase();
        const sort = $("driveSort").value;
        const minPkg = Number($("driveMinPkg").value) || 0;
        $("driveMinPkgOut").textContent = minPkg > 0 ? `${minPkg}+ LPA` : "Any";

        $("driveFilters").innerHTML = FILTERS.map(([key, label]) => `
            <button type="button" class="chip ${key === filter ? "on" : ""}" data-f="${key}" aria-pressed="${key === filter}">
                ${label} <em>${drives.filter(filterPredicates[key]).length}</em>
            </button>
        `).join("");

        const rows = drives
            .filter(filterPredicates[filter])
            .filter(d => Number(d.packageLpa) >= minPkg)
            .filter(d => `${d.companyName} ${d.roleTitle} ${d.description || ""}`.toLowerCase().includes(q));

        rows.sort((a, b) => {
            if (sort === "pay") return Number(b.packageLpa) - Number(a.packageLpa);
            if (sort === "cgpa") return Number(a.minCgpa) - Number(b.minCgpa);
            if (sort === "match") return (Number(b.eligible && !b.applied) - Number(a.eligible && !a.applied)) || (Number(b.packageLpa) - Number(a.packageLpa));
            const ac = daysLeft(a.deadline) < 0 ? 1 : 0;
            const bc = daysLeft(b.deadline) < 0 ? 1 : 0;
            return (ac - bc) || (daysLeft(a.deadline) - daysLeft(b.deadline));
        });

        $("studentDriveCount").textContent = `Showing ${rows.length} of ${drives.length}`;
        const listEl = $("studentDrivesList");
        listEl.classList.toggle("list-view", layoutMode === "list");
        listEl.innerHTML = rows.length
            ? rows.map(driveCardHtml).join("")
            : `<div class="empty-box"><h3>No matching placement drives</h3><p>${drives.length ? "Try lowering the Min LPA slider or clearing filters." : "No drives have been published yet."}</p></div>`;
    }

    function openDriveDetail(d) {
        const fit = computeFit(d);
        const est = app.estimateCtcBreakdown(d.packageLpa);
        const left = daysLeft(d.deadline);
        const existingNote = prepNotes[String(d.id)] || "";

        const bodyHtml = `
            <div class="detail-kv-grid">
                <div class="detail-kv"><span>Annual CTC</span><strong class="mono">${formatLpa(d.packageLpa)} LPA</strong></div>
                <div class="detail-kv"><span>Minimum CGPA</span><strong class="mono">${Number(d.minCgpa).toFixed(2)}</strong></div>
                <div class="detail-kv"><span>Deadline</span><strong>${app.formatDate(d.deadline)}</strong></div>
                <div class="detail-kv"><span>Eligibility</span><strong style="color:${fit.ok ? "var(--teal)" : "var(--danger)"}">${fit.text}</strong></div>
            </div>

            <div class="ctc-box">
                <div style="font-size:12.5px;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;color:var(--muted)">Estimated Fresher In-Hand Breakdown</div>
                <div class="ctc-row"><span>Estimated Base Salary</span><span class="mono">${app.formatInr(est.base)}/yr</span></div>
                <div class="ctc-row"><span>Bonus / Variable / ESOPs</span><span class="mono">${app.formatInr(est.variable)}/yr</span></div>
                <div class="ctc-row"><span>Est. Monthly PF + Tax</span><span class="mono">−${app.formatInr(est.pfMonthly + est.taxMonthly)}/mo</span></div>
                <div class="ctc-row ctc-total"><span>Est. Monthly Take-Home</span><span class="mono">${app.formatInr(est.monthlyInHand)}/mo</span></div>
            </div>

            <div>
                <h3 style="font-size:13.5px;font-weight:800;margin-bottom:6px">Role Overview &amp; Process</h3>
                <p class="muted" style="white-space:pre-line">${esc(d.description || "No additional description provided.")}</p>
            </div>

            <div class="field">
                <label for="drawerPrepNote">Personal Prep Notes (saved per drive for your account)</label>
                <textarea id="drawerPrepNote" rows="4" placeholder="Note key DSA patterns, resume points, or interview dates for ${esc(d.companyName)}…">${esc(existingNote)}</textarea>
                <small class="muted" id="prepNoteSavedHint">Auto-saves locally as you type.</small>
            </div>
        `;

        const footerHtml = `
            <span class="muted sm">${left < 0 ? "Applications closed" : left === 0 ? "Closes today" : `${left} days remaining`}</span>
            <button type="button" id="drawerApplyBtn" class="btn ${d.applied ? "btn-teal" : "btn-primary"}" ${d.applied || !d.eligible ? "disabled" : ""}>
                ${d.applied ? "Application Submitted ✓" : "Apply for this Drive"}
            </button>
        `;

        app.openDrawer({ title: d.companyName, subtitle: d.roleTitle, avatarSeed: d.companyName, bodyHtml, footerHtml });

        $("drawerPrepNote")?.addEventListener("input", (e) => {
            prepNotes[String(d.id)] = e.target.value;
            persistNotes();
            if ($("prepNoteSavedHint")) $("prepNoteSavedHint").textContent = "Saved ✓";
        });
        $("drawerApplyBtn")?.addEventListener("click", async () => {
            await handleApply(d, $("drawerApplyBtn"));
            app.closeDrawer();
        });
    }

    function renderCompareTray() {
        const tray = $("compareTray");
        if (!compareIds.size) { tray.classList.add("hidden"); return; }
        tray.classList.remove("hidden");
        const sel = drives.filter(d => compareIds.has(d.id));
        $("compareCount").textContent = `${sel.length} / 3 selected`;
        $("comparePills").innerHTML = sel.map(d => `<span class="compare-pill">${esc(d.companyName)}</span>`).join("");
    }

    function openCompareModal() {
        const sel = drives.filter(d => compareIds.has(d.id));
        if (!sel.length) return;
        const maxPkg = Math.max(...sel.map(d => Number(d.packageLpa) || 0));
        const minCut = Math.min(...sel.map(d => Number(d.minCgpa) || 10));

        $("compareBody").innerHTML = sel.map(d => {
            const fit = computeFit(d);
            const est = app.estimateCtcBreakdown(d.packageLpa);
            const margin = (myCgpa() - Number(d.minCgpa)).toFixed(2);
            const winPkg = Number(d.packageLpa) === maxPkg && sel.length > 1;
            const winCut = Number(d.minCgpa) === minCut && sel.length > 1;
            return `
            <div class="compare-col">
                <div class="drive-identity">
                    <span class="company-avatar" style="background:${app.avatarColor(d.companyName)}">${esc(app.initials(d.companyName))}</span>
                    <div><h3 style="font-size:15px">${esc(d.companyName)}</h3><p class="drive-role">${esc(d.roleTitle)}</p></div>
                </div>
                <div class="compare-row"><span class="muted">Annual CTC</span><strong class="mono ${winPkg ? "winner-val" : ""}">${formatLpa(d.packageLpa)} LPA ${winPkg ? "★" : ""}</strong></div>
                <div class="compare-row"><span class="muted">Est. In-Hand</span><strong class="mono">${app.formatInr(est.monthlyInHand)}/mo</strong></div>
                <div class="compare-row"><span class="muted">Min CGPA</span><strong class="mono ${winCut ? "winner-val" : ""}">${Number(d.minCgpa).toFixed(2)} ${winCut ? "✓" : ""}</strong></div>
                <div class="compare-row"><span class="muted">Your Margin</span><strong class="mono" style="color:${Number(margin) >= 0 ? "var(--teal)" : "var(--danger)"}">${Number(margin) >= 0 ? "+" : ""}${margin}</strong></div>
                <div class="compare-row"><span class="muted">Deadline</span><strong>${app.formatDate(d.deadline)}</strong></div>
                <div class="compare-row"><span class="muted">Status</span><strong style="color:${fit.ok ? "var(--teal)" : "var(--danger)"}">${fit.text}</strong></div>
            </div>`;
        }).join("");
        $("compareDlg").showModal();
    }

    // ==========================================
    // MY APPLICATIONS + DOSSIER EXPORT
    // ==========================================
    function renderApplications() {
        const stFilter = $("appStatusFilter").value;
        const total = apps.length;
        const cShort = apps.filter(a => a.status === "SHORTLISTED").length;
        const cApp = apps.filter(a => a.status === "APPLIED").length;
        const cRej = apps.filter(a => a.status === "REJECTED").length;

        $("stFunnelMeta").innerHTML = `
            <span>Total Submitted: <strong class="mono">${total}</strong></span>
            <span style="color:var(--teal)">Shortlisted: <strong class="mono">${cShort}</strong></span>
            <span style="color:var(--ochre)">Under Review: <strong class="mono">${cApp}</strong></span>
            <span style="color:var(--danger)">Not Selected: <strong class="mono">${cRej}</strong></span>
        `;

        $("stFunnelBar").innerHTML = total
            ? `<div class="funnel-seg shortlisted" style="width:${(cShort / total) * 100}%"></div>
               <div class="funnel-seg applied" style="width:${(cApp / total) * 100}%"></div>
               <div class="funnel-seg rejected" style="width:${(cRej / total) * 100}%"></div>`
            : "";

        const rows = stFilter === "ALL" ? apps : apps.filter(a => a.status === stFilter);
        const wrap = $("studentAppsCards");
        if (!rows.length) {
            wrap.innerHTML = `<div class="empty-box"><h3>${apps.length ? "No applications in this filter" : "No applications yet"}</h3><p>Explore open drives and submit your first application.</p></div>`;
            return;
        }

        wrap.innerHTML = rows.map(a => {
            const st = String(a.status || "APPLIED").toUpperCase();
            const isShort = st === "SHORTLISTED";
            const isRej = st === "REJECTED";
            const bCls = isShort ? "badge-shortlisted" : isRej ? "badge-rejected" : "badge-applied";
            const bTxt = isShort ? "Shortlisted" : isRej ? "Not Selected" : "Under Review";
            return `
            <article class="app-card">
                <div class="drive-identity">
                    <span class="company-avatar" style="background:${app.avatarColor(a.companyName)}">${esc(app.initials(a.companyName))}</span>
                    <div>
                        <h3 style="font-size:15px;font-weight:800">${esc(a.companyName)}</h3>
                        <p class="drive-role">${esc(a.roleTitle)}</p>
                        <small class="muted">Applied ${app.formatDateTime(a.appliedAt)}</small>
                    </div>
                </div>
                <div class="stepper">
                    <div class="step done"><span class="step-dot"></span><span>Submitted</span></div>
                    <div class="step-line done"></div>
                    <div class="step done"><span class="step-dot"></span><span>Review</span></div>
                    <div class="step-line ${isShort ? "done" : ""}"></div>
                    <div class="step ${isShort ? "done" : isRej ? "rejected" : ""}"><span class="step-dot"></span><span>${isShort ? "Shortlisted" : isRej ? "Closed" : "Decision"}</span></div>
                </div>
                <div style="display:flex;align-items:center;gap:8px">
                    <span class="badge ${bCls}">${bTxt}</span>
                    <button type="button" class="btn btn-outline btn-sm" data-app-inspect="${a.driveId}">Notes</button>
                </div>
            </article>`;
        }).join("");
    }

    function downloadSummary() {
        const lines = [
            "================================================",
            "       CAMPUSCONNECT — PLACEMENT DOSSIER        ",
            "================================================",
            `Student  : ${user?.name || "N/A"}`,
            `Email    : ${user?.email || "N/A"}`,
            `Branch   : ${user?.branch || "N/A"}`,
            `CGPA     : ${myCgpa().toFixed(2)}`,
            `Exported : ${new Date().toLocaleString("en-IN")}`,
            "",
            `APPLICATIONS (${apps.length}):`,
            "------------------------------------------------",
            ...(apps.length
                ? apps.map((a, i) => `${i + 1}. ${a.companyName} — ${a.roleTitle} | ${a.status} | Applied ${app.formatDateTime(a.appliedAt)}`)
                : ["No applications submitted yet."])
        ];
        const link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/plain" }));
        link.download = `CampusConnect-Dossier-${(user?.name || "Student").replace(/\s+/g, "-")}.txt`;
        link.click();
        URL.revokeObjectURL(link.href);
        app.showToast("Placement dossier downloaded.", "success");
    }

    // ==========================================
    // PLANNER: CALENDAR + CUSTOM CHECKLIST + 14-DAY STREAK + SVG FOCUS TIMER
    // ==========================================
    function renderCalendar() {
        $("plMonth").textContent = calMonth.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
        const byDate = {};
        drives.forEach(d => { (byDate[d.deadline] ||= []).push(d); });

        const firstDay = (calMonth.getDay() + 6) % 7;
        const lastDate = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 0).getDate();
        const todayKey = isoDate(new Date());

        let html = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(w => `<span class="pl-wd">${w}</span>`).join("");
        html += "<i></i>".repeat(firstDay);

        for (let day = 1; day <= lastDate; day++) {
            const key = isoDate(new Date(calMonth.getFullYear(), calMonth.getMonth(), day));
            const list = byDate[key] || [];
            const dots = list.slice(0, 3).map(d => `<span class="cal-dot ${d.applied ? "applied" : d.eligible ? "eligible" : "locked"}"></span>`).join("");
            html += `<button type="button" class="pl-d ${list.length ? "has" : ""} ${key === todayKey ? "today" : ""} ${key === selectedCalDate ? "selected" : ""}" data-cal-date="${key}" ${list.length ? "" : "tabindex=-1"}>
                <span>${day}</span>${dots ? `<span class="cal-dots">${dots}</span>` : ""}
            </button>`;
        }
        $("plCal").innerHTML = html;

        const targetKey = selectedCalDate || todayKey;
        const dayDrives = byDate[targetKey] || [];
        $("plDay").innerHTML = dayDrives.length
            ? dayDrives.map(d => `
                <div class="pl-day-item">
                    <div>
                        <strong>${esc(d.companyName)}</strong> · ${esc(d.roleTitle)}
                        <div class="muted sm mono">${formatLpa(d.packageLpa)} LPA · Min ${Number(d.minCgpa).toFixed(2)}</div>
                    </div>
                    <div style="display:flex;align-items:center;gap:8px">
                        <span class="badge ${d.applied ? "badge-shortlisted" : d.eligible ? "badge-applied" : "badge-rejected"}">${d.applied ? "Applied" : d.eligible ? "Eligible" : "Locked"}</span>
                        <button type="button" class="btn btn-outline btn-sm" data-cal-open="${d.id}">Open</button>
                    </div>
                </div>`).join("")
            : `<p class="muted sm">${selectedCalDate ? `No drives closing on ${app.formatDate(selectedCalDate)}.` : "Pick any highlighted date to inspect closing drives."}</p>`;
    }

    function renderChecklist() {
        const doneCount = prepTasks.filter(t => t.done).length;
        const pct = prepTasks.length ? Math.round((doneCount / prepTasks.length) * 100) : 0;
        $("plBar").style.width = `${pct}%`;
        $("plPctBadge").textContent = `${pct}%`;
        $("plMsg").textContent = pct === 100 ? "Checklist complete! Ready for interviews." : `${doneCount} of ${prepTasks.length} preparation milestones completed.`;

        $("plList").innerHTML = prepTasks.map(t => `
            <li class="${t.done ? "checked" : ""}">
                <label>
                    <input type="checkbox" data-task-toggle="${esc(t.id)}" ${t.done ? "checked" : ""}>
                    <span>${esc(t.text)}</span>
                </label>
                <button type="button" class="pl-del-task" data-task-del="${esc(t.id)}" aria-label="Remove task">&times;</button>
            </li>
        `).join("");

        // 14-day streak + heatmap
        const today = new Date();
        const set = new Set(practiceDays);
        let streak = 0;
        const cursor = new Date(today);
        if (!set.has(isoDate(cursor))) cursor.setDate(cursor.getDate() - 1);
        while (set.has(isoDate(cursor))) { streak++; cursor.setDate(cursor.getDate() - 1); }

        $("plStreak").textContent = `${streak}-day streak`;
        $("plPracticed").disabled = set.has(isoDate(today));
        $("plPracticed").textContent = set.has(isoDate(today)) ? "Logged today ✓" : "Log today's prep";

        const cells = [];
        for (let i = 13; i >= 0; i--) {
            const d = new Date(today);
            d.setDate(today.getDate() - i);
            const k = isoDate(d);
            cells.push(`<span class="hm-cell ${set.has(k) ? "on" : ""}" title="${app.formatDate(k)}: ${set.has(k) ? "Practiced" : "No log"}"></span>`);
        }
        $("plHeatmap").innerHTML = cells.join("");
    }

    // SVG Ring Focus Timer
    let timerTotalSecs = 1500;
    let timerSecs = 1500;
    let timerInterval = null;
    const TIMER_CIRC = 2 * Math.PI * 52;

    function renderTimerDisplay() {
        const m = String(Math.floor(timerSecs / 60)).padStart(2, "0");
        const s = String(timerSecs % 60).padStart(2, "0");
        $("plTime").textContent = `${m}:${s}`;
        const progress = timerTotalSecs ? (timerTotalSecs - timerSecs) / timerTotalSecs : 0;
        $("plTimerArc").style.strokeDashoffset = String(progress * TIMER_CIRC);
        $("plSessions").textContent = `${focusSessionsToday} block${focusSessionsToday === 1 ? "" : "s"} today`;
    }

    function stopTimer() {
        clearInterval(timerInterval);
        timerInterval = null;
        $("plStart").textContent = "Start Session";
    }

    // ==========================================
    // WHAT-IF CGPA LAB & NEXT-SEMESTER SGPA CALCULATOR
    // ==========================================
    function renderWhatIf() {
        const sim = Number($("whatIf").value);
        $("whatIfVal").textContent = sim.toFixed(2);
        const open = drives.filter(d => daysLeft(d.deadline) >= 0);
        const unlocked = open.filter(d => Number(d.minCgpa) <= sim);
        const nowCount = open.filter(d => Number(d.minCgpa) <= myCgpa()).length;
        const topSimPkg = unlocked.reduce((m, d) => Math.max(m, Number(d.packageLpa) || 0), 0);
        const diff = unlocked.length - nowCount;

        $("whatIfOut").textContent = `At ${sim.toFixed(2)} CGPA you unlock ${unlocked.length}/${open.length} open drives` +
            (diff > 0 ? ` (+${diff} more, up to ${formatLpa(topSimPkg)} LPA).` : diff < 0 ? ` (${diff} fewer than today).` : ".");

        $("whatIfUnlocked").innerHTML = open.length
            ? open.map(d => {
                const ok = Number(d.minCgpa) <= sim;
                return `<span class="unlock-pill ${ok ? "" : "locked"}">${esc(d.companyName)} (${Number(d.minCgpa).toFixed(1)})</span>`;
            }).join("")
            : `<span class="muted sm">Active campus drives will appear here for simulation.</span>`;
    }

    function renderSgpaCalculator() {
        const done = Math.max(1, Math.min(7, Number($("sgpaDoneSems").value) || 4));
        const target = Math.max(0, Math.min(10, Number($("sgpaTarget").value) || 8.0));
        const curr = myCgpa();
        const needed = target * (done + 1) - curr * done;
        const box = $("sgpaResult");

        if (needed <= 0) {
            box.innerHTML = `<span style="color:var(--teal)">You have already exceeded ${target.toFixed(2)} CGPA!</span>`;
        } else if (needed > 10) {
            const maxNext = ((curr * done + 10) / (done + 1)).toFixed(2);
            box.innerHTML = `<span style="color:var(--danger)">Not possible in 1 semester (needs ${needed.toFixed(2)} SGPA).</span><br><small class="muted">Scoring a perfect 10.00 next semester brings your CGPA to <strong class="mono">${maxNext}</strong>.</small>`;
        } else {
            const tone = needed > 9.0 ? "var(--ochre)" : "var(--teal)";
            box.innerHTML = `Score <strong class="mono" style="font-size:18px;color:${tone}">${needed.toFixed(2)} SGPA</strong> in Semester ${done + 1} to reach <strong class="mono">${target.toFixed(2)}</strong> overall CGPA.`;
        }
    }

    function fillProfile() {
        $("profName").value = user?.name || "";
        $("profEmail").value = user?.email || "";
        $("profBranch").value = user?.branch || "";
        $("profCgpa").value = user?.cgpa ?? "";
        $("whatIf").value = myCgpa();
        $("sgpaTarget").value = Math.min(10, +(myCgpa() + 0.5).toFixed(2));
    }

    // ==========================================
    // COMMAND PALETTE & SINGLE DATA LOAD
    // ==========================================
    function registerStudentCommands() {
        app.registerCommands(() => [
            { label: "Overview & Top Picks", hint: "View", run: () => switchView("overview") },
            { label: "Explore Placement Drives", hint: "View", run: () => switchView("drives") },
            { label: "My Applications & Tracker", hint: "View", run: () => switchView("applications") },
            { label: "Prep Planner & Deadline Calendar", hint: "View", run: () => switchView("planner") },
            { label: "CGPA Lab & SGPA Calculator", hint: "View", run: () => switchView("profile") },
            { label: "Export Placement Dossier (.txt)", hint: "Action", run: downloadSummary },
            ...drives.map(d => ({
                label: `${d.companyName} — ${d.roleTitle}`,
                hint: `${formatLpa(d.packageLpa)} LPA`,
                run: () => openDriveDetail(d)
            }))
        ]);
    }

    async function loadData() {
        $("studentDrivesList").setAttribute("aria-busy", "true");
        try {
            const [d, a] = await Promise.all([
                app.apiRequest("/api/student/drives"),
                app.apiRequest("/api/student/applications")
            ]);
            const appliedIds = new Set(a.map(x => String(x.driveId)));
            d.forEach(item => { item.applied = Boolean(item.applied) || appliedIds.has(String(item.id)); });
            drives = d;
            apps = a;

            checkShortlistCelebration();
            renderStudentNav();
            renderOverview();
            renderDrives();
            renderApplications();
            renderCalendar();
            renderChecklist();
            renderWhatIf();
            renderSgpaCalculator();
            renderCompareTray();
            registerStudentCommands();
        } finally {
            $("studentDrivesList").setAttribute("aria-busy", "false");
        }
    }

    async function handleApply(d, btn) {
        if (!d || d.applied || !d.eligible) return;
        const ok = await app.confirmDialog(
            `Submit your application for ${d.roleTitle} at ${d.companyName}? Once submitted, it cannot be withdrawn.`,
            "Submit Application",
            "Confirm Application"
        );
        if (!ok) return;

        app.setButtonLoading(btn, true, "Submitting…");
        try {
            await app.apiRequest(`/api/student/drives/${encodeURIComponent(d.id)}/apply`, { method: "POST" });
            app.showToast(`Applied to ${d.companyName}! Best of luck.`, "success");
            app.pushNotification("Application Submitted", `${d.companyName} — ${d.roleTitle}`);
            await loadData();
        } catch (err) {
            app.showToast(err.message || "Unable to submit application.", "error");
        } finally {
            app.setButtonLoading(btn, false);
        }
    }

    // ==========================================
    // EVENT LISTENERS
    // ==========================================
    $("readinessWidget").addEventListener("click", openReadinessBreakdown);
    $("readinessWidget").addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openReadinessBreakdown(); } });

    $("stTopPicks").addEventListener("click", (e) => {
        const det = e.target.closest("[data-pick-detail]");
        if (det) { const d = drives.find(x => x.id === Number(det.dataset.pickDetail)); if (d) openDriveDetail(d); return; }
        const appBtn = e.target.closest("[data-pick-apply]");
        if (appBtn) { const d = drives.find(x => x.id === Number(appBtn.dataset.pickApply)); if (d) handleApply(d, appBtn); }
    });

    $("studentDrivesList").addEventListener("click", (e) => {
        const saveBtn = e.target.closest("[data-save]");
        if (saveBtn) {
            const id = Number(saveBtn.dataset.save);
            saved.has(id) ? saved.delete(id) : saved.add(id);
            persistSaved(); renderOverview(); renderDrives(); return;
        }
        const cmpBtn = e.target.closest("[data-compare]");
        if (cmpBtn) {
            const id = Number(cmpBtn.dataset.compare);
            if (compareIds.has(id)) compareIds.delete(id);
            else {
                if (compareIds.size >= 3) return app.showToast("Compare up to 3 drives at once.", "info");
                compareIds.add(id);
            }
            renderDrives(); renderCompareTray(); return;
        }
        const detailBtn = e.target.closest("[data-detail]");
        if (detailBtn) { const d = drives.find(x => x.id === Number(detailBtn.dataset.detail)); if (d) openDriveDetail(d); return; }
        const applyBtn = e.target.closest("[data-apply]");
        if (applyBtn && !applyBtn.disabled) { const d = drives.find(x => x.id === Number(applyBtn.dataset.apply)); if (d) handleApply(d, applyBtn); }
    });

    $("studentAppsCards").addEventListener("click", (e) => {
        const btn = e.target.closest("[data-app-inspect]");
        if (!btn) return;
        const d = drives.find(x => x.id === Number(btn.dataset.appInspect));
        if (d) openDriveDetail(d);
    });

    $("driveFilters").addEventListener("click", (e) => { const c = e.target.closest("[data-f]"); if (c) { filter = c.dataset.f; renderDrives(); } });
    $("driveSearch").addEventListener("input", app.debounce(renderDrives, 160));
    $("driveMinPkg").addEventListener("input", renderDrives);
    $("driveSort").addEventListener("change", renderDrives);

    $("stViewGrid").addEventListener("click", () => { layoutMode = "grid"; $("stViewGrid").classList.add("active"); $("stViewList").classList.remove("active"); renderDrives(); });
    $("stViewList").addEventListener("click", () => { layoutMode = "list"; $("stViewList").classList.add("active"); $("stViewGrid").classList.remove("active"); renderDrives(); });

    $("appStatusFilter").addEventListener("change", renderApplications);
    $("downloadSummaryBtn").addEventListener("click", downloadSummary);
    $("clearCompareBtn").addEventListener("click", () => { compareIds.clear(); renderDrives(); renderCompareTray(); });
    $("openCompareBtn").addEventListener("click", openCompareModal);
    $("closeCompareDlg").addEventListener("click", () => $("compareDlg").close());

    // Planner Events
    $("plPrev").addEventListener("click", () => { calMonth.setMonth(calMonth.getMonth() - 1); renderCalendar(); });
    $("plNext").addEventListener("click", () => { calMonth.setMonth(calMonth.getMonth() + 1); renderCalendar(); });
    $("plCal").addEventListener("click", (e) => {
        const cell = e.target.closest("[data-cal-date]");
        if (!cell) return;
        selectedCalDate = cell.dataset.calDate;
        renderCalendar();
    });
    $("plDay").addEventListener("click", (e) => {
        const btn = e.target.closest("[data-cal-open]");
        if (!btn) return;
        const d = drives.find(x => x.id === Number(btn.dataset.calOpen));
        if (d) openDriveDetail(d);
    });

    $("plList").addEventListener("change", (e) => {
        const id = e.target.dataset.taskToggle;
        if (!id) return;
        const task = prepTasks.find(t => t.id === id);
        if (task) { task.done = e.target.checked; persistTasks(); renderChecklist(); renderOverview(); }
    });
    $("plList").addEventListener("click", (e) => {
        const del = e.target.closest("[data-task-del]");
        if (!del) return;
        prepTasks = prepTasks.filter(t => t.id !== del.dataset.taskDel);
        persistTasks(); renderChecklist(); renderOverview();
    });
    $("plAddForm").addEventListener("submit", (e) => {
        e.preventDefault();
        const text = $("plAddInput").value.trim();
        if (!text) return;
        prepTasks.push({ id: `c_${Date.now()}`, text, done: false });
        $("plAddInput").value = "";
        persistTasks(); renderChecklist(); renderOverview();
    });
    $("plPracticed").addEventListener("click", () => {
        practiceDays.push(isoDate(new Date()));
        persistPractice();
        renderChecklist();
        app.showToast("Prep session logged! Keep the streak alive.", "success");
    });

    document.querySelectorAll("[data-timer-min]").forEach(btn => {
        btn.addEventListener("click", () => {
            stopTimer();
            document.querySelectorAll("[data-timer-min]").forEach(b => b.classList.remove("active-chip"));
            btn.classList.add("active-chip");
            timerTotalSecs = Number(btn.dataset.timerMin) * 60;
            timerSecs = timerTotalSecs;
            renderTimerDisplay();
        });
    });
    $("plStart").addEventListener("click", () => {
        if (timerInterval) return stopTimer();
        $("plStart").textContent = "Pause";
        timerInterval = setInterval(() => {
            timerSecs--;
            if (timerSecs <= 0) {
                stopTimer();
                app.playChime();
                if (timerTotalSecs >= 1500) {
                    focusSessionsToday++;
                    const map = app.loadPref("focus_sessions", {});
                    map[isoDate(new Date())] = focusSessionsToday;
                    app.savePref("focus_sessions", map);
                }
                timerSecs = timerTotalSecs;
                app.showToast("Focus block complete! Great discipline.", "success");
            }
            renderTimerDisplay();
        }, 1000);
    });
    $("plReset").addEventListener("click", () => { stopTimer(); timerSecs = timerTotalSecs; renderTimerDisplay(); });

    // CGPA Lab & Profile Events
    $("whatIf").addEventListener("input", renderWhatIf);
    $("sgpaDoneSems").addEventListener("input", renderSgpaCalculator);
    $("sgpaTarget").addEventListener("input", renderSgpaCalculator);

    $("profileForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const branch = $("profBranch").value.trim();
        const cgpa = Number($("profCgpa").value);
        if (!branch || Number.isNaN(cgpa) || cgpa < 0 || cgpa > 10) return app.showToast("Enter a valid branch and CGPA (0–10).", "error");
        const btn = $("profileSubmitBtn");
        app.setButtonLoading(btn, true, "Saving…");
        try {
            const updated = await app.apiRequest("/api/student/profile", { method: "PUT", body: { branch, cgpa } });
            Object.assign(user, updated);
            fillProfile();
            app.showToast("Academic profile saved. Eligibility updated.", "success");
            app.pushNotification("Profile Updated", `${branch} · CGPA ${cgpa.toFixed(2)}`);
            await loadData();
        } catch (err) {
            app.showToast(err.message || "Unable to save profile.", "error");
        } finally {
            app.setButtonLoading(btn, false);
        }
    });

    app.refreshStudentData = loadData;
    app.loadStudentDashboard = async (u) => {
        user = u;
        compareIds.clear();
        loadUserPrefs();
        fillProfile();
        switchView("overview");
        await loadData();
    };
})();
