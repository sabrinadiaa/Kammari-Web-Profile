
document.addEventListener("DOMContentLoaded", () => {
  "use strict";

  // =========================================
  // KAMMARI ADMIN - EVENT MANAGEMENT
  // =========================================

  const $ = (id) => document.getElementById(id);

  // =========================================
  // ELEMENT HALAMAN
  // =========================================

  const searchInput = $("eventSearch");
  const tableBody = $("eventTableBody");
  const eventCount = $("eventCount");
  const statusMessage = $("eventStatusMessage");

  const addButton = $("addEventButton");
  const formSection = $("eventFormSection");
  const form = $("eventForm");
  const formTitle = $("eventFormTitle");
  const closeButton = $("closeEventForm");
  const cancelButton = $("cancelEvent");
  const saveButton = $("saveEvent");
  const formMessage = $("eventFormMessage");

  const titleInput = $("eventTitle");
  const statusInput = $("eventStatus");
  const startInput = $("eventStart");
  const endInput = $("eventEnd");
  const descriptionInput = $("eventDescription");
  const posterInput = $("eventPoster");
  const registrationInput = $("eventRegistration");

  const posterPreview = $("eventPosterPreview");

  const requiredElements = [
    searchInput,
    tableBody,
    statusMessage,
    addButton,
    formSection,
    form,
    formTitle,
    closeButton,
    cancelButton,
    saveButton,
    formMessage,
    titleInput,
    statusInput,
    startInput,
    endInput,
    descriptionInput,
    posterInput,
    posterPreview
  ];

  if (requiredElements.some(element => !element)) {
    console.error(
      "Event.js: Elemen HTML Event tidak lengkap."
    );
    return;
  }

  // =========================================
  // STATE
  // =========================================

  let events = [];

  let editingId = null;

  // Cabang lama dipertahankan secara internal.
  // Tidak ada dropdown cabang pada antarmuka.
  let editingBranchId = null;

  let saving = false;
  let loadVersion = 0;
  let formVersion = 0;

  let originalPoster = null;
  let originalVideo = null;

  let posterObjectUrl = null;

  // =========================================
  // STATUS EVENT
  // =========================================

  const statusLabels = {
    draft: "Draft",
    upcoming: "Upcoming",
    completed: "Completed"
  };

  // =========================================
  // MEDIA URL
  // =========================================

  function resolveMediaUrl(value) {
    const raw = String(value || "")
      .trim()
      .replace(/\\/g, "/");

    if (!raw) return "";

    if (/^https?:\/\//i.test(raw)) {
      return raw;
    }

    if (
      /^\/uploads\/events\/[a-f0-9-]{36}\.(jpg|png|webp|mp4|webm)$/i.test(raw)
    ) {
      return raw;
    }

    const path = raw.replace(/^\/+/, "");

    return path.startsWith("assets/") &&
      !path.split("/").includes("..")
      ? `/${path}`
      : "";
  }

  // =========================================
  // API & AUTHENTICATION
  // =========================================

  async function api(path, options = {}) {
    const response = await fetch(path, {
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

      throw new Error(
        "Sesi berakhir. Silakan login kembali."
      );
    }

    if (response.status === 403) {
      throw new Error(
        "Akses ditolak atau token keamanan tidak valid."
      );
    }

    return response;
  }

  async function csrfHeaders() {
    const response = await api("/api/auth/csrf");

    if (!response.ok) {
      throw new Error(
        "Gagal mengambil token keamanan."
      );
    }

    const csrf = await response.json();

    if (!csrf.token || !csrf.headerName) {
      throw new Error(
        "Token keamanan tidak tersedia."
      );
    }

    return {
      [csrf.headerName]: csrf.token
    };
  }

  async function getErrorMessage(response, action) {
    try {
      const data = await response.clone().json();

      if (data.detail || data.message) {
        return data.detail || data.message;
      }
    } catch {
      // Gunakan pesan berdasarkan HTTP status.
    }

    switch (response.status) {
      case 400:
        return "Data event tidak valid. Periksa kembali form.";

      case 404:
        return "Event tidak ditemukan.";

      case 409:
        return "Judul atau slug event sudah digunakan.";

      case 413:
        return "Ukuran file terlalu besar.";

      case 415:
        return "Format file tidak didukung.";

      case 500:
        return "Terjadi kesalahan pada server.";

      default:
        return `${action} gagal (HTTP ${response.status}).`;
    }
  }

  // =========================================
  // STATUS MESSAGE
  // =========================================

  function setStatus(message, error = false) {
    statusMessage.textContent = message;

    statusMessage.style.color = error
      ? "#A33C32"
      : "";
  }

  function setFormStatus(message, error = false) {
    formMessage.textContent = message;

    formMessage.style.color = error
      ? "#A33C32"
      : "#426A47";
  }

  // =========================================
  // DATETIME HELPERS
  // =========================================

  function toDateInput(value) {
    if (!value) return "";

    if (typeof value === "string") {
      return value.replace(" ", "T").slice(0, 16);
    }

    return "";
  }

  function toApiDateTime(value) {
    if (!value) return null;

    return value.length === 16
      ? `${value}:00`
      : value;
  }

  function formatDate(value) {
    if (!value) return "-";

    const normalized = typeof value === "string"
      ? value.replace(" ", "T")
      : value;

    const date = new Date(normalized);

    if (Number.isNaN(date.getTime())) {
      return "-";
    }

    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).format(date);
  }

  // =========================================
  // MEDIA PREVIEW
  // =========================================

  function clearObjectUrls() {
    if (posterObjectUrl) {
      URL.revokeObjectURL(posterObjectUrl);
      posterObjectUrl = null;
    }
  }

  function updateMediaPreview() {
    clearObjectUrls();

    const posterFile = posterInput.files?.[0] || null;

    let posterSource = "";

    if (posterFile) {
      posterObjectUrl = URL.createObjectURL(posterFile);
      posterSource = posterObjectUrl;
    } else if (originalPoster) {
      posterSource = resolveMediaUrl(originalPoster);
    }

    if (posterSource) {
      posterPreview.src = posterSource;
      posterPreview.hidden = false;
    } else {
      posterPreview.hidden = true;
      posterPreview.removeAttribute("src");
    }
  }

  function clearMedia() {
    clearObjectUrls();

    originalPoster = null;
    originalVideo = null;

    posterInput.value = "";

    posterPreview.hidden = true;
    posterPreview.removeAttribute("src");
  }

  // =========================================
  // VALIDASI MEDIA
  // =========================================

  function validateMedia(file, type) {
    if (!file) return;

    const allowedTypes = type === "poster"
      ? ["image/jpeg", "image/png", "image/webp"]
      : ["video/mp4", "video/webm"];

    const maxSize = type === "poster"
      ? 5 * 1024 * 1024
      : 50 * 1024 * 1024;

    if (!allowedTypes.includes(file.type)) {
      throw new Error(
        type === "poster"
          ? "Poster harus JPG, PNG, atau WebP."
          : "Video harus MP4 atau WebM."
      );
    }

    if (file.size === 0 || file.size > maxSize) {
      throw new Error(
        type === "poster"
          ? "Poster maksimal 5 MB."
          : "Video maksimal 50 MB."
      );
    }
  }

  posterInput.addEventListener("change", () => {
    try {
      validateMedia(
        posterInput.files?.[0],
        "poster"
      );

      setFormStatus("");

    } catch (error) {
      posterInput.value = "";
      setFormStatus(error.message, true);
    }

    updateMediaPreview();
  });

  // =========================================
  // UPLOAD MEDIA
  // =========================================

  async function uploadMedia(file, type) {
    validateMedia(file, type);

    const headers = await csrfHeaders();

    const data = new FormData();

    data.append("file", file);
    data.append("type", type);

    const response = await api(
      "/api/admin/event-media",
      {
        method: "POST",
        headers,
        body: data
      }
    );

    // Content-Type sengaja tidak ditentukan.
    // Browser mengatur multipart boundary otomatis.

    if (!response.ok) {
      throw new Error(
        await getErrorMessage(response, `Upload ${type}`)
      );
    }

    const result = await response.json();

    const expectedExtension = type === "poster"
      ? "(jpg|png|webp)"
      : "(mp4|webm)";

    const urlPattern = new RegExp(
      `^/uploads/events/[a-f0-9-]{36}\\.${expectedExtension}$`
    );

    if (
      typeof result.url !== "string" ||
      !urlPattern.test(result.url)
    ) {
      throw new Error(
        "Respons upload media tidak valid."
      );
    }

    return result.url;
  }

  // =========================================
  // LOAD EVENTS
  // =========================================

  async function loadEvents() {
    const version = ++loadVersion;

    tableBody.replaceChildren();

    if (eventCount) eventCount.textContent = "Memuat event...";

    setStatus("");

    try {
      // Mengambil seluruh event tanpa filter cabang.
      const response = await api("/api/admin/events");

      if (!response.ok) {
        throw new Error(
          await getErrorMessage(response, "Mengambil event")
        );
      }

      const result = await response.json();

      if (version !== loadVersion) return;

      if (!Array.isArray(result)) {
        throw new Error(
          "Format daftar event tidak sesuai."
        );
      }

      events = result;

      renderEvents();

    } catch (error) {
      if (version !== loadVersion) return;

      events = [];

      if (eventCount) eventCount.textContent = "Gagal memuat event";

      setStatus(error.message, true);

      console.error("Gagal memuat event:", error);

      tableBody.innerHTML = `
        <tr>
          <td colspan="4" class="empty-state">
            ${escapeHtml(error.message)}
          </td>
        </tr>
      `;
    }
  }

  // =========================================
  // HTML ESCAPE
  // =========================================

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[char]));
  }

  // =========================================
  // RENDER EVENTS
  // =========================================

  function createButton(label, className) {
    const button = document.createElement("button");

    button.type = "button";
    button.className = className;
    button.textContent = label;

    return button;
  }

  function renderRow(item) {
    const row = document.createElement("tr");

    // Nama Event
    const nameCell = document.createElement("td");

    nameCell.className = "event-title";
    nameCell.textContent = item.title || "-";

    // Jadwal
    const dateCell = document.createElement("td");

    dateCell.textContent = formatDate(item.startAt);

    // Status
    const statusCell = document.createElement("td");

    const badge = document.createElement("span");

    badge.className =
      `status-pill ${item.status || ""}`;

    badge.textContent =
      statusLabels[item.status] || item.status || "-";

    statusCell.appendChild(badge);

    // Aksi
    const actions = document.createElement("td");

    actions.className = "event-actions";

    const editButton = createButton(
      "Edit",
      "secondary-button"
    );

    const deleteButton = createButton(
      "Hapus",
      "danger-button"
    );

    actions.append(editButton, deleteButton);

    // Tabel hanya memiliki empat kolom.
    row.append(
      nameCell,
      dateCell,
      statusCell,
      actions
    );

    // EDIT
    editButton.addEventListener("click", async () => {
      if (saving) return;

      editButton.disabled = true;

      try {
        await openEditForm(item.id);
      } catch (error) {
        setStatus(error.message, true);
      } finally {
        editButton.disabled = false;
      }
    });

    // DELETE
    deleteButton.addEventListener("click", async () => {
      if (saving) return;

      const confirmed = window.confirm(
        `Hapus event "${item.title}" secara permanen?\n\n` +
        "Tindakan ini tidak dapat dibatalkan."
      );

      if (!confirmed) return;

      deleteButton.disabled = true;
      deleteButton.textContent = "Menghapus...";

      try {
        const headers = await csrfHeaders();

        const response = await api(
          `/api/admin/events/${encodeURIComponent(item.id)}`,
          {
            method: "DELETE",
            headers
          }
        );

        if (!response.ok) {
          throw new Error(
            await getErrorMessage(response, "Hapus event")
          );
        }

        if (
          editingId !== null &&
          String(editingId) === String(item.id)
        ) {
          closeForm();
        }

        await loadEvents();

        setStatus(
          `Event "${item.title}" berhasil dihapus.`
        );

      } catch (error) {
        setStatus(error.message, true);

        console.error("Gagal menghapus event:", error);

        deleteButton.disabled = false;
        deleteButton.textContent = "Hapus";
      }
    });

    return row;
  }

  function renderEvents() {
    const keyword = searchInput.value
      .trim()
      .toLowerCase();

    const filtered = events.filter(item =>
      String(item.title || "")
        .toLowerCase()
        .includes(keyword)
    );

    tableBody.replaceChildren();

    if (filtered.length === 0) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");

      cell.colSpan = 4;
      cell.className = "empty-state";

      cell.textContent = keyword
        ? "Event tidak ditemukan."
        : "Belum ada event.";

      row.appendChild(cell);
      tableBody.appendChild(row);

    } else {
      tableBody.append(
        ...filtered.map(item => renderRow(item))
      );
    }

    if (eventCount) {
      eventCount.textContent =
        `${filtered.length} dari ${events.length} event`;
    }
  }

  // =========================================
  // FORM CREATE / EDIT
  // =========================================

  function closeForm() {
    if (saving) return;

    formVersion++;

    form.reset();

    clearMedia();

    editingId = null;
    editingBranchId = null;

    formSection.hidden = true;

    addButton.setAttribute(
      "aria-expanded",
      "false"
    );

    formTitle.textContent = "Tambah Event";

    saveButton.textContent = "Simpan Event";

    setFormStatus("");
  }

  function showForm() {
    formSection.hidden = false;

    addButton.setAttribute(
      "aria-expanded",
      "true"
    );

    formSection.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }

  // =========================================
  // CREATE EVENT
  // =========================================

  function openCreateForm() {
    if (saving) return;

    closeForm();

    // Event baru otomatis berlaku untuk semua cabang dan langsung disiapkan tampil (upcoming).
    editingBranchId = null;

    statusInput.value = "upcoming";

    showForm();

    titleInput.focus();
  }

  // =========================================
  // EDIT EVENT
  // =========================================

  async function openEditForm(id) {
    if (saving) return;

    closeForm();

    const version = formVersion;

    const response = await api(
      `/api/admin/events/${encodeURIComponent(id)}`
    );

    if (!response.ok) {
      throw new Error(
        await getErrorMessage(response, "Mengambil detail")
      );
    }

    const detail = await response.json();

    if (version !== formVersion) return;

    editingId = id;

    // Mempertahankan cabang event lama secara internal.
    // Tidak ditampilkan sebagai dropdown.
    editingBranchId = detail.branchId ?? null;

    titleInput.value = detail.title || "";

    statusInput.value = statusLabels[detail.status]
      ? detail.status
      : "upcoming";

    startInput.value = toDateInput(detail.startAt);

    endInput.value = toDateInput(detail.endAt);

    descriptionInput.value =
      detail.description || "";

    if (registrationInput) {
      registrationInput.value =
        detail.registrationUrl || "";
    }

    originalPoster = detail.poster || null;

    originalVideo = detail.video || null;

    posterInput.value = "";

    updateMediaPreview();

    formTitle.textContent = "Edit Event";

    saveButton.textContent = "Simpan Perubahan";

    showForm();
  }

  // =========================================
  // VALIDASI FORM
  // =========================================

  function validateForm() {
    const title = titleInput.value.trim();

    const startAt = toApiDateTime(startInput.value);

    const endAt = toApiDateTime(endInput.value);

    if (!title) {
      throw new Error("Nama event wajib diisi.");
    }

    if (!startAt || !endAt) {
      throw new Error(
        "Tanggal mulai dan selesai wajib diisi."
      );
    }

    const startDate = new Date(startAt.replace(" ", "T"));

    const endDate = new Date(endAt.replace(" ", "T"));

    if (
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(endDate.getTime()) ||
      endDate <= startDate
    ) {
      throw new Error(
        "Waktu selesai harus setelah waktu mulai."
      );
    }

    return {
      title,
      startAt,
      endAt
    };
  }

  // =========================================
  // SAVE EVENT
  // =========================================

  async function saveEvent(event) {
    event.preventDefault();

    if (saving) return;

    if (!form.reportValidity()) return;

    let validated;

    try {
      validated = validateForm();

      validateMedia(
        posterInput.files?.[0],
        "poster"
      );

    } catch (error) {
      setFormStatus(error.message, true);
      return;
    }

    const title = validated.title;

    const startAt = validated.startAt;

    const endAt = validated.endAt;

    const posterFile = posterInput.files?.[0] || null;

    const editing = editingId !== null;

    const id = editingId;

    // branchId tetap dikirim ke backend,
    // tetapi tidak lagi diatur melalui form.
    const payload = {
      title,

      branchId: editingBranchId,

      description: descriptionInput.value.trim(),

      startAt,

      endAt,

      poster: originalPoster,

      video: originalVideo,

      registrationUrl:
        registrationInput ? (registrationInput.value.trim() || null) : null,

      status: statusInput.value
    };

    saving = true;

    saveButton.disabled = true;
    cancelButton.disabled = true;
    closeButton.disabled = true;
    addButton.disabled = true;

    saveButton.textContent = "Menyimpan...";

    setFormStatus("Menyiapkan event...");

    try {
      // Upload poster jika ada file baru.
      if (posterFile) {
        setFormStatus("Mengunggah poster...");

        payload.poster = await uploadMedia(
          posterFile,
          "poster"
        );
      }

      const headers = await csrfHeaders();

      setFormStatus("Menyimpan event...");

      const endpoint = editing
        ? `/api/admin/events/${encodeURIComponent(id)}`
        : "/api/admin/events";

      const response = await api(endpoint, {
        method: editing ? "PUT" : "POST",

        headers: {
          "Content-Type": "application/json",
          ...headers
        },

        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        throw new Error(
          await getErrorMessage(
            response,
            editing ? "Edit event" : "Tambah event"
          )
        );
      }

      const successMessage = editing
        ? `Event "${title}" berhasil diperbarui.`
        : `Event "${title}" berhasil ditambahkan.`;

      saving = false;

      closeForm();

      // Reset pencarian agar event yang baru disimpan terlihat.
      searchInput.value = "";

      await loadEvents();

      setStatus(successMessage);

    } catch (error) {
      setFormStatus(error.message, true);

      console.error(
        "Gagal menyimpan event:",
        error
      );

    } finally {
      saving = false;

      saveButton.disabled = false;
      cancelButton.disabled = false;
      closeButton.disabled = false;
      addButton.disabled = false;

      saveButton.textContent =
        editingId !== null
          ? "Simpan Perubahan"
          : "Simpan Event";
    }
  }

  // =========================================
  // EVENT LISTENERS
  // =========================================

  // Pencarian Event
  searchInput.addEventListener(
    "input",
    renderEvents
  );

  // Tambah Event
  addButton.addEventListener("click", () => {
    if (saving) return;

    if (formSection.hidden) {
      openCreateForm();
    } else {
      closeForm();
    }
  });

  // Tutup Form
  closeButton.addEventListener(
    "click",
    closeForm
  );

  cancelButton.addEventListener(
    "click",
    closeForm
  );

  // Simpan Event
  form.addEventListener(
    "submit",
    saveEvent
  );

  // =========================================
  // INITIALIZATION
  // =========================================

  closeForm();

  loadEvents();

});
