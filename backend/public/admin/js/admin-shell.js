
(() => {
  "use strict";

  // ==========================================
  // 1. PENGECEKAN HALAMAN
  // ==========================================

  const path = window.location.pathname;

  if (/\/admin\/(login|forgot-password|reset-password)\.html$/.test(path)) {
    return;
  }

  const sidebar =
    document.querySelector("#sidebar") ||
    document.querySelector(".sidebar");

  if (!sidebar) return;

  if (sidebar.dataset.shellInitialized === "true") return;
  sidebar.dataset.shellInitialized = "true";

  // ==========================================
  // 2. ICON NAVIGASI
  // ==========================================

  const icons = {
    dashboard: `
      <rect x="3" y="3" width="7" height="7" rx="1"/>
      <rect x="14" y="3" width="7" height="7" rx="1"/>
      <rect x="3" y="14" width="7" height="7" rx="1"/>
      <rect x="14" y="14" width="7" height="7" rx="1"/>
    `,

    menu: `
      <path d="M4 6h16M4 12h16M4 18h16"/>
    `,

    categories: `
      <path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z"/>
      <circle cx="7.5" cy="7.5" r="1"/>
    `,

    event: `
      <rect x="3" y="5" width="18" height="16" rx="2"/>
      <path d="M7 3v4M17 3v4M3 10h18"/>
    `,

    facility: `
      <path d="M3 21V7l9-4 9 4v14"/>
      <path d="M9 21v-7h6v7"/>
    `,

    accounts: `
      <circle cx="9" cy="8" r="3"/>
      <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/>
      <path d="M16 11a3 3 0 1 0 0-6"/>
      <path d="M18 14c1.8.7 3 2.4 3 4.4V20"/>
    `,

    profile: `
      <circle cx="12" cy="8" r="4"/>
      <path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>
    `,

    external: `
      <path d="M14 4h6v6M20 4l-9 9"/>
      <path d="M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6"/>
    `,

    logout: `
      <path d="M10 17l5-5-5-5M15 12H3"/>
      <path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/>
    `,

    hamburger: `
      <path d="M4 6h16M4 12h16M4 18h16"/>
    `
  };

  const svg = (name) => `
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      stroke-width="1.7"
      stroke-linecap="round"
      stroke-linejoin="round">
      ${icons[name] || ""}
    </svg>
  `;

  // ==========================================
  // 3. DAFTAR MENU
  // ==========================================

  const items = [
    ["dashboard", "Dashboard", "/admin/dashboard.html"],
    ["menu", "Kelola Menu", "/admin/menu.html"],
    ["categories", "Kelola Kategori", "/admin/categories.html", "primary"],
    ["event", "Kelola Event", "/admin/event.html"],
    ["facility", "Kelola Fasilitas", "/admin/facility.html"],
    ["accounts", "Manajemen Akun", "/admin/accounts.html", "primary"],
    ["profile", "Profil Admin", "/admin/profile.html"]
  ];

  const current = path.split("/").pop();

  // ==========================================
  // 4. BANGUN SIDEBAR
  // ==========================================

  sidebar.innerHTML = `
    <div class="sidebar-main">

      <a
        href="/admin/dashboard.html"
        class="sidebar-brand"
        aria-label="Kammari Admin">

        <span
          class="brand-logo"
          role="img"
          aria-label="Kammari">
        </span>

      </a>

      <nav class="sidebar-nav" aria-label="Navigasi utama">

        ${items.map(([ico, label, href, access]) => {
          const active = current === href.split("/").pop();

          return `
            <a
              class="nav-link ${active ? "active" : ""}"
              href="${href}"
              ${active ? 'aria-current="page"' : ""}
              ${access ? 'data-primary-admin' : ""}>

              ${svg(ico)}
              <span>${label}</span>

            </a>
          `;
        }).join("")}

      </nav>

    </div>

    <div class="sidebar-bottom">

      <a
        class="admin-website-link"
        href="/index.html"
        target="_blank"
        rel="noopener">

        ${svg("external")}
        <span>Lihat Website</span>

      </a>

      <button
        type="button"
        class="logout-button"
        id="adminLogoutButton">

        ${svg("logout")}
        <span>Keluar</span>

      </button>

      <small>© 2026 Kammari</small>

    </div>
  `;

  // ==========================================
  // 5. HAPUS SEMUA HEADER ADMIN
  // ==========================================

  document.querySelectorAll(
    ".topbar, " +
    ".dashboard-topbar, " +
    ".admin-topbar"
  ).forEach(element => {
    element.remove();
  });

  // ==========================================
  // 6. TOMBOL NAVIGASI MOBILE
  // Tidak menggunakan header.
  // ==========================================

  document.querySelectorAll(".mobile-nav-toggle").forEach(el => el.remove());

  const mobileToggle = document.createElement("button");

  mobileToggle.type = "button";
  mobileToggle.className = "mobile-nav-toggle";
  mobileToggle.id = "mobileNavToggle";

  mobileToggle.setAttribute("aria-label", "Buka navigasi");
  mobileToggle.setAttribute("aria-controls", "sidebar");
  mobileToggle.setAttribute("aria-expanded", "false");

  mobileToggle.innerHTML = svg("hamburger");

  document.body.appendChild(mobileToggle);

  // ==========================================
  // 7. BACKDROP
  // ==========================================

  let backdrop = document.querySelector(".sidebar-backdrop");

  if (!backdrop) {
    backdrop = document.createElement("div");
    backdrop.className = "sidebar-backdrop";
    document.body.appendChild(backdrop);
  }

  // ==========================================
  // 8. RESPONSIVE SIDEBAR
  // ==========================================

  const isMobile = () =>
    window.matchMedia("(max-width: 900px)").matches;

  const openSidebar = () => {
    sidebar.classList.add("open", "is-open");
    document.body.classList.add("nav-open");

    mobileToggle.setAttribute("aria-expanded", "true");
    mobileToggle.setAttribute("aria-label", "Tutup navigasi");
  };

  const closeSidebar = () => {
    sidebar.classList.remove("open", "is-open");
    document.body.classList.remove("nav-open");

    mobileToggle.setAttribute("aria-expanded", "false");
    mobileToggle.setAttribute("aria-label", "Buka navigasi");
  };

  mobileToggle.addEventListener("click", () => {
    if (!isMobile()) return;

    if (sidebar.classList.contains("open")) {
      closeSidebar();
    } else {
      openSidebar();
    }
  });

  backdrop.addEventListener("click", closeSidebar);

  sidebar.querySelector(".sidebar-nav")
    ?.addEventListener("click", event => {
      if (event.target.closest("a")) {
        closeSidebar();
      }
    });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      closeSidebar();
    }
  });

  window.addEventListener("resize", () => {
    if (!isMobile()) {
      closeSidebar();
    }
  });

  // ==========================================
  // 9. LOGOUT
  // ==========================================

  const logoutButton =
    sidebar.querySelector("#adminLogoutButton");

  logoutButton?.addEventListener("click", async () => {

    logoutButton.disabled = true;

    try {
      const csrfResponse = await fetch("/api/auth/csrf", {
        credentials: "same-origin",
        cache: "no-store"
      });

      if (!csrfResponse.ok) {
        throw new Error("Token keamanan tidak tersedia.");
      }

      const csrf = await csrfResponse.json();

      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          [csrf.headerName]: csrf.token
        }
      });

      if (!response.ok && response.status !== 204) {
        throw new Error("Logout gagal.");
      }

      location.replace("/admin/login.html");

    } catch (error) {
      logoutButton.disabled = false;
      alert(error.message || "Tidak dapat keluar.");
    }

  });

  // ==========================================
  // 10. VERIFIKASI ADMIN
  // ==========================================

  fetch("/api/admin/me", {
    credentials: "same-origin",
    cache: "no-store"
  })
    .then(response => {

      if (response.status === 401 || response.status === 403) {
        location.replace("/admin/login.html");
        return null;
      }

      if (!response.ok) {
        throw new Error("Gagal memverifikasi sesi Admin.");
      }

      return response.json();

    })
    .then(admin => {

      if (!admin) return;

      // Hanya Admin Utama yang dapat melihat menu tertentu.
      if (!admin.isPrimaryAdmin) {
        sidebar
          .querySelectorAll("[data-primary-admin]")
          .forEach(element => {
            element.hidden = true;
          });
      }

      // Nama admin jika digunakan pada halaman.
      document.querySelectorAll("[data-admin-name]")
        .forEach(element => {
          element.textContent =
            admin.fullName || admin.username;
        });

    })
    .catch(error => {
      console.error("Verifikasi Admin:", error);
    });

})();
