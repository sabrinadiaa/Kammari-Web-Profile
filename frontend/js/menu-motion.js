(() => {
  if (document.body.dataset.page !== "menu") return;

  const header = document.getElementById("site-header");

  function syncBarHeight() {
    const height = header?.getBoundingClientRect().height || 0;
    const fallback = parseFloat(
      getComputedStyle(document.body).getPropertyValue("--nav-h")
    ) || 72;

    document.body.style.setProperty("--bar-h", `${(height || fallback) + 12}px`);
  }

  addEventListener("resize", syncBarHeight);
  addEventListener("load", syncBarHeight, { once: true });

  if ("ResizeObserver" in window && header) {
    new ResizeObserver(syncBarHeight).observe(header);
  }

  syncBarHeight();
})();