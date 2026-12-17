document.addEventListener("DOMContentLoaded", () => {
  const $ = (id) => document.getElementById(id);
  const API = "/api/admin/accounts";
  const body = $("accountTableBody");
  let accounts = [];
  let editingId = null;
  let passwordTargetId = null;
  let busy = false;

  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[c]));

  async function csrf() {
    const r = await fetch("/api/auth/csrf", { credentials:"same-origin", cache:"no-store" });
    if (!r.ok) throw new Error("Gagal mengambil token keamanan.");
    return r.json();
  }

  async function request(url, options = {}) {
    const response = await fetch(url, { credentials:"same-origin", cache:"no-store", ...options });
    if (response.status === 401) {
      location.replace("/admin/login.html");
      throw new Error("Sesi berakhir. Silakan login kembali.");
    }
    return response;
  }

  function status(text, error = false) {
    $("accountStatus").textContent = text;
    $("accountStatus").style.color = error ? "#A33C32" : "";
  }

  function render() {
    const q = $("accountSearch").value.trim().toLowerCase();
    const filtered = accounts.filter(a =>
      `${a.fullName} ${a.username} ${a.email}`.toLowerCase().includes(q)
    );
    if ($("accountCount")) $("accountCount").textContent = `${filtered.length} dari ${accounts.length} akun`;
    if (!filtered.length) {
      body.innerHTML = '<tr><td colspan="6" class="empty-state">Akun tidak ditemukan.</td></tr>';
      return;
    }
    body.innerHTML = filtered.map(a => `
      <tr>
        <td><strong>${esc(a.fullName)}</strong>${a.isPrimaryAdmin ? '<small class="table-subtext">Admin Utama</small>' : ""}</td>
        <td>${esc(a.username)}</td>
        <td>${esc(a.email)}</td>
        <td>${a.isPrimaryAdmin ? "Admin Utama" : "Admin"}</td>
        <td><span class="admin-badge ${a.isActive ? "success" : "muted"}">${a.isActive ? "Aktif" : "Nonaktif"}</span></td>
        <td><div class="actions">
          <button type="button" class="secondary-button" data-edit="${a.id}">Edit</button>
          <button type="button" class="secondary-button" data-password="${a.id}">Reset Password</button>
          <button type="button" class="delete-button" data-delete="${a.id}" ${a.isPrimaryAdmin ? "disabled" : ""}>Hapus</button>
        </div></td>
      </tr>`).join("");
  }

  async function load() {
    status("Memuat akun...");
    try {
      const response = await request(API);
      if (response.status === 403) throw new Error("Halaman ini hanya dapat diakses oleh Admin Utama.");
      if (!response.ok) throw new Error(`Gagal mengambil akun (HTTP ${response.status}).`);
      accounts = await response.json();
      render();
      status("Daftar akun berhasil diperbarui.");
    } catch (error) {
      status(error.message, true);
      body.innerHTML = `<tr><td colspan="6" class="empty-state">${esc(error.message)}</td></tr>`;
      $("addAccountButton").disabled = true;
    }
  }

  function openAccount(row = null) {
    editingId = row ? row.id : null;
    $("accountModalTitle").textContent = row ? "Edit Akun Admin" : "Tambah Akun Admin";
    $("accountFullName").value = row?.fullName || "";
    $("accountUsername").value = row?.username || "";
    $("accountEmail").value = row?.email || "";
    $("accountActive").checked = row ? Boolean(row.isActive) : true;
    $("accountPassword").value = "";
    $("accountPasswordConfirm").value = "";
    $("accountPasswordField").hidden = Boolean(row);
    $("accountPassword").required = !row;
    $("accountPasswordConfirm").required = !row;
    $("saveAccount").textContent = row ? "Simpan Perubahan" : "Simpan Akun";
    $("accountFormMessage").textContent = "";
    $("accountModal").hidden = false;
    $("accountFullName").focus();
  }

  function closeAccount() {
    $("accountModal").hidden = true;
    editingId = null;
    $("accountForm").reset();
  }

  $("addAccountButton").addEventListener("click", () => openAccount());
  $("cancelAccount").addEventListener("click", closeAccount);
  $("accountModal").addEventListener("click", e => { if (e.target === $("accountModal")) closeAccount(); });
  $("accountSearch").addEventListener("input", render);

  body.addEventListener("click", async (event) => {
    const edit = event.target.closest("[data-edit]");
    const del = event.target.closest("[data-delete]");
    const reset = event.target.closest("[data-password]");
    if (edit) {
      const row = accounts.find(a => a.id === Number(edit.dataset.edit));
      if (row) openAccount(row);
    }
    if (reset) {
      passwordTargetId = Number(reset.dataset.password);
      $("newAdminPassword").value = "";
      $("confirmAdminPassword").value = "";
      $("passwordFormMessage").textContent = "";
      $("passwordModal").hidden = false;
      $("newAdminPassword").focus();
    }
    if (del) {
      const row = accounts.find(a => a.id === Number(del.dataset.delete));
      if (!row || !confirm(`Hapus akun Admin "${row.fullName}" secara permanen?`)) return;
      del.disabled = true;
      try {
        const token = await csrf();
        const response = await request(`${API}/${row.id}`, {
          method:"DELETE",
          headers:{ [token.headerName]:token.token }
        });
        if (!response.ok) {
          let detail = ""; try { detail = (await response.json()).message || ""; } catch {}
          throw new Error(detail || `Hapus akun gagal (HTTP ${response.status}).`);
        }
        await load();
        status(`Akun ${row.username} berhasil dihapus.`);
      } catch (error) {
        status(error.message, true);
        del.disabled = false;
      }
    }
  });

  $("accountForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy || !$("accountForm").reportValidity()) return;
    const payload = {
      fullName:$("accountFullName").value.trim(),
      username:$("accountUsername").value.trim(),
      email:$("accountEmail").value.trim(),
      isActive:$("accountActive").checked
    };
    if (!editingId) {
      if ($("accountPassword").value !== $("accountPasswordConfirm").value) {
        $("accountFormMessage").textContent = "Konfirmasi password tidak sama.";
        $("accountFormMessage").style.color = "#A33C32";
        return;
      }
      payload.password = $("accountPassword").value;
    }
    const wasEditing = editingId !== null;
    busy = true;
    $("saveAccount").disabled = true;
    $("saveAccount").textContent = "Menyimpan...";
    try {
      const token = await csrf();
      const response = await request(editingId ? `${API}/${editingId}` : API, {
        method:editingId ? "PUT" : "POST",
        headers:{ "Content-Type":"application/json", [token.headerName]:token.token },
        body:JSON.stringify(payload)
      });
      if (!response.ok) {
        let detail = ""; try { detail = (await response.json()).message || ""; } catch {}
        throw new Error(detail || `Simpan akun gagal (HTTP ${response.status}).`);
      }
      closeAccount();
      await load();
      status(wasEditing ? "Akun berhasil diperbarui." : "Akun Admin berhasil dibuat.");
    } catch (error) {
      $("accountFormMessage").textContent = error.message;
      $("accountFormMessage").style.color = "#A33C32";
    } finally {
      busy = false;
      $("saveAccount").disabled = false;
    }
  });

  $("cancelPassword").addEventListener("click", () => {
    $("passwordModal").hidden = true;
    passwordTargetId = null;
  });
  $("passwordModal").addEventListener("click", e => {
    if (e.target === $("passwordModal")) $("passwordModal").hidden = true;
  });
  $("passwordForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy || !$("passwordForm").reportValidity() || !passwordTargetId) return;
    if ($("newAdminPassword").value !== $("confirmAdminPassword").value) {
      $("passwordFormMessage").textContent = "Konfirmasi password tidak sama.";
      $("passwordFormMessage").style.color = "#A33C32";
      return;
    }
    busy = true;
    $("savePassword").disabled = true;
    try {
      const token = await csrf();
      const response = await request(`${API}/${passwordTargetId}/password`, {
        method:"PUT",
        headers:{ "Content-Type":"application/json", [token.headerName]:token.token },
        body:JSON.stringify({ password:$("newAdminPassword").value })
      });
      if (!response.ok) {
        let detail = ""; try { detail = (await response.json()).message || ""; } catch {}
        throw new Error(detail || `Reset password gagal (HTTP ${response.status}).`);
      }
      $("passwordModal").hidden = true;
      passwordTargetId = null;
      status("Password akun berhasil diperbarui.");
    } catch (error) {
      $("passwordFormMessage").textContent = error.message;
      $("passwordFormMessage").style.color = "#A33C32";
    } finally {
      busy = false;
      $("savePassword").disabled = false;
    }
  });

  load();
});
