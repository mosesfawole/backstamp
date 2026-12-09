import { defineChain, parseAbi } from 'viem';

export const aevum = defineChain({
  id: 44005,
  name: 'QDay Aevum Testnet',
  nativeCurrency: { name: 'Test QDAY', symbol: 'tQDAY', decimals: 18 },
  rpcUrls: { default: { http: ['https://rpc-test.qday.info'] } },
  blockExplorers: { default: { name: 'Aevum Explorer', url: 'https://explorer-test.qday.info' } },
  testnet: true
});

export const stablecoin = '0x456569838f1d43009A91ebA4263147Afd7233483';

export const tokenAbi = parseAbi([
  'function approve(address spender, uint256 value) returns (bool)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function balanceOf(address owner) view returns (uint256)',
  'function decimals() view returns (uint8)'
]);

export const receiptAbi = parseAbi([
  'function token() view returns (address)',
  'function receipts(bytes32 id) view returns (address buyer, address supplier, uint128 paid, uint128 refunded)',
  'function pay(address supplier, uint128 amount, bytes32 referenceNonce) returns (bytes32 id)',
  'function refund(bytes32 id, uint128 amount, bytes32 referenceNonce)',
  'function recordedRefunds(bytes32 id, bytes32 referenceNonce) view returns (bool)',
  'event PaymentRecorded(bytes32 indexed id, address indexed buyer, address indexed supplier, uint128 amount)',
  'event RefundRecorded(bytes32 indexed id, uint128 amount)',
  'error InvalidPayment()',
  'error ReceiptExists()',
  'error UnrecognizedReceipt()',
  'error SupplierOnly()',
  'error RefundExists()',
  'error InvalidRefund(uint128 available)',
  'error TransferFailed()'
]);
