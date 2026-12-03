
"use strict";

/*
 * CampusConnect
 * Shared frontend utilities and application initialization.
 *
 * Responsibilities:
 * - API communication
 * - CSRF protection
 * - Session restoration
 * - Dashboard navigation
 * - Toast notifications
 * - Button loading states
 * - Logout
 */

window.CampusConnect = (() => {

    // ==========================================
    // SHARED STATE
    // ==========================================

    let currentUser = null;
    let toastTimeout = null;

    const csrfEndpoint = "/api/auth/csrf";


    // ==========================================
    // CSRF TOKEN MANAGEMENT
    // ==========================================

    function getCsrfCookie() {

        const cookies = document.cookie.split(";");

        const csrfCookie = cookies.find(cookie =>
            cookie.trim().startsWith("XSRF-TOKEN=")
        );

        if (!csrfCookie) {
            return null;
        }

        const cookieValue = csrfCookie.trim().substring(
            "XSRF-TOKEN=".length
        );

        try {
            return decodeURIComponent(cookieValue);
        } catch {
            return cookieValue;
        }
    }


    async function refreshCsrfToken() {

        const response = await fetch(csrfEndpoint, {
            method: "GET",
            credentials: "same-origin",
            headers: {
                "Accept": "application/json"
            }
        });

        if (!response.ok) {
            throw new Error(
                `Unable to initialize security token (${response.status}).`
            );
        }

        const token = getCsrfCookie();

        if (!token) {
            throw new Error(
                "Security token was not received from the server."
            );
        }

        return token;
    }


    async function ensureCsrfToken() {

        const existingToken = getCsrfCookie();

        if (existingToken) {
            return existingToken;
        }

        return refreshCsrfToken();
    }


    // ==========================================
    // API ERROR HANDLING
    // ==========================================

    async function extractErrorMessage(response) {

        let responseData = null;

        try {
            const responseText = await response.text();

            if (responseText.trim()) {
                try {
                    responseData = JSON.parse(responseText);
                } catch {
                    // Ignore HTML or other non-JSON responses.
                }
            }

        } catch {
            // Response body could not be read.
        }


        if (responseData && typeof responseData === "object") {

            if (typeof responseData.detail === "string") {
                return responseData.detail;
            }

            if (typeof responseData.message === "string") {
                return responseData.message;
            }

            if (typeof responseData.title === "string") {
                return responseData.title;
            }

            if (Array.isArray(responseData.errors) &&
                responseData.errors.length > 0) {

                return responseData.errors
                    .map(error => {
                        if (typeof error === "string") {
                            return error;
                        }

                        return error.defaultMessage ||
                            error.message ||
                            "";
                    })
                    .filter(Boolean)
                    .join(". ");
            }
        }


        const statusMessages = {
            400: "Invalid request. Please check your information.",
            401: "Your session has expired. Please sign in again.",
            403: "You do not have permission to perform this action.",
            404: "The requested resource was not found.",
            409: "This action conflicts with existing data.",
            500: "Something went wrong on the server."
        };

        return statusMessages[response.status] ||
            `Request failed (${response.status}).`;
    }


    // ==========================================
    // CENTRAL API REQUEST FUNCTION
    // ==========================================

    async function apiRequest(path, options = {}) {

        const method = (options.method || "GET").toUpperCase();

        const requiresCsrf = [
            "POST",
            "PUT",
            "PATCH",
            "DELETE"
        ].includes(method);


        const headers = {
            "Accept": "application/json",
            ...(options.headers || {})
        };


        let body = options.body;


        // Automatically convert JavaScript objects to JSON.
        if (body !== undefined &&
            body !== null &&
            typeof body !== "string" &&
            !(body instanceof FormData)) {

            body = JSON.stringify(body);
            headers["Content-Type"] = "application/json";
        }


        // Add CSRF token to unsafe HTTP requests.
        if (requiresCsrf) {

            const csrfToken = await ensureCsrfToken();

            headers["X-XSRF-TOKEN"] = csrfToken;
        }


        const response = await fetch(path, {
            ...options,
            method,
            headers,
            body,
            credentials: "same-origin"
        });


        if (!response.ok) {

            const errorMessage = await extractErrorMessage(response);

            const error = new Error(errorMessage);

            error.status = response.status;

            throw error;
        }


        // Handle endpoints that return no content.
        if (response.status === 204) {
            return null;
        }


        const responseText = await response.text();

        if (!responseText.trim()) {
            return null;
        }


        try {
            return JSON.parse(responseText);
        } catch {
            return responseText;
        }
    }


    // ==========================================
    // TOAST NOTIFICATIONS
    // ==========================================

    function showToast(message, type = "info") {

        const toast = document.getElementById("toast");

        if (!toast) {
            return;
        }


        if (toastTimeout) {
            clearTimeout(toastTimeout);
            toastTimeout = null;
        }


        const allowedTypes = [
            "success",
            "error",
            "info"
        ];

        const toastType = allowedTypes.includes(type)
            ? type
            : "info";


        toast.textContent = message;

        toast.className =
            "fixed right-4 top-20 z-50 max-w-sm rounded-lg px-5 py-3 text-sm font-medium shadow-xl";

        toast.classList.add(`toast-${toastType}`);

        toast.classList.remove("hidden");

        toast.setAttribute(
            "role",
            toastType === "error" ? "alert" : "status"
        );


        toastTimeout = setTimeout(() => {

            toast.classList.add("hidden");

            toastTimeout = null;

        }, 3500);
    }


    // ==========================================
    // BUTTON LOADING STATE
    // ==========================================

    function setButtonLoading(button, isLoading, loadingText = "Please wait...") {

        if (!button) {
            return;
        }


        if (isLoading) {

            if (!button.dataset.originalText) {
                button.dataset.originalText = button.textContent.trim();
            }

            button.disabled = true;
            button.textContent = loadingText;

        } else {

            button.disabled = false;

            if (button.dataset.originalText) {
                button.textContent = button.dataset.originalText;
                delete button.dataset.originalText;
            }
        }
    }


    // ==========================================
    // DATE FORMATTING
    // ==========================================

    function formatDate(dateValue) {

        if (!dateValue) {
            return "N/A";
        }

        const date = new Date(`${dateValue}T00:00:00`);

        if (Number.isNaN(date.getTime())) {
            return "N/A";
        }

        return date.toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        });
    }


    function formatDateTime(dateValue) {

        if (!dateValue) {
            return "N/A";
        }

        const date = new Date(dateValue);

        if (Number.isNaN(date.getTime())) {
            return "N/A";
        }

        return date.toLocaleString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        });
    }


    // ==========================================
    // VIEW MANAGEMENT
    // ==========================================

    function hideAllViews() {

        document.getElementById("authView")
            ?.classList.add("hidden");

        document.getElementById("studentView")
            ?.classList.add("hidden");

        document.getElementById("coordinatorView")
            ?.classList.add("hidden");
    }


    function showAuthView() {

        currentUser = null;

        hideAllViews();

        document.getElementById("authView")
            ?.classList.remove("hidden");


        const navUser = document.getElementById("navUser");

        if (navUser) {

            navUser.classList.add("hidden");

            // Remove flex when the authenticated navbar is hidden.
            navUser.classList.remove("flex");
        }
    }


    async function showDashboard(user) {

        if (!user || !user.role) {

            showAuthView();

            return;
        }


        if (!["STUDENT", "COORDINATOR"].includes(user.role)) {

            showAuthView();

            showToast(
                "Your account has an unsupported role.",
                "error"
            );

            return;
        }


        currentUser = user;

        hideAllViews();


        // ======================================
        // AUTHENTICATED NAVIGATION
        // ======================================

        const navUser = document.getElementById("navUser");

        const navUserName = document.getElementById("navUserName");

        const navUserRoleBadge = document.getElementById(
            "navUserRoleBadge"
        );


        if (navUser) {

            navUser.classList.remove("hidden");

            // Important: hidden items must become flex containers.
            navUser.classList.add("flex");
        }


        if (navUserName) {
            navUserName.textContent = user.name || "User";
        }


        if (navUserRoleBadge) {

            navUserRoleBadge.textContent =
                user.role === "STUDENT"
                    ? "Student"
                    : "Coordinator";
        }


        // ======================================
        // ROLE-BASED DASHBOARD
        // ======================================

        if (user.role === "STUDENT") {

            document.getElementById("studentView")
                ?.classList.remove("hidden");


            if (typeof window.CampusConnect.loadStudentDashboard === "function") {

                try {
                    await window.CampusConnect.loadStudentDashboard(user);
                } catch (error) {

                    console.error("Student dashboard error:", error);

                    showToast(
                        error.message || "Unable to load student dashboard.",
                        "error"
                    );
                }
            }

        } else if (user.role === "COORDINATOR") {

            document.getElementById("coordinatorView")
                ?.classList.remove("hidden");


            if (typeof window.CampusConnect.loadCoordinatorDashboard === "function") {

                try {
                    await window.CampusConnect.loadCoordinatorDashboard(user);
                } catch (error) {

                    console.error("Coordinator dashboard error:", error);

                    showToast(
                        error.message || "Unable to load coordinator dashboard.",
                        "error"
                    );
                }
            }
        }
    }


    // ==========================================
    // LOGOUT
    // ==========================================

    async function logout() {

        const logoutButton = document.getElementById("logoutBtn");

        setButtonLoading(logoutButton, true, "Logging out...");


        try {

            await apiRequest("/api/auth/logout", {
                method: "POST"
            });


            showAuthView();

            // Spring Security may clear the old CSRF token on logout.
            await refreshCsrfToken();


            showToast(
                "You have been logged out successfully.",
                "success"
            );

        } catch (error) {

            console.error("Logout error:", error);

            if (error.status === 401) {

                showAuthView();

                try {
                    await refreshCsrfToken();
                } catch {
                    // A fresh token can be requested on the next operation.
                }

                showToast(
                    "Your session has already expired.",
                    "info"
                );

            } else {

                showToast(
                    error.message || "Unable to log out. Please try again.",
                    "error"
                );
            }

        } finally {

            setButtonLoading(logoutButton, false);
        }
    }


    // ==========================================
    // APPLICATION INITIALIZATION
    // ==========================================

    async function initializeApplication() {

        const logoutButton = document.getElementById("logoutBtn");

        if (logoutButton) {
            logoutButton.addEventListener("click", logout);
        }


        // Initially display the authentication screen.
        showAuthView();


        // Initialize CSRF before any authenticated operations.
        try {

            await ensureCsrfToken();

        } catch (error) {

            console.error("CSRF initialization error:", error);

            showToast(
                "Unable to establish a secure connection. Please refresh the page.",
                "error"
            );

            return;
        }


        // Restore the existing session after a page refresh.
        try {

            const user = await apiRequest("/api/auth/me");

            await showDashboard(user);

        } catch (error) {

            if (error.status === 401) {

                // No authenticated session exists.
                showAuthView();

            } else {

                console.error("Session restoration error:", error);

                showToast(
                    error.message || "Unable to restore your session.",
                    "error"
                );
            }
        }
    }


    // ==========================================
    // PUBLIC FUNCTIONS
    // Other JS files use these functions.
    // ==========================================

    return {

        apiRequest,

        refreshCsrfToken,
        ensureCsrfToken,

        showToast,
        setButtonLoading,

        formatDate,
        formatDateTime,

        showAuthView,
        showDashboard,

        initializeApplication,

        getCurrentUser: () => currentUser

    };

})();


// ==========================================
// START APPLICATION AFTER HTML IS LOADED
// ==========================================

document.addEventListener("DOMContentLoaded", () => {

    window.CampusConnect.initializeApplication();

});
