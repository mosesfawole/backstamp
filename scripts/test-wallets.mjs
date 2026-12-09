import { readFile, writeFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import { createPublicClient, formatEther, formatUnits, http } from 'viem';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { aevum, stablecoin, tokenAbi } from '../src/chain.js';

const path = new URL('../.env.aevum', import.meta.url);
try {
  await writeFile(path, 'AEVUM_DEMO_BUYER=' + generatePrivateKey() + '\n' +
    'AEVUM_DEMO_SUPPLIER=' + generatePrivateKey() + '\n', { flag: 'wx', mode: 0o600 });
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
}
const keys = parseEnv(await readFile(path, 'utf8'));
const buyer = privateKeyToAccount(keys.AEVUM_DEMO_BUYER).address;
const supplier = privateKeyToAccount(keys.AEVUM_DEMO_SUPPLIER).address;
console.log('Aevum demo buyer address: ' + buyer);
console.log('Aevum demo supplier address: ' + supplier);

const rpc = createPublicClient({ chain: aevum, transport: http() });
if (await rpc.getChainId() !== aevum.id) throw new Error('Unexpected RPC network.');
const [native, balance] = await Promise.all([
  rpc.getBalance({ address: buyer }),
  rpc.readContract({ address: stablecoin, abi: tokenAbi, functionName: 'balanceOf', args: [buyer] })
]);
console.log('Demo buyer balance: ' + formatEther(native) + ' tQDAY, ' + formatUnits(balance, 6) + ' tUSD8');
