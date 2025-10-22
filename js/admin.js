/**
 * admin.js — Gestion du dashboard admin
 */
(function () {
  const harvestsTable = document.querySelector('#harvests-table tbody');
  const paymentsTable = document.querySelector('#payments-table tbody');
  const userList = document.querySelector('#user-list');
  const menuBtn = document.getElementById('menu-btn');
  const sideMenu = document.getElementById('side-menu');
  const sections = document.querySelectorAll('.data-section');
  const navItems = document.querySelectorAll('.side-menu li');
  const toast = document.getElementById('toast');

  const showToast = (msg, t = 2000) => {
    toast.textContent = msg;
    toast.classList.remove('hidden');
    clearTimeout(window.__toastTimer);
    window.__toastTimer = setTimeout(() => toast.classList.add('hidden'), t);
  };

  // Mock data
  const harvests = [
    { id: 1, producer: "Amina N.", product: "Manioc", qty: 120, status: "En attente" },
    { id: 2, producer: "Jean K.", product: "Maïs", qty: 80, status: "En attente" },
    { id: 3, producer: "Fatou D.", product: "Haricot", qty: 60, status: "Validé" },
  ];

  const payments = [
    { date: "2025-10-10", producer: "Amina N.", amount: "45 CUSD", mode: "Mobile Money", status: "Terminé" },
    { date: "2025-10-12", producer: "Jean K.", amount: "60 CUSD", mode: "Celo USD", status: "Terminé" },
  ];

  const users = ["Amina N.", "Jean K.", "Fatou D.", "Moussa B."];

  // Render functions
  const renderHarvests = () => {
    harvestsTable.innerHTML = harvests.map((h) => `
      <tr data-id="${h.id}" class="${h.status === 'Validé' ? 'validated' : ''}">
        <td>${h.producer}</td>
        <td>${h.product}</td>
        <td>${h.qty}</td>
        <td class="status">${h.status}</td>
        <td>
          <button class="btn-validate" ${h.status === "Validé" ? "disabled" : ""}>Valider</button>
          <button class="btn-reject" ${h.status === "Validé" ? "disabled" : ""}>Rejeter</button>
        </td>
      </tr>
    `).join("");
  };

  const renderPayments = () => {
    paymentsTable.innerHTML = payments.map((p) => `
      <tr>
        <td>${p.date}</td>
        <td>${p.producer}</td>
        <td>${p.amount}</td>
        <td>${p.mode}</td>
        <td>${p.status}</td>
      </tr>
    `).join("");
  };

  const renderUsers = () => {
    userList.innerHTML = users.map(u => `<li><i class="fas fa-user"></i> ${u}</li>`).join('');
  };

  // Event Handlers
  document.body.addEventListener('click', (e) => {
    if (e.target.classList.contains('btn-validate')) {
      const row = e.target.closest('tr');
      row.classList.add('validated');
      row.querySelector('.status').textContent = "Validé";
      e.target.disabled = true;
      e.target.nextElementSibling.disabled = true;
      showToast("Récolte validée ✅");
    }
    if (e.target.classList.contains('btn-reject')) {
      const row = e.target.closest('tr');
      row.classList.add('rejected');
      row.querySelector('.status').textContent = "Rejeté";
      e.target.disabled = true;
      e.target.previousElementSibling.disabled = true;
      showToast("Récolte rejetée ❌");
    }
  });

  // Menu latéral
  menuBtn.addEventListener('click', () => {
    sideMenu.classList.toggle('hidden');
  });

  navItems.forEach(item => {
    item.addEventListener('click', () => {
      navItems.forEach(i => i.classList.remove('active'));
      item.classList.add('active');
      const section = item.getAttribute('data-section');
      sections.forEach(s => s.classList.toggle('hidden', s.id !== section));
      sideMenu.classList.add('hidden');
    });
  });

  // Init
  renderHarvests();
  renderPayments();
  renderUsers();
})();
