"use strict";

/*
 * CampusConnect v5 — Core Application Runtime
 * Central API client, CSRF lifecycle, session restoration, user-scoped storage,
 * Indian fresher CTC-to-In-Hand estimator, notification center, and view shell routing.
 */

window.CampusConnect = (() => {

    let currentUser = null;
    let notifications = [];
    const csrfEndpoint = "/api/auth/csrf";

    const AVATAR_PALETTE = [
        "#059669", "#0F766E", "#0284C7", "#334155",
        "#B45309", "#15803D", "#0E7490", "#475569"
    ];

    function hashString(str) {
        let h = 0;
        const s = String(str || "C");
        for (let i = 0; i < s.length; i++) {
            h = ((h << 5) - h) + s.charCodeAt(i);
            h |= 0;
        }
        return Math.abs(h);
    }

    function avatarColor(name) {
        return AVATAR_PALETTE[hashString(name) % AVATAR_PALETTE.length];
    }

    function initials(name) {
        const parts = String(name || "U").trim().split(/\s+/).filter(Boolean);
        if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
        return (parts[0] || "U").slice(0, 2).toUpperCase();
    }

    // ==========================================
    // INDIAN FRESHER CTC -> EST. MONTHLY IN-HAND
    // ==========================================
    function estimateCtcBreakdown(lpa) {
        const annual = Math.max(0, Number(lpa) || 0) * 100000;
        if (!annual) return { annual: 0, base: 0, variable: 0, pfMonthly: 0, taxMonthly: 0, monthlyInHand: 0 };
        const baseRatio = lpa >= 15 ? 0.78 : lpa >= 10 ? 0.84 : 0.88;
        const base = annual * baseRatio;
        const variable = annual - base;
        const pfAnnual = Math.min(base * 0.12, 43200);
        // Simplified New Tax Regime approximation (standard deduction 75k)
        const taxable = Math.max(0, base - 75000);
        let tax = 0;
        if (taxable > 1200000) {
            const slabs = [
                [400000, 800000, 0.05],
                [800000, 1200000, 0.10],
                [1200000, 1600000, 0.15],
                [1600000, 2000000, 0.20],
                [2000000, 2400000, 0.25],
                [2400000, Infinity, 0.30]
            ];
            for (const [lo, hi, rate] of slabs) {
                if (taxable > lo) tax += (Math.min(taxable, hi) - lo) * rate;
            }
            tax *= 1.04; // 4% cess
        }
        const monthlyInHand = Math.max(0, Math.round((base - pfAnnual - tax) / 12));
        return {
            annual: Math.round(annual),
            base: Math.round(base),
            variable: Math.round(variable),
            pfMonthly: Math.round(pfAnnual / 12),
            taxMonthly: Math.round(tax / 12),
            monthlyInHand
        };
    }

    function formatInr(amount) {
        return `₹${Math.round(Number(amount) || 0).toLocaleString("en-IN")}`;
    }

    // ==========================================
    // USER-SCOPED LOCAL STORAGE
    // ==========================================
    function storageKey(scope) {
        const uid = currentUser?.id ? `u${currentUser.id}` : "anon";
        return `cc_v5_${uid}_${scope}`;
    }

    function loadPref(scope, fallback) {
        try {
            const raw = localStorage.getItem(storageKey(scope));
            return raw === null ? fallback : JSON.parse(raw);
        } catch {
            return fallback;
        }
    }

    function savePref(scope, value) {
        try {
            localStorage.setItem(storageKey(scope), JSON.stringify(value));
        } catch { /* ignore quota */ }
    }

    // ==========================================
    // CSRF & CENTRAL API CLIENT
    // ==========================================
    function getCsrfCookie() {
        const found = document.cookie.split(";").find(c => c.trim().startsWith("XSRF-TOKEN="));
        if (!found) return null;
        const raw = found.trim().substring("XSRF-TOKEN=".length);
        try { return decodeURIComponent(raw); } catch { return raw; }
    }

    async function refreshCsrfToken() {
        const response = await fetch(csrfEndpoint, {
            method: "GET",
            credentials: "same-origin",
            headers: { "Accept": "application/json" }
        });
        if (!response.ok) throw new Error(`Unable to initialize security token (${response.status}).`);
        const token = getCsrfCookie();
        if (!token) throw new Error("Security token was not received from the server.");
        return token;
    }

    async function ensureCsrfToken() {
        return getCsrfCookie() || refreshCsrfToken();
    }

    async function extractErrorMessage(response) {
        let data = null;
        try {
            const text = await response.text();
            if (text.trim()) {
                try { data = JSON.parse(text); } catch { /* non-JSON */ }
            }
        } catch { /* ignore */ }

        if (data && typeof data === "object") {
            if (typeof data.detail === "string") return data.detail;
            if (typeof data.message === "string") return data.message;
            if (typeof data.title === "string") return data.title;
            if (Array.isArray(data.errors) && data.errors.length > 0) {
                return data.errors.map(e => (typeof e === "string" ? e : e.defaultMessage || e.message || "")).filter(Boolean).join(". ");
            }
        }

        const fallback = {
            400: "Invalid request. Please check the entered details.",
            401: "Your session has expired. Please sign in again.",
            403: "You do not have permission to perform this action.",
            404: "The requested resource was not found.",
            409: "This action conflicts with existing data.",
            500: "Something went wrong on the server."
        };
        return fallback[response.status] || `Request failed (${response.status}).`;
    }

    async function apiRequest(path, options = {}) {
        const method = (options.method || "GET").toUpperCase();
        const requiresCsrf = ["POST", "PUT", "PATCH", "DELETE"].includes(method);
        const headers = { "Accept": "application/json", ...(options.headers || {}) };

        let body = options.body;
        if (body !== undefined && body !== null && typeof body !== "string" && !(body instanceof FormData)) {
            body = JSON.stringify(body);
            headers["Content-Type"] = "application/json";
        }
        if (requiresCsrf) {
            headers["X-XSRF-TOKEN"] = await ensureCsrfToken();
        }

        const response = await fetch(path, { ...options, method, headers, body, credentials: "same-origin" });
        if (!response.ok) {
            const err = new Error(await extractErrorMessage(response));
            err.status = response.status;
            throw err;
        }
        if (response.status === 204) return null;
        const text = await response.text();
        if (!text.trim()) return null;
        try { return JSON.parse(text); } catch { return text; }
    }

    // ==========================================
    // TOASTS & ACTIVITY CENTER
    // ==========================================
    function showToast(message, type = "info") {
        const container = document.getElementById("toastContainer");
        if (!container) return;
        const kind = ["success", "error", "warning", "info"].includes(type) ? type : "info";

        const item = document.createElement("div");
        item.className = `toast-item toast-${kind}`;
        item.setAttribute("role", kind === "error" ? "alert" : "status");

        const span = document.createElement("span");
        span.textContent = message;

        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "toast-close";
        closeBtn.setAttribute("aria-label", "Dismiss");
        closeBtn.textContent = "×";
        closeBtn.addEventListener("click", () => item.remove());

        item.append(span, closeBtn);
        container.appendChild(item);
        setTimeout(() => { if (item.parentNode) item.remove(); }, 4200);
    }

    function renderNotifications() {
        const list = document.getElementById("notifList");
        const dot = document.getElementById("notifDot");
        if (!list || !dot) return;

        if (!notifications.length) {
            dot.classList.add("hidden");
            list.innerHTML = `<li class="notif-item"><span class="muted">All clear — no recent activity yet.</span></li>`;
            return;
        }
        dot.textContent = String(notifications.length > 9 ? "9+" : notifications.length);
        dot.classList.remove("hidden");

        list.innerHTML = "";
        notifications.slice(0, 15).forEach(n => {
            const li = document.createElement("li");
            li.className = "notif-item";
            const strong = document.createElement("strong");
            strong.textContent = n.title;
            const detail = document.createElement("span");
            detail.className = "muted";
            detail.textContent = n.detail;
            const t = document.createElement("time");
            t.textContent = n.time;
            li.append(strong, detail, t);
            list.appendChild(li);
        });
    }

    function pushNotification(title, detail) {
        const time = new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
        notifications.unshift({ title, detail, time });
        if (notifications.length > 25) notifications.pop();
        renderNotifications();
    }

    function clearNotifications() {
        notifications = [];
        renderNotifications();
    }

    // ==========================================
    // HELPERS
    // ==========================================
    function setButtonLoading(button, isLoading, loadingText = "Please wait…") {
        if (!button) return;
        if (isLoading) {
            if (!button.dataset.originalHtml) button.dataset.originalHtml = button.innerHTML;
            button.disabled = true;
            button.textContent = loadingText;
        } else {
            button.disabled = false;
            if (button.dataset.originalHtml) {
                button.innerHTML = button.dataset.originalHtml;
                delete button.dataset.originalHtml;
            }
        }
    }

    function formatDate(dateValue) {
        if (!dateValue) return "N/A";
        const d = new Date(`${dateValue}T00:00:00`);
        if (Number.isNaN(d.getTime())) return "N/A";
        return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
    }

    function formatDateTime(dateValue) {
        if (!dateValue) return "N/A";
        const d = new Date(dateValue);
        if (Number.isNaN(d.getTime())) return "N/A";
        return d.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
    }


    function esc(s) {
        return String(s ?? "").replace(/[&<>"']/g, c => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
        }[c]));
    }

    function countUp(el, to, suffix = "") {
        if (!el) return;
        const end = Number(to) || 0;
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || end === 0) {
            el.textContent = `${end}${suffix}`;
            return;
        }
        const t0 = performance.now();
        const step = (now) => {
            const p = Math.min((now - t0) / 620, 1);
            el.textContent = `${Math.round(end * (1 - Math.pow(1 - p, 3)))}${suffix}`;
            if (p < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
    }


    function debounce(fn, delay = 180) {
        let timer = null;
        return (...args) => {
            clearTimeout(timer);
            timer = setTimeout(() => fn(...args), delay);
        };
    }

    function sanitizeCsvCell(val) {
        let s = String(val ?? "");
        if (/^[=+\-@\t\r]/.test(s)) {
            s = "'" + s;
        }
        return `"${s.replace(/"/g, '""')}"`;
    }

    // ==========================================
    // SHELL ROUTING
    // ==========================================
    function showAuthView() {
        currentUser = null;
        document.getElementById("appShell")?.classList.add("hidden");
        document.getElementById("studentView")?.classList.add("hidden");
        document.getElementById("coordinatorView")?.classList.add("hidden");
        document.getElementById("authShell")?.classList.remove("hidden");
        document.getElementById("notifPopover")?.classList.add("hidden");
    }

    async function showDashboard(user) {
        if (!user || !["STUDENT", "COORDINATOR"].includes(user.role)) {
            showAuthView();
            return;
        }

        currentUser = user;
        document.getElementById("authShell")?.classList.add("hidden");
        document.getElementById("appShell")?.classList.remove("hidden");
        document.getElementById("studentView")?.classList.toggle("hidden", user.role !== "STUDENT");
        document.getElementById("coordinatorView")?.classList.toggle("hidden", user.role !== "COORDINATOR");

        const navName = document.getElementById("navUserName");
        const navRole = document.getElementById("navUserRoleBadge");
        const navAvatar = document.getElementById("navAvatar");
        if (navName) navName.textContent = user.name || "User";
        if (navRole) navRole.textContent = user.role === "STUDENT" ? "Student" : "Coordinator";
        if (navAvatar) navAvatar.textContent = initials(user.name);

        renderNotifications();

        if (user.role === "STUDENT" && typeof window.CampusConnect.loadStudentDashboard === "function") {
            try { await window.CampusConnect.loadStudentDashboard(user); }
            catch (err) { showToast(err.message || "Unable to load student workspace.", "error"); }
        } else if (user.role === "COORDINATOR" && typeof window.CampusConnect.loadCoordinatorDashboard === "function") {
            try { await window.CampusConnect.loadCoordinatorDashboard(user); }
            catch (err) { showToast(err.message || "Unable to load coordinator workspace.", "error"); }
        }
    }

    async function refreshActiveWorkspace() {
        if (!currentUser) return;
        const btn = document.getElementById("refreshDataBtn");
        btn?.classList.add("spinning");
        try {
            if (currentUser.role === "STUDENT" && typeof window.CampusConnect.refreshStudentData === "function") {
                await window.CampusConnect.refreshStudentData();
            } else if (currentUser.role === "COORDINATOR" && typeof window.CampusConnect.refreshCoordinatorData === "function") {
                await window.CampusConnect.refreshCoordinatorData();
            }
            showToast("Workspace synced with server.", "success");
        } catch (err) {
            showToast(err.message || "Unable to refresh data.", "error");
        } finally {
            setTimeout(() => btn?.classList.remove("spinning"), 450);
        }
    }

    async function logout() {
        const btn = document.getElementById("logoutBtn");
        setButtonLoading(btn, true, "Signing out…");
        try {
            await apiRequest("/api/auth/logout", { method: "POST" });
            clearNotifications();
            showAuthView();
            await refreshCsrfToken();
            showToast("Signed out safely.", "success");
        } catch (err) {
            if (err.status === 401) {
                showAuthView();
                try { await refreshCsrfToken(); } catch { /* ignore */ }
                showToast("Your session had already expired.", "info");
            } else {
                showToast(err.message || "Unable to sign out.", "error");
            }
        } finally {
            setButtonLoading(btn, false);
        }
    }

    async function initializeApplication() {
        document.getElementById("logoutBtn")?.addEventListener("click", logout);
        document.getElementById("refreshDataBtn")?.addEventListener("click", refreshActiveWorkspace);

        const notifBtn = document.getElementById("notifBtn");
        const notifPopover = document.getElementById("notifPopover");
        notifBtn?.addEventListener("click", (e) => {
            e.stopPropagation();
            const closed = notifPopover.classList.toggle("hidden");
            notifBtn.setAttribute("aria-expanded", String(!closed));
        });
        document.getElementById("clearNotifsBtn")?.addEventListener("click", clearNotifications);
        document.addEventListener("click", (e) => {
            if (notifPopover && !notifPopover.classList.contains("hidden") && !e.target.closest("#notifWrap")) {
                notifPopover.classList.add("hidden");
                notifBtn?.setAttribute("aria-expanded", "false");
            }
        });

        showAuthView();

        try {
            await ensureCsrfToken();
        } catch {
            showToast("Unable to establish a secure session. Please refresh.", "error");
            return;
        }

        try {
            const user = await apiRequest("/api/auth/me");
            await showDashboard(user);
        } catch (err) {
            if (err.status === 401) showAuthView();
            else showToast(err.message || "Unable to restore session.", "error");
        }
    }

    return {
        apiRequest,
        refreshCsrfToken,
        ensureCsrfToken,
        showToast,
        pushNotification,
        clearNotifications,
        setButtonLoading,
        formatDate,
        formatDateTime,
        esc,
        countUp,
        debounce,
        sanitizeCsvCell,
        formatInr,
        estimateCtcBreakdown,
        avatarColor,
        initials,
        loadPref,
        savePref,
        showAuthView,
        showDashboard,
        initializeApplication,
        getCurrentUser: () => currentUser
    };
})();

document.addEventListener("DOMContentLoaded", () => {
    window.CampusConnect.initializeApplication();
});
