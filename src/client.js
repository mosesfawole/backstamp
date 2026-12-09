import {
  createPublicClient, createWalletClient, custom, encodeAbiParameters, getAddress,
  http, isAddress, keccak256, parseUnits, zeroAddress
} from 'viem';
import { aevum, receiptAbi, stablecoin, tokenAbi } from './chain.js';
import deployment from './deployment.json';

export const explorer = aevum.blockExplorers.default.url;
export const registry = isAddress(deployment.address ?? '') ? deployment.address : null;
export const demoReceipt = deployment.demoReceipt;
const publicClient = createPublicClient({ chain: aevum, transport: http(undefined, { retryCount: 1 }) });

export function tokenAmount(input) {
  const value = input.trim();
  if (!/^\d{1,32}(?:\.\d{1,6})?$/.test(value)) {
    throw new Error('Enter a positive tUSD8 amount with up to six decimal places.');
  }
  const amount = parseUnits(value, 6);
  if (amount === 0n) throw new Error('Enter an amount greater than zero.');
  return amount;
}

export async function connectWallet() {
  const provider = window.ethereum;
  if (!provider?.request) throw new Error('Open this page in a browser with an Ethereum wallet.');
  const accounts = await provider.request({ method: 'eth_requestAccounts' });
  if (!accounts?.length) throw new Error('Choose a test wallet account.');
  const chainId = '0x' + aevum.id.toString(16);
  if (Number(await provider.request({ method: 'eth_chainId' })) !== aevum.id) {
    try {
      await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] });
    } catch (error) {
      if (error.code !== 4902) throw error;
      await provider.request({
        method: 'wallet_addEthereumChain',
        params: [{
          chainId,
          chainName: aevum.name,
          nativeCurrency: aevum.nativeCurrency,
          rpcUrls: aevum.rpcUrls.default.http,
          blockExplorerUrls: [explorer]
        }]
      });
    }
  }
  if (Number(await provider.request({ method: 'eth_chainId' })) !== aevum.id) {
    throw new Error('Switch your wallet to QDay Aevum Testnet.');
  }

  const account = getAddress(accounts[0]);
  return createWalletClient({ account, chain: aevum, transport: custom(provider) });
}

export async function getReceipt(id) {
  const [buyer, supplier, paid, refunded] = await publicClient.readContract({
    address: registry, abi: receiptAbi, functionName: 'receipts', args: [id]
  });
  if (buyer === zeroAddress) return null;
  return { id, buyer, supplier, paid, refunded };
}

export function hasRefund(id, nonce) {
  return publicClient.readContract(call('recordedRefunds', [id, nonce]));
}

export async function getHistory(id) {
  const filter = {
    address: registry, abi: receiptAbi, fromBlock: BigInt(deployment.block), args: { id }, strict: true
  };
  const [payments, refunds] = await Promise.all([
    publicClient.getContractEvents({ ...filter, eventName: 'PaymentRecorded' }),
    publicClient.getContractEvents({ ...filter, eventName: 'RefundRecorded' })
  ]);
  return [
    ...payments.map(log => ({ label: 'Original payment', ...log })),
    ...refunds.map(log => ({ label: 'Partial refund', ...log }))
  ].sort((left, right) => Number(left.blockNumber - right.blockNumber) || left.logIndex - right.logIndex)
    .map(log => ({ label: log.label, amount: log.args.amount, hash: log.transactionHash }));
}

function call(functionName, args) {
  return { address: registry, abi: receiptAbi, functionName, args };
}

async function exactApproval(wallet, amount, onProgress) {
  const address = wallet.account.address;
  const [allowance, balance, gas, recordedToken] = await Promise.all([
    publicClient.readContract({
      address: stablecoin, abi: tokenAbi, functionName: 'allowance', args: [address, registry]
    }),
    publicClient.readContract({
      address: stablecoin, abi: tokenAbi, functionName: 'balanceOf', args: [address]
    }),
    publicClient.getBalance({ address }),
    publicClient.readContract(call('token', []))
  ]);
  if (recordedToken.toLowerCase() !== stablecoin.toLowerCase()) throw new Error('The receipt contract uses a different token.');
  if (balance < amount) throw new Error('This wallet needs more Aevum tUSD8.');
  if (gas === 0n) throw new Error('This wallet needs tQDAY for testnet gas.');
  if (allowance === amount) return;
  onProgress('Authorize this exact amount of test tUSD8 in your wallet.');
  const hash = await wallet.writeContract({
    address: stablecoin, abi: tokenAbi, functionName: 'approve', args: [registry, amount]
  });
  await confirm(hash, 'Approval submitted.', onProgress);
}

async function confirm(hash, label, onProgress) {
  onProgress(label, hash);
  const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 60_000 });
  if (receipt.status !== 'success') throw new Error('The transaction was reverted.');
}

export function paymentId(address, nonce) {
  return keccak256(encodeAbiParameters([{ type: 'address' }, { type: 'bytes32' }], [address, nonce]));
}

export async function settle(wallet, functionName, args, amount, onProgress) {
  await exactApproval(wallet, amount, onProgress);
  const { request } = await publicClient.simulateContract({
    ...call(functionName, args), account: wallet.account
  });
  onProgress('Confirm the transfer in your wallet.');
  const hash = await wallet.writeContract(request);
  await confirm(hash, 'Transfer submitted.', onProgress);
  return hash;
}
