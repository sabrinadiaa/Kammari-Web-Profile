document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("loginForm");
  const identifierInput = document.getElementById("email");
  const passwordInput = document.getElementById("password");
  const toggle = document.getElementById("togglePassword");
  const message = document.getElementById("loginMessage");
  const button = document.getElementById("loginButton");

  if (!form || !identifierInput || !passwordInput || !message || !button) return;

  const showMessage = (text, error = true) => {
    message.textContent = text;
    message.classList.add("show");
    message.style.color = error ? "#A33C32" : "#426A47";
  };

  toggle?.addEventListener("click", () => {
    const visible = passwordInput.type === "password";
    passwordInput.type = visible ? "text" : "password";
    toggle.textContent = visible ? "Sembunyikan" : "Lihat";
    toggle.setAttribute("aria-pressed", String(visible));
  });

  async function getCsrf() {
    const response = await fetch("/api/auth/csrf", {
      credentials: "same-origin",
      cache: "no-store"
    });
    if (!response.ok) throw new Error("Gagal mengambil token keamanan.");
    const csrf = await response.json();
    if (!csrf.headerName || !csrf.token) throw new Error("Token keamanan tidak tersedia.");
    return csrf;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    message.textContent = "";
    message.classList.remove("show");

    const identifier = identifierInput.value.trim();
    const password = passwordInput.value;
    if (!identifier || !password) {
      showMessage("Username atau email dan password wajib diisi.");
      return;
    }

    button.disabled = true;
    const label = button.querySelector("span");
    if (label) label.textContent = "Memeriksa...";

    try {
      const csrf = await getCsrf();
      const body = new URLSearchParams();
      body.set("email", identifier);
      body.set("password", password);

      const response = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          [csrf.headerName]: csrf.token
        },
        body
      });

      if (response.status !== 204) {
        throw new Error(response.status === 401
          ? "Username/email atau password salah, atau akun tidak aktif."
          : `Login gagal (HTTP ${response.status}).`);
      }

      const verify = await fetch("/api/admin/me", {
        credentials: "same-origin",
        cache: "no-store"
      });
      if (!verify.ok) throw new Error("Sesi Admin belum dapat diverifikasi.");

      const admin = await verify.json().catch(() => null);
      try {
        const isPrimary = Boolean(admin && admin.role === "ADMIN" && admin.isPrimaryAdmin === true);
        sessionStorage.setItem("kammari_is_primary_admin", isPrimary ? "1" : "0");
      } catch {}

      window.location.replace("/admin/dashboard.html");
    } catch (error) {
      showMessage(error.message || "Tidak dapat menghubungi server.");
      button.disabled = false;
      if (label) label.textContent = "Masuk";
    }
  });
});
