document.addEventListener("DOMContentLoaded", () => {
  // ==========================
  // CONFIGURATION BLOCKCHAIN
  // ==========================
  const CONTRACT_ADDRESS = "0xC7dA4Bc648842602c48275EE8beC3B1e556F05aE";
  const ABI = [
    {
      "inputs": [
        { "internalType": "string", "name": "_product", "type": "string" },
        { "internalType": "uint256", "name": "_quantity", "type": "uint256" },
        { "internalType": "string", "name": "_unit", "type": "string" },
        { "internalType": "string", "name": "_photoHash", "type": "string" }
      ],
      "name": "recordHarvest",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    }
  ];

  let web3, contract, userAddress;

  async function initBlockchain() {
    if (typeof window.ethereum === "undefined") {
      showToast(" Veuillez installer MetaMask ou Valora compatible Celo.", "error");
      return;
    }

    web3 = new Web3(window.ethereum);
    await window.ethereum.request({ method: "eth_requestAccounts" });
    const accounts = await web3.eth.getAccounts();
    userAddress = accounts[0];
    contract = new web3.eth.Contract(ABI, CONTRACT_ADDRESS);
  }

  // ==========================
  // ÉLÉMENTS DOM
  // ==========================
  const productSelect = document.getElementById("product-select");
  const productOtherGroup = document.getElementById("product-other-group");
  const productOtherInput = document.getElementById("product-other");
  const qtyInput = document.getElementById("quantity");
  const unitSelect = document.getElementById("unit-select");
  const unitOtherGroup = document.getElementById("unit-other-group");
  const unitOtherInput = document.getElementById("unit-other");
  const priceInput = document.getElementById("price-input"); // <-- ajouté
  const photoInput = document.getElementById("photo-input");
  const photoPreview = document.getElementById("photo-preview");
  const photoBox = document.getElementById("photo-box");
  const retakeBtn = document.getElementById("retake-btn");
  const pinInput = document.getElementById("pin");
  const confirmBtn = document.getElementById("confirm-btn");
  const modal = document.getElementById("modal");
  const modalOk = document.getElementById("modal-ok");
  const txIdEl = document.getElementById("tx-id");

  // ==========================
  // TOAST UTILITAIRE
  // ==========================
  function showToast(msg, type = "info", duration = 3000) {
    let toast = document.getElementById("toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "toast";
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.className = `toast show ${type}`;
    setTimeout(() => (toast.className = "toast"), duration);
  }

  // ==========================
  // PHOTO HANDLING
  // ==========================
  let currentPhotoData = null;

  photoInput.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      currentPhotoData = ev.target.result;
      photoPreview.innerHTML = `<img src="${currentPhotoData}" class="preview-img">`;
      photoPreview.classList.remove("hidden");
      photoBox.classList.add("hidden");
      retakeBtn.classList.remove("hidden");
      checkForm(); // Met à jour le bouton confirmer
    };
    reader.readAsDataURL(file);
  });

  retakeBtn.addEventListener("click", () => {
    photoInput.value = "";
    currentPhotoData = null;
    photoPreview.innerHTML = "";
    photoPreview.classList.add("hidden");
    photoBox.classList.remove("hidden");
    retakeBtn.classList.add("hidden");
    checkForm();
  });

  // ==========================
  // HACHAGE PIN
  // ==========================
  async function hashPin(pin) {
    const enc = new TextEncoder();
    const data = enc.encode(pin);
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  // ==========================
  // ACTIVATION DU BOUTON CONFIRM
  // ==========================
  function checkForm() {
    const product = productSelect.value === "other" ? productOtherInput.value.trim() : productSelect.value;
    const qty = parseFloat(qtyInput.value);
    const unit = unitSelect.value === "other" ? unitOtherInput.value.trim() : unitSelect.value;
    const price = parseFloat(priceInput.value);
    const pin = pinInput.value.trim();

    const ready = product && qty && unit && pin && currentPhotoData && !isNaN(price) && price > 0;
    confirmBtn.disabled = !ready;
  }

  [productSelect, productOtherInput, qtyInput, unitSelect, unitOtherInput, priceInput, pinInput]
    .forEach(el => el.addEventListener("input", checkForm));

  // ==========================
  // ENREGISTREMENT RÉCOLTE
  // ==========================
  async function registerHarvest() {
    const product = productSelect.value === "other" ? productOtherInput.value.trim() : productSelect.value;
    const qty = parseFloat(qtyInput.value);
    const unit = unitSelect.value === "other" ? unitOtherInput.value.trim() : unitSelect.value;
    const price = parseFloat(priceInput.value);
    const pin = pinInput.value.trim();

    if (!product || !qty || !unit || !pin || !currentPhotoData || isNaN(price) || price <= 0) {
      showToast(" Veuillez remplir tous les champs correctement", "warning");
      return;
    }

    const user = JSON.parse(localStorage.getItem("agritrust_member") || "{}");
    if (!user.wallet) {
      showToast(" Vous devez d'abord vous connecter.", "error");
      window.location.href = "index.html";
      return;
    }

    const pinHash = await hashPin(pin);

    const harvestData = {
      product,
      qty,
      unit,
      price,       // <-- ajouté
      photo: currentPhotoData,
      pinHash,
      userWallet: user.wallet,
      timestamp: Date.now(),
    };

    if (!navigator.onLine) {
      saveHarvestOffline(harvestData);
      showToast(" Hors ligne — récolte sauvegardée localement", "warning");
      return;
    }

    try {
      await initBlockchain();
      showToast("⛓️ Enregistrement sur la blockchain...", "info");

      const tx = await contract.methods
        .recordHarvest(product, qty, unit, pinHash)
        .send({ from: userAddress });

      showToast(" Récolte enregistrée avec succès", "success");
      txIdEl.textContent = tx.transactionHash;
      openModal();
      saveHarvestLocal(harvestData, tx.transactionHash);
    } catch (err) {
      console.error("Erreur blockchain:", err);
      showToast(" Échec d’enregistrement blockchain", "error");
    }
  }

  // ==========================
  // SAUVEGARDE LOCALE
  // ==========================
  function saveHarvestLocal(data, txHash) {
    const all = JSON.parse(localStorage.getItem("harvest_records") || "[]");
    all.push({ ...data, txHash });
    localStorage.setItem("harvest_records", JSON.stringify(all));
  }

  function saveHarvestOffline(data) {
    const offline = JSON.parse(localStorage.getItem("harvest_offline") || "[]");
    offline.push(data);
    localStorage.setItem("harvest_offline", JSON.stringify(offline));
  }

  // ==========================
  // SYNCHRO AUTOMATIQUE
  // ==========================
  window.addEventListener("online", async () => {
    const offline = JSON.parse(localStorage.getItem("harvest_offline") || "[]");
    if (!offline.length) return;

    showToast(" Synchronisation des récoltes...", "info");
    await initBlockchain();

    for (const rec of offline) {
      try {
        const tx = await contract.methods
          .recordHarvest(rec.product, rec.qty, rec.unit, rec.pinHash)
          .send({ from: userAddress });

        saveHarvestLocal(rec, tx.transactionHash);
        showToast(" Récolte synchronisée", "success");
      } catch (err) {
        console.warn("Erreur sync:", err);
      }
    }
    localStorage.removeItem("harvest_offline");
  });

  // ==========================
  // GESTION MODAL
  // ==========================
  function openModal() {
    modal.classList.remove("hidden");
    setTimeout(() => modal.classList.add("open"), 20);
  }
  function closeModal() {
    modal.classList.remove("open");
    setTimeout(() => modal.classList.add("hidden"), 300);
  }
  modalOk.addEventListener("click", closeModal);

  // ==========================
  // BOUTON CONFIRM
  // ==========================
  confirmBtn.addEventListener("click", registerHarvest);
});
