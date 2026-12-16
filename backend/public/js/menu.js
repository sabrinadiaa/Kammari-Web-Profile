
(() => {
  if (document.body.dataset.page !== "menu") return;

  const MENU_API = "/api/menu";
  const BACKEND_ORIGIN = new URL(MENU_API, window.location.origin).origin;

  const GROUP_OF = {
    "main-course": "makanan",
    "snack": "makanan",
    "ekstra": "makanan",
    "makanan-penutup": "makanan",
    "combo-makassar": "makanan",
    "combo-penak": "makanan",
    "signature": "minuman",
    "tea-based": "minuman",
    "coffee-based": "minuman",
    "milk-based": "minuman",
    "menu-seasonal": "minuman"
  };

  const ORDER = Object.keys(GROUP_OF);
  const rank = s => {
    const i = ORDER.indexOf(s);
    return i < 0 ? 99 : i;
  };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));

  const rupiah = n =>
    "Rp " + Number(n || 0).toLocaleString("id-ID");

  /* ---------- PERBAIKAN URL GAMBAR ---------- */

  function imageUrl(value) {
    const raw = String(value || "").trim().replace(/\\/g, "/");

    if (!raw) return "";

    // Mendukung URL gambar eksternal jika memang tersimpan di database.
    if (/^https?:\/\//i.test(raw)) {
      try {
        const url = new URL(raw);
        return ["http:", "https:"].includes(url.protocol)
          ? url.href
          : "";
      } catch {
        return "";
      }
    }

    let path = raw.replace(/^(\.\/)+/, "");

    // Tolak path traversal.
    if (path.split("/").includes("..")) return "";

    // FOTO HASIL UPLOAD ADMIN
    // Contoh: /uploads/menu/uuid.jpg
    if (/^\/?uploads\/menu\//i.test(path)) {
      return new URL(
        "/" + path.replace(/^\/+/, ""),
        BACKEND_ORIGIN
      ).href;
    }

    // Mendukung aset lama website pengunjung.
    path = path
      .replace(/^\/?FRONT-END\//i, "")
      .replace(/^\/+/, "");

    if (path.startsWith("assets/")) {
      try {
        return new URL(path, document.baseURI).href;
      } catch {
        return "";
      }
    }

    return "";
  }

  const imgTag = it => it.image
    ? `<img
        src="${esc(it.image)}"
        alt="${esc(it.name)}"
        loading="lazy"
        decoding="async"
        onerror="this.remove()"
      >`
    : "";

  let activeCat = {};
  let branch = null;
  let reqId = 0;
  let items = [];
  let query = "";

  /* ---------- DATA MENU ---------- */

  async function fetchBranch(b) {
    const res = await fetch(
      `${MENU_API}?branch=${encodeURIComponent(b)}`,
      { cache: "no-store" }
    );

    if (!res.ok) {
      throw new Error("HTTP " + res.status);
    }

    const data = await res.json();

    return (Array.isArray(data.items) ? data.items : []).map(i => {
      const categorySlug = i.category_slug || "";

      return {
        id: Number(i.id),
        cat: categorySlug,
        catName: i.category_name || "Kategori",
        groupType: String(
          i.category_group ??
          i.group_type ??
          i.groupType ??
          GROUP_OF[categorySlug] ??
          "makanan"
        ).toLowerCase(),

        name: i.name || "",
        slug: i.slug || "",
        desc: i.description || "",
        price: Number(i.price || 0),

        // Mendukung beberapa nama field gambar dari API.
        image: imageUrl(
          i.image ??
          i.image_url ??
          i.imageUrl ??
          i.photo_url
        ),

        available: i.is_available === undefined
          ? true
          : Number(i.is_available) !== 0,

        varies: false
      };
    });
  }

  function groupOf(item) {
    return item.groupType === "minuman"
      ? "minuman"
      : "makanan";
  }

  /* ---------- LOAD MENU ---------- */

  async function loadMenu() {
    const id = ++reqId;
    const status = $("#menu-status");

    if (status) {
      status.hidden = true;
      status.textContent = "Memuat menu...";
    }

    try {
      const names = ["gresik", "surabaya"];

      const results = await Promise.allSettled(
        names.map(fetchBranch)
      );

      const data = {};

      names.forEach((name, index) => {
        if (results[index].status === "fulfilled") {
          data[name] = results[index].value;
        }
      });

      const lists = (branch ? [branch] : names)
        .map(name => data[name])
        .filter(Boolean);

      if (!lists.length) {
        throw new Error("Semua cabang gagal dimuat");
      }

      if (id !== reqId) return;

      // Cadangan foto dan deskripsi dari cabang lain.
      const spare = new Map();

      Object.values(data).flat().forEach(item => {
        const key = item.cat + "|" +
          (item.slug || item.name.toLowerCase());

        const existing = spare.get(key) || {};

        existing.desc = existing.desc || item.desc;
        existing.image = existing.image || item.image;

        spare.set(key, existing);
      });

      const map = new Map();

      lists.flat().forEach(item => {
        const key = item.cat + "|" +
          (item.slug || item.name.toLowerCase());

        const existing = map.get(key);

        if (!existing) {
          map.set(key, { ...item });
          return;
        }

        if (item.price !== existing.price) {
          existing.varies = true;
          existing.price = Math.min(
            existing.price,
            item.price
          );
        }

        if (!existing.image && item.image) {
          existing.image = item.image;
        }
      });

      map.forEach((item, key) => {
        const backup = spare.get(key);

        if (backup) {
          item.desc = item.desc || backup.desc;
          item.image = item.image || backup.image;
        }
      });

      items = [...map.values()].sort(
        (a, b) => rank(a.cat) - rank(b.cat)
      );

    } catch (err) {
      if (id !== reqId) return;

      console.error("Gagal memuat menu:", err);

      items = [];

      if (status) {
        status.hidden = false;
        status.textContent =
          "Gagal memuat menu. Periksa API dan database.";
      }
    }

    if (id === reqId) renderLists();
  }

  /* ---------- PENCARIAN ---------- */

  const matches = item => {
    const q = query.trim().toLowerCase();

    return !q || (
      item.name + " " +
      item.desc + " " +
      item.catName
    ).toLowerCase().includes(q);
  };

  /* ---------- TAMPILAN MENU ---------- */

  function rowHTML(item) {
    return `
      <li class="mrow${item.available ? "" : " is-soldout"}">
        <button
          type="button"
          class="mrow__btn"
          data-id="${item.id}"
        >
          <span class="mrow__pic">
            ${imgTag(item)}
          </span>

          <h4>
            ${esc(item.name)}
            ${item.available
              ? ""
              : ' <span class="dish__tag">Habis</span>'}
          </h4>

          <span class="mrow__price">
            ${item.varies ? "Mulai " : ""}
            ${rupiah(item.price)}
          </span>

          <p class="mrow__desc">
            ${esc(item.desc)}
          </p>
        </button>
      </li>
    `;
  }

  function renderLists() {
    const searching = query.trim() !== "";

    ["makanan", "minuman"].forEach(key => {
      const list = items.filter(
        item => groupOf(item) === key && matches(item)
      );

      const byCat = new Map();

      list.forEach(item => {
        if (!byCat.has(item.cat)) {
          byCat.set(item.cat, {
            name: item.catName,
            rows: []
          });
        }

        byCat.get(item.cat).rows.push(item);
      });

      const cats = [...byCat];

      if (!byCat.has(activeCat[key])) {
        activeCat[key] = cats[0]?.[0];
      }

      const current = activeCat[key];

      const visible = searching
        ? cats
        : cats.filter(([slug]) => slug === current);

      const shown = visible.reduce(
        (total, [, category]) =>
          total + category.rows.length,
        0
      );

      const box = $(`#menu-${key} .mlist`);

      if (box) {
        box.innerHTML = visible.length
          ? visible.map(([slug, category]) => `
              <div class="mcat" id="cat-${esc(slug)}">
                <h3>${esc(category.name)}</h3>
                <ul class="mcat__items">
                  ${category.rows.map(rowHTML).join("")}
                </ul>
              </div>
            `).join("")
          : `
              <p class="mlist__empty">
                ${searching
                  ? "Menu yang dicari tidak ditemukan."
                  : "Belum ada menu."}
              </p>
            `;
      }

      const count = $(`#menu-${key} [data-count]`);

      if (count) {
        count.textContent =
          `${key === "makanan" ? "Makanan" : "Minuman"} · ${shown} menu`;
      }

      const nav = $(`#menu-cats-${key}`);

      if (nav) {
        nav.hidden = searching || cats.length < 2;

        nav.innerHTML = cats.map(([slug, category]) => `
          <button
            type="button"
            class="mchip"
            data-group="${key}"
            data-cat="${esc(slug)}"
            aria-current="${slug === current}"
          >
            ${esc(category.name)}
          </button>
        `).join("");
      }
    });
  }

  /* ---------- NAVIGASI KATEGORI ---------- */

  document.addEventListener("click", e => {
    const chip = e.target.closest(".mchip[data-cat]");

    if (!chip) return;

    const { group, cat } = chip.dataset;

    activeCat[group] = cat;

    renderLists();

    const active = $(
      `.mchip[data-group="${group}"][aria-current="true"]`
    );

    active?.focus({ preventScroll: true });

    active?.scrollIntoView({
      inline: "center",
      block: "nearest"
    });
  });

  /* ---------- DETAIL MENU ---------- */

  const dialog = document.createElement("dialog");

  dialog.className = "kg-lightbox";

  dialog.innerHTML = `
    <button
      type="button"
      class="kg-lightbox__close"
      aria-label="Tutup"
    >×</button>

    <img alt="" hidden>

    <h3></h3>
    <p></p>

    <span class="dish__price"></span>
  `;

  document.body.appendChild(dialog);

  dialog.addEventListener("click", e => {
    if (
      e.target === dialog ||
      e.target.closest(".kg-lightbox__close")
    ) {
      dialog.close();
    }
  });

  document.addEventListener("click", e => {
    const btn = e.target.closest(".mrow__btn");

    const item = btn && items.find(
      i => i.id === Number(btn.dataset.id)
    );

    if (!item) return;

    const img = $("img", dialog);

    img.hidden = !item.image;

    if (item.image) {
      img.src = item.image;
      img.alt = item.name;
    } else {
      img.removeAttribute("src");
    }

    $("h3", dialog).textContent = item.name;
    $("p", dialog).textContent = item.desc;

    $(".dish__price", dialog).textContent =
      (item.varies ? "Mulai " : "") +
      rupiah(item.price) +
      (item.available ? "" : " · Habis");

    dialog.showModal();
  });

  /* ---------- CABANG ---------- */

  function setBranch(b) {
    branch = b;

    $$("[data-branch]").forEach(btn => {
      btn.setAttribute(
        "aria-pressed",
        String(btn.dataset.branch === b)
      );
    });

    query = "";

    const search = $("#menu-search");

    if (search) search.value = "";

    loadMenu();
  }

  document.addEventListener("click", e => {
    const btn = e.target.closest(
      ".menu-hero [data-branch]"
    );

    if (!btn) return;

    const b = btn.dataset.branch;

    setBranch(b === branch ? null : b);

    $("#menu-makanan")?.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  });

  /* ---------- INPUT PENCARIAN ---------- */

  let st;

  $("#menu-search")?.addEventListener("input", e => {
    clearTimeout(st);

    st = setTimeout(() => {
      query = e.target.value;
      renderLists();
    }, 150);
  });

  /* ---------- MULAI ---------- */

  setBranch("gresik");

})();
