import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createPublicClient, createWalletClient, encodeAbiParameters, http, keccak256, parseEther, parseUnits, stringToHex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { aevum, receiptAbi, stablecoin, tokenAbi } from '../src/chain.js';
import { compileContracts, receiptSource } from './compile.mjs';

const rpc = createPublicClient({ chain: aevum, transport: http() });
const client = key => createWalletClient({
  chain: aevum, transport: http(), account: privateKeyToAccount(key)
});
const buyer = client(process.env.AEVUM_DEMO_BUYER);
const supplier = client(process.env.AEVUM_DEMO_SUPPLIER);
const paid = parseUnits('0.80', 6);
const returned = parseUnits('0.25', 6);
const nonce = keccak256(stringToHex('return-receipt-aevum-demo-2026-12'));
const deploymentFile = new URL('../src/deployment.json', import.meta.url);
const deployment = JSON.parse(await readFile(deploymentFile, 'utf8'));

async function confirm(hash) {
  console.log(aevum.blockExplorers.default.url + '/tx/' + hash);
  const receipt = await rpc.waitForTransactionReceipt({ hash, timeout: 90_000 });
  assert.equal(receipt.status, 'success');
  return receipt;
}

function getTokenAmount(functionName, args) {
  return rpc.readContract({ address: stablecoin, abi: tokenAbi, functionName, args });
}

async function approveExact(wallet, amount) {
  const allowance = await getTokenAmount('allowance', [wallet.account.address, deployment.address]);
  if (allowance === amount) return;
  await confirm(await wallet.writeContract({
    address: stablecoin, abi: tokenAbi, functionName: 'approve', args: [deployment.address, amount]
  }));
}

function call(functionName, args) {
  return { address: deployment.address, abi: receiptAbi, functionName, args };
}

async function record(wallet, functionName, args) {
  const { request } = await rpc.simulateContract({ ...call(functionName, args), account: wallet.account });
  return confirm(await wallet.writeContract(request));
}

async function saveDeployment() {
  await writeFile(deploymentFile, JSON.stringify(deployment, null, 2) + '\n');
}

assert.notEqual(buyer.account.address, supplier.account.address);
assert.equal(await rpc.getChainId(), aevum.id);
assert.equal(await getTokenAmount('decimals', []), 6);
const buyerGas = await rpc.getBalance({ address: buyer.account.address });
if (buyerGas < parseEther('0.10')) throw new Error('Fund the demo buyer with at least 0.10 tQDAY on Aevum Testnet.');
if (!deployment.address) {
  const buyerBalance = await getTokenAmount('balanceOf', [buyer.account.address]);
  if (buyerBalance < paid) throw new Error('The demo buyer needs at least 0.80 test tUSD8.');
  const { ReturnReceipt } = await compileContracts({
    'ReturnReceipt.sol': { content: await receiptSource() }
  });
  const deployed = await confirm(await buyer.deployContract({ ...ReturnReceipt, args: [stablecoin] }));
  Object.assign(deployment, { address: deployed.contractAddress, block: deployed.blockNumber.toString() });
  await saveDeployment();
}
assert.equal((await rpc.readContract(call('token', []))).toLowerCase(), stablecoin.toLowerCase());
if ((await rpc.getBalance({ address: supplier.account.address })) < parseEther('0.01')) {
  await confirm(await buyer.sendTransaction({ to: supplier.account.address, value: parseEther('0.02') }));
}

const receiptId = keccak256(encodeAbiParameters([{ type: 'address' }, { type: 'bytes32' }], [buyer.account.address, nonce]));
const existing = await rpc.readContract(call('receipts', [receiptId]));
if (existing[2] === 0n) {
  await approveExact(buyer, paid);
  await record(buyer, 'pay', [supplier.account.address, paid, nonce]);
}
if (!(await rpc.readContract(call('recordedRefunds', [receiptId, nonce])))) {
  await approveExact(supplier, returned);
  await record(supplier, 'refund', [receiptId, returned, nonce]);
}
const final = await rpc.readContract(call('receipts', [receiptId]));
assert.deepEqual(final, [buyer.account.address, supplier.account.address, paid, returned]);
assert.equal(await getTokenAmount('balanceOf', [deployment.address]), 0n);

const scope = { address: deployment.address, abi: receiptAbi, args: { id: receiptId }, fromBlock: BigInt(deployment.block) };
const [payments, refunds] = await Promise.all([
  rpc.getContractEvents({ ...scope, eventName: 'PaymentRecorded' }),
  rpc.getContractEvents({ ...scope, eventName: 'RefundRecorded' })
]);
assert.equal(payments.length, 1);
assert.equal(refunds.length, 1);
deployment.demoReceipt = receiptId;
await saveDeployment();
const proof = { chainId: aevum.id, registry: deployment.address, receiptId, payment: payments[0].transactionHash, refund: refunds[0].transactionHash, paid: '0.80 tUSD8', refunded: '0.25 tUSD8', retained: '0.55 tUSD8' };
await mkdir('.build', { recursive: true });
await writeFile('.build/aevum-proof.json', JSON.stringify(proof, null, 2) + '\n');
console.log(proof);
