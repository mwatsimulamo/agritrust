document.addEventListener("DOMContentLoaded", () => {
    const harvestsEl = document.getElementById("harvests");
    const noHarvestsEl = document.getElementById("noHarvests");
    const balanceEl = document.getElementById("balanceValue");
    const withdrawBtn = document.getElementById("withdrawBtn");
    const refreshBtn = document.getElementById("refreshBtn");
    const toastEl = document.getElementById("toast");

    let harvestsCache = [];
    let web3;
    let contract;
    let userAddress;

    // ABI et adresse du contrat (à ajuster selon votre contrat)
    const contractABI = {
    "inputs": [
        {
            "internalType": "address",
            "name": "_user",
            "type": "address"
        }
    ],
    "name": "getTransactionsByUser",
    "outputs": [
        {
            "internalType": "bytes32",
            "name": "txHash",
            "type": "bytes32"
        },
        {
            "internalType": "address",
            "name": "buyer",
            "type": "address"
        },
        {
            "internalType": "address",
            "name": "seller",
            "type": "address"
        },
        {
            "internalType": "string",
            "name": "product",
            "type": "string"
        },
        {
            "internalType": "uint256",
            "name": "qty",
            "type": "uint256"
        },
        {
            "internalType": "uint256",
            "name": "amount",
            "type": "uint256"
        },
        {
            "internalType": "uint256",
            "name": "date",
            "type": "uint256"
        },
        {
            "internalType": "string",
            "name": "status",
            "type": "string"
        }
    ],
    "stateMutability": "view",
    "type": "function"
}



const contractAddress = "0xC7dA4Bc648842602c48275EE8beC3B1e556F05aE"; // Remplacez par l'adresse réelle de votre contrat


    // --- UTIL ---
    function showToast(msg, dur = 2000) {
        toastEl.textContent = msg;
        toastEl.classList.add("show");
        setTimeout(() => toastEl.classList.remove("show"), dur);
    }

    function formatCELO(amount) {
        return amount + " CELO";
    }

    // --- CONNEXION AVEC LA BLOCKCHAIN ---
    async function initBlockchain() {
        if (typeof window.ethereum !== 'undefined') {
            const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
            userAddress = accounts[0];
            web3 = new Web3(window.ethereum);
            contract = new web3.eth.Contract(contractABI, contractAddress);
            console.log("Connected address: ", userAddress); // Afficher l'adresse de l'utilisateur
            return true;
        }
        showToast("❌ Aucun portefeuille connecté", 3000);
        return false;
    }

    // --- CHARGER LES RÉCOLTES (local + blockchain) ---
    async function loadHarvests() {
        harvestsEl.innerHTML = "";
        harvestsCache = JSON.parse(localStorage.getItem("harvest_records") || "[]");

        if (!harvestsCache.length) {
            noHarvestsEl.style.display = "block";
            balanceEl.textContent = formatCELO(0);
        } else {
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

        // Charger les récoltes on-chain (historique)
        await loadHarvestsFromChain();
    }

    async function loadHarvestsFromChain() {
        if (!await initBlockchain()) return [];

        try {
            const transactions = await contract.methods.getTransactionsByUser(userAddress).call();
            console.log("Transactions récupérées:", transactions);

            // Met à jour harvestsCache avec les transactions récupérées de la blockchain
            const onChainHarvests = transactions.map(tx => ({
                txHash: tx.txHash,
                product: tx.product,
                qty: tx.qty,
                price: web3.utils.fromWei(tx.amount.toString(), 'ether'),  // Convertir le montant en CELO
                photo: "",  // Ajouter une photo si disponible
            }));

            onChainHarvests.forEach(h => {
                // Afficher chaque récolte on-chain dans l'interface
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
        } catch (err) {
            console.error("Erreur récupération des récoltes on-chain:", err);
            showToast("❌ Impossible de récupérer les récoltes on-chain", "error");
        }
    }

    // --- RETRAIT ---
    withdrawBtn.addEventListener("click", async () => {
        if (!await initBlockchain()) return;

        try {
            // Récupérer le solde de l'utilisateur via la méthode getUserBalance du contrat
            const balance = await contract.methods.getUserBalance(userAddress).call();
            const amountInCELO = web3.utils.fromWei(balance.toString(), 'ether');  // Convertir en CELO

            console.log("Current balance:", amountInCELO);
            if (parseFloat(amountInCELO) <= 0) {
                showToast("❌ Aucun solde à retirer");
                return;
            }

            // Effectuer le retrait
            await contract.methods.withdraw().send({ from: userAddress });

            showToast("💸 Retrait effectué avec succès !");
            loadHarvests();  // Recharger les récoltes après retrait
        } catch (err) {
            console.error("Erreur retrait:", err);
            showToast("❌ Erreur lors du retrait", "error");
        }
    });

    // --- REMOVE HARVEST ---
    function removeHarvest(id) {
        if (!confirm("Supprimer cette récolte ?")) return;
        harvestsCache = harvestsCache.filter(h => h.txHash !== id);
        localStorage.setItem("harvest_records", JSON.stringify(harvestsCache));
        showToast("Récolte supprimée");
        loadHarvests();
    }

    // --- INIT LOCAL STORAGE TEST DATA ---
    if (!localStorage.getItem("harvest_records")) {
        localStorage.setItem("harvest_records", JSON.stringify([
            { txHash: "1", product: "Tomate", qty: 10, price: 5, photo: "" },
            { txHash: "2", product: "Maïs", qty: 20, price: 3, photo: "" }
        ]));
    }

    // --- REFRESH ---
    refreshBtn.addEventListener("click", loadHarvests);

    // --- START ---
    loadHarvests();
});
