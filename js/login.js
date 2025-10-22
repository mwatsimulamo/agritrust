// ===============================
// login.js — version corrigée + robuste
// ===============================

document.addEventListener('DOMContentLoaded', () => {

  // === Références DOM ===
  const form = document.getElementById('login-form');
  const connectBtn = document.getElementById('connect-wallet');
  const walletField = document.getElementById('wallet');
  const networkSelect = document.getElementById('network');
  const mobileInput = document.getElementById('mobile-number');
  const networkHint = document.getElementById('network-hint');
  const photoInput = document.getElementById('photo');
  const photoPreview = document.getElementById('photo-preview');

  // === Garde anti multi-redirection ===
  function safeRedirect(url, delay = 80) {
    if (sessionStorage.getItem('redirecting') === '1') return;
    sessionStorage.setItem('redirecting', '1');
    setTimeout(() => (window.location.href = url), delay);
  }

  // === Vérifie si déjà connecté ===
  const existing = JSON.parse(localStorage.getItem('agritrust_member') || 'null');
  if (existing && existing.wallet) {
    console.log(" Session détectée :", existing.wallet);
    safeRedirect("dashboard.html");
    return;
  }

  // === Réseaux et préfixes mobiles ===
  const NETWORK_RULES = {
    "Airtel": ["99", "97", "98"],
    "Orange": ["84", "85", "89"],
    "M-Pesa": ["82", "83", "81"],
    "Africell": ["90"]
  };

  // === Validation numéro en direct ===
  mobileInput.addEventListener('input', () => {
    const net = networkSelect.value;
    const num = mobileInput.value.trim();
    if (!num) return;

    const prefixes = NETWORK_RULES[net];
    if (!prefixes) return;

    const prefix = num.substring(0, 2);
    if (!prefixes.includes(prefix)) {
      mobileInput.classList.add('input-error');
      networkHint.textContent = `⚠️ Ce numéro ne correspond pas à ${net}.`;
    } else {
      mobileInput.classList.remove('input-error');
      networkHint.textContent = '';
    }
  });

  // === Aperçu photo ===
  photoInput.addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      photoPreview.innerHTML = `<img src="${ev.target.result}" class="preview-img" alt="Photo">`;
    };
    reader.readAsDataURL(file);
  });

  // === Connexion wallet ===
  connectBtn.addEventListener('click', async () => {
    try {
      connectBtn.disabled = true;
      connectBtn.textContent = "Connexion...";

      await Blockchain.initBlockchain();
      const addr = await Blockchain.getCurrentAccount(); //  assure récupération wallet
      if (!addr) throw new Error("Wallet non détecté.");

      walletField.value = addr;
      walletField.classList.add('connected');
      connectBtn.textContent = "Connecté ";

      const isReg = await Blockchain.isUserRegistered(addr).catch(err => {
        console.error("Erreur isUserRegistered :", err);
        return false;
      });

      console.log("Utilisateur enregistré :", isReg);

      if (isReg) {
        // Récupérer infos blockchain
        let userInfo = await Blockchain.getUser(addr).catch(err => {
          console.error("Erreur getUser :", err);
          return ["Nom inconnu", "Localisation inconnue"];
        });

        const user = {
          id: Date.now().toString(),
          wallet: addr,
          name: userInfo[0] || "Nom inconnu",
          location: userInfo[1] || "Localisation inconnue"
        };

        localStorage.setItem('agritrust_member', JSON.stringify(user));
        alert(" Wallet enregistré sur la blockchain !");
        safeRedirect("dashboard.html");
      } else {
        connectBtn.disabled = false;
        console.log(" Nouveau wallet — remplir le profil.");
      }

    } catch (err) {
      console.error("❌ Erreur wallet :", err);
      alert("Erreur connexion wallet. Vérifie ton réseau Celo ou MetaMask.");
      connectBtn.disabled = false;
      connectBtn.textContent = "Connecter le wallet";
    }
  });

  // === Envoi du formulaire ===
  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const name = document.getElementById('fullname').value.trim();
    const gender = document.getElementById('gender').value.trim();
    const location = document.getElementById('location').value.trim();
    const network = networkSelect.value;
    const mobile = mobileInput.value.trim();
    const photoFile = photoInput.files[0];

    if (!name || !location) {
      alert(" Remplis tous les champs requis !");
      return;
    }

    const wallet = await Blockchain.getCurrentAccount();
    if (!wallet) {
      alert("Connecte d'abord ton wallet !");
      return;
    }

    try {
      // Enregistrer sur blockchain
      await Blockchain.registerUser(name, location);

      // Convertir la photo si présente
      let photoBase64 = null;
      if (photoFile) {
        photoBase64 = await new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onload = ev => resolve(ev.target.result);
          r.onerror = err => reject(err);
          r.readAsDataURL(photoFile);
        });
      }

      // Sauvegarde locale
      const user = {
        id: Date.now().toString(),
        name,
        gender,
        location,
        network,
        mobile,
        wallet,
        photo: photoBase64
      };
      localStorage.setItem('agritrust_member', JSON.stringify(user));
showCustomAlert("Profil enregistré avec succès !", () => {
  safeRedirect("dashboard.html");
});

function showCustomAlert(message, callback) {
  // Créer le conteneur
  const alertBox = document.createElement("div");
  alertBox.className = "custom-alert-box";

  // Créer le message
  const msg = document.createElement("p");
  msg.textContent = message;
  alertBox.appendChild(msg);

  // Créer le bouton
  const btn = document.createElement("button");
  btn.textContent = "OK";
  btn.onclick = () => {
    document.body.removeChild(alertBox);
    if (callback) callback();
  };
  alertBox.appendChild(btn);

  // Ajouter à la page
  document.body.appendChild(alertBox);
}

    } catch (err) {
      console.error("Erreur enregistrement blockchain :", err);
      alert(" Échec de l'inscription sur la blockchain.");
      connectBtn.disabled = false;
      connectBtn.textContent = "Connecter le wallet";
    }
  });

  // === Gestion cache SW assouplie ===
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      const u = JSON.parse(localStorage.getItem('agritrust_member') || 'null');
      if (!u || !u.wallet) {
        console.log(" Reload car pas d'utilisateur local");
        window.location.reload();
      }
    }
  });
});
