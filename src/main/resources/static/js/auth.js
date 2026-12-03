
"use strict";

/*
 * CampusConnect
 * Authentication module.
 *
 * Responsibilities:
 * - Login
 * - Student registration
 * - Authentication form switching
 * - CSRF refresh after authentication
 */


// ==========================================
// AUTHENTICATION MODULE
// ==========================================

(() => {

    const app = window.CampusConnect;


    // ==========================================
    // DOM ELEMENTS
    // ==========================================

    const loginForm = document.getElementById("loginForm");
    const registerForm = document.getElementById("registerForm");

    const tabLogin = document.getElementById("tabLogin");
    const tabRegister = document.getElementById("tabRegister");

    const showRegisterButton = document.getElementById("showRegister");
    const showLoginButton = document.getElementById("showLogin");

    const authHeading = document.getElementById("authHeading");
    const authSubheading = document.getElementById("authSubheading");

    const loginSubmitButton = document.getElementById("loginSubmitBtn");
    const registerSubmitButton = document.getElementById("registerSubmitBtn");


    // ==========================================
    // SWITCH AUTHENTICATION FORM
    // ==========================================

    function switchAuthMode(mode) {

        const isLogin = mode === "login";


        // Toggle forms.
        loginForm.classList.toggle("hidden", !isLogin);
        registerForm.classList.toggle("hidden", isLogin);


        // Update headings.
        authHeading.textContent = isLogin
            ? "Welcome back"
            : "Create your account";

        authSubheading.textContent = isLogin
            ? "Sign in to access your CampusConnect account."
            : "Register as a student to explore placement opportunities.";


        // Update tab styling.
        tabLogin.classList.toggle("active-tab", isLogin);
        tabRegister.classList.toggle("active-tab", !isLogin);


        // Update accessibility state.
        tabLogin.setAttribute("aria-pressed", String(isLogin));
        tabRegister.setAttribute("aria-pressed", String(!isLogin));
    }


    // ==========================================
    // COMPLETE AUTHENTICATION
    // ==========================================

    async function completeAuthentication(user) {

        /*
         * Spring Security can clear the previous CSRF token
         * after successful authentication.
         *
         * Fetch a fresh token before future POST/PUT/PATCH/DELETE
         * operations.
         */

        try {

            await app.refreshCsrfToken();

        } catch (error) {

            // Authentication has already succeeded.
            // Future unsafe requests will retry through ensureCsrfToken().
            console.error("Post-authentication CSRF refresh failed:", error);
        }


        // Clear authentication forms.
        loginForm.reset();
        registerForm.reset();


        // Switch to the correct role-based dashboard.
        await app.showDashboard(user);


        app.showToast(
            `Welcome, ${user.name || "User"}!`,
            "success"
        );
    }


    // ==========================================
    // LOGIN
    // ==========================================

    async function handleLogin(event) {

        event.preventDefault();


        const email = document.getElementById("loginEmail")
            .value.trim().toLowerCase();

        const password = document.getElementById("loginPassword")
            .value;


        const payload = {
            email,
            password
        };


        app.setButtonLoading(
            loginSubmitButton,
            true,
            "Signing in..."
        );


        try {

            const user = await app.apiRequest("/api/auth/login", {
                method: "POST",
                body: payload
            });


            await completeAuthentication(user);

        } catch (error) {

            console.error("Login error:", error);

            app.showToast(
                error.message || "Unable to sign in. Please try again.",
                "error"
            );

        } finally {

            app.setButtonLoading(loginSubmitButton, false);
        }
    }


    // ==========================================
    // STUDENT REGISTRATION
    // ==========================================

    async function handleRegistration(event) {

        event.preventDefault();


        const name = document.getElementById("regName")
            .value.trim();

        const email = document.getElementById("regEmail")
            .value.trim().toLowerCase();

        const password = document.getElementById("regPassword")
            .value;

        const branch = document.getElementById("regBranch")
            .value.trim();

        const cgpa = Number(
            document.getElementById("regCgpa").value
        );


        const payload = {
            name,
            email,
            password,
            branch,
            cgpa
        };


        app.setButtonLoading(
            registerSubmitButton,
            true,
            "Creating account..."
        );


        try {

            const user = await app.apiRequest("/api/auth/register", {
                method: "POST",
                body: payload
            });


            await completeAuthentication(user);

        } catch (error) {

            console.error("Registration error:", error);

            app.showToast(
                error.message || "Unable to create your account.",
                "error"
            );

        } finally {

            app.setButtonLoading(registerSubmitButton, false);
        }
    }


    // ==========================================
    // EVENT LISTENERS
    // ==========================================

    loginForm.addEventListener("submit", handleLogin);

    registerForm.addEventListener("submit", handleRegistration);


    // Authentication tabs.
    tabLogin.addEventListener("click", () => {
        switchAuthMode("login");
    });

    tabRegister.addEventListener("click", () => {
        switchAuthMode("register");
    });


    // Links below the forms.
    showRegisterButton.addEventListener("click", () => {
        switchAuthMode("register");
    });

    showLoginButton.addEventListener("click", () => {
        switchAuthMode("login");
    });


    // ==========================================
    // INITIAL AUTHENTICATION STATE
    // ==========================================

    switchAuthMode("login");


})();
