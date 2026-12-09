// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

interface ITestToken {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
}

contract ReturnReceipt {
    struct Payment {
        address buyer;
        address supplier;
        uint128 paid;
        uint128 refunded;
    }

    uint256 public constant AEVUM_CHAIN_ID = 44005;
    ITestToken public immutable token;

    mapping(bytes32 id => Payment payment) public receipts;
    mapping(bytes32 id => mapping(bytes32 nonce => bool recorded)) public recordedRefunds;

    error WrongChain();
    error InvalidPayment();
    error ReceiptExists();
    error UnrecognizedReceipt();
    error SupplierOnly();
    error RefundExists();
    error InvalidRefund(uint128 available);
    error TransferFailed();

    event PaymentRecorded(bytes32 indexed id, address indexed buyer, address indexed supplier, uint128 amount);
    event RefundRecorded(bytes32 indexed id, uint128 amount);

    constructor(address tokenAddress) {
        if (block.chainid != AEVUM_CHAIN_ID) revert WrongChain();
        if (tokenAddress.code.length == 0) revert InvalidPayment();
        token = ITestToken(tokenAddress);
    }

    function pay(address supplier, uint128 amount, bytes32 referenceNonce) external returns (bytes32 id) {
        if (supplier == address(0) || supplier == address(this) || supplier == msg.sender || amount == 0) {
            revert InvalidPayment();
        }
        id = keccak256(abi.encode(msg.sender, referenceNonce));
        if (receipts[id].buyer != address(0)) revert ReceiptExists();

        receipts[id] = Payment(msg.sender, supplier, amount, 0);
        if (!token.transferFrom(msg.sender, supplier, amount)) revert TransferFailed();

        emit PaymentRecorded(id, msg.sender, supplier, amount);
    }

    function refund(bytes32 id, uint128 amount, bytes32 referenceNonce) external {
        Payment storage payment = receipts[id];
        if (payment.buyer == address(0)) revert UnrecognizedReceipt();
        if (msg.sender != payment.supplier) revert SupplierOnly();
        if (recordedRefunds[id][referenceNonce]) revert RefundExists();
        uint128 available = payment.paid - payment.refunded;
        if (amount == 0 || amount > available) revert InvalidRefund(available);

        recordedRefunds[id][referenceNonce] = true;
        payment.refunded += amount;
        if (!token.transferFrom(msg.sender, payment.buyer, amount)) revert TransferFailed();

        emit RefundRecorded(id, amount);
    }
}
