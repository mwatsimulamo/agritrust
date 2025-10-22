document.addEventListener("DOMContentLoaded", () => {
  const paymentMode = document.getElementById("paymentMode");
  const mobileSection = document.getElementById("mobileSection");
  const celoSection = document.getElementById("celoSection");
  const form = document.getElementById("paymentForm");
  const toast = document.getElementById("toast");
  const loader = document.getElementById("loader");

  function showToast(msg, type = "info", duration = 3000) {
    toast.textContent = msg;
    toast.className = `toast show ${type}`;
    setTimeout(() => (toast.className = "toast"), duration);
  }

  function showLoader(show = true) {
    loader.classList.toggle("hidden", !show);
  }

  paymentMode.addEventListener("change", () => {
    if (paymentMode.value === "mobile") {
      mobileSection.classList.remove("hidden");
      celoSection.classList.add("hidden");
    } else if (paymentMode.value === "celo") {
      celoSection.classList.remove("hidden");
      mobileSection.classList.add("hidden");
    } else {
      mobileSection.classList.add("hidden");
      celoSection.classList.add("hidden");
    }
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const mode = paymentMode.value;

    if (mode === "mobile") {
      const operator = document.getElementById("operator").value;
      const phone = document.getElementById("phone").value.trim();

      if (!operator || phone.length !== 10 || !/^0\d{9}$/.test(phone)) {
        showToast("📱 Numéro ou opérateur invalide", "error");
        return;
      }

      showLoader(true);
      setTimeout(() => {
        showLoader(false);
        showToast(`✅ Paiement Mobile via ${operator} accepté`, "success");
        setTimeout(() => (window.location.href = "balance.html"), 1500);
      }, 2000);
    }

    if (mode === "celo") {
      const address = document.getElementById("celoAddress").value.trim();

      if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
        showToast("❌ Adresse Celo invalide", "error");
        return;
      }

      showLoader(true);
      setTimeout(() => {
        showLoader(false);
        showToast("🪙 Paiement Celo USD confirmé", "success");
        setTimeout(() => (window.location.href = "balance.html"), 1500);
      }, 2000);
    }
  });
});
