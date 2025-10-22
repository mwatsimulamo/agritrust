/**
 * balance.js — synchronisation on-chain + local
 * - Récupère les récoltes locales (localStorage)
 * - Tente de récupérer et fusionner les récoltes on-chain (getAllHarvestIds / getHarvest)
 * - Affiche solde, historique, graphiques et badges
 * - Fonctionne en mode local si aucun provider Web3 détecté
 */

document.addEventListener("DOMContentLoaded", async () => {
  // -------------------------
  // CONFIG / SELECTEURS DOM
  // -------------------------
  const toastEl = document.getElementById("toast");
  const myShareEl = document.getElementById("my-share");
  const coopTotalEl = document.getElementById("coop-total");
  const txList = document.getElementById("tx-list");
  const badgesContainer = document.getElementById("badges-container");
  const pointsTotal = document.getElementById("points-total");
  const chartCanvas = document.getElementById("balance-chart");

  function showToast(msg, duration = 2200) {
    if (!toastEl) {
      console.log("TOAST:", msg);
      return;
    }
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    clearTimeout(window.__balance_toast);
    window.__balance_toast = setTimeout(() => toastEl.classList.add("hidden"), duration);
  }

  // -------------------------
  // UTIL : récupération localStorage
  // -------------------------
  function getLocalHarvests() {
    try {
      return JSON.parse(localStorage.getItem("harvest_records") || "[]");
    } catch (e) {
      return [];
    }
  }
  function setLocalHarvests(arr) { localStorage.setItem("harvest_records", JSON.stringify(arr)); }

  // -------------------------
  // BLOCKCHAIN HELPERS
  // -------------------------
  // On supporte deux modes :
  // - Si window.Blockchain existe (notre blockchain.js central), on l'utilise.
  // - Sinon, on tente d'initialiser un web3 local (si provider présent).
  let blockchain = window.Blockchain || null;
  let web3 = null;
  let contract = null;
  let userAddr = null;

  // ABI minimal nécessaire pour lire harvests (doit correspondre à ton contrat)
  const CONTRACT_ADDRESS = "0xC7dA4Bc648842602c48275EE8beC3B1e556F05aE";
  const CONTRACT_ABI_MIN = [
    { "inputs": [], "name": "getAllHarvestIds", "outputs":[{"internalType":"uint256[]","name":"","type":"uint256[]"}],"stateMutability":"view","type":"function" },
    { "inputs":[{"internalType":"uint256","name":"_id","type":"uint256"}],"name":"getHarvest","outputs":[{"components":[{"internalType":"uint256","name":"id","type":"uint256"},{"internalType":"address","name":"producer","type":"address"},{"internalType":"string","name":"productName","type":"string"},{"internalType":"uint256","name":"quantity","type":"uint256"},{"internalType":"uint256","name":"price","type":"uint256"},{"internalType":"string","name":"cid","type":"string"},{"internalType":"uint256","name":"timestamp","type":"uint256"},{"internalType":"bool","name":"active","type":"bool"}],"internalType":"struct AgriTrustCore.Harvest","name":"","type":"tuple"}],"stateMutability":"view","type":"function" }
  ];

  async function ensureBlockchainInitialized() {
    // si on a déjà l'objet central, l'utiliser
    try {
      if (blockchain && blockchain.contract) {
        contract = blockchain.contract;
        userAddr = blockchain.getUserAddress ? blockchain.getUserAddress() : null;
        return true;
      }
    } catch (e) { /* ignore */ }

    // sinon, tenter d'initialiser localement si provider dispo
    if (typeof window.ethereum !== "undefined") {
      try {
        web3 = new Web3(window.ethereum);
        // demander comptes si possible (mais ne forçons pas)
        try { const accts = await window.ethereum.request({ method: "eth_requestAccounts" }); userAddr = accts[0]; } catch(e){ /* user may refuse */ }
        contract = new web3.eth.Contract(CONTRACT_ABI_MIN, CONTRACT_ADDRESS);
        return true;
      } catch (err) {
        console.warn("Impossible d'initialiser web3 local:", err);
        return false;
      }
    }

    // aucun provider disponible
    return false;
  }

  // -------------------------
  // Lire récoltes ON-CHAIN (limitées)
  // -------------------------
  // On limite la quantité lue pour ne pas surcharger (ex: 500 max)
  async function fetchHarvestsOnChain({ limit = 500 } = {}) {
    const ok = await ensureBlockchainInitialized();
    if (!ok || !contract) {
      showToast("Aucun provider blockchain — affichage local uniquement", 2000);
      return [];
    }

    try {
      // getAllHarvestIds retourne un tableau d'ids
      const ids = await contract.methods.getAllHarvestIds().call();
      if (!Array.isArray(ids) || ids.length === 0) return [];

      // prendre les derniers `limit`
      const sliceIds = ids.slice(-limit);

      // récupérer chaque harvest (par lot pour réduire le temps)
      const results = [];
      // lecture série (on pourrait paralléliser, mais certains providers limitent)
      for (const id of sliceIds) {
        try {
          const h = await contract.methods.getHarvest(id).call();
          // structure : { id, producer, productName, quantity, price, cid, timestamp, active }
          // Normaliser pour usage local
          results.push({
            id: Number(h.id),
            producer: (h.producer || "").toLowerCase(),
            product: h.productName || h.product || "",
            qty: Number(h.quantity || 0),
            priceWei: h.price || "0",
            cid: h.cid || "",
            timestamp: Number(h.timestamp) || Date.now(),
            active: h.active === true || h.active === "true"
          });
        } catch (e) {
          console.warn("Erreur getHarvest", id, e);
        }
      }
      return results;
    } catch (err) {
      console.error("Erreur fetchHarvestsOnChain:", err);
      return [];
    }
  }

  // -------------------------
  // Fusion ON-CHAIN + LOCAL
  // -------------------------
  function mergeHarvests(local, onChain, wallet) {
    // local: [{ product, qty, unit, txHash?, timestamp, userWallet }]
    // onChain: [{ id, producer, product, qty, timestamp, cid }]
    // Retourne tableau unifié : onChain items (pour ce wallet) + locaux non trouvés onChain
    const normalizedLocal = (local || []).map(l => ({
      _source: "local",
      product: l.product,
      qty: Number(l.qty || 0),
      unit: l.unit || "kg",
      txHash: l.txHash || l.txId || null,
      timestamp: l.timestamp || Date.now(),
      userWallet: (l.userWallet || l.wallet || "").toLowerCase()
    }));

    const normalizedOnChain = (onChain || []).map(h => ({
      _source: "chain",
      product: h.product,
      qty: Number(h.qty || 0),
      unit: "kg",
      txHash: `HARVEST#${h.id}`,
      timestamp: h.timestamp || Date.now(),
      userWallet: (h.producer || "").toLowerCase()
    }));

    // garder seulement les onChain qui appartiennent à l'utilisateur (si wallet connu)
    let filteredOnChain = normalizedOnChain;
    if (wallet) filteredOnChain = normalizedOnChain.filter(c => c.userWallet === wallet.toLowerCase());

    // garder tous les locaux qui ne sont pas déjà représentés onChain (dédup via txHash ou timestamp proche)
    const seenKeys = new Set(filteredOnChain.map(i => `${i.product}|${i.qty}|${i.timestamp}`));
    const remainingLocal = normalizedLocal.filter(l => {
      const key = `${l.product}|${l.qty}|${l.timestamp}`;
      return !seenKeys.has(key);
    });

    // ordre : chain first (desc by timestamp), then local
    const combined = filteredOnChain.concat(remainingLocal).sort((a,b)=> b.timestamp - a.timestamp);
    return combined;
  }

  // -------------------------
  // AFFICHAGE / CHARTS / BADGES
  // -------------------------
  function renderHarvests(harvests) {
    // harvests: unified array
    // TOTAL
    const totalQty = harvests.reduce((s,h) => s + Number(h.qty || 0), 0);
    const myShare = Math.round(totalQty * 100); // 100 CFA/kg (fake)
    const coopTotal = Math.round(myShare * 4.2);

    if (myShareEl) myShareEl.textContent = myShare.toLocaleString("fr-FR") + " CFA";
    if (coopTotalEl) coopTotalEl.textContent = coopTotal.toLocaleString("fr-FR") + " CFA";

    // chart
    if (!chartCanvas) {
      console.warn("Canvas absent: 'balance-chart'");
    } else {
      if (typeof Chart === "undefined") {
        console.warn("Chart.js non disponible.");
      } else {
        // préparer données
        const last = harvests.slice(0, 10).reverse(); // les 10 plus récents (asc)
        const labels = last.map(h => new Date(h.timestamp).toLocaleDateString("fr-FR", { month:"short", day:"numeric" }));
        const values = last.map(h => h.qty);
        // effacer ancien chart si besoin
        if (chartCanvas._chartInstance) {
          chartCanvas._chartInstance.destroy();
        }
        const ch = new Chart(chartCanvas, {
          type: "line",
          data: {
            labels,
            datasets: [{
              label: "Quantités récoltées (kg)",
              data: values,
              fill: true,
              borderColor: '#4CAF50',
              backgroundColor: 'rgba(76,175,80,0.15)',
              tension: 0.4,
              pointRadius: 4
            }]
          },
          options: {
            plugins: { legend: { display: false } },
            scales: { x: { grid: { display: false } }, y: { grid: { color: 'rgba(0,0,0,0.05)' } } }
          }
        });
        chartCanvas._chartInstance = ch;
      }
    }

    // historique HTML
    if (!txList) return;
    if (!harvests || harvests.length === 0) {
      txList.innerHTML = '<p class="empty">Aucune récolte trouvée</p>';
    } else {
      txList.innerHTML = harvests.map(h => {
        const date = new Date(h.timestamp).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
        return `
          <div class="tx-item">
            <div class="tx-icon"><i class="fas fa-leaf"></i></div>
            <div class="tx-body">
              <div class="tx-title">${escapeHtml(h.product)} — ${h.qty} ${h.unit || 'kg'}</div>
              <div class="tx-date">${date} ${h._source === 'chain' ? '<span class="onchain-badge">on-chain</span>' : '<span class="local-badge">local</span>'}</div>
            </div>
            <div class="tx-amount">+${Math.round(h.qty*100).toLocaleString('fr-FR')} CFA</div>
          </div>
        `;
      }).join("");
    }

    // badges
    renderBadges(totalQty);
  }

  function renderBadges(totalQty) {
    const badges = [];
    if (totalQty >= 10) badges.push("🌿 Débutant Vert");
    if (totalQty >= 50) badges.push("🌾 Cultivateur Confirmé");
    if (totalQty >= 200) badges.push("🏅 Expert de la Terre");
    if (totalQty >= 1000) badges.push("👑 Légende Agricole");

    if (pointsTotal) pointsTotal.textContent = (totalQty*10).toString();
    if (!badgesContainer) return;
    if (badges.length === 0) {
      badgesContainer.innerHTML = '<p class="empty">Aucun badge obtenu</p>';
    } else {
      badgesContainer.innerHTML = badges.map(b => `<div class="badge-item"><i class="fas fa-award"></i><span>${b}</span></div>`).join("");
    }
  }

  // safe escape util
  function escapeHtml(s) {
    if (!s) return "";
    return s.replace(/[&<>"'`]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;',"`":'&#96;'})[c]);
  }

  // -------------------------
  // SYNC : récupérer on-chain et fusionner
  // -------------------------
  async function syncAndRender({ forceOnChain = false } = {}) {
    const local = getLocalHarvests();
    // user wallet
    const user = JSON.parse(localStorage.getItem("agritrust_member") || "{}");
    const wallet = user && user.wallet ? user.wallet.toLowerCase() : null;

    let onChain = [];
    // tenter fetch on-chain si provider dispo
    const bcOk = await ensureBlockchainInitialized();
    if (bcOk && (forceOnChain || typeof window.ethereum !== "undefined")) {
      try {
        showToast("🔎 Lecture des récoltes sur la blockchain...", 1200);
        onChain = await fetchHarvestsOnChain({ limit: 300 });
      } catch (err) {
        console.warn("Lecture onchain erreur:", err);
      }
    } else {
      if (forceOnChain) showToast("Aucun provider disponible pour lecture on-chain", 2000);
    }

    // fusionner
    const merged = mergeHarvests(local, onChain, wallet);
    renderHarvests(merged);
  }

  // -------------------------
  // SYNC DES RÉCOLTES LOCALES VERS LA CHAÎNE (optionnel)
  // - essaie d'envoyer les items locaux non on-chain (basé sur l'absence de txHash)
  // - IMPORTANT: cette fonction suppose l'existence d'une méthode publishHarvest ou similaire dans le contrat.
  // -------------------------
  async function syncLocalToChain() {
    // récupérer items locaux qui semblent non-synchronisés (pas de txHash commençant par 'HARVEST#' ou '0x')
    const local = getLocalHarvests();
    const pending = local.filter(l => !l.txHash || (!String(l.txHash).startsWith("0x") && !String(l.txHash).startsWith("HARVEST#")));

    if (pending.length === 0) {
      showToast("✅ Aucune récolte locale à synchroniser", 1400);
      return;
    }

    const bcOk = await ensureBlockchainInitialized();
    if (!bcOk || !contract) {
      showToast("Impossible de synchroniser — provider indisponible", 2000);
      return;
    }

    // account
    if (!userAddr) {
      // tenter récupérer via blockchain wrapper
      if (blockchain && blockchain.getUserAddress) userAddr = blockchain.getUserAddress();
      if (!userAddr) {
        try { const accts = await window.ethereum.request({ method: "eth_requestAccounts" }); userAddr = accts[0]; } catch(e){ /* */ }
      }
    }
    if (!userAddr) {
      showToast("Connectez votre wallet pour synchroniser.", 2200);
      return;
    }

    showToast(`🔁 Synchronisation ${pending.length} récolte(s) sur la blockchain...`, 2500);
    for (const rec of pending) {
      try {
        // ATTENTION : adapter si ton contrat expose publishHarvest(product, qty, price, cid)
        // Ici on tente publishHarvest(product, qty, price, cid) si disponible
        if (contract.methods.publishHarvest) {
          // price : si tu n'as pas de price, envoie 0
          const price = rec.priceWei || "0";
          // cid : on peut stocker photo base64 sur IPFS et récupérer CID — ici on passe cid vide si pas de flux IPFS
          const cid = rec.cid || "";
          // send from userAddr
          await contract.methods.publishHarvest(rec.product, Math.floor(rec.qty), price, cid)
            .send({ from: userAddr });
          // marquer comme synchronisé localement (ajouter txHash stub)
          rec.txHash = `SYNCHRO-${Date.now()}`;
          // sauvegarder
          const all = getLocalHarvests();
          // trouver et mettre à jour l'élément (matching timestamp)
          const idx = all.findIndex(a => (a.timestamp === rec.timestamp && a.product === rec.product && a.qty === rec.qty));
          if (idx >= 0) { all[idx] = rec; setLocalHarvests(all); }
          showToast(`✅ Synchronisé: ${rec.product}`, 1200);
        } else {
          console.warn("publishHarvest non trouvé dans ABI du contrat. Adapter la méthode.");
          showToast("publishHarvest introuvable dans le contrat", 2000);
          break;
        }
      } catch (err) {
        console.warn("Erreur synchronisation item:", err);
      }
    }

    // rafraîchir l'affichage
    await syncAndRender({ forceOnChain: true });
  }

  // -------------------------
  // INITIAL : affichage local + tentative on-chain
  // -------------------------
  const userObj = JSON.parse(localStorage.getItem("agritrust_member") || "{}");
  if (!userObj || !userObj.wallet) {
    showToast("⚠️ Connectez-vous d'abord (login)", 2000);
    setTimeout(()=> window.location.href = "login.html", 1400);
    return;
  }

  // initial render
  await syncAndRender({ forceOnChain: true });

  // Expose quelques actions globales utiles (boutons de la page peuvent appeler)
  window.Balance = {
    syncAndRender,
    syncLocalToChain,
    fetchHarvestsOnChain
  };

  // Indicateurs online/offline
  if (!navigator.onLine) showToast("📴 Mode hors-ligne — affichage local", 2000);
  window.addEventListener("online", async () => {
    showToast("🌐 Connexion rétablie — synchronisation...", 1200);
    // tenter d'envoyer locaux non synchronisés
    await syncLocalToChain();
  });

});
