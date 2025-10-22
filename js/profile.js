// ===============================
// profile.js — Lecture et affichage profil
// ===============================

document.addEventListener('DOMContentLoaded', async () => {

  // === Références DOM ===
  const memberName = document.getElementById('member-name');
  const memberId = document.getElementById('member-id');
  const userInfoContainer = document.getElementById('user-info');
  const logoutBtn = document.getElementById('logout-btn');
  const profilePhoto = document.querySelector('.profile-photo');

  // === Toast déconnexion ===
  const toast = document.getElementById('toast');
  function showToast(msg, duration = 2000) {
    toast.textContent = msg;
    toast.classList.remove('hidden');
    setTimeout(() => toast.classList.add('hidden'), duration);
  }

  // === Vérifie session locale ===
  let user = JSON.parse(localStorage.getItem('agritrust_member') || 'null');
  if (!user || !user.wallet) {
    alert("🔒 Aucun utilisateur connecté, redirection vers login…");
    window.location.href = "index.html";
    return;
  }

  // === Affiche infos de base ===
  memberName.textContent = user.name || "Nom inconnu";
  memberId.textContent = `ID : ${user.id || "-"}`;

  if (user.photo) {
    profilePhoto.innerHTML = `<img src="${user.photo}" class="profile-img" alt="Photo de profil">`;
  }

  // === Récupération infos blockchain si possible ===
  try {
    await Blockchain.initBlockchain();
    const walletAddr = await Blockchain.getCurrentAccount();

    if (walletAddr.toLowerCase() !== user.wallet.toLowerCase()) {
      alert("⚠️ Wallet connecté différent, veuillez reconnecter !");
      localStorage.removeItem('agritrust_member');
      window.location.href = "index.html";
      return;
    }

    const isReg = await Blockchain.isUserRegistered(walletAddr);
    if (isReg) {
      const blockchainData = await Blockchain.getUser(walletAddr);
      // blockchainData = [name, location, timestamp]
      const name = blockchainData[0] || user.name;
      const location = blockchainData[1] || user.location;
      const joinedAt = blockchainData[2] ? new Date(blockchainData[2] * 1000).toLocaleDateString() : "-";

      // Affichage infos détaillées
      userInfoContainer.innerHTML = `
        <p><strong>Wallet :</strong> ${walletAddr}</p>
        <p><strong>Nom :</strong> ${name}</p>
        <p><strong>Localisation :</strong> ${location}</p>
        <p><strong>Date inscription :</strong> ${joinedAt}</p>
      `;
    } else {
      userInfoContainer.innerHTML = `<p>💡 Wallet non enregistré sur la blockchain.</p>`;
    }

  } catch (err) {
    console.error("Erreur récupération blockchain :", err);
    userInfoContainer.innerHTML = `<p>❌ Impossible de récupérer les informations blockchain.</p>`;
  }

  // === Déconnexion ===
  logoutBtn.addEventListener('click', () => {
    localStorage.removeItem('agritrust_member');
    showToast("✅ Déconnexion réussie !");
    setTimeout(() => window.location.href = "index.html", 1000);
  });
});
