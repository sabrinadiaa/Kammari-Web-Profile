/* =========================================================
   KAMMARI CAFE — EVENT SYSTEM
   Compatible with:
   GET http://localhost:8080/api/events
   Expected fields:
   id, title, slug, description, start_at, end_at,
   poster, video (optional), registration_url, status,
   branch_name, schedule_text (optional)
   ========================================================= */

(() => {
  "use strict";

  /* -------------------- KONFIGURASI -------------------- */

  const API_BASE = String(
    window.KAMMARI_API_BASE || "http://localhost:8080"
  ).replace(/\/+$/, "");

  const EVENTS_API = `${API_BASE}/api/events`;

  const STATUS_LABEL = {
    upcoming: "EVENT MENDATANG",
    ongoing: "SEDANG BERLANGSUNG",
    completed: "EVENT SELESAI"
  };

  const $ = (selector, root = document) => root.querySelector(selector);

  const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));

  const eventGallery = $("#event-gallery");
  const pastGallery = $("#past-event-gallery");

  let EVENTS = [];
  let lastClickedEvent = null;
  let closingEvent = false;

  /* -------------------- UTILITAS -------------------- */

  function getWaNumber() {
    // Mendukung WA_NUMBER yang didefinisikan oleh script lain.
    const value = typeof WA_NUMBER !== "undefined"
      ? WA_NUMBER
      : window.WA_NUMBER;

    return String(value || "").replace(/\D/g, "");
  }

  function makeWhatsAppLink(eventName) {
    const number = getWaNumber();
    if (!number) return "";

    const message =
      `Halo Kammari, saya ingin mendaftar event ${eventName}. ` +
      "Boleh minta informasi biaya, kuota, dan cara pendaftarannya?";

    return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
  }

  function mediaUrl(value) {
    const raw = String(value || "").trim().replace(/\\/g, "/");
    if (!raw) return "";

    // URL lengkap dari penyimpanan eksternal.
    if (/^https?:\/\//i.test(raw)) return raw;

    // File hasil upload backend harus diambil dari port backend,
    // bukan dari origin Live Server frontend.
    const normalized = raw.replace(/^\.\/+/, "");
    if (/^\/?uploads\//i.test(normalized)) {
      return `${API_BASE}/${normalized.replace(/^\/+/, "")}`;
    }

    // Aset statis frontend tetap mengikuti lokasi frontend.
    const assetPath = normalized.replace(/^\/?FRONT-END\//i, "");
    try {
      return new URL(assetPath, document.baseURI).href;
    } catch {
      return "";
    }
  }

  function todayJakarta() {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(new Date());
  }

  function parseEventDate(value) {
    if (!value) return { date: "", time: "" };

    const raw = String(value).trim();
    const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw);

    // Timestamp dengan zona waktu dikonversi ke WIB.
    if (hasTimezone) {
      const parsed = new Date(raw);

      if (!Number.isNaN(parsed.getTime())) {
        const parts = new Intl.DateTimeFormat("en-GB", {
          timeZone: "Asia/Jakarta",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23"
        }).formatToParts(parsed);

        const get = type => parts.find(part => part.type === type)?.value || "";

        return {
          date: `${get("year")}-${get("month")}-${get("day")}`,
          time: `${get("hour")}:${get("minute")}`
        };
      }
    }

    // DATETIME MySQL tanpa zona waktu dipertahankan apa adanya.
    return {
      date: raw.slice(0, 10),
      time: raw.length >= 16 ? raw.slice(11, 16) : ""
    };
  }

  function formatDate(dateISO) {
    if (!dateISO || !/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) {
      return "Jadwal belum diumumkan";
    }

    const date = new Date(`${dateISO}T12:00:00Z`);
    return date.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC"
    });
  }

  function normalizeEvent(item) {
    const start = parseEventDate(item.start_at);
    const end = parseEventDate(item.end_at);

    const title = String(item.title || "Event Kammari").trim();
    const scheduleText = String(
      item.schedule_text ||
      item.scheduleText ||
      (title.toLowerCase() === "walking tour"
        ? "Setiap Selasa, 15.00–18.00 WIB"
        : "")
    ).trim();

    const dateText = start.date
      ? `${formatDate(start.date)}${start.time ? `, ${start.time} WIB` : ""}`
      : scheduleText || "Jadwal belum diumumkan";

    return {
      id: String(item.id),
      title,
      slug: item.slug || "",
      description: item.description || "",
      status: STATUS_LABEL[item.status] || item.status || "",
      statusCode: String(item.status || "").toLowerCase(),
      past: String(item.status || "").toLowerCase() === "completed",
      comingSoon: String(item.status || "").toLowerCase() === "upcoming" && !start.date,
      date: dateText,
      dateISO: start.date,
      endDateISO: end.date || start.date,
      location: item.branch_name || "Kammari Cafe",
      poster: mediaUrl(item.poster),
      video: mediaUrl(item.video),
      registrationUrl: item.registration_url || ""
    };
  }

  function isFinished(event) {
    if (event.past) return true;
    if (event.comingSoon) return false;

    const lastDay = event.endDateISO || event.dateISO;
    return Boolean(lastDay && lastDay < todayJakarta());
  }

  function getEvent(id) {
    return EVENTS.find(event => event.id === String(id));
  }

  /* -------------------- LINK PENDAFTARAN -------------------- */

  function setupRegistrationLinks() {
    document.querySelectorAll(".event-register").forEach(link => {
      const eventName = link.dataset.event || "event Kammari";
      const waLink = makeWhatsAppLink(eventName);

      if (!link.getAttribute("href") || link.getAttribute("href") === "#") {
        if (waLink) link.href = waLink;
      }

      link.target = "_blank";
      link.rel = "noopener noreferrer";
    });
  }

  /* -------------------- KARTU EVENT MENDATANG -------------------- */

  function createUpcomingTicket(event, index) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `photo event-tile upcoming-ticket g${(index % 5) + 1}`;
    button.dataset.event = event.id;
    button.setAttribute("aria-label", `Lihat detail event ${event.title}`);

    const cover = document.createElement("span");
    cover.className = "upcoming-ticket__cover";

    const posterFrame = document.createElement("span");
    posterFrame.className = "upcoming-ticket__poster";

    if (event.poster) {
      const image = document.createElement("img");
      image.className = "event-tile__image";
      image.src = event.poster;
      image.alt = `Poster ${event.title}`;
      image.loading = "lazy";
      image.decoding = "async";
      image.onerror = () => {
        image.remove();
        posterFrame.textContent = "Poster tidak dapat dimuat";
        posterFrame.classList.add("upcoming-ticket__poster--empty");
      };
      posterFrame.appendChild(image);
    } else {
      posterFrame.textContent = "Poster segera hadir";
      posterFrame.classList.add("upcoming-ticket__poster--empty");
    }

    const title = document.createElement("span");
    title.className = "upcoming-ticket__name";
    title.textContent = event.title;

    cover.append(posterFrame, title);

    const tearline = document.createElement("span");
    tearline.className = "upcoming-ticket__tearline";
    tearline.setAttribute("aria-hidden", "true");

    const stub = document.createElement("span");
    stub.className = "upcoming-ticket__stub";

    const date = document.createElement("span");
    date.className = "upcoming-ticket__date";
    date.textContent = event.title.toLowerCase() === "walking tour"
      ? "Setiap Selasa"
      : event.date.replace(/,\s*\d{1,2}:\d{2}\s*WIB$/i, "");

    stub.appendChild(date);
    button.append(cover, tearline, stub);

    return button;
  }

  function renderUpcomingEvents() {
    if (!eventGallery) return;

    // Hapus kartu lama saja. Elemen detail event tidak ikut dihapus.
    document.querySelectorAll(
      "#event-gallery .event-tile, #event-spotlight-rail .event-tile"
    ).forEach(card => card.remove());

    const expanded = $("#event-expanded");
    const rail = $("#event-spotlight-rail");

    const upcoming = EVENTS.filter(event => !isFinished(event));

    upcoming.forEach((event, index) => {
      const ticket = createUpcomingTicket(event, index);

      if (rail) {
        rail.appendChild(ticket);
      } else if (expanded && expanded.parentElement === eventGallery) {
        eventGallery.insertBefore(ticket, expanded);
      } else {
        eventGallery.appendChild(ticket);
      }
    });

    if (!upcoming.length) {
      let empty = $("#event-upcoming-empty");
      if (!empty) {
        empty = document.createElement("p");
        empty.id = "event-upcoming-empty";
        empty.className = "empty";
      }
      empty.textContent = "Belum ada event mendatang.";
      if (rail) rail.appendChild(empty);
      else eventGallery.insertBefore(empty, expanded);
    } else {
      $("#event-upcoming-empty")?.remove();
    }
  }

  /* -------------------- DETAIL EVENT -------------------- */

  function openEvent(button) {
    const expanded = $("#event-expanded");
    const video = $("#event-video");
    const poster = $("#event-poster");
    const registerButton = $("#event-register");

    if (!expanded || closingEvent) return;

    const data = getEvent(button.dataset.event);
    if (!data) return;

    lastClickedEvent = button;

    const status = $("#event-status");
    const title = $("#event-detail-title");
    const meta = $("#event-meta");
    const description = $("#event-description");

    if (status) status.textContent = data.status;
    if (title) title.textContent = data.title;
    if (meta) meta.textContent = `${data.date} • ${data.location}`;
    if (description) description.textContent = data.description;

    if (poster) {
      poster.style.backgroundImage = data.poster
        ? `url("${data.poster.replace(/["\\]/g, "\\$&")}")`
        : "linear-gradient(135deg, #f4d3ac, #c98f5c)";
    }

    if (video) {
      video.pause();
      video.classList.remove("is-ready");

      if (data.video) {
        video.src = data.video;
        video.load();
        video.play().catch(() => {});
      } else {
        video.removeAttribute("src");
        video.load();
      }
    }

    if (registerButton) {
      const waLink = makeWhatsAppLink(data.title);
      const registrationLink = data.registrationUrl || waLink;
      const finished = isFinished(data);

      registerButton.hidden = finished || !registrationLink;

      if (registrationLink) {
        registerButton.href = registrationLink;
        registerButton.target = "_blank";
        registerButton.rel = "noopener noreferrer";
      }
    }

    expanded.hidden = false;
    eventGallery?.classList.add("event-is-open");

    if (typeof expanded.animate === "function") {
      expanded.animate(
        [
          { opacity: 0, transform: "scale(0.96)" },
          { opacity: 1, transform: "scale(1)" }
        ],
        {
          duration: 450,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)"
        }
      );
    }

    expanded.focus({ preventScroll: true });
  }

  function closeEvent() {
    const expanded = $("#event-expanded");
    const video = $("#event-video");

    if (!expanded || expanded.hidden || closingEvent) return;

    closingEvent = true;

    const finishClose = () => {
      expanded.hidden = true;
      eventGallery?.classList.remove("event-is-open");

      if (video) {
        video.pause();
        video.removeAttribute("src");
        video.load();
        video.classList.remove("is-ready");
      }

      closingEvent = false;
      lastClickedEvent?.focus({ preventScroll: true });
    };

    if (typeof expanded.animate !== "function") {
      finishClose();
      return;
    }

    const animation = expanded.animate(
      [
        { opacity: 1, transform: "scale(1)" },
        { opacity: 0, transform: "scale(0.96)" }
      ],
      {
        duration: 300,
        easing: "cubic-bezier(0.4, 0, 0.2, 1)"
      }
    );

    animation.onfinish = finishClose;
    animation.oncancel = finishClose;
  }

  function setupEventDetail() {
    const expanded = $("#event-expanded");
    const video = $("#event-video");
    const registerButton = $("#event-register");

    if (video) {
      video.addEventListener("loadeddata", () => {
        video.classList.add("is-ready");
      });

      video.addEventListener("error", () => {
        video.classList.remove("is-ready");
      });
    }

    // Delegasi klik agar kartu yang dibuat secara dinamis tetap berfungsi.
    document.addEventListener("click", event => {
      const ticket = event.target.closest(
        "#event-gallery .event-tile, #event-spotlight-rail .event-tile"
      );

      if (ticket && expanded?.hidden) {
        event.preventDefault();
        event.stopPropagation();
        openEvent(ticket);
        return;
      }

      if (!expanded || expanded.hidden) return;

      // Klik tombol daftar tidak boleh menutup detail.
      if (registerButton && registerButton.contains(event.target)) return;

      // Klik di dalam panel detail tidak menutup panel.
      if (expanded.contains(event.target)) return;

      closeEvent();
    });
  }

  /* -------------------- GALERI EVENT SELESAI -------------------- */

  function createPastTicket(event, index, viewer, viewerImage) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "kt-ticket";
    button.dataset.event = event.id;
    button.hidden = index >= 5;
    button.setAttribute("aria-label", `Lihat poster event ${event.title}`);

    button.innerHTML = `
      <span class="kt-ticket__cover">
        <span class="kt-ticket__brand">KAMMARI</span>
        <span class="kt-ticket__poster"></span>
        <span class="kt-ticket__name"></span>
      </span>
      <span class="kt-ticket__tearline" aria-hidden="true"></span>
      <span class="kt-ticket__stub">
        <span class="kt-ticket__number"></span>
        <span class="kt-ticket__date"></span>
      </span>
    `;

    const posterBox = $(".kt-ticket__poster", button);

    if (event.poster) {
      const image = document.createElement("img");
      image.src = event.poster;
      image.alt = `Poster ${event.title}`;
      image.loading = "lazy";
      image.decoding = "async";

      image.onerror = () => {
        image.remove();
        posterBox.textContent = "POSTER BELUM TERSEDIA";
        posterBox.classList.add("kt-ticket__poster--empty");
      };

      posterBox.appendChild(image);
    } else {
      posterBox.textContent = "POSTER BELUM TERSEDIA";
      posterBox.classList.add("kt-ticket__poster--empty");
    }

    $(".kt-ticket__name", button).textContent = event.title;
    $(".kt-ticket__number", button).textContent =
      `KAMMARI / ${String(index + 1).padStart(2, "0")}`;
    $(".kt-ticket__date", button).textContent =
      event.date || event.location || "PAST MOMENTS";

    button.addEventListener("click", () => {
      if (!viewer || !viewerImage || viewer.open) return;
      if (button.classList.contains("is-tearing")) return;

      button.classList.add("is-tearing");

      const reduceMotion = window.matchMedia?.(
        "(prefers-reduced-motion: reduce)"
      ).matches;

      window.setTimeout(() => {
        button.classList.remove("is-tearing");

        if (event.poster) {
          viewer.classList.remove("is-placeholder");
          viewerImage.style.display = "block";
          viewerImage.src = event.poster;
          viewerImage.alt = `Poster ${event.title}`;
        } else {
          viewer.classList.add("is-placeholder");
          viewerImage.removeAttribute("src");
          viewerImage.style.display = "none";
        }

        if (typeof viewer.showModal === "function") {
          viewer.showModal();
        }
      }, reduceMotion ? 0 : 300);
    });

    return button;
  }

  function renderPastEvents() {
    if (!pastGallery) return;

    const viewer = $("#past-event-viewer");
    const viewerImage = $("#past-event-viewer-image");

    pastGallery.classList.add("kt-collection");
    pastGallery.replaceChildren();
    $("#kt-show-all")?.remove();

    const pastEvents = EVENTS
      .filter(isFinished)
      .sort((a, b) => (b.dateISO || "").localeCompare(a.dateISO || ""));

    if (!pastEvents.length) {
      const empty = document.createElement("p");
      empty.className = "kt-empty";
      empty.textContent =
        "Belum ada kenangan yang tersimpan. Nantikan cerita Kammari berikutnya!";
      pastGallery.appendChild(empty);
      return;
    }

    const tickets = pastEvents.map((event, index) =>
      createPastTicket(event, index, viewer, viewerImage)
    );

    tickets.forEach(ticket => pastGallery.appendChild(ticket));

    // Satu tombol untuk membuka dan menutup seluruh arsip.
    if (pastEvents.length > 5) {
      const more = document.createElement("button");
      more.type = "button";
      more.id = "kt-show-all";
      more.className = "kt-more";
      more.textContent = "Lihat semua event";
      more.setAttribute("aria-expanded", "false");

      let isExpanded = false;

      more.addEventListener("click", () => {
        isExpanded = !isExpanded;

        tickets.forEach((ticket, index) => {
          ticket.hidden = !isExpanded && index >= 5;
        });

        pastGallery.classList.toggle("kt-tablet-expanded", isExpanded);
        more.textContent = isExpanded
          ? "Tampilkan lebih sedikit"
          : "Lihat semua event";
        more.setAttribute("aria-expanded", String(isExpanded));
      });

      pastGallery.insertAdjacentElement("afterend", more);
    }

    if (viewer && !viewer.dataset.ktViewerBound) {
      viewer.dataset.ktViewerBound = "true";

      viewer.addEventListener("click", event => {
        // Klik area dialog atau poster akan menutup viewer.
        if (event.target === viewer || event.target === viewerImage) {
          viewer.close();
        }
      });
    }
  }

  /* -------------------- POPUP EVENT TERDEKAT -------------------- */

  function showNearestEventPopup() {
    if (document.body.dataset.page !== "home") return;
    if (document.querySelector(".next-event-popup")) return;

    const upcomingEvents = EVENTS.filter(event =>
      event.statusCode === "upcoming" && !isFinished(event)
    );

    const datedUpcoming = upcomingEvents
      .filter(event =>
        /^\d{4}-\d{2}-\d{2}$/.test(event.dateISO || "") &&
        event.dateISO >= todayJakarta()
      )
      .sort((a, b) => a.dateISO.localeCompare(b.dateISO));

    const nextEvent = datedUpcoming[0] || upcomingEvents[0];

    if (!nextEvent) return;

    const sessionPopupKey = "kammari_upcoming_popup_shown";

    try {
      localStorage.removeItem("kammari_event_popup_last_shown");
      if (sessionStorage.getItem(sessionPopupKey) === nextEvent.id) {
        return;
      }
    } catch {
      // Popup tetap dapat berjalan jika sessionStorage diblokir.
    }

    const dialog = document.createElement("dialog");
    dialog.className = "next-event-popup";

    dialog.innerHTML = `
      <div class="next-event-popup__layout">
        <div class="next-event-popup__photo">
          <img alt="">
        </div>
        <div class="next-event-popup__content">
          <span class="next-event-popup__label">EVENT MENDATANG</span>
          <h2></h2>
          <p class="next-event-popup__meta"></p>
          <p class="next-event-popup__desc"></p>
          <div class="next-event-popup__actions">
            <button type="button" class="next-event-popup__detail">
              Lihat Detail Event
            </button>
          </div>
        </div>
      </div>
      <p class="next-event-popup__hint">Klik dimana saja untuk menutup pop up</p>
    `;

    $("h2", dialog).textContent = nextEvent.title;
    $(".next-event-popup__meta", dialog).textContent =
      `${nextEvent.date} • ${nextEvent.location}`;
    $(".next-event-popup__desc", dialog).textContent =
      nextEvent.description || "";

    const image = $("img", dialog);

    if (nextEvent.poster) {
      image.src = nextEvent.poster;
      image.alt = `Poster ${nextEvent.title}`;
      image.onerror = () => image.remove();
    } else {
      image.remove();
    }

    $(".next-event-popup__detail", dialog).addEventListener("click", event => {
      event.stopPropagation();
      dialog.close();

      $("#event")?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });

      document.querySelector(
        `#event-gallery .event-tile[data-event="${CSS.escape(nextEvent.id)}"], ` +
        `#event-spotlight-rail .event-tile[data-event="${CSS.escape(nextEvent.id)}"]`
      )?.click();
    });

    dialog.addEventListener("click", event => {
      if (event.target.closest(".next-event-popup__detail")) return;
      dialog.close();
    });

    dialog.addEventListener("close", () => dialog.remove());

    document.body.appendChild(dialog);

    if (typeof dialog.showModal === "function") {
      dialog.showModal();
    }

    try {
      sessionStorage.setItem(sessionPopupKey, nextEvent.id);
    } catch {
      // Tidak mengganggu tampilan jika penyimpanan browser diblokir.
    }
  }

  /* -------------------- LOAD DATA DARI BACKEND -------------------- */

  async function loadEventsFromDatabase() {
    if (!eventGallery && !pastGallery) return;

    try {
      const response = await fetch(EVENTS_API, {
        method: "GET",
        headers: { "Accept": "application/json" },
        cache: "no-store"
      });

      if (!response.ok) {
        throw new Error(`Gagal mengambil event (HTTP ${response.status}).`);
      }

      const data = await response.json();

      if (!data || !Array.isArray(data.events)) {
        throw new Error("Format respons API event tidak sesuai.");
      }

      EVENTS = data.events.map(normalizeEvent);

      console.info(
        `[Kammari Events] ${EVENTS.length} event berhasil dimuat.`,
        EVENTS
      );

      renderUpcomingEvents();
      renderPastEvents();
      showNearestEventPopup();

    } catch (error) {
      console.error("[Kammari Events] Gagal memuat data:", error);

      if (eventGallery) {
        $("#event-load-error")?.remove();

        const message = document.createElement("p");
        message.id = "event-load-error";
        message.className = "empty";
        message.textContent =
          "Event belum dapat dimuat. Periksa koneksi backend dan database.";

        const expanded = $("#event-expanded");
        if (expanded && expanded.parentElement === eventGallery) {
          eventGallery.insertBefore(message, expanded);
        } else {
          eventGallery.appendChild(message);
        }
      }

      if (pastGallery) {
        pastGallery.innerHTML =
          '<p class="empty">Galeri event belum dapat dimuat.</p>';
      }
    }
  }

  /* -------------------- INISIALISASI -------------------- */

  function init() {
    setupRegistrationLinks();
    setupEventDetail();
    loadEventsFromDatabase();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();