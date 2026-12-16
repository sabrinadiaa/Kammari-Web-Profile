/* menu-favorit.js — carousel piring berputar untuk beranda.
   Muat SETELAH home.js. Data dari GET /api/menu?branch=gresik (Spring Boot). */
(() => {
  const root = document.getElementById("menu-favorit");
  const wheel = document.getElementById("mf-wheel");
  if (!root || !wheel) return;

  const $ = id => document.getElementById(id);
  const art = $("mf-art"), item = $("mf-item"), status = $("mf-status");
  const prevBtn = $("mf-prev"), nextBtn = $("mf-next");
  const nameEl = $("mf-name"), priceEl = $("mf-price"), descEl = $("mf-desc"), countEl = $("mf-count");

  const BRANCH = "gresik";
  const WANT = 6;                    // jumlah menu yang ditampilkan
  const FAVORITES = [                // diutamakan, sesuai nama di database
    "Thai Basil Chicken",
    "Mee Nyedas Kami",
    "Kentang Goreng Masala",
    "Milo Malaysia Ashoy",
    "Teh Jasmine"
  ];

  const pad = n => String(n).padStart(2, "0");
  const rupiah = n => "Rp " + Number(n || 0).toLocaleString("id-ID");
  const initials = s => String(s || "K").trim().split(/\s+/).slice(0, 2).map(w => w[0]).join("").toUpperCase();

  function imageSrc(path) {
    if (!path) return "";
    try {
      const url = new URL(path, document.baseURI);
      return /^https?:$/.test(url.protocol) ? url.href : "";
    } catch { return ""; }
  }

  /* ---------- Data ---------- */
  // Coba satu origin dulu; kalau gagal (mis. halaman dibuka dari XAMPP), coba server Spring Boot di :8080
  const bases = [""];
  if (/^https?:$/.test(location.protocol) && location.port !== "8080") {
    bases.push(`${location.protocol}//${location.hostname}:8080`);
  }

  async function fetchItems() {
    let lastError;
    for (const base of bases) {
      try {
        const res = await fetch(`${base}/api/menu?branch=${BRANCH}`, { cache: "no-store" });
        if (!res.ok) throw new Error("HTTP " + res.status);
        const data = await res.json();
        if (!Array.isArray(data.items)) throw new Error("Format data tidak dikenal");
        return data.items;
      } catch (err) { lastError = err; }
    }
    throw lastError;
  }

  function pick(all) {
    const ok = all.filter(i => i && i.name && (i.is_available === undefined || Number(i.is_available) !== 0));
    const chosen = [], used = new Set();
    const add = i => {
      if (!i || chosen.length >= WANT) return;
      const id = String(i.id ?? i.name);
      if (used.has(id)) return;
      used.add(id);
      chosen.push(i);
    };
    FAVORITES.forEach(n => add(ok.find(i => String(i.name).trim().toLowerCase() === n.toLowerCase())));
    ok.filter(i => i.is_recommended && i.image).forEach(add);
    ok.filter(i => i.image).forEach(add);
    ok.forEach(add);
    return chosen;
  }

  /* ---------- Roda ---------- */
  let menus = [], slots = [], current = 0, rotate = 0, step = 60, swapTimer;

  function build() {
    const N = menus.length;
    // Piring diulang bila kurang dari 5 supaya roda tetap penuh dan tiga piring selalu terlihat
    const S = N >= 5 || N === 1 ? N : N * Math.ceil(6 / N);
    slots = Array.from({ length: S }, (_, j) => menus[j % N]);
    step = S > 1 ? 360 / S : 60;

    root.style.setProperty("--step", step + "deg");
    root.style.setProperty("--k", (1 / Math.sin(step * Math.PI / 180)).toFixed(4));

    wheel.replaceChildren(...slots.map((m, j) => {
      const slot = document.createElement("div");
      slot.className = "mf-slot";
      slot.style.setProperty("--i", j);

      const plate = document.createElement("div");
      plate.className = "mf-plate";
      plate.dataset.slot = j;

      const src = imageSrc(m.image);
      const fallback = () => { plate.classList.add("is-empty"); plate.textContent = initials(m.name); };
      if (src) {
        const img = new Image();
        img.alt = "";
        img.decoding = "async";
        img.onerror = () => { img.remove(); fallback(); };
        img.src = src;
        plate.append(img);
      } else {
        fallback();
      }
      slot.append(plate);
      return slot;
    }));

    const single = slots.length < 2;
    prevBtn.hidden = nextBtn.hidden = single;
    updateActiveSlot();
  }

  function updateActiveSlot() {
    wheel.querySelectorAll(".mf-slot").forEach((slot, j) => {
      slot.classList.toggle("is-active", j === current);
    });
  }

  function showText(i, instant) {
    const m = menus[i];
    const fill = () => {
      nameEl.textContent = m.name;
      priceEl.textContent = rupiah(m.price);
      descEl.textContent = m.description || "Pilihan rasa dari Kammari.";
      countEl.textContent = `${pad(i + 1)} / ${pad(menus.length)} — MOST LOVED`;
    };
    clearTimeout(swapTimer);
    if (instant) { fill(); return; }
    item.classList.add("is-swap");                 // teks lama memudar, lalu diganti
    swapTimer = setTimeout(() => { fill(); item.classList.remove("is-swap"); }, 260);
  }

  function move(delta) {
    const S = slots.length;
    if (S < 2 || !delta) return;
    current = ((current + delta) % S + S) % S;
    rotate += delta * step;                        // roda berputar searah jarum jam saat "berikutnya"
    wheel.style.setProperty("--rotate", rotate + "deg");
    updateActiveSlot();
    showText(current % menus.length);
  }

  function goToSlot(j) {
    const S = slots.length;
    let d = (j - current) % S;
    if (d > S / 2) d -= S;
    if (d < -S / 2) d += S;
    move(d);
  }

  prevBtn.addEventListener("click", () => move(-1));
  nextBtn.addEventListener("click", () => move(1));
  wheel.addEventListener("click", e => {
    const plate = e.target.closest(".mf-plate");
    if (plate) goToSlot(Number(plate.dataset.slot));
  });
  root.addEventListener("keydown", e => {
    if (e.key === "ArrowRight") { e.preventDefault(); move(1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); move(-1); }
  });

  // Geser jari / mouse ke kiri = berikutnya, ke kanan = sebelumnya
  let startX = null;
  art.addEventListener("pointerdown", e => { startX = e.clientX; });
  art.addEventListener("pointerup", e => {
    if (startX === null) return;
    const dx = e.clientX - startX;
    startX = null;
    if (Math.abs(dx) > 50) move(dx < 0 ? 1 : -1);
  });
  art.addEventListener("pointercancel", () => { startX = null; });

  /* ---------- Mulai ---------- */
  function setState(state, message) {
    root.dataset.state = state;
    if (message) status.textContent = message;
  }

  (async () => {
    try {
      menus = pick(await fetchItems());
      if (!menus.length) { setState("error", "Menu belum tersedia."); return; }
      build();
      showText(0, true);
      item.hidden = false;
      setState("ready");
    } catch (err) {
      console.error("Menu favorit:", err);
      setState("error", "Menu favorit belum bisa dimuat. Pastikan server API (port 8080) berjalan.");
    }
  })();
})();