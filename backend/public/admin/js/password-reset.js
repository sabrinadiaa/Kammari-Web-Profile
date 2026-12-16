document.addEventListener("DOMContentLoaded", () => {
  const csrf = async () => {
    const response = await fetch("/api/auth/csrf", { credentials:"same-origin", cache:"no-store" });
    if (!response.ok) throw new Error("Gagal mengambil token keamanan.");
    return response.json();
  };
  const message = document.getElementById("resetMessage");
  const show = (text, error = false) => {
    message.textContent = text;
    message.classList.add("show");
    message.style.color = error ? "#A33C32" : "#426A47";
  };

  const forgotForm = document.getElementById("forgotForm");
  if (forgotForm) {
    forgotForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const button = document.getElementById("forgotButton");
      button.disabled = true;
      button.querySelector("span").textContent = "Mengirim...";
      try {
        const token = await csrf();
        const response = await fetch("/api/auth/password/forgot", {
          method:"POST",
          credentials:"same-origin",
          headers:{ "Content-Type":"application/json", [token.headerName]:token.token },
          body:JSON.stringify({ email:document.getElementById("resetEmail").value.trim() })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.message || `Permintaan gagal (HTTP ${response.status}).`);
        show(data.message || "Jika email terdaftar, tautan pemulihan akan dikirim.");
      } catch (error) {
        show(error.message, true);
      } finally {
        button.disabled = false;
        button.querySelector("span").textContent = "Kirim Tautan Reset";
      }
    });
  }

  const resetForm = document.getElementById("resetForm");
  if (resetForm) {
    const tokenValue = new URLSearchParams(location.search).get("token");
    if (!tokenValue) {
      show("Token reset tidak ditemukan. Minta tautan reset yang baru.", true);
      document.getElementById("resetButton").disabled = true;
    }
    resetForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const password = document.getElementById("newPassword").value;
      const confirm = document.getElementById("confirmPassword").value;
      if (password !== confirm) {
        show("Konfirmasi password tidak sama.", true);
        return;
      }
      if (password.length < 8) {
        show("Password minimal 8 karakter.", true);
        return;
      }
      const button = document.getElementById("resetButton");
      button.disabled = true;
      button.querySelector("span").textContent = "Menyimpan...";
      try {
        const csrfToken = await csrf();
        const response = await fetch("/api/auth/password/reset", {
          method:"POST",
          credentials:"same-origin",
          headers:{ "Content-Type":"application/json", [csrfToken.headerName]:csrfToken.token },
          body:JSON.stringify({ token:tokenValue, password })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.message || `Reset gagal (HTTP ${response.status}).`);
        show(data.message || "Password berhasil diperbarui.");
        resetForm.reset();
      } catch (error) {
        show(error.message, true);
      } finally {
        button.disabled = false;
        button.querySelector("span").textContent = "Simpan Password";
      }
    });
  }
});
