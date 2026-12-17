
document.addEventListener("DOMContentLoaded", () => {
  "use strict";

  // =========================================
  // ELEMENT HALAMAN
  // =========================================

  const $ = (id) => document.getElementById(id);

  const API = "/api/admin/menu-categories";

  const body = $("categoryTableBody");
  const modal = $("categoryModal");
  const form = $("categoryForm");

  const message = $("categoryStatus");
  const formMessage = $("categoryFormMessage");

  const addButton = $("addCategoryButton");
  const cancelButton = $("cancelCategory");
  const saveButton = $("saveCategory");

  const requiredElements = [
    body,
    modal,
    form,
    message,
    formMessage,
    addButton,
    cancelButton,
    saveButton,
    $("categorySearch"),
    $("categoryModalTitle"),
    $("categoryName")
  ];

  if (requiredElements.some(element => !element)) {
    console.error(
      "Categories.js: Elemen HTML kategori tidak lengkap."
    );
    return;
  }

  // =========================================
  // STATE
  // =========================================

  let rows = [];
  let editingId = null;
  let busy = false;

  // =========================================
  // HELPER
  // =========================================

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[char]));
  }

  function setStatus(text, error = false) {
    message.textContent = text;
    message.style.color = error ? "#A33C32" : "";
  }

  function setFormStatus(text, error = false) {
    formMessage.textContent = text;
    formMessage.style.color = error
      ? "#A33C32"
      : "#426A47";
  }

  function getCategory(id) {
    return rows.find(
      item => Number(item.id) === Number(id)
    );
  }

  // =========================================
  // ERROR HANDLING
  // =========================================

  async function getErrorMessage(response, fallback) {
    let detail = "";

    try {
      const data = await response.clone().json();

      detail =
        data.detail ||
        data.message ||
        data.error ||
        "";
    } catch {
      // Respons bukan JSON.
    }

    if (detail) return detail;

    switch (response.status) {
      case 400:
        return "Data kategori tidak valid. Periksa kembali nama kategori.";

      case 401:
        return "Sesi login berakhir. Silakan login kembali.";

      case 403:
        return "Akses ditolak atau token keamanan tidak valid.";

      case 404:
        return "Kategori tidak ditemukan.";

      case 409:
        return "Kategori masih digunakan atau nama kategori sudah tersedia.";

      case 500:
        return "Terjadi kesalahan pada server.";

      default:
        return `${fallback} (HTTP ${response.status}).`;
    }
  }

  // =========================================
  // CSRF SECURITY
  // =========================================

  async function getCsrfHeaders() {
    const response = await fetch("/api/auth/csrf", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store"
    });

    if (response.status === 401) {
      window.location.replace("/admin/login.html");
      throw new Error("Sesi login berakhir.");
    }

    if (!response.ok) {
      throw new Error("Gagal mengambil token keamanan.");
    }

    const csrf = await response.json();

    if (!csrf.token || !csrf.headerName) {
      throw new Error("Token keamanan tidak tersedia.");
    }

    return {
      [csrf.headerName]: csrf.token
    };
  }

  // =========================================
  // API REQUEST
  // =========================================

  async function request(url, options = {}) {
    const response = await fetch(url, {
      credentials: "same-origin",
      cache: "no-store",
      ...options
    });

    if (
      response.status === 401 ||
      (
        response.redirected &&
        new URL(response.url).pathname === "/admin/login.html"
      )
    ) {
      window.location.replace("/admin/login.html");
      throw new Error("Sesi login berakhir. Silakan login kembali.");
    }

    return response;
  }

  // =========================================
  // LOAD DATA KATEGORI
  // =========================================

  async function load(showLoading = true) {
    if (showLoading) {
      setStatus("Memuat kategori...");
    }

    try {
      const response = await request(API);

      if (!response.ok) {
        throw new Error(
          await getErrorMessage(response, "Mengambil kategori")
        );
      }

      const data = await response.json();

      if (!Array.isArray(data)) {
        throw new Error("Format data kategori tidak sesuai.");
      }

      rows = data;

      render();

      if (showLoading) {
        setStatus("");
      }

      return true;

    } catch (error) {
      console.error("Gagal memuat kategori:", error);

      setStatus(error.message, true);

      body.innerHTML = `
        <tr>
          <td colspan="2" class="empty-state">
            ${esc(error.message)}
          </td>
        </tr>
      `;

      if ($("categoryCount")) $("categoryCount").textContent = "0 kategori";

      return false;
    }
  }

  // =========================================
  // RENDER KATEGORI
  // =========================================

  function render() {
    const keyword = $("categorySearch")
      .value.trim().toLowerCase();

    const filtered = rows.filter(row => {
      const name = String(row.name || "").toLowerCase();
      return !keyword || name.includes(keyword);
    });

    if ($("categoryCount")) {
      $("categoryCount").textContent =
        `${filtered.length} dari ${rows.length} kategori`;
    }

    if (!filtered.length) {
      body.innerHTML = `
        <tr>
          <td colspan="2" class="empty-state">
            ${rows.length
              ? "Kategori tidak ditemukan."
              : "Belum ada kategori."}
          </td>
        </tr>
      `;
      return;
    }

    body.innerHTML = filtered.map(row => `
      <tr>
        <td>
          <strong>${esc(row.name)}</strong>
        </td>

        <td>
          <div class="actions">
            <button
              type="button"
              class="secondary-button"
              data-edit-category="${Number(row.id)}"
            >
              Edit
            </button>

            <button
              type="button"
              class="danger-button"
              data-delete-category="${Number(row.id)}"
            >
              Hapus
            </button>
          </div>
        </td>
      </tr>
    `).join("");
  }

  // =========================================
  // MODAL TAMBAH / EDIT
  // =========================================

  function openModal(row = null) {
    if (busy) return;

    form.reset();

    editingId = row ? Number(row.id) : null;

    $("categoryModalTitle").textContent = row
      ? "Edit Kategori"
      : "Tambah Kategori";

    $("categoryName").value = row?.name || "";

    saveButton.textContent = row
      ? "Simpan Perubahan"
      : "Simpan Kategori";

    setFormStatus("");

    modal.hidden = false;

    $("categoryName").focus();
  }

  function closeModal() {
    if (busy) return;

    modal.hidden = true;

    form.reset();

    editingId = null;

    saveButton.textContent = "Simpan Kategori";

    setFormStatus("");
  }

  // =========================================
  // EVENT MODAL
  // =========================================

  addButton.addEventListener("click", () => {
    openModal();
  });

  cancelButton.addEventListener("click", () => {
    closeModal();
  });

  modal.addEventListener("click", event => {
    if (event.target === modal) {
      closeModal();
    }
  });

  document.addEventListener("keydown", event => {
    if (
      event.key === "Escape" &&
      !modal.hidden &&
      !busy
    ) {
      closeModal();
    }
  });

  // =========================================
  // SEARCH
  // =========================================

  $("categorySearch").addEventListener("input", render);

  // =========================================
  // EDIT & DELETE
  // =========================================

  body.addEventListener("click", async event => {

    const editButton = event.target.closest(
      "[data-edit-category]"
    );

    const deleteButton = event.target.closest(
      "[data-delete-category]"
    );

    if (editButton) {
      const id = Number(editButton.dataset.editCategory);
      const row = getCategory(id);

      if (row) {
        openModal(row);
      }

      return;
    }

    if (!deleteButton || busy) return;

    const id = Number(deleteButton.dataset.deleteCategory);
    const row = getCategory(id);

    if (!row) return;

    const confirmed = window.confirm(
      `Hapus kategori "${row.name}" secara permanen?\n\n` +
      "Kategori yang masih digunakan oleh menu tidak dapat dihapus."
    );

    if (!confirmed) return;

    busy = true;

    deleteButton.disabled = true;
    deleteButton.textContent = "Menghapus...";

    try {
      const csrfHeaders = await getCsrfHeaders();

      const response = await request(
        `${API}/${encodeURIComponent(id)}`,
        {
          method: "DELETE",
          headers: csrfHeaders
        }
      );

      if (!response.ok) {
        throw new Error(
          await getErrorMessage(response, "Menghapus kategori")
        );
      }

      const refreshed = await load(false);

      if (!refreshed) {
        setStatus(
          "Kategori berhasil dihapus, tetapi daftar gagal diperbarui. Muat ulang halaman.",
          true
        );
        return;
      }

      setStatus(
        `Kategori "${row.name}" berhasil dihapus.`
      );

    } catch (error) {
      console.error("Gagal menghapus kategori:", error);

      setStatus(error.message, true);

      deleteButton.disabled = false;
      deleteButton.textContent = "Hapus";

    } finally {
      busy = false;
    }
  });

  // =========================================
  // VALIDASI FORM
  // =========================================

  function validateForm() {
    const name = $("categoryName").value.trim();

    if (!name) {
      throw new Error("Nama kategori wajib diisi.");
    }

    if (name.length > 150) {
      throw new Error(
        "Nama kategori maksimal 150 karakter."
      );
    }

    const existing = editingId !== null
      ? getCategory(editingId)
      : null;

    /*
     * Field internal dipertahankan untuk kompatibilitas
     * dengan kontrak backend yang lama.
     *
     * Field tersebut tidak ditampilkan pada antarmuka.
     */

    return {
      name,

      groupType: existing?.groupType || "makanan",

      sortOrder: existing?.sortOrder ?? 0,

      description: existing?.description ?? null,

      isActive: existing?.isActive ?? true
    };
  }

  // =========================================
  // CREATE & UPDATE
  // =========================================

  form.addEventListener("submit", async event => {
    event.preventDefault();

    if (busy || !form.reportValidity()) return;

    let payload;

    try {
      payload = validateForm();
    } catch (error) {
      setFormStatus(error.message, true);
      return;
    }

    const wasEditing = editingId !== null;
    const targetId = editingId;

    busy = true;

    saveButton.disabled = true;
    cancelButton.disabled = true;
    addButton.disabled = true;

    saveButton.textContent = "Menyimpan...";

    setFormStatus("Menyimpan kategori...");

    try {
      const csrfHeaders = await getCsrfHeaders();

      const endpoint = wasEditing
        ? `${API}/${encodeURIComponent(targetId)}`
        : API;

      const response = await request(endpoint, {
        method: wasEditing ? "PUT" : "POST",

        headers: {
          "Content-Type": "application/json",
          ...csrfHeaders
        },

        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        throw new Error(
          await getErrorMessage(response, "Menyimpan kategori")
        );
      }

      modal.hidden = true;
      form.reset();
      editingId = null;

      const refreshed = await load(false);

      if (!refreshed) {
        setStatus(
          "Kategori berhasil disimpan, tetapi daftar gagal diperbarui. Muat ulang halaman.",
          true
        );
      } else {
        setStatus(
          wasEditing
            ? `Kategori "${payload.name}" berhasil diperbarui.`
            : `Kategori "${payload.name}" berhasil ditambahkan.`
        );
      }

    } catch (error) {
      console.error("Gagal menyimpan kategori:", error);

      setFormStatus(error.message, true);

    } finally {
      busy = false;

      saveButton.disabled = false;
      cancelButton.disabled = false;
      addButton.disabled = false;

      saveButton.textContent =
        editingId !== null
          ? "Simpan Perubahan"
          : "Simpan Kategori";
    }
  });

  // =========================================
  // INITIALIZATION
  // =========================================

  modal.hidden = true;

  load();

});
