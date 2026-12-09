import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import solc from 'solc';

export async function compileContracts(sources) {
  const input = {
    language: 'Solidity',
    sources,
    settings: {
      evmVersion: 'shanghai',
      optimizer: { enabled: true, runs: 200 },
      outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } }
    }
  };
  const output = JSON.parse(solc.compile(JSON.stringify(input)));
  const errors = output.errors?.filter(issue => issue.severity === 'error') ?? [];
  if (errors.length) {
    throw new Error(errors.map(issue => issue.formattedMessage).join('\n'));
  }
  return Object.fromEntries(Object.values(output.contracts).flatMap(contracts =>
    Object.entries(contracts).map(([name, artifact]) => [name, {
      abi: artifact.abi,
      bytecode: '0x' + artifact.evm.bytecode.object
    }])
  ));
}

export async function receiptSource() {
  return readFile(new URL('../contracts/ReturnReceipt.sol', import.meta.url), 'utf8');
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const { ReturnReceipt } = await compileContracts({
    'ReturnReceipt.sol': { content: await receiptSource() }
  });
  await mkdir('.build', { recursive: true });
  await writeFile('.build/ReturnReceipt.json', JSON.stringify(ReturnReceipt, null, 2) + '\n');
  console.log('Compiled .build/ReturnReceipt.json');
}
