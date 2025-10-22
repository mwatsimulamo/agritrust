document.addEventListener("DOMContentLoaded", () => {

  const harvestsEl = document.getElementById("harvests");
  const noHarvestsEl = document.getElementById("noHarvests");
  const balanceEl = document.getElementById("balanceValue");
  const withdrawBtn = document.getElementById("withdrawBtn");
  const refreshBtn = document.getElementById("refreshBtn");
  const toastEl = document.getElementById("toast");

  let harvestsCache = [];

  // --- UTIL ---
  function showToast(msg, dur=2000) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    setTimeout(() => toastEl.classList.remove("show"), dur);
  }

  function formatCELO(amount) {
    return amount + " CELO";
  }

  // --- LOAD HARVESTS ---
  function loadHarvests() {
    harvestsEl.innerHTML = "";
    harvestsCache = JSON.parse(localStorage.getItem("harvest_records") || "[]");

    if (!harvestsCache.length) {
      noHarvestsEl.style.display = "block";
      balanceEl.textContent = formatCELO(0);
      return;
    }
    noHarvestsEl.style.display = "none";

    let totalBalance = 0;
    harvestsCache.forEach(h => {
      totalBalance += h.price * h.qty;

      const card = document.createElement("div");
      card.className = "harvest-card";
      card.innerHTML = `
        <img src="${h.photo || 'https://via.placeholder.com/86x64'}">
        <div class="harvest-meta">
          <strong>${h.product}</strong><br>
          <span class="small">Quantité: ${h.qty} | Prix: ${h.price} CELO</span>
        </div>
        <div class="harvest-actions">
          <button data-id="${h.txHash}" class="btn-ghost btn-remove">Supprimer</button>
        </div>
      `;

      card.querySelector(".btn-remove").addEventListener("click", () => removeHarvest(h.txHash));
      harvestsEl.appendChild(card);
    });

    balanceEl.textContent = formatCELO(totalBalance);
  }

  // --- REMOVE HARVEST ---
  function removeHarvest(id) {
    if (!confirm("Supprimer cette récolte ?")) return;
    harvestsCache = harvestsCache.filter(h => h.txHash !== id);
    localStorage.setItem("harvest_records", JSON.stringify(harvestsCache));
    showToast("Récolte supprimée");
    loadHarvests();
  }

  // --- WITHDRAW ---
  withdrawBtn.addEventListener("click", () => {
    if (!harvestsCache.length) return showToast("Rien à retirer");
    harvestsCache = []; // reset solde
    localStorage.setItem("harvest_records", JSON.stringify([]));
    showToast("Solde retiré !");
    loadHarvests();
  });

  // --- REFRESH ---
  refreshBtn.addEventListener("click", loadHarvests);

  // --- INIT LOCAL STORAGE TEST DATA ---
  if (!localStorage.getItem("harvest_records")) {
    localStorage.setItem("harvest_records", JSON.stringify([
      { txHash: "1", product: "Tomate", qty: 10, price: 5, photo: "" },
      { txHash: "2", product: "Maïs", qty: 20, price: 3, photo: "" }
    ]));
  }

  // --- START ---
  loadHarvests();
});
