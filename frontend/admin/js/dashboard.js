document.addEventListener("DOMContentLoaded", async () => {
  const status = document.getElementById("dashboardStatus");

  // Statistik yang memang ditampilkan pada dashboard
  const statisticIds = [
    "totalMenu",
    "totalCategories",
    "totalFacilities"
  ];

  const formatNumber = (value) => {
    const number = Number(value);

    return Number.isFinite(number)
      ? number.toLocaleString("id-ID")
      : "0";
  };

  function setStatus(message, type = "success") {
    if (!status) return;

    status.textContent = message;
    status.dataset.state = type;
  }

  function showError(message) {
    console.error("Dashboard Admin:", message);
    setStatus(message, "error");
  }

  async function loadDashboard() {
    setStatus("Memuat data dashboard...", "loading");

    try {
      const response = await fetch(
        "/api/admin/dashboard/summary",
        {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
          headers: {
            "Accept": "application/json"
          }
        }
      );

      if (response.status === 401 || response.status === 403) {
        window.location.replace("/admin/login.html");
        return;
      }

      if (!response.ok) {
        throw new Error(
          `Gagal mengambil data (HTTP ${response.status}).`
        );
      }

      const data = await response.json();

      statisticIds.forEach((id) => {
        const element = document.getElementById(id);

        if (element) {
          element.textContent = formatNumber(data[id]);
        }
      });

      setStatus("Data dashboard berhasil diperbarui.");

    } catch (error) {
      showError(
        error.message || "Data dashboard belum dapat dimuat."
      );
    }
  }

  loadDashboard();
});
