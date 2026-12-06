"use strict";

/*
 * CampusConnect v5 — Shared UI Studio Components
 * Theme engine, collapsible sidebar + mobile drawer, breadcrumb updater,
 * slide-over inspector drawer, command palette (Ctrl+K), keyboard shortcuts (?),
 * confetti burst, Web Audio focus chime, password meter, and Auth pay estimator.
 */

(() => {
    const app = window.CampusConnect;
    const $ = id => document.getElementById(id);
    const root = document.documentElement;

    // ==========================================
    // THEME ENGINE (Light / Dark)
    // ==========================================
    function applyTheme(theme) {
        root.dataset.theme = theme;
        document.querySelectorAll(".ic-sun").forEach(el => el.classList.toggle("hidden", theme === "dark"));
        document.querySelectorAll(".ic-moon").forEach(el => el.classList.toggle("hidden", theme !== "dark"));
        try { localStorage.setItem("cc_theme", theme); } catch { /* ignore */ }
    }

    let savedTheme = null;
    try { savedTheme = localStorage.getItem("cc_theme"); } catch { /* ignore */ }
    applyTheme(savedTheme || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));

    const toggleTheme = () => applyTheme(root.dataset.theme === "dark" ? "light" : "dark");
    $("themeBtn")?.addEventListener("click", toggleTheme);
    $("authThemeBtn")?.addEventListener("click", toggleTheme);

    // ==========================================
    // SIDEBAR COLLAPSE & MOBILE DRAWER
    // ==========================================
    const sidebar = $("sidebar");
    const sbBackdrop = $("sidebarBackdrop");

    function closeMobileSidebar() {
        sidebar?.classList.remove("mobile-open");
        sbBackdrop?.classList.add("hidden");
    }

    $("sidebarCollapseBtn")?.addEventListener("click", () => {
        const collapsed = sidebar.classList.toggle("collapsed");
        try { localStorage.setItem("cc_sidebar_collapsed", collapsed ? "1" : "0"); } catch { /* ignore */ }
    });

    try {
        if (localStorage.getItem("cc_sidebar_collapsed") === "1") sidebar?.classList.add("collapsed");
    } catch { /* ignore */ }

    $("mobileMenuBtn")?.addEventListener("click", () => {
        sidebar?.classList.add("mobile-open");
        sbBackdrop?.classList.remove("hidden");
    });
    sbBackdrop?.addEventListener("click", closeMobileSidebar);

    app.renderSidebarNav = (sections, activeKey, onSelect) => {
        const nav = $("sidebarNav");
        if (!nav) return;
        nav.innerHTML = sections.map(sec => `
            <div class="nav-section-label sidebar-label">${app.esc(sec.title)}</div>
            ${sec.items.map(item => `
                <button type="button" class="nav-item ${item.key === activeKey ? "active" : ""}" data-nav-key="${app.esc(item.key)}" title="${app.esc(item.label)}">
                    <span class="nav-item-left">${item.icon}<span class="sidebar-label">${app.esc(item.label)}</span></span>
                    ${item.badge !== undefined ? `<span class="nav-badge">${app.esc(item.badge)}</span>` : ""}
                </button>
            `).join("")}
        `).join("");

        nav.onclick = (e) => {
            const btn = e.target.closest("[data-nav-key]");
            if (!btn) return;
            closeMobileSidebar();
            onSelect(btn.dataset.navKey);
        };
    };

    app.setTopbarHeader = (title, sub = "") => {
        if ($("topbarSection")) $("topbarSection").textContent = title;
        if ($("topbarSub")) $("topbarSub").textContent = sub;
    };

    app.setSidebarContextPill = (leftText, rightText) => {
        const pill = $("sidebarContextPill");
        if (!pill) return;
        pill.innerHTML = `<span class="muted">${app.esc(leftText)}</span><strong class="mono">${app.esc(rightText)}</strong>`;
    };

    // ==========================================
    // CONFIRMATION DIALOG
    // ==========================================
    const confirmDlg = $("confirmDlg");
    app.confirmDialog = (message, okLabel = "Confirm", title = "Confirm Action") => new Promise(resolve => {
        $("confirmTitle").textContent = title;
        $("confirmMsg").textContent = message;
        $("confirmOk").textContent = okLabel;
        confirmDlg.returnValue = "";
        confirmDlg.onclose = () => resolve(confirmDlg.returnValue === "ok");
        confirmDlg.showModal();
    });

    // ==========================================
    // SLIDE-OVER INSPECTOR DRAWER
    // ==========================================
    const drawer = $("driveDrawer");
    const drawerBackdrop = $("driveDrawerBackdrop");

    app.openDrawer = ({ title, subtitle, avatarSeed, bodyHtml, footerHtml }) => {
        $("drawerTitle").textContent = title || "Details";
        $("drawerRole").textContent = subtitle || "";
        const av = $("drawerAvatar");
        av.textContent = app.initials(avatarSeed || title);
        av.style.background = app.avatarColor(avatarSeed || title);
        $("drawerBody").innerHTML = bodyHtml || "";
        $("drawerFooter").innerHTML = footerHtml || "";
        drawerBackdrop.classList.remove("hidden");
        drawer.classList.remove("hidden");
    };

    app.closeDrawer = () => {
        drawer?.classList.add("hidden");
        drawerBackdrop?.classList.add("hidden");
    };

    $("closeDrawerBtn")?.addEventListener("click", app.closeDrawer);
    drawerBackdrop?.addEventListener("click", app.closeDrawer);

    // ==========================================
    // CONFETTI & SUBTLE AUDIO CHIME
    // ==========================================
    app.launchConfetti = () => {
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const c = document.createElement("canvas");
        const ctx = c.getContext("2d");
        c.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:220";
        c.width = window.innerWidth;
        c.height = window.innerHeight;
        document.body.appendChild(c);
        const palette = ["#10B981", "#059669", "#34D399", "#F59E0B", "#E2E8F0"];
        const pieces = Array.from({ length: 130 }, () => ({
            x: Math.random() * c.width,
            y: -20 - Math.random() * c.height * 0.35,
            vx: Math.random() * 4 - 2,
            vy: 2.2 + Math.random() * 4.2,
            w: 6 + Math.random() * 6,
            r: Math.random() * Math.PI * 2,
            vr: (Math.random() - 0.5) * 0.2,
            col: palette[Math.floor(Math.random() * palette.length)]
        }));
        const t0 = performance.now();
        (function tick(now) {
            ctx.clearRect(0, 0, c.width, c.height);
            pieces.forEach(p => {
                p.x += p.vx; p.y += p.vy; p.r += p.vr;
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.r);
                ctx.fillStyle = p.col;
                ctx.fillRect(-p.w / 2, -p.w * 0.3, p.w, p.w * 0.6);
                ctx.restore();
            });
            if (now - t0 < 2800) requestAnimationFrame(tick);
            else c.remove();
        })(t0);
    };

    app.playChime = () => {
        try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return;
            const ctx = new Ctx();
            [523.25, 659.25].forEach((freq, idx) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = "sine";
                osc.frequency.value = freq;
                gain.gain.setValueAtTime(0.08, ctx.currentTime + idx * 0.16);
                gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.16 + 0.45);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(ctx.currentTime + idx * 0.16);
                osc.stop(ctx.currentTime + idx * 0.16 + 0.5);
            });
        } catch { /* ignore autoplay restrictions */ }
    };

    // ==========================================
    // COMMAND PALETTE (Ctrl+K) & SHORTCUTS (?)
    // ==========================================
    const cmdDlg = $("cmdDlg");
    const cmdInput = $("cmdInput");
    const cmdList = $("cmdList");
    const shortcutsDlg = $("shortcutsDlg");
    let commandProvider = () => [];
    let filteredCmds = [];
    let activeCmdIdx = 0;

    app.registerCommands = (fn) => { commandProvider = fn; };

    function renderCommands() {
        const q = (cmdInput.value || "").trim().toLowerCase();
        const base = [
            { label: "Toggle Light / Dark Theme", hint: "Appearance", run: toggleTheme },
            { label: "Toggle Workspace Sidebar", hint: "Layout", run: () => $("sidebarCollapseBtn")?.click() },
            { label: "View Keyboard Shortcuts", hint: "Help", run: () => shortcutsDlg?.showModal() }
        ];
        const all = [...(commandProvider() || []), ...base];
        filteredCmds = q ? all.filter(c => `${c.label} ${c.hint || ""}`.toLowerCase().includes(q)) : all;
        activeCmdIdx = 0;

        if (!filteredCmds.length) {
            cmdList.innerHTML = `<li class="cmd-item"><span class="muted">No matching commands or drives.</span></li>`;
            return;
        }
        cmdList.innerHTML = filteredCmds.map((c, i) => `
            <li class="cmd-item ${i === 0 ? "active" : ""}" data-cmd-idx="${i}" role="option">
                <span>${app.esc(c.label)}</span>
                <small>${app.esc(c.hint || "")}</small>
            </li>
        `).join("");
    }

    function openCommandPalette() {
        if (!app.getCurrentUser()) return;
        cmdInput.value = "";
        renderCommands();
        cmdDlg.showModal();
        cmdInput.focus();
    }

    $("cmdPaletteBtn")?.addEventListener("click", openCommandPalette);
    $("shortcutsBtn")?.addEventListener("click", () => shortcutsDlg?.showModal());
    $("closeShortcutsDlg")?.addEventListener("click", () => shortcutsDlg?.close());
    cmdInput?.addEventListener("input", renderCommands);

    cmdList?.addEventListener("click", (e) => {
        const li = e.target.closest("[data-cmd-idx]");
        if (!li) return;
        const item = filteredCmds[Number(li.dataset.cmdIdx)];
        cmdDlg.close();
        if (item && typeof item.run === "function") item.run();
    });

    cmdInput?.addEventListener("keydown", (e) => {
        if (!filteredCmds.length) return;
        if (e.key === "ArrowDown") {
            e.preventDefault();
            activeCmdIdx = (activeCmdIdx + 1) % filteredCmds.length;
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            activeCmdIdx = (activeCmdIdx - 1 + filteredCmds.length) % filteredCmds.length;
        } else if (e.key === "Enter") {
            e.preventDefault();
            const item = filteredCmds[activeCmdIdx];
            cmdDlg.close();
            if (item && typeof item.run === "function") item.run();
            return;
        } else {
            return;
        }
        [...cmdList.children].forEach((el, idx) => el.classList.toggle("active", idx === activeCmdIdx));
    });

    cmdDlg?.addEventListener("click", (e) => { if (e.target === cmdDlg) cmdDlg.close(); });

    document.addEventListener("keydown", (e) => {
        const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName);
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
            e.preventDefault();
            if (cmdDlg.open) cmdDlg.close();
            else openCommandPalette();
        } else if (e.key === "Escape") {
            app.closeDrawer();
            closeMobileSidebar();
        } else if (!typing && app.getCurrentUser()) {
            if (e.key === "?") { e.preventDefault(); shortcutsDlg?.showModal(); }
            else if (e.key === "[") { e.preventDefault(); $("sidebarCollapseBtn")?.click(); }
            else if (e.shiftKey && e.key.toLowerCase() === "d") { e.preventDefault(); toggleTheme(); }
        }
    });

    // ==========================================
    // PASSWORD VISIBILITY, STRENGTH & BRANCH CHIPS
    // ==========================================
    document.querySelectorAll(".pw-toggle").forEach(btn => {
        btn.addEventListener("click", () => {
            const input = $(btn.dataset.target);
            if (!input) return;
            const hidden = input.type === "password";
            input.type = hidden ? "text" : "password";
            btn.textContent = hidden ? "Hide" : "Show";
        });
    });

    $("regPassword")?.addEventListener("input", (e) => {
        const v = e.target.value;
        const score = [v.length >= 8, v.length >= 12, /[A-Z]/.test(v) && /[a-z]/.test(v), /\d/.test(v), /[^A-Za-z0-9]/.test(v)].filter(Boolean).length;
        const bar = $("pwMeter");
        bar.style.width = `${score * 20}%`;
        bar.style.background = score < 3 ? "var(--danger)" : score < 5 ? "var(--ochre)" : "var(--teal)";
        $("pwHint").textContent = !v ? "Use 8+ chars with letters & numbers." : score < 3 ? "Weak — add length, uppercase, or numbers." : score < 5 ? "Good — add a symbol for maximum strength." : "Strong password.";
    });

    document.querySelectorAll("[data-branch-fill]").forEach(btn => {
        btn.addEventListener("click", () => {
            const target = $(btn.dataset.branchFill);
            if (target) { target.value = btn.textContent.trim(); target.focus(); }
        });
    });

    // ==========================================
    // INTERACTIVE SPOTLIGHT HOVER GLOW
    // ==========================================
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const GLOW_SEL = ".glow-card, .kpi-card, .drive-card, .pick-card, .app-card";
        document.addEventListener("pointermove", (e) => {
            const card = e.target.closest(GLOW_SEL);
            if (!card) return;
            const rect = card.getBoundingClientRect();
            card.style.setProperty("--mx", `${e.clientX - rect.left}px`);
            card.style.setProperty("--my", `${e.clientY - rect.top}px`);
        }, { passive: true });
    }

    // ==========================================
    // PUBLIC LANDING LIVE DATABASE SUMMARY (ZERO FAKE DATA)
    // ==========================================
    async function loadPublicSummary() {
        const listEl = $("pubFeaturedList");
        if (!listEl) return;
        try {
            const data = await app.apiRequest("/api/public/summary");
            const s = data?.stats || {};
            if ($("pubActiveDrives")) $("pubActiveDrives").textContent = String(s.activeDrives ?? 0);
            if ($("pubStudents")) $("pubStudents").textContent = String(s.totalStudents ?? 0);
            if ($("pubApps")) $("pubApps").textContent = String(s.totalApplications ?? 0);

            const drives = Array.isArray(data?.featuredDrives) ? data.featuredDrives : [];
            if (!drives.length) {
                listEl.innerHTML = `<li class="muted">No active placement drives published yet. Coordinators can publish drives after signing in.</li>`;
                return;
            }
            listEl.innerHTML = drives.map(d => `
                <li class="unlocked">
                    <span><strong>${app.esc(d.companyName)}</strong> · ${app.esc(d.roleTitle)}</span>
                    <span class="sim-pill">${Number(d.packageLpa).toLocaleString("en-IN", { maximumFractionDigits: 2 })} LPA · ≥ ${Number(d.minCgpa).toFixed(1)}</span>
                </li>
            `).join("");
        } catch {
            listEl.innerHTML = `<li class="muted">Sign in to view live placement drives from your university.</li>`;
        }
    }

    loadPublicSummary();
})();
