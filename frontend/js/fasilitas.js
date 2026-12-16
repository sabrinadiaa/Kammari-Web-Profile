/* ==========================================================
   KAMMARI CAFÉ & ROASTERY
   FACILITY PAGE - VISITOR FRONTEND

   File:
   FRONT-END/js/fasilitas.js

   Modules:
   1. Facility Image Resolver
   2. Facility Data
   3. Kammari Hero Carousel
   4. Facility Hero Carousel
   5. Editorial Facility Gallery

   Supported images:
   - /uploads/facilities/
   - assets/
   - External HTTP/HTTPS images

   Use as regular script, not type="module".
========================================================== */


/* ==========================================================
   0. BACKEND URL CONFIGURATION
========================================================== */

// Halaman pengunjung dapat berjalan di port 80/Laragon,
// sedangkan API dan file upload dilayani Spring Boot di port 8080.
const KAMMARI_BACKEND_ORIGIN = (() => {
  const { protocol, hostname, port } = window.location;

  // Jika halaman sedang dibuka dari Spring Boot, gunakan origin yang sama.
  if (port === "8080") {
    return window.location.origin;
  }

  return `${protocol}//${hostname}:8080`;
})();

function kammariApiUrl(path) {
  return new URL(path, `${KAMMARI_BACKEND_ORIGIN}/`).href;
}


/* ==========================================================
   1. FACILITY IMAGE RESOLVER
========================================================== */

function resolveKammariFacilityImage(value) {
  const raw = String(value || "")
    .trim()
    .replace(/\\/g, "/");

  if (!raw) return "";

  // External image URL
  if (/^https?:\/\//i.test(raw)) {
    return raw;
  }

  let path = raw
    .replace(/^(\.\/)+/, "")
    .replace(/^\/?FRONT-END\//i, "")
    .replace(/^\/+/, "");

  // Prevent path traversal
  if (path.split("/").includes("..")) {
    return "";
  }

  // Admin uploaded images
  if (path.startsWith("uploads/facilities/")) {
    const filename = path.substring(
      "uploads/facilities/".length
    );

    const validFilename =
      /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(jpg|png|webp)$/i;

    if (!validFilename.test(filename)) {
      return "";
    }

    // Foto upload berasal dari backend Spring Boot (localhost:8080),
    // bukan dari origin frontend/Laragon.
    return kammariApiUrl("/" + path);
  }

  // Existing frontend assets
  if (path.startsWith("assets/")) {
    return new URL(
      path,
      document.baseURI
    ).href;
  }

  return "";
}


/* ==========================================================
   2. FACILITY DATA
========================================================== */

/*
  Carousel and gallery use the same database source,
  but their photo collections are separated.
*/

function getKammariPhotoPool(result, branch) {
  const data = result.branches?.[branch] ?? result;

  const facilities = Array.isArray(data.facilities)
    ? data.facilities
    : [];

  const gallery = Array.isArray(data.gallery)
    ? data.gallery
    : [];

  const seen = new Set();

  return [...facilities, ...gallery].filter(item => {
    const path = String(item.image || "")
      .trim()
      .replace(/\\/g, "/")
      .replace(/^(\.\/)+/, "")
      .replace(/^\/?FRONT-END\//i, "")
      .replace(/^\/+/, "")
      .toLowerCase();

    if (!path || seen.has(path)) {
      return false;
    }

    seen.add(path);
    return true;
  });
}


/* ==========================================================
   3. KAMMARI HERO CAROUSEL
   Tab Gresik / Surabaya
========================================================== */

(() => {

  const root = document.getElementById("ks-hero");

  if (!root) return;

  const tabs = [
    ...root.querySelectorAll("[data-ks-branch]")
  ];

  const image = document.getElementById("ks-slide-image");
  const caption = document.getElementById("ks-slide-title");
  const counter = document.getElementById("ks-slide-count");
  const dots = document.getElementById("ks-dots");
  const features = document.getElementById("ks-features");
  const ambient = document.getElementById("ks-ambient");
  const prev = document.getElementById("ks-prev");
  const next = document.getElementById("ks-next");
  const photo = document.getElementById("ks-photo");

  if (
    !image ||
    !caption ||
    !counter ||
    !dots ||
    !features ||
    !ambient ||
    !prev ||
    !next ||
    !photo
  ) {
    return;
  }

  const cache = {};

  let branch = "gresik";
  let slides = [];
  let index = 0;
  let requestId = 0;


  // Display current image
  function renderSlide() {

    const current = slides[index];

    if (!current) {

      image.hidden = true;

      caption.textContent =
        "Belum ada foto untuk cabang ini";

      counter.textContent = "";

      ambient.style.backgroundImage = "none";

      dots.replaceChildren();

      prev.hidden = true;
      next.hidden = true;

      return;
    }

    image.hidden = false;
    image.src = current.url;
    image.alt = current.title;

    image.onerror = () => {
      console.error(
        "Gagal memuat foto hero:",
        current.url
      );
    };

    caption.textContent = current.title;

    counter.textContent =
      `${index + 1} / ${slides.length}`;

    ambient.style.backgroundImage =
      `url("${current.url}")`;

    prev.hidden = slides.length < 2;
    next.hidden = slides.length < 2;

    dots.replaceChildren();

    const first = Math.max(
      0,
      Math.min(index - 3, slides.length - 7)
    );

    const last = Math.min(
      slides.length,
      first + 7
    );

    for (let i = first; i < last; i++) {

      const dot = document.createElement("button");

      dot.type = "button";

      dot.className =
        "ks-dot" +
        (i === index ? " is-active" : "");

      dot.setAttribute(
        "aria-label",
        `Lihat foto ${i + 1}`
      );

      dot.setAttribute(
        "aria-current",
        i === index ? "true" : "false"
      );

      dot.addEventListener("click", () => {
        index = i;
        renderSlide();
      });

      dots.appendChild(dot);
    }
  }


  // Display facility information
  function renderFacilities(data) {

    features.replaceChildren();

    const items = (data.facilities || [])
      .filter(item => item.name)
      .slice(0, 6);

    if (!items.length) {

      const message = document.createElement("p");

      message.className = "ks-empty";

      message.textContent =
        "Fasilitas cabang belum tersedia.";

      features.appendChild(message);

      return;
    }

    const knownIcons = window.KAMMARI_ICON || {};

    items.forEach(item => {

      const block = document.createElement("div");

      block.className = "ks-feature";

      const symbol = document.createElement("span");

      symbol.className = "ks-feature__icon";

      const iconKey = String(item.icon || "").trim();

      symbol.innerHTML =
        Object.prototype.hasOwnProperty.call(
          knownIcons,
          iconKey
        )
          ? knownIcons[iconKey]
          : (knownIcons.cup || "•");

      const content = document.createElement("div");

      const name = document.createElement("strong");

      name.textContent = item.name;

      content.appendChild(name);

      block.append(symbol, content);

      features.appendChild(block);

    });
  }


  // Switch branch and load data
  async function switchBranch(slug) {

    if (!["gresik", "surabaya"].includes(slug)) {
      return;
    }

    branch = slug;
    index = 0;

    const ownRequest = ++requestId;

    tabs.forEach(tab => {

      const selected =
        tab.dataset.ksBranch === slug;

      tab.classList.toggle("is-active", selected);

      tab.setAttribute(
        "aria-pressed",
        String(selected)
      );

    });

    caption.textContent =
      "Memuat foto " +
      (slug === "gresik" ? "Gresik" : "Surabaya") +
      "...";

    counter.textContent = "";

    features.replaceChildren();

    try {

      if (!cache[slug]) {

        const response = await fetch(
          kammariApiUrl(`/api/facilities?branch=${encodeURIComponent(slug)}`),
          { cache: "no-store" }
        );

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const result = await response.json();

        const data = result.branches
          ? result.branches[slug]
          : result;

        if (
          !data ||
          (
            !Array.isArray(data.facilities) &&
            !Array.isArray(data.gallery)
          )
        ) {
          throw new Error("Format API tidak sesuai");
        }

        cache[slug] = data;
      }

      if (ownRequest !== requestId) return;

      const data = cache[slug];

      const seen = new Set();

      const photos =
        Array.isArray(data.gallery) && data.gallery.length
          ? data.gallery
          : (data.facilities || []);

      slides = photos.flatMap(item => {

        const url =
          resolveKammariFacilityImage(item.image);

        if (!url || seen.has(url)) {
          return [];
        }

        seen.add(url);

        return [{
          url,
          title:
            item.title ||
            item.name ||
            "Suasana Kammari"
        }];

      });

      slides = slides.slice(0, 5);

      renderSlide();

      renderFacilities(data);

    } catch (error) {

      if (ownRequest !== requestId) return;

      console.error(
        "Gagal memuat fasilitas Kammari:",
        error
      );

      slides = [];

      renderSlide();

      caption.textContent =
        "Gagal memuat foto. Periksa API dan database.";

      const message = document.createElement("p");

      message.className = "ks-empty";

      message.textContent =
        "Data fasilitas belum dapat dimuat.";

      features.appendChild(message);
    }
  }


  // Carousel navigation
  function move(direction) {

    if (slides.length < 2) return;

    index =
      (index + direction + slides.length) %
      slides.length;

    renderSlide();
  }


  // Branch tabs
  tabs.forEach(tab => {

    tab.addEventListener("click", () => {
      switchBranch(tab.dataset.ksBranch);
    });

  });


  // Navigation buttons
  prev.addEventListener("click", () => move(-1));

  next.addEventListener("click", () => move(1));


  // Mobile swipe
  let startX = null;

  photo.addEventListener(
    "touchstart",
    event => {

      startX =
        event.changedTouches[0]?.clientX ?? null;

    },
    { passive: true }
  );

  photo.addEventListener(
    "touchend",
    event => {

      if (startX === null) return;

      const endX =
        event.changedTouches[0]?.clientX ?? startX;

      if (Math.abs(endX - startX) > 45) {

        move(endX < startX ? 1 : -1);
      }

      startX = null;

    },
    { passive: true }
  );


  // Initial load
  switchBranch(branch);

})();


/* ==========================================================
   4. KAMMARI GLOBAL HERO PHOTO CAROUSEL
   Gresik + Surabaya
========================================================== */

(() => {

  const hero = document.getElementById("kf-hero");

  if (!hero) return;

  const layers = [
    ...hero.querySelectorAll(".kf-hero__image")
  ];

  const title = document.getElementById("kf-photo-name");
  const counter = document.getElementById("kf-photo-count");
  const dots = document.getElementById("kf-hero-dots");
  const prev = document.getElementById("kf-hero-prev");
  const next = document.getElementById("kf-hero-next");
  const status = document.getElementById("kf-photo-status");

  if (
    layers.length < 2 ||
    !title ||
    !counter ||
    !dots ||
    !prev ||
    !next ||
    !status
  ) {
    return;
  }

  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  let slides = [];
  let index = 0;
  let shownLayer = 1;
  let loadVersion = 0;
  let timer = null;


  // Load photos by branch
  async function getBranchPhotos(branch) {

    const response = await fetch(
      kammariApiUrl(`/api/facilities?branch=${encodeURIComponent(branch)}`),
      { cache: "no-store" }
    );

    if (!response.ok) {
      throw new Error(
        `API ${branch}: HTTP ${response.status}`
      );
    }

    const result = await response.json();

    const data = result.branches
      ? result.branches[branch]
      : result;

    const items =
      Array.isArray(data?.gallery) && data.gallery.length
        ? data.gallery
        : Array.isArray(data?.facilities)
          ? data.facilities
          : [];

    return items
      .map((item, order) => ({

        branch,

        title:
          item.title ||
          item.name ||
          `Suasana Kammari ${branch}`,

        url: resolveKammariFacilityImage(item.image),

        highlight: item.type === "highlight",

        order

      }))
      .filter(item => item.url);
  }


  // Prioritize iconic photos
  function iconicFirst(items) {

    const terms =
      /ruang utama|tampak depan|teras|area bar|area duduk|halaman|outdoor|taman/i;

    return [...items].sort((a, b) =>

      Number(b.highlight) - Number(a.highlight) ||

      Number(
        terms.test(b.title + " " + b.url)
      ) -

      Number(
        terms.test(a.title + " " + a.url)
      ) ||

      a.order - b.order

    );
  }


  // Create navigation dots
  function showDots() {

    dots.replaceChildren();

    slides.forEach((item, i) => {

      const dot = document.createElement("button");

      dot.type = "button";

      dot.className =
        "kf-hero__dot" +
        (i === index ? " is-active" : "");

      dot.setAttribute(
        "aria-label",
        `Lihat foto ${i + 1}`
      );

      dot.setAttribute(
        "aria-current",
        String(i === index)
      );

      dot.addEventListener("click", () => {

        index = i;

        showSlide();

        restart();

      });

      dots.appendChild(dot);

    });
  }


  // Display photo with fade transition
  function showSlide() {

    const item = slides[index];

    if (!item) {

      title.textContent =
        "Belum ada foto fasilitas";

      counter.textContent = "";

      status.textContent =
        "Foto belum tersedia di database.";

      prev.hidden = true;
      next.hidden = true;

      dots.replaceChildren();

      return;
    }

    const branchName =
      item.branch === "gresik" ? "Gresik" : "Surabaya";

    title.textContent =
      `${branchName} / ${item.title}`;

    counter.textContent =
      `${String(index + 1).padStart(2, "0")} / ` +
      `${String(slides.length).padStart(2, "0")}`;

    status.textContent = "";

    prev.hidden = slides.length < 2;
    next.hidden = slides.length < 2;

    showDots();

    const version = ++loadVersion;

    const targetIndex = 1 - shownLayer;

    const target = layers[targetIndex];

    target.classList.remove("is-active");

    target.hidden = true;

    target.onload = () => {

      if (version !== loadVersion) return;

      target.hidden = false;

      requestAnimationFrame(() => {

        if (version !== loadVersion) return;

        target.classList.add("is-active");

        layers[shownLayer].classList.remove(
          "is-active"
        );

        shownLayer = targetIndex;

      });
    };


    target.onerror = () => {

      if (version !== loadVersion) return;

      console.error(
        "Foto hero tidak ditemukan:",
        item.url
      );

      slides.splice(index, 1);

      index = slides.length
        ? index % slides.length
        : 0;

      showSlide();

    };

    target.src = item.url;
  }


  // Navigation
  function move(direction) {

    if (slides.length < 2) return;

    index =
      (index + direction + slides.length) %
      slides.length;

    showSlide();
  }


  // Autoplay controls
  function pause() {

    clearInterval(timer);

    timer = null;
  }


  function restart() {

    pause();

    if (
      !reducedMotion &&
      slides.length > 1 &&
      !document.hidden
    ) {

      timer = setInterval(
        () => move(1),
        6500
      );

    }
  }


  // Arrow buttons
  prev.addEventListener("click", () => {

    move(-1);

    restart();

  });

  next.addEventListener("click", () => {

    move(1);

    restart();

  });


  // Pause when hovering
  hero.addEventListener("mouseenter", pause);

  hero.addEventListener("mouseleave", restart);

  hero.addEventListener("focusin", pause);

  hero.addEventListener("focusout", event => {

    if (!hero.contains(event.relatedTarget)) {
      restart();
    }

  });


  // Browser visibility
  document.addEventListener(
    "visibilitychange",
    () => document.hidden ? pause() : restart()
  );


  // Keyboard navigation
  hero.addEventListener("keydown", event => {

    if (event.key === "ArrowLeft") {

      move(-1);

      restart();

    }

    if (event.key === "ArrowRight") {

      move(1);

      restart();

    }

  });


  // Mobile swipe
  let touchStart = null;

  hero.addEventListener(
    "touchstart",
    event => {

      touchStart =
        event.changedTouches[0]?.clientX ?? null;

    },
    { passive: true }
  );

  hero.addEventListener(
    "touchend",
    event => {

      if (touchStart === null) return;

      const dx =
        (event.changedTouches[0]?.clientX ?? touchStart) -
        touchStart;

      if (Math.abs(dx) > 50) {

        move(dx < 0 ? 1 : -1);

        restart();

      }

      touchStart = null;

    },
    { passive: true }
  );


  // Load both branches
  Promise.allSettled([
    getBranchPhotos("gresik"),
    getBranchPhotos("surabaya")
  ])
    .then(results => {

      const gresik = iconicFirst(
        results[0].status === "fulfilled"
          ? results[0].value
          : []
      );

      const surabaya = iconicFirst(
        results[1].status === "fulfilled"
          ? results[1].value
          : []
      );

      const seen = new Set();

      function take(items, count) {

        for (const item of items) {

          if (
            count <= 0 ||
            slides.length >= 5
          ) {
            break;
          }

          if (seen.has(item.url)) continue;

          slides.push(item);

          seen.add(item.url);

          count--;

        }
      }


      // Prioritize both branches
      take(gresik, 1);

      take(surabaya, 1);

      take(gresik, 2);

      take(surabaya, 1);


      // Fill remaining slots
      take([...gresik, ...surabaya], 5);


      showSlide();

      restart();

    })
    .catch(error => {

      console.error(
        "Hero Fasilitas Kammari:",
        error
      );

      showSlide();

    });

})();

/* ==========================================================
   5. FACILITY HERO CAROUSEL
========================================================== */

async function loadFacilityHeroCarousel(branch = "gresik") {

  const suffix =
    branch === "surabaya" ? "-surabaya" : "";

  const stage = document.getElementById(
    `facility-stage${suffix}`
  );

  const caption = document.getElementById(
    `facility-caption${suffix}`
  );

  const dotsWrap = document.getElementById(
    `facility-dots${suffix}`
  );

  const prevBtn = document.getElementById(
    `facility-prev${suffix}`
  );

  const nextBtn = document.getElementById(
    `facility-next${suffix}`
  );

  if (
    !stage ||
    !caption ||
    !dotsWrap ||
    !prevBtn ||
    !nextBtn
  ) {
    return;
  }


  clearInterval(stage._facilityTimer);

  stage.innerHTML =
    `<p class="facility-carousel__loading">Memuat foto ${branch}...</p>`;

  caption.innerHTML = "";

  dotsWrap.innerHTML = "";


  try {

    const response = await fetch(
      kammariApiUrl(`/api/facilities?branch=${encodeURIComponent(branch)}`),
      { cache: "no-store" }
    );

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();

    const semuaFoto = getKammariPhotoPool(
      data,
      branch
    );

   
    // Ambil semua foto yang memiliki URL valid.
    const fotoTersedia = semuaFoto.filter(item =>
      item.image &&
      resolveKammariFacilityImage(item.image)
    );

    let items;

    if (branch === "surabaya") {

      // Prioritaskan foto hasil upload Admin Surabaya.
      const fotoAdmin = fotoTersedia.filter(item =>
        String(item.image || "")
          .trim()
          .replace(/\\/g, "/")
          .replace(/^\/+/, "")
          .startsWith("uploads/facilities/")
      );

      // Foto lainnya menjadi pelengkap.
      const fotoBawaan = fotoTersedia.filter(item =>
        !String(item.image || "")
          .trim()
          .replace(/\\/g, "/")
          .replace(/^\/+/, "")
          .startsWith("uploads/facilities/")
      );

      items = [
        ...fotoAdmin,
        ...fotoBawaan
      ].slice(0, 4);

    } else {

      // Gresik tetap seperti sebelumnya.
      items = fotoTersedia.slice(0, 5);

    }

    if (!items.length) {

      stage.innerHTML =
        `<p class="facility-carousel__loading">Foto fasilitas belum tersedia.</p>`;

      return;
    }

    let current = 0;

    // Resolve image URL
    const getImageUrl = value => {
      return resolveKammariFacilityImage(value);
    };


    // Build carousel slides
    stage.innerHTML = items.map((item, index) => {

      const url = getImageUrl(item.image);

      return `
        <article
          class="facility-slide"
          data-index="${index}"
        >
          <img
            src="${url}"
            alt="${item.name || "Fasilitas Kammari"}"
            loading="${index === 0 ? "eager" : "lazy"}"
          >
        </article>
      `;

    }).join("");


    dotsWrap.innerHTML = "";


    const slides = [
      ...stage.querySelectorAll(".facility-slide")
    ];


    // Slide renderer
    function renderSlides() {

      slides.forEach((slide, index) => {

        slide.classList.remove(
          "is-active",
          "is-prev",
          "is-next",
          "is-hidden"
        );

        if (index === current) {

          slide.classList.add("is-active");

        } else if (
          index ===
          (current - 1 + slides.length) % slides.length
        ) {

          slide.classList.add("is-prev");

        } else if (
          index ===
          (current + 1) % slides.length
        ) {

          slide.classList.add("is-next");

        } else {

          slide.classList.add("is-hidden");

        }

      });


      // Navigation dots
      dotsWrap.innerHTML = "";

      const maxDots = 7;

      const start = Math.max(
        0,
        Math.min(
          current - Math.floor(maxDots / 2),
          Math.max(0, items.length - maxDots)
        )
      );

      const end = Math.min(
        items.length,
        start + maxDots
      );

      for (let i = start; i < end; i++) {

        const dot = document.createElement("button");

        dot.type = "button";

        dot.dataset.index = i;

        dot.className =
          i === current ? "is-active" : "";

        dot.setAttribute(
          "aria-label",
          `Foto ${i + 1}`
        );

        dot.setAttribute(
          "aria-current",
          String(i === current)
        );

        dotsWrap.appendChild(dot);

      }


      // Current caption
      const activeItem = items[current];

      const strong = document.createElement("strong");

      strong.textContent =
        activeItem.name || "Fasilitas Kammari";

      const description = document.createElement("span");

      description.textContent =
        activeItem.description || "";

      caption.replaceChildren(
        strong,
        description
      );

    }


    /* ------------------------------------------
       AUTOPLAY
    ------------------------------------------ */

    function stopAutoSlide() {

      clearInterval(stage._facilityTimer);

      stage._facilityTimer = null;
    }


    function startAutoSlide() {

      stopAutoSlide();

      if (slides.length < 2) return;

      if (
        window.matchMedia(
          "(prefers-reduced-motion: reduce)"
        ).matches
      ) {
        return;
      }

      stage._facilityTimer = setInterval(() => {

        if (document.hidden) return;

        current =
          (current + 1) % slides.length;

        renderSlides();

      }, 4500);

    }


    /* ------------------------------------------
       NAVIGATION
    ------------------------------------------ */

    prevBtn.onclick = () => {

      current =
        (current - 1 + slides.length) % slides.length;

      renderSlides();

      startAutoSlide();

    };


    nextBtn.onclick = () => {

      current =
        (current + 1) % slides.length;

      renderSlides();

      startAutoSlide();

    };


    // Click dots
    dotsWrap.onclick = event => {

      const dot = event.target.closest(
        "button[data-index]"
      );

      if (!dot || !dotsWrap.contains(dot)) {
        return;
      }

      current = Number(dot.dataset.index);

      renderSlides();

      startAutoSlide();

    };


    /* ------------------------------------------
       SWIPE / DRAG
    ------------------------------------------ */

    let startX = null;

    let startY = null;


    stage.ondragstart = event => {
      event.preventDefault();
    };


    stage.onpointerdown = event => {

      if (
        event.pointerType === "mouse" &&
        event.button !== 0
      ) {
        return;
      }

      startX = event.clientX;

      startY = event.clientY;

      if (stage.setPointerCapture) {

        stage.setPointerCapture(
          event.pointerId
        );

      }

    };


    stage.onpointerup = event => {

      if (startX === null) return;

      const deltaX =
        event.clientX - startX;

      const deltaY =
        event.clientY - startY;

      startX = null;

      startY = null;

      if (
        Math.abs(deltaX) < 45 ||
        Math.abs(deltaX) <= Math.abs(deltaY)
      ) {
        return;
      }

      if (deltaX < 0) {

        nextBtn.click();

      } else {

        prevBtn.click();

      }

    };


    stage.onpointercancel = () => {

      startX = null;

      startY = null;

    };


    // Image error handling
    slides.forEach(slide => {

      const img = slide.querySelector("img");

      img.addEventListener("error", () => {

        console.error(
          "Gagal memuat foto fasilitas:",
          img.src
        );

        slide.classList.add("image-error");

      }, { once: true });

    });


    // Start carousel
    renderSlides();

    startAutoSlide();


  } catch (error) {

    console.error(
      "Gagal memuat carousel fasilitas:",
      error
    );

    stage.innerHTML =
      `<p class="facility-carousel__loading">Gagal memuat foto.</p>`;

  }
}


/* ------------------------------------------
   INITIALIZE FACILITY CAROUSEL
------------------------------------------ */

if (document.body.dataset.page === "fasilitas") {

  loadFacilityHeroCarousel("gresik");

  loadFacilityHeroCarousel("surabaya");

}
/* ==========================================================
   6. EDITORIAL FACILITY GALLERY
========================================================== */

(() => {

  if (document.body.dataset.page !== "fasilitas") {
    return;
  }

  const galleries = document.querySelectorAll(
    "[data-kg-gallery]"
  );

  if (!galleries.length) return;


  // Resolve gallery image URL
  function getImageUrl(value) {

    return resolveKammariFacilityImage(value);

  }


  /* ------------------------------------------
     LIGHTBOX
  ------------------------------------------ */

  const dialog = document.createElement("dialog");

  dialog.className = "kg-lightbox";


  const closeButton = document.createElement("button");

  closeButton.type = "button";

  closeButton.className = "kg-lightbox__close";

  closeButton.setAttribute(
    "aria-label",
    "Tutup foto"
  );

  closeButton.textContent = "×";


  const dialogImage = document.createElement("img");

  const dialogCaption = document.createElement("p");


  dialog.append(
    closeButton,
    dialogImage,
    dialogCaption
  );

  document.body.appendChild(dialog);


  closeButton.addEventListener("click", () => {

    dialog.close();

  });


  dialog.addEventListener("click", event => {

    if (event.target === dialog) {

      dialog.close();

    }

  });


  function openPhoto(photo) {

    dialogImage.src = photo.url;

    dialogImage.alt = photo.title;

    dialogCaption.textContent = photo.title;

    dialog.showModal();

  }


  // Empty state
  function showMessage(container, message) {

    container.replaceChildren();

    const paragraph = document.createElement("p");

    paragraph.className = "kg-gallery__message";

    paragraph.textContent = message;

    container.appendChild(paragraph);

  }


  /* ------------------------------------------
     LOAD GALLERY
  ------------------------------------------ */

  async function loadGallery(container) {

    const branch = container.dataset.kgGallery;

    try {

      const response = await fetch(
        kammariApiUrl(`/api/facilities?branch=${encodeURIComponent(branch)}`),
        { cache: "no-store" }
      );

      if (!response.ok) {

        throw new Error(
          `HTTP ${response.status}`
        );

      }

      const result = await response.json();


      const semuaFoto = getKammariPhotoPool(
        result,
        branch
      );


      // Foto Admin Surabaya tidak selalu memiliki type "facility".
      // Ambil semua item yang memiliki URL gambar valid.
      const fotoSurabayaTersedia = semuaFoto.filter(item =>
        item.image && getImageUrl(item.image)
      );

      // Pertahankan distribusi galeri Gresik yang sudah ada.
      // Galeri Surabaya memakai foto fasilitas yang tersedia.
      const pilihan = branch === "surabaya"
        ? fotoSurabayaTersedia.slice(0, 4)
        : semuaFoto.slice(5, 9);
      const photos = pilihan
        .map(item => ({

          url: getImageUrl(item.image),

          title:
            item.title ||
            item.name ||
            `Suasana Kammari ${branch}`

        }))
        .filter(item => item.url);


      // Display gallery section
      const gallerySection = container.closest(
        ".kg-gallery"
      );

      if (gallerySection) {

        gallerySection.hidden = false;

      }


      if (!photos.length) {

        showMessage(
          container,
          "Foto Sudut-sudut Kammari Surabaya belum terbaca."
        );

        return;
      }


      container.replaceChildren();

      container.dataset.count = String(photos.length);


      // Render photo cards
      photos.forEach(photo => {

        const card = document.createElement("button");

        card.type = "button";

        card.className = "kg-gallery__card";

        card.setAttribute(
          "aria-label",
          `Lihat foto ${photo.title}`
        );


        const img = document.createElement("img");

        img.src = photo.url;

        img.alt = photo.title;

        img.loading = "lazy";


        const caption = document.createElement("span");

        caption.className = "kg-gallery__caption";

        caption.textContent = photo.title;


        card.append(img, caption);

        container.appendChild(card);


        // Open lightbox
        card.addEventListener("click", () => {

          openPhoto(photo);

        });


        // Remove broken image card
        img.addEventListener("error", () => {

          console.error(
            "Foto galeri tidak ditemukan:",
            img.src
          );

          card.remove();

          const remaining = container.querySelectorAll(
            ".kg-gallery__card"
          ).length;

          container.dataset.count =
            String(remaining);

          if (!remaining) {

            showMessage(
              container,
              "Foto tidak dapat ditampilkan. Periksa path gambar di database."
            );

          }

        }, { once: true });

      });


    } catch (error) {

      console.error(
        `Gagal memuat galeri ${branch}:`,
        error
      );

      showMessage(
        container,
        "Galeri belum dapat dimuat. Periksa koneksi database."
      );

    }

  }


  // Initialize galleries
  galleries.forEach(loadGallery);

})();


/* ==========================================================
   END OF FACILITY.JS
========================================================== */