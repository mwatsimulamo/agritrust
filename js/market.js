document.addEventListener("DOMContentLoaded", () => {
  const productList = document.getElementById("productList");
  const toast = document.getElementById("toast");
  const searchInput = document.getElementById("searchInput");
  const prevBtn = document.getElementById("prevPage");
  const nextBtn = document.getElementById("nextPage");
  const currentPageEl = document.getElementById("currentPage");

  const orderModal = document.getElementById("orderModal");
  const orderForm = document.getElementById("orderForm");
  const selectedProductInput = document.getElementById("selectedProduct");
  const orderQtyInput = document.getElementById("orderQty");
  const closeModalBtn = document.getElementById("closeModal");
  const orderPayment = document.getElementById("orderPayment");

  let productsCache = [];
  let filteredCache = [];
  const pageSize = 6;
  let currentPage = 1;

  let web3, userAddress;

  function showToast(msg, type = "info", dur = 3000) {
    if (!toast) return console.log(msg);
    toast.textContent = msg;
    toast.className = `toast show ${type}`;
    setTimeout(() => (toast.className = "toast hidden"), dur);
  }

  async function initBlockchain() {
    if (typeof window.ethereum === "undefined") {
      showToast(" Veuillez installer MetaMask ou Valora compatible Celo.", "error");
      return false;
    }
    web3 = new Web3(window.ethereum);
    await window.ethereum.request({ method: "eth_requestAccounts" });
    const accounts = await web3.eth.getAccounts();
    userAddress = accounts[0];
    return true;
  }

  function loadProducts() {
    const localProducts = JSON.parse(localStorage.getItem("harvest_records") || "[]")
      .filter(h => h.qty > 0)
      .map(h => ({
        id: h.txHash || h.timestamp,
        productName: h.product,
        cid: h.photo,
        quantity: h.qty,
        price: h.price || 0,
        producer: h.userWallet
      }));

    productsCache = localProducts;
    filteredCache = [...productsCache];
    currentPage = 1;
    renderProducts();
  }

  function renderProducts() {
    productList.innerHTML = "";
    if (!filteredCache.length) {
      productList.innerHTML = "<p>Aucun produit disponible.</p>";
      currentPageEl.textContent = "Page 0";
      return;
    }

    const totalPages = Math.ceil(filteredCache.length / pageSize);
    currentPage = Math.min(Math.max(currentPage, 1), totalPages);
    currentPageEl.textContent = `Page ${currentPage} / ${totalPages}`;

    const start = (currentPage - 1) * pageSize;
    const end = start + pageSize;
    const pageItems = filteredCache.slice(start, end);

    pageItems.forEach(p => {
      const card = document.createElement("div");
      card.className = "product-card";
      card.innerHTML = `
        <img src="${p.cid || 'https://via.placeholder.com/120'}" alt="${p.productName}" class="product-img">
        <div class="product-info">
          <h3>${p.productName}</h3>
          <p>Prix: ${p.price} | Quantité: ${p.quantity}kg</p>
          <p>Producteur: ${p.producer.slice(0, 10)}...</p>
        </div>
      `;
      card.addEventListener("click", () => openOrderModal(p));
      productList.appendChild(card);
    });
  }

  function openOrderModal(product) {
    selectedProductInput.value = product.id;
    orderQtyInput.value = 1;
    orderPayment.value = "";
    orderModal.classList.remove("hidden");
    setTimeout(() => orderModal.classList.add("open"), 20);
  }

  function closeOrderModal() {
    orderModal.classList.remove("open");
    setTimeout(() => orderModal.classList.add("hidden"), 300);
  }

  closeModalBtn.addEventListener("click", closeOrderModal);

  prevBtn.addEventListener("click", () => {
    if (currentPage > 1) {
      currentPage--;
      renderProducts();
    }
  });

  nextBtn.addEventListener("click", () => {
    const totalPages = Math.ceil(filteredCache.length / pageSize);
    if (currentPage < totalPages) {
      currentPage++;
      renderProducts();
    }
  });

  searchInput.addEventListener("input", () => {
    const term = searchInput.value.toLowerCase();
    filteredCache = productsCache.filter(p => p.productName.toLowerCase().includes(term));
    currentPage = 1;
    renderProducts();
  });

  // =======================
  // HANDLE ORDER & PAYMENT
  // =======================
  async function handleOrder() {
    const qty = parseFloat(orderQtyInput.value);
    const productId = selectedProductInput.value;
    const product = productsCache.find(p => p.id === productId);

    if (!product || qty <= 0) {
      showToast("⚠️ Quantité ou produit invalide", "warning");
      return;
    }

    if (!orderPayment.value) {
      showToast("⚠️ Sélectionnez un mode de paiement", "warning");
      return;
    }

    if (orderPayment.value === "celo") {
      const price = parseFloat(product.price);
      if (isNaN(price) || price <= 0) {
        showToast("⚠️ Le produit n’a pas de prix défini", "warning");
        return;
      }

      if (!(await initBlockchain())) return;

      try {
        const totalAmount = price * qty;
        const valueWei = web3.utils.toWei(totalAmount.toString(), "ether");

        const tx = await web3.eth.sendTransaction({
          from: userAddress,
          to: product.producer,
          value: valueWei,
        });

        showToast(`✅ Transaction CELO réussie (Tx: ${tx.transactionHash})`, "success");

        product.quantity -= qty;
        if (product.quantity < 0) product.quantity = 0;
        renderProducts();
        closeOrderModal();
      } catch (err) {
        console.error(err);
        showToast("❌ Transaction CELO échouée", "error");
      }
    } else {
      showToast("💸 Paiement Mobile Money simulé avec succès", "success");
      product.quantity -= qty;
      if (product.quantity < 0) product.quantity = 0;
      renderProducts();
      closeOrderModal();
    }
  }

  orderForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    await handleOrder();
  });

  window.addEventListener("storage", e => {
    if (e.key === "harvest_records") loadProducts();
  });

  loadProducts();
});
