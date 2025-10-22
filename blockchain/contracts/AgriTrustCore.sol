// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

/// @title AgriTrustCore (amélioré)
/// @notice Gestion d'utilisateurs, publication de récoltes, enregistrement & paiements (pull payments) pour Celo Alfajores
contract AgriTrustCore {
    // --- STRUCTURES ---
    struct User {
        string name;
        string location;
        uint256 joinedAt;
        bool registered;
    }

    struct Harvest {
        uint256 id;
        address producer;
        string productName;
        uint256 quantity;
        uint256 price; // price en wei (ou unité CELO minimale)
        string cid;
        uint256 timestamp;
        bool active;
    }

    struct Transaction {
        bytes32 txHash;
        address buyer;
        address seller;
        string product;
        uint256 qty;
        uint256 amount;
        uint256 date;
        string status;
    }

    // --- STOCKAGE ---
    mapping(address => User) public users;
    address[] public userList;

    mapping(uint256 => Harvest) public harvests;
    uint256 public harvestCount;
    uint256[] public harvestIds; // pour itérer les récoltes disponibles

    mapping(address => Transaction[]) public userTransactions;

    // Soldes internes (pull payments)
    mapping(address => uint256) public balances;

    // Propriétaire (admin)
    address public owner;

    // Simple guard contre la réentrance
    uint256 private _status;
    uint256 private constant _NOT_ENTERED = 1;
    uint256 private constant _ENTERED = 2;

    // --- ÉVÉNEMENTS ---
    event UserRegistered(address indexed user, string name, string location, uint256 timestamp);
    event HarvestPublished(uint256 harvestId, address indexed producer, string name, uint256 qty, uint256 price);
    event HarvestUpdated(uint256 harvestId, address indexed producer);
    event HarvestRemoved(uint256 harvestId, address indexed producer);
    event TransactionRecorded(bytes32 txHash, address indexed buyer, address indexed seller, string product, uint256 qty, uint256 amount, string status);
    event PaymentReceived(bytes32 txHash, address indexed buyer, address indexed seller, uint256 amount);
    event Withdrawn(address indexed who, uint256 amount);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    // --- MODIFIERS ---
    modifier onlyOwner() {
        require(msg.sender == owner, "Only owner");
        _;
    }

    modifier onlyRegistered() {
        require(users[msg.sender].registered, "Register first");
        _;
    }

    modifier nonReentrant() {
        require(_status != _ENTERED, "Reentrant call");
        _status = _ENTERED;
        _;
        _status = _NOT_ENTERED;
    }

    constructor() {
        owner = msg.sender;
        _status = _NOT_ENTERED;
    }

    // --- ADMIN ---
    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "Zero address");
        emit OwnershipTransferred(owner, newOwner);
        owner = newOwner;
    }

    // --- UTILISATEUR ---
    function registerUser(string memory _name, string memory _location) external {
        require(!users[msg.sender].registered, "User already registered");
        users[msg.sender] = User(_name, _location, block.timestamp, true);
        userList.push(msg.sender);
        emit UserRegistered(msg.sender, _name, _location, block.timestamp);
    }

    function updateUser(string memory _name, string memory _location) external onlyRegistered {
        users[msg.sender].name = _name;
        users[msg.sender].location = _location;
        // (on peut émettre un event si besoin)
    }

    function isUserRegistered(address _addr) external view returns (bool) {
        return users[_addr].registered;
    }

    function getUser(address _addr) external view returns (string memory, string memory, uint256) {
        User memory u = users[_addr];
        return (u.name, u.location, u.joinedAt);
    }

    // --- RÉCOLTE PUBLIÉE ---
    function publishHarvest(string memory _product, uint256 _qty, uint256 _price, string memory _cid) external onlyRegistered {
        require(_qty > 0, "Qty > 0");
        require(_price > 0, "Price > 0");

        harvestCount++;
        harvests[harvestCount] = Harvest(harvestCount, msg.sender, _product, _qty, _price, _cid, block.timestamp, true);
        harvestIds.push(harvestCount);

        emit HarvestPublished(harvestCount, msg.sender, _product, _qty, _price);
    }

    function updateHarvest(uint256 _id, uint256 _qty, uint256 _price, string memory _cid) external {
        Harvest storage h = harvests[_id];
        require(h.producer != address(0), "Not exist");
        require(h.producer == msg.sender || msg.sender == owner, "Not allowed");
        require(h.active, "Not active");
        require(_qty > 0, "Qty > 0");
        require(_price > 0, "Price > 0");

        h.quantity = _qty;
        h.price = _price;
        h.cid = _cid;
        emit HarvestUpdated(_id, h.producer);
    }

    function removeHarvest(uint256 _id) external {
        Harvest storage h = harvests[_id];
        require(h.producer != address(0), "Not exist");
        require(h.producer == msg.sender || msg.sender == owner, "Not allowed");
        h.active = false;
        emit HarvestRemoved(_id, h.producer);
    }

    function getHarvest(uint256 _id) external view returns (Harvest memory) {
        return harvests[_id];
    }

    function getAllHarvestIds() external view returns (uint256[] memory) {
        return harvestIds;
    }

    // --- ACHAT / VENTE (PAYABLE) ---
    /// @notice Acheter une récolte : envoie les fonds (msg.value) qui seront crédités au vendeur (pull)
    /// @param _harvestId id de la récolte
    /// @param _qty quantité achetée (<= available)
    function buyHarvest(uint256 _harvestId, uint256 _qty) external payable onlyRegistered {
        require(_qty > 0, "qty>0");
        Harvest storage h = harvests[_harvestId];
        require(h.producer != address(0) && h.active, "Invalid harvest");
        require(h.quantity >= _qty, "Not enough qty");
        require(msg.sender != h.producer, "Cannot buy your own harvest");

        uint256 totalPrice = h.price * _qty;
        require(msg.value == totalPrice, "Incorrect payment");

        // Décrémenter la quantité disponible
        h.quantity -= _qty;

        // Créer txHash et enregistrement
        bytes32 txHash = keccak256(abi.encodePacked(block.timestamp, msg.sender, h.producer, _harvestId, _qty, msg.value));

        Transaction memory txObj = Transaction(txHash, msg.sender, h.producer, h.productName, _qty, msg.value, block.timestamp, "Completed");

        userTransactions[msg.sender].push(txObj);
        userTransactions[h.producer].push(txObj);

        // Créditer le vendeur (pull payment)
        balances[h.producer] += msg.value;

        emit TransactionRecorded(txHash, msg.sender, h.producer, h.productName, _qty, msg.value, "Completed");
        emit PaymentReceived(txHash, msg.sender, h.producer, msg.value);
    }

    /// @notice Enregistrer une transaction hors-paiement (conserve l'ancienne fonction)
    function recordTransaction(address _seller, string memory _product, uint256 _qty, uint256 _amount, string memory _status) external onlyRegistered {
        require(users[_seller].registered, "Seller not registered");
        require(msg.sender != _seller, "Buyer != seller");

        bytes32 txHash = keccak256(abi.encodePacked(block.timestamp, msg.sender, _seller, _amount));
        Transaction memory txObj = Transaction(txHash, msg.sender, _seller, _product, _qty, _amount, block.timestamp, _status);

        userTransactions[msg.sender].push(txObj);
        userTransactions[_seller].push(txObj);

        emit TransactionRecorded(txHash, msg.sender, _seller, _product, _qty, _amount, _status);
    }

    // --- HISTORIQUE ---
    function getTransactionsByUser(address _user) external view returns (Transaction[] memory) {
        return userTransactions[_user];
    }

    // --- SOLDE (pull payments) ---
    /// @notice Récupère le solde interne (le total crédité, non encore retiré)
    function getUserBalance(address _user) external view returns (uint256) {
        return balances[_user];
    }

    /// @notice Retirer ses fonds accumulés
    function withdraw() external nonReentrant {
        uint256 amount = balances[msg.sender];
        require(amount > 0, "No balance");
        balances[msg.sender] = 0;

        // Transfert sécurisé
        (bool success, ) = payable(msg.sender).call{value: amount}("");
        require(success, "Transfer failed");

        emit Withdrawn(msg.sender, amount);
    }

    // --- UTILE ---
    function getAllUsers() external view returns (address[] memory) {
        return userList;
    }

    // Fallback/receive pour sécurité (ne devrait pas être utilisé pour achats directs)
    receive() external payable {
        // ne rien faire : les paiements doivent passer par buyHarvest
    }
}
