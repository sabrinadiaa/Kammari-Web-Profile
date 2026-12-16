
document.addEventListener("DOMContentLoaded", async () => {
    "use strict";

    const form = document.getElementById("profileForm");

    const nameInput = document.getElementById("profileName");
    const usernameInput = document.getElementById("profileUsername");
    const emailInput = document.getElementById("profileEmail");

    const status = document.getElementById("profileStatus");
    const saveButton = document.getElementById("saveProfileButton");

    if (!form || !nameInput || !usernameInput || !emailInput ||
        !status || !saveButton) {
        console.error("Elemen formulir Profil Admin tidak lengkap.");
        return;
    }

    let csrfHeader = "";
    let csrfToken = "";
    let originalData = null;

    // =====================================
    // STATUS MESSAGE
    // =====================================

    function showStatus(message, success = true) {
        status.textContent = message;
        status.style.color = success ? "#4C6F52" : "#A33C32";
    }

    // =====================================
    // CSRF TOKEN
    // =====================================

    async function loadCsrf() {
        const response = await fetch("/api/auth/csrf", {
            credentials: "same-origin",
            cache: "no-store"
        });

        if (!response.ok) {
            throw new Error("Gagal mengambil token keamanan.");
        }

        const data = await response.json();

        csrfHeader = data.headerName;
        csrfToken = data.token;
    }

    // =====================================
    // LOAD PROFILE
    // =====================================

    async function loadProfile() {
        const response = await fetch("/api/admin/me", {
            credentials: "same-origin",
            cache: "no-store"
        });

        if (response.status === 401 || response.status === 403) {
            location.replace("/admin/login.html");
            return false;
        }

        if (!response.ok) {
            throw new Error("Gagal memuat informasi profil Admin.");
        }

        const admin = await response.json();

        nameInput.value = admin.fullName || "";
        usernameInput.value = admin.username || "";
        emailInput.value = admin.email || "";

        originalData = {
            fullName: nameInput.value,
            username: usernameInput.value,
            email: emailInput.value
        };

        return true;
    }

    // =====================================
    // READ RESPONSE
    // =====================================

    async function readResponse(response) {
        const text = await response.text();

        if (!text) return {};

        try {
            return JSON.parse(text);
        } catch {
            return { message: text };
        }
    }

    // =====================================
    // INITIALIZATION
    // =====================================

    try {
        await loadCsrf();

        const loaded = await loadProfile();

        if (!loaded) return;

        showStatus("Informasi akun berhasil dimuat.");

    } catch (error) {
        showStatus(error.message, false);
        return;
    }

    // =====================================
    // SAVE PROFILE
    // =====================================

    form.addEventListener("submit", async (event) => {
        event.preventDefault();

        if (!form.reportValidity()) return;

        const payload = {
            fullName: nameInput.value.trim(),
            username: usernameInput.value.trim(),
            email: emailInput.value.trim()
        };

        if (
            payload.fullName === originalData.fullName &&
            payload.username === originalData.username &&
            payload.email.toLowerCase() ===
                originalData.email.toLowerCase()
        ) {
            showStatus("Tidak ada perubahan untuk disimpan.");
            return;
        }

        saveButton.disabled = true;
        saveButton.textContent = "Menyimpan...";

        try {
            const response = await fetch("/api/admin/me", {
                method: "PUT",
                credentials: "same-origin",
                headers: {
                    "Content-Type": "application/json",
                    [csrfHeader]: csrfToken
                },
                body: JSON.stringify(payload)
            });

            const result = await readResponse(response);

            if (response.status === 401 || response.status === 403) {
                location.replace("/admin/login.html");
                return;
            }

            if (!response.ok) {
                throw new Error(
                    result.detail ||
                    result.message ||
                    `Gagal memperbarui profil (HTTP ${response.status}).`
                );
            }

            nameInput.value = result.fullName || "";
            usernameInput.value = result.username || "";
            emailInput.value = result.email || "";

            originalData = {
                fullName: nameInput.value,
                username: usernameInput.value,
                email: emailInput.value
            };

            showStatus("Profil berhasil diperbarui.");

        } catch (error) {
            showStatus(error.message, false);

        } finally {
            saveButton.disabled = false;
            saveButton.textContent = "Simpan Perubahan";
        }
    });

});
