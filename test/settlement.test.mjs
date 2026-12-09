import assert from 'node:assert/strict';
import { test } from 'node:test';
import ganache from 'ganache';
import { createPublicClient, createWalletClient, custom, decodeErrorResult, encodeFunctionData, parseUnits, toHex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { aevum, receiptAbi, tokenAbi } from '../src/chain.js';
import { compileContracts, receiptSource } from '../scripts/compile.mjs';

const practiceCoin = `// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

contract PracticeToken {
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    constructor() { balanceOf[msg.sender] = 5_000_000; }
    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        return true;
    }
    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        if (allowance[from][msg.sender] < amount || balanceOf[from] < amount) return false;
        allowance[from][msg.sender] -= amount;
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
        return true;
    }
}`;

test('a paid receipt links partial returns to the original buyer across separate signers', async () => {
  const network = ganache.provider({
    chain: { chainId: aevum.id },
    wallet: { totalAccounts: 3 },
    logging: { quiet: true }
  });
  try {
    const transport = custom(network);
    const browser = createPublicClient({ chain: aevum, transport });
    const [buyer, supplier, outsider] = Object.values(network.getInitialAccounts())
      .map(({ secretKey }) => privateKeyToAccount(secretKey))
      .map(account => createWalletClient({ account, chain: aevum, transport }));
    const artifacts = await compileContracts({
      'ReturnReceipt.sol': { content: await receiptSource() },
      'PracticeToken.sol': { content: practiceCoin }
    });

    async function confirm(hash) {
      const result = await browser.waitForTransactionReceipt({ hash });
      assert.equal(result.status, 'success');
      return result;
    }

    async function deploy(contractName, args = []) {
      const result = await confirm(await buyer.deployContract({
        ...artifacts[contractName], args
      }));
      return result.contractAddress;
    }

    const token = await deploy('PracticeToken');
    const registry = await deploy('ReturnReceipt', [token]);
    const balance = address => browser.readContract({
      address: token, abi: tokenAbi, functionName: 'balanceOf', args: [address]
    });
    const consent = (wallet, amount) => wallet.writeContract({
      address: token, abi: tokenAbi, functionName: 'approve', args: [registry, amount]
    });
    const payment = (functionName, args) => ({ address: registry, abi: receiptAbi, functionName, args });

    async function checkRevert(wallet, functionName, args, expected) {
      const data = encodeFunctionData({ abi: receiptAbi, functionName, args });
      await assert.rejects(network.request({
        method: 'eth_call', params: [{ to: registry, from: wallet.account.address, data }, 'latest']
      }), error => decodeErrorResult({ abi: receiptAbi, data: error.data }).errorName === expected);
    }

    const paid = parseUnits('0.80', 6);
    const returned = parseUnits('0.25', 6);
    const refundNonce = toHex(2, { size: 32 });
    const refundArgs = (id, amount) => [id, amount, refundNonce];
    const payArgs = [supplier.account.address, paid, toHex(1, { size: 32 })];
    await confirm(await consent(buyer, paid));
    const original = await browser.simulateContract({ ...payment('pay', payArgs), account: buyer.account });
    const id = original.result;
    await confirm(await buyer.writeContract(original.request));
    await checkRevert(buyer, 'pay', payArgs, 'ReceiptExists');

    await checkRevert(outsider, 'refund', refundArgs(id, returned), 'SupplierOnly');
    await confirm(await consent(supplier, returned));
    await confirm(await supplier.writeContract(payment('refund', refundArgs(id, returned))));
    await checkRevert(supplier, 'refund', refundArgs(id, returned), 'RefundExists');
    await checkRevert(supplier, 'refund', [id, paid, toHex(3, { size: 32 })], 'InvalidRefund');

    const receipt = await browser.readContract(payment('receipts', [id]));
    assert.deepEqual(receipt, [buyer.account.address, supplier.account.address, paid, returned]);
    assert.equal(await balance(buyer.account.address), parseUnits('4.45', 6));
    assert.equal(await balance(supplier.account.address), paid - returned);
    assert.equal(await balance(registry), 0n);

    await confirm(await consent(supplier, paid - returned));
    await confirm(await supplier.writeContract(payment('refund', [id, paid - returned, toHex(3, { size: 32 })])));
    assert.equal((await browser.readContract(payment('receipts', [id])))[3], paid);
    assert.equal(await balance(buyer.account.address), parseUnits('5', 6));
  } finally {
    await network.disconnect();
  }
});
