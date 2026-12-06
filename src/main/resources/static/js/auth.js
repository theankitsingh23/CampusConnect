"use strict";

/*
 * CampusConnect v5 — Authentication Module
 * Login, Student Registration, segmented tab switching, and post-auth CSRF rotation.
 */

(() => {
    const app = window.CampusConnect;
    const $ = id => document.getElementById(id);

    const loginForm = $("loginForm");
    const registerForm = $("registerForm");
    const tabLogin = $("tabLogin");
    const tabRegister = $("tabRegister");

    function switchAuthMode(mode) {
        const isLogin = mode === "login";
        loginForm.classList.toggle("hidden", !isLogin);
        registerForm.classList.toggle("hidden", isLogin);

        $("authHeading").textContent = isLogin ? "Welcome back" : "Create your account";
        $("authSubheading").textContent = isLogin
            ? "Sign in to access your CampusConnect workspace."
            : "Register as a student to explore drives and track shortlists.";

        tabLogin.classList.toggle("active-tab", isLogin);
        tabRegister.classList.toggle("active-tab", !isLogin);
        tabLogin.setAttribute("aria-pressed", String(isLogin));
        tabRegister.setAttribute("aria-pressed", String(!isLogin));
    }

    async function completeAuth(user, eventLabel) {
        try { await app.refreshCsrfToken(); } catch (err) { console.error("Post-auth CSRF refresh failed:", err); }
        loginForm.reset();
        registerForm.reset();
        const bar = $("pwMeter");
        if (bar) bar.style.width = "0%";
        await app.showDashboard(user);
        app.showToast(`Welcome, ${user.name || "User"}!`, "success");
        app.pushNotification(eventLabel, `Signed in as ${user.email}`);
    }

    loginForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const email = $("loginEmail").value.trim().toLowerCase();
        const password = $("loginPassword").value;
        if (!email || !password) return app.showToast("Please enter both email and password.", "error");

        const btn = $("loginSubmitBtn");
        app.setButtonLoading(btn, true, "Signing in…");
        try {
            const user = await app.apiRequest("/api/auth/login", { method: "POST", body: { email, password } });
            await completeAuth(user, "Signed in");
        } catch (err) {
            app.showToast(err.message || "Invalid email or password.", "error");
        } finally {
            app.setButtonLoading(btn, false);
        }
    });

    registerForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const name = $("regName").value.trim();
        const email = $("regEmail").value.trim().toLowerCase();
        const password = $("regPassword").value;
        const branch = $("regBranch").value.trim();
        const cgpa = Number($("regCgpa").value);

        if (!name || !email || !branch || Number.isNaN(cgpa)) return app.showToast("Please fill in all required fields.", "error");
        if (password.length < 8) return app.showToast("Password must be at least 8 characters.", "error");
        if (cgpa < 0 || cgpa > 10) return app.showToast("CGPA must be between 0.00 and 10.00.", "error");

        const btn = $("registerSubmitBtn");
        app.setButtonLoading(btn, true, "Creating account…");
        try {
            const user = await app.apiRequest("/api/auth/register", { method: "POST", body: { name, email, password, branch, cgpa } });
            await completeAuth(user, "Account created");
        } catch (err) {
            app.showToast(err.message || "Unable to create your account.", "error");
        } finally {
            app.setButtonLoading(btn, false);
        }
    });

    tabLogin.addEventListener("click", () => switchAuthMode("login"));
    tabRegister.addEventListener("click", () => switchAuthMode("register"));
    $("showRegister").addEventListener("click", () => switchAuthMode("register"));
    $("showLogin").addEventListener("click", () => switchAuthMode("login"));

    switchAuthMode("login");
})();
