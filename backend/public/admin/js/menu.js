
document.addEventListener("DOMContentLoaded", () => {
  "use strict";

  // =========================================
  // ELEMEN HALAMAN
  // =========================================

  const $ = (id) => document.getElementById(id);

  const branchSelect = $("branch");
  const searchInput = $("menuSearch");
  const tableBody = $("menu-table-body");
  const menuCount = $("menuCount");
  const statusText = $("status");

  const addButton = $("addMenuButton");
  const addSection = $("addMenuSection");
  const addForm = $("addMenuForm");
  const cancelButton = $("cancelAddMenu");
  const closeButton = $("closeAddMenu");
  const submitButton = $("submitAddMenu");
  const addStatus = $("addMenuStatus");

  const nameInput = $("newMenuName");
  const newBranchSelect = $("newMenuBranch");
  const categorySelect = $("newMenuCategory");
  const priceInput = $("newMenuPrice");
  const descriptionInput = $("newMenuDescription");

  const imageInput = $("newMenuImage");
  const imagePreviewContainer = $("menuImagePreviewContainer");
  const imagePreview = $("menuImagePreview");
  const imageCaption = $("menuImageCaption");

  const availableInput = $("newMenuAvailable");
  const recommendedInput = $("newMenuRecommended");
  let preservedMenuFlags = null;
  const menuIsAvailable = () => availableInput ? availableInput.checked : (preservedMenuFlags?.isAvailable ?? true);
  const menuIsRecommended = () => recommendedInput ? recommendedInput.checked : (preservedMenuFlags?.isRecommended ?? false);

  function resolveMediaUrl(value) {
    const raw = String(value || "").trim().replace(/\\/g, "/");
    if (!raw) return "";
    if (/^https?:\/\//i.test(raw)) return raw;
    if (/^\/uploads\/menu\/[a-f0-9-]{36}\.(jpg|png|webp)$/i.test(raw)) return raw;
    const path = raw.replace(/^\/+/, "");
    return path.startsWith("assets/") && !path.split("/").includes("..") ? `/${path}` : "";
  }

  const formHeading = addSection?.querySelector(
    ".section-heading h3"
  );

  let menuItems = [];
  let loadVersion = 0;

  let editId = null;
  let originalImage = null;
  let previewObjectUrl = null;

  let saving = false;
  let formVersion = 0;

  // =========================================
  // HELPER API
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
        new URL(response.url).pathname ===
          "/admin/login.html"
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

  async function getCsrfHeaders() {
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

  function getErrorMessage(response, action) {
    switch (response.status) {
      case 400:
        return "Data tidak valid. Periksa kembali isian.";
      case 404:
        return "Menu tidak ditemukan.";
      case 409:
        return "Nama menu sudah digunakan pada cabang ini.";
      case 413:
        return "Ukuran foto terlalu besar.";
      case 415:
        return "Format foto tidak didukung.";
      default:
        return `${action} gagal (HTTP ${response.status}).`;
    }
  }

  // =========================================
  // STATUS
  // =========================================

  function setStatus(message, isError = false) {
    statusText.textContent = message;
    statusText.style.color = isError ? "#A33C32" : "";
  }

  function setFormStatus(message, isError = false) {
    addStatus.textContent = message;

    addStatus.style.color = isError
      ? "#A33C32"
      : "#426A47";
  }

  // =========================================
  // VALIDASI
  // =========================================

  function parsePrice(input) {
    const raw = input.value.trim();
    const price = Number(raw);

    if (
      raw === "" ||
      !/^\d+(\.\d{1,2})?$/.test(raw) ||
      !Number.isFinite(price) ||
      price < 0 ||
      price > 99999999.99
    ) {
      throw new Error(
        "Harga harus valid, maksimal 2 angka desimal."
      );
    }

    return price;
  }

  function validateImage(file) {
    if (!file) return;

    const supported = [
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

    if (!supported.includes(file.type)) {
      throw new Error(
        "Foto harus berformat JPG, PNG, atau WebP."
      );
    }

    if (file.size > 5 * 1024 * 1024) {
      throw new Error(
        "Ukuran foto maksimal 5 MB."
      );
    }

    if (file.size === 0) {
      throw new Error(
        "File foto tidak boleh kosong."
      );
    }
  }

  // =========================================
  // FOTO MENU & PREVIEW
  // =========================================

  function clearPreview() {
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
      previewObjectUrl = null;
    }

    imagePreview.removeAttribute("src");
    imagePreviewContainer.hidden = true;
    imageCaption.textContent = "";
  }

  function showImagePreview(src, caption) {
    imagePreview.src = String(src || "").startsWith("blob:")
      ? src
      : resolveMediaUrl(src);
    imagePreviewContainer.hidden = false;
    imageCaption.textContent = caption || "";
  }

  function previewExistingImage(path) {
    clearPreview();

    if (!path) return;

    // Path foto lama dipertahankan sebagaimana
    // tersimpan di database.
    showImagePreview(path, "Foto saat ini");
  }

  imageInput.addEventListener("change", () => {
    const file = imageInput.files?.[0];

    clearPreview();

    if (!file) {
      previewExistingImage(originalImage);
      return;
    }

    try {
      validateImage(file);

      previewObjectUrl = URL.createObjectURL(file);

      showImagePreview(
        previewObjectUrl,
        file.name
      );

      setFormStatus("");

    } catch (error) {
      imageInput.value = "";
      previewExistingImage(originalImage);
      setFormStatus(error.message, true);
    }
  });

  // =========================================
  // UPLOAD FOTO KE SPRING BOOT
  // =========================================

  async function uploadImage(file) {
    validateImage(file);

    const csrfHeaders = await getCsrfHeaders();

    const formData = new FormData();
    formData.append("file", file);

    const response = await api(
      "/api/admin/menu-images",
      {
        method: "POST",
        headers: csrfHeaders,
        body: formData
      }
    );

    // Jangan menetapkan Content-Type manual
    // untuk multipart/form-data.

    if (!response.ok) {
      throw new Error(
        getErrorMessage(response, "Upload foto")
      );
    }

    const result = await response.json();

    if (
      typeof result.image !== "string" ||
      !result.image.startsWith("/uploads/menu/")
    ) {
      throw new Error(
        "Respons upload foto tidak valid."
      );
    }

    return result.image;
  }

  // =========================================
  // LOAD MENU
  // =========================================

  async function loadMenus() {
    const version = ++loadVersion;
    const branch = branchSelect.value;

    menuItems = [];
    tableBody.replaceChildren();
    if (menuCount) menuCount.textContent = "Memuat menu...";
    setStatus("");

    try {
      const response = await api(
        `/api/admin/menus?branch=${encodeURIComponent(branch)}`
      );

      if (!response.ok) {
        throw new Error(
          getErrorMessage(response, "Mengambil menu")
        );
      }

      const data = await response.json();

      if (version !== loadVersion) return;

      if (!Array.isArray(data.items)) {
        throw new Error(
          "Format daftar menu tidak sesuai."
        );
      }

      menuItems = data.items;
      renderMenus();

    } catch (error) {
      if (version !== loadVersion) return;

      if (menuCount) menuCount.textContent = "Gagal memuat menu";
      setStatus(error.message);
      console.error(error);
    }
  }

  // =========================================
  // BUAT TOMBOL
  // =========================================

  function makeButton(label, className) {
    const button = document.createElement("button");
    const icons = {
      Simpan: '<path d="M5 3h12l4 4v14H3V3h2Z"/><path d="M7 3v6h10V3M7 21v-8h10v8"/>',
      Edit: '<path d="m15 5 4 4M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4Z"/>',
      Hapus: '<path d="M3 6h18M8 6V4h8v2m3 0-1 15H6L5 6m4 4v7m6-7v7"/>'
    };
    button.type = "button";
    button.className = className;
    button.title = label;
    button.setAttribute("aria-label", label);
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icons[label] || ""}</g></svg><span>${label}</span>`;
    return button;
  }

  // =========================================
  // RENDER BARIS MENU
  // =========================================

  function renderRow(item, branch) {
    const row = document.createElement("tr");

    const photoCell = document.createElement("td");
    photoCell.className = "menu-photo-cell";
    if (item.image) {
      const image = document.createElement("img");
      image.src = resolveMediaUrl(item.image);
      image.alt = item.name;
      image.loading = "lazy";
      image.className = "menu-thumb";
      image.onerror = () => { image.hidden = true; };
      photoCell.appendChild(image);
    } else {
      photoCell.innerHTML = '<span class="menu-thumb-placeholder">—</span>';
    }

    const nameCell = document.createElement("td");
    nameCell.className = "menu-name";
    const name = document.createElement("strong");
    name.textContent = item.name;
    const description = document.createElement("small");
    description.textContent = item.description || "";
    nameCell.append(name, description);

    const categoryCell = document.createElement("td");
    categoryCell.textContent = item.categoryName || "—";

    const priceCell = document.createElement("td");
    const priceField = document.createElement("input");
    priceField.type = "number";
    priceField.className = "price-input";
    priceField.min = "0";
    priceField.max = "99999999";
    priceField.step = "1";
    const parsedPrice = Number(item.price);
    priceField.value = Number.isFinite(parsedPrice) ? String(Math.round(parsedPrice)) : "";
    priceField.setAttribute("aria-label", `Harga ${item.name}`);
    priceCell.appendChild(priceField);

    const branchCell = document.createElement("td");
    branchCell.textContent = item.branchName || branch;

    const actionCell = document.createElement("td");
    actionCell.className = "menu-row-actions";

    const savePriceButton = makeButton("Simpan", "save-button");
    const originalSaveHtml = savePriceButton.innerHTML;
    const editButton = makeButton("Edit", "secondary-button");
    const deleteButton = makeButton("Hapus", "delete-button");

    actionCell.append(savePriceButton, editButton, deleteButton);
    row.append(photoCell, nameCell, categoryCell, priceCell, branchCell, actionCell);

    savePriceButton.addEventListener("click", async () => {
      let price;
      try {
        price = parsePrice(priceField);
      } catch (error) {
        setStatus(error.message, true);
        priceField.focus();
        return;
      }

      const currentPrice = Number(item.price);
      if (Number.isFinite(currentPrice) && price === currentPrice) {
        setStatus("Tidak bisa disimpan karena tidak ada perubahan apa pun.", true);
        priceField.focus();
        return;
      }

      savePriceButton.disabled = true;
      savePriceButton.textContent = "Menyimpan...";
      try {
        const csrf = await getCsrfHeaders();
        const response = await api(
          `/api/admin/menus/${encodeURIComponent(item.id)}?branch=${encodeURIComponent(branch)}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json", ...csrf },
            body: JSON.stringify({ price })
          }
        );
        if (!response.ok) throw new Error(await getErrorMessage(response, "Simpan harga"));
        item.price = price;
        setStatus(`Harga ${item.name} berhasil diperbarui.`);
      } catch (error) {
        setStatus(error.message, true);
      } finally {
        savePriceButton.disabled = false;
        savePriceButton.innerHTML = originalSaveHtml;
      }
    });

    editButton.addEventListener("click", async () => {
      try {
        await openEditForm(item.id, branch);
      } catch (error) {
        setStatus(error.message);
      }
    });

    deleteButton.addEventListener("click", async () => {
      const confirmed = window.confirm(
        `Hapus menu "${item.name}" secara permanen?\n\nTindakan ini tidak dapat dibatalkan.`
      );
      if (!confirmed) return;
      deleteButton.disabled = true;
      deleteButton.textContent = "Menghapus...";
      try {
        const csrf = await getCsrfHeaders();
        const response = await api(
          `/api/admin/menus/${encodeURIComponent(item.id)}?branch=${encodeURIComponent(branch)}`,
          { method: "DELETE", headers: csrf }
        );
        if (!response.ok) throw new Error(getErrorMessage(response, "Hapus menu"));
        if (editId === item.id) closeForm();
        await loadMenus();
        setStatus(`Menu "${item.name}" berhasil dihapus.`);
      } catch (error) {
        setStatus(error.message);
        deleteButton.disabled = false;
        deleteButton.textContent = "Hapus";
      }
    });

    return row;
  }

  // =========================================
  // FILTER & RENDER
  // =========================================

  function renderMenus() {
    const keyword = searchInput.value
      .trim()
      .toLowerCase();

    const branch = branchSelect.value;

    const filtered = menuItems.filter((item) =>
      String(item.name)
        .toLowerCase()
        .includes(keyword)
    );

    tableBody.replaceChildren();

    if (filtered.length === 0) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");

      cell.colSpan = 7;
      cell.className = "empty-state";

      cell.textContent = keyword
        ? "Menu tidak ditemukan."
        : "Belum ada menu pada cabang ini.";

      row.appendChild(cell);
      tableBody.appendChild(row);

    } else {
      tableBody.append(
        ...filtered.map((item) =>
          renderRow(item, branch)
        )
      );
    }

    if (menuCount) {
      menuCount.textContent =
        `${filtered.length} dari ${menuItems.length} menu`;
    }
  }

  // =========================================
  // KATEGORI MENU
  // =========================================

  async function loadCategories() {
    categorySelect.disabled = true;

    categorySelect.replaceChildren(
      new Option("Memuat kategori...", "")
    );

    const response = await api(
      "/api/admin/menu-categories?activeOnly=true"
    );

    if (!response.ok) {
      throw new Error(
        getErrorMessage(response, "Mengambil kategori")
      );
    }

    const categories = await response.json();

    if (!Array.isArray(categories)) {
      throw new Error(
        "Format kategori tidak sesuai."
      );
    }

    categorySelect.replaceChildren(
      new Option("Pilih kategori", "")
    );

    categories.forEach((category) => {
      categorySelect.add(
        new Option(
          category.name,
          String(category.id)
        )
      );
    });

    categorySelect.disabled = categories.length === 0;

    if (categories.length === 0) {
      throw new Error(
        "Tidak ada kategori menu aktif."
      );
    }
  }

  // =========================================
  // FORM TAMBAH / EDIT
  // =========================================

  function closeForm() {
    if (saving) return;

    formVersion++;

    addSection.hidden = true;
    addButton.setAttribute("aria-expanded", "false");

    addForm.reset();

    editId = null;
    preservedMenuFlags = null;
    originalImage = null;

    newBranchSelect.disabled = false;
    if (availableInput) availableInput.checked = true;
    if (recommendedInput) recommendedInput.checked = false;

    clearPreview();
    setFormStatus("");

    submitButton.textContent = "Simpan Menu";
  }

  function showForm() {
    addSection.hidden = false;

    addButton.setAttribute("aria-expanded", "true");

    addSection.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }

  // =========================================
  // TAMBAH MENU
  // =========================================

  async function openCreateForm() {
    if (saving) return;

    closeForm();

    const version = formVersion;

    formHeading.textContent = "Tambah Menu Baru";
    submitButton.textContent = "Simpan Menu";

    newBranchSelect.value = branchSelect.value;
    newBranchSelect.disabled = false;

    if (availableInput) availableInput.checked = true;
    if (recommendedInput) recommendedInput.checked = false;

    showForm();

    try {
      await loadCategories();
    } catch (error) {
      if (version === formVersion) {
        setFormStatus(error.message, true);
      }
    }

    if (version === formVersion) {
      nameInput.focus();
    }
  }

  // =========================================
  // EDIT MENU LAMA
  // =========================================

  async function openEditForm(id, branch) {
    if (saving) return;

    closeForm();

    const version = formVersion;

    const response = await api(
      `/api/admin/menus/${encodeURIComponent(id)}?branch=${encodeURIComponent(branch)}`
    );

    if (!response.ok) {
      throw new Error(
        getErrorMessage(response, "Mengambil detail menu")
      );
    }

    const detail = await response.json();

    if (version !== formVersion) return;

    editId = id;
    preservedMenuFlags = { isAvailable: detail.isAvailable !== false, isRecommended: detail.isRecommended === true };

    formHeading.textContent = "Edit Menu";
    submitButton.textContent = "Simpan Perubahan";

    nameInput.value = detail.name ?? "";
    const parsedDetailPrice = Number(detail.price);
    priceInput.value = detail.price !== null && detail.price !== undefined && Number.isFinite(parsedDetailPrice)
      ? String(Math.round(parsedDetailPrice))
      : "";
    descriptionInput.value = detail.description ?? "";

    newBranchSelect.value = branch;
    newBranchSelect.disabled = false;

    originalImage = detail.image || null;

    if (availableInput) availableInput.checked = detail.isAvailable === true;

    if (recommendedInput) recommendedInput.checked = detail.isRecommended === true;

    previewExistingImage(originalImage);

    showForm();

    try {
      await loadCategories();

      if (version !== formVersion) return;

      categorySelect.value = String(
        detail.categoryId
      );

      if (!categorySelect.value) {
        setFormStatus(
          "Kategori lama tidak aktif. Pilih kategori baru.",
          true
        );
      }

    } catch (error) {
      if (version === formVersion) {
        setFormStatus(error.message, true);
      }
    }
  }

  // =========================================
  // SIMPAN TAMBAH / EDIT MENU
  // =========================================

  async function saveForm(event) {
    event.preventDefault();

    if (saving) return;

    if (!addForm.reportValidity()) return;

    const name = nameInput.value.trim();
    const branch = newBranchSelect.value;
    const categoryId = Number(categorySelect.value);
    const description = descriptionInput.value.trim();

    if (!name) {
      setFormStatus(
        "Nama menu wajib diisi.",
        true
      );
      nameInput.focus();
      return;
    }

    if (
      !Number.isSafeInteger(categoryId) ||
      categoryId <= 0
    ) {
      setFormStatus(
        "Pilih kategori menu.",
        true
      );
      categorySelect.focus();
      return;
    }

    let price;

    try {
      price = parsePrice(priceInput);
    } catch (error) {
      setFormStatus(error.message, true);
      priceInput.focus();
      return;
    }

    const file = imageInput.files?.[0] || null;

    try {
      validateImage(file);
    } catch (error) {
      setFormStatus(error.message, true);
      return;
    }

    const editing = editId !== null;
    const currentId = editId;

    saving = true;

    submitButton.disabled = true;
    cancelButton.disabled = true;

    if (closeButton) {
      closeButton.disabled = true;
    }

    addButton.disabled = true;

    submitButton.textContent = "Menyimpan...";
    setFormStatus("Menyimpan menu...");

    try {
      // Pertahankan gambar lama jika
      // Admin tidak memilih gambar baru.
      let image = originalImage;

      // Upload gambar baru terlebih dahulu.
      if (file) {
        setFormStatus("Mengunggah foto...");

        image = await uploadImage(file);
      }

      const csrf = await getCsrfHeaders();

      const endpoint = editing
        ? `/api/admin/menus/${encodeURIComponent(currentId)}?branch=${encodeURIComponent(branch)}`
        : "/api/admin/menus";

      const response = await api(endpoint, {
        method: editing ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
          ...csrf
        },
        body: JSON.stringify({
          name,
          branch,
          categoryId,
          description,
          price,
          image,
          isAvailable: menuIsAvailable(),
          isRecommended: menuIsRecommended()
        })
      });

      if (!response.ok) {
        throw new Error(
          getErrorMessage(
            response,
            editing ? "Edit menu" : "Tambah menu"
          )
        );
      }

      const message = editing
        ? `Menu "${name}" berhasil diperbarui.`
        : `Menu "${name}" berhasil ditambahkan.`;

      saving = false;
      closeForm();

      branchSelect.value = branch;
      searchInput.value = "";

      await loadMenus();

      setStatus(message);

    } catch (error) {
      setFormStatus(error.message, true);
      console.error("Gagal menyimpan menu:", error);

    } finally {
      saving = false;

      submitButton.disabled = false;
      cancelButton.disabled = false;
      addButton.disabled = false;

      if (closeButton) {
        closeButton.disabled = false;
      }

      submitButton.textContent =
        editId !== null
          ? "Simpan Perubahan"
          : "Simpan Menu";
    }
  }

  // =========================================
  // EVENT LISTENERS
  // =========================================

  branchSelect.addEventListener("change", () => {
    closeForm();
    loadMenus();
  });

  searchInput.addEventListener(
    "input",
    renderMenus
  );

  addButton.addEventListener("click", () => {
    if (saving) return;

    if (!addSection.hidden && editId === null) {
      closeForm();
    } else {
      openCreateForm();
    }
  });

  cancelButton.addEventListener("click", closeForm);

  if (closeButton) {
    closeButton.addEventListener("click", closeForm);
  }

  addForm.addEventListener("submit", saveForm);

  // =========================================
  // INITIALIZATION
  // =========================================

  closeForm();
  loadMenus();
});
