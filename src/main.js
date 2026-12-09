import { formatUnits, getAddress, isAddress, toHex, zeroAddress } from 'viem';
import {
  connectWallet, demoReceipt, explorer, getHistory, getReceipt, hasRefund, paymentId, registry,
  settle, tokenAmount
} from './client.js';
import './style.css';

const ui = {};
for (const element of document.querySelectorAll('[id]')) ui[element.id] = element;
const fixture = {
  paid: 800_000n,
  refunded: 250_000n,
  history: [
    { label: 'Original payment', amount: 800_000n },
    { label: 'Parts back-order refund', amount: 250_000n }
  ]
};
const idPattern = /^0x[0-9a-f]{64}$/i;
let receipt;
let sample;
let wallet;
let busy = false;
let lookupVersion = 0;
let statusTarget = ui.status;

function money(amount) {
  const [whole, fraction = ''] = formatUnits(amount, 6).split('.');
  return whole + '.' + fraction.padEnd(2, '0');
}

function short(address) {
  return address.slice(0, 8) + '…' + address.slice(-6);
}

function progress(message, hash) {
  statusTarget.textContent = message;
  if (hash) {
    statusTarget.after(ui['pending-link']);
    ui['pending-link'].href = explorer + '/tx/' + hash;
    ui['pending-link'].hidden = false;
  }
}

function refreshControls() {
  ui.wallet.textContent = wallet ? short(wallet.account.address) : 'Connect test wallet';
  for (const button of [ui.wallet, ui['try-refund'], ui['new-payment'], ui['return-submit'], ui['pay-form'].querySelector('button[type=submit]')]) {
    button.disabled = busy;
  }
}

function renderHistory(entries) {
  const rows = entries.map(({ label, amount, hash }, index) => {
    const row = document.createElement('li');
    const symbol = document.createElement('span');
    symbol.className = 'symbol';
    symbol.setAttribute('aria-hidden', 'true');
    symbol.textContent = index === 0 ? '↓' : '↶';
    const name = document.createElement(hash ? 'a' : 'span');
    name.textContent = label;
    if (hash) {
      name.href = explorer + '/tx/' + hash;
      name.rel = 'noopener noreferrer';
      name.target = '_blank';
    }
    const value = document.createElement('span');
    value.className = 'amount';
    value.textContent = (index === 0 ? '+' : '−') + money(amount);
    row.append(symbol, name, value);
    return row;
  });
  ui.activity.replaceChildren(...rows);
}

function render(value, history) {
  const live = Boolean(value.id);
  const remaining = value.paid - value.refunded;
  ui['receipt-source'].textContent = live ? 'Aevum testnet receipt' : 'Example receipt · simulated';
  ui['receipt-title'].textContent = live ? 'Receipt ' + short(value.id) : 'Workshop parts';
  ui['receipt-context'].textContent = live
    ? 'Buyer ' + short(value.buyer) + ' · Supplier ' + short(value.supplier)
    : 'The supplier returned payment for the parts they couldn’t ship.';
  ui['receipt-state'].textContent = remaining === 0n ? 'Refunded in full' : value.refunded > 0n ? 'Partially refunded' : 'Paid';
  ui['paid-total'].textContent = money(value.paid);
  ui['refund-total'].textContent = money(value.refunded);
  ui['net-total'].textContent = money(remaining);

  renderHistory(history);
  ui['activity-note'].textContent = live
    ? history.length ? '' : 'Waiting for transaction history.'
    : 'Practice amounts. Sample refunds stay in this browser.';
  ui['copy-receipt'].hidden = !live;
  ui['view-sample'].hidden = !live;
  ui['return-form'].hidden = !live || remaining === 0n;
  ui['reset-sample'].hidden = live || value.refunded === fixture.refunded;
  ui['try-refund'].hidden = live;
  ui['return-submit'].textContent = live ? 'Refund in wallet' : 'Preview refund';
  ui['return-note'].textContent = 'Refunds go to the original buyer. Up to ' + money(remaining) + ' tUSD8 is refundable.';
}

function showSample() {
  lookupVersion += 1;
  receipt = null;
  ui['return-form'].reset();
  ui['return-status'].textContent = '';
  sample = { ...fixture, history: [...fixture.history] };
  render(sample, sample.history);
}

function receiptUrl(id) {
  const url = new URL(location.href);
  url.hash = 'receipt/' + id;
  return url;
}

function routeTo(id) {
  history.replaceState(null, '', receiptUrl(id));
  return openReceipt(id);
}

async function openReceipt(id) {
  if (!registry) throw new Error('The Aevum receipt contract is awaiting deployment.');
  if (!idPattern.test(id)) throw new Error('Enter a complete receipt ID.');
  const request = ++lookupVersion;
  const value = await getReceipt(id);
  if (request !== lookupVersion) return;
  if (!value) throw new Error('No payment matches this receipt ID on Aevum.');
  receipt = value;
  ui['pay-form'].hidden = true;
  render(value, []);
  try {
    const entries = await getHistory(id);
    if (request !== lookupVersion) return;
    renderHistory(entries);
    ui['activity-note'].textContent = entries.length ? '' : 'Transaction history is still updating.';
  } catch {
    if (request === lookupVersion) ui['activity-note'].textContent = 'Totals are confirmed. Transaction links are temporarily unavailable.';
  }
}

function errorMessage(error) {
  if (error.code === 4001 || /rejected|declined/i.test(error.shortMessage ?? error.message)) {
    return 'The wallet declined the request.';
  }
  return error.shortMessage || error.message || 'Something went wrong. Try again.';
}

async function action(work, output = ui.status) {
  if (busy) return;
  busy = true;
  refreshControls();
  statusTarget.textContent = '';
  statusTarget = output;
  ui['pending-link'].hidden = true;
  progress('');
  try {
    await work();
  } catch (error) {
    progress(errorMessage(error));
  } finally {
    busy = false;
    refreshControls();
  }
}

function getDraft(key) {
  let nonce = sessionStorage.getItem(key);
  if (!nonce) {
    nonce = toHex(crypto.getRandomValues(new Uint8Array(32)));
    sessionStorage.setItem(key, nonce);
  }
  return nonce;
}

function extractId(text) {
  const input = text.trim();
  if (idPattern.test(input)) return input;
  try {
    return new URL(input).hash.replace(/^#receipt\//, '');
  } catch {
    throw new Error('Paste a receipt link or a complete receipt ID.');
  }
}

ui.wallet.addEventListener('click', () => action(async () => {
  wallet = await connectWallet();
  progress('Connected to QDay Aevum Testnet.');
}));
ui['new-payment'].addEventListener('click', () => {
  ui['pay-form'].hidden = !ui['pay-form'].hidden;
  if (!ui['pay-form'].hidden) ui['supplier-address'].focus();
});
ui['try-refund'].addEventListener('click', () => {
  if (sample.paid === sample.refunded) showSample();
  ui['return-form'].hidden = false;
  ui['return-amount'].focus();
});
ui['reset-sample'].addEventListener('click', showSample);
ui['view-sample'].addEventListener('click', () => {
  history.replaceState(null, '', location.pathname + location.search);
  showSample();
});
ui['open-testnet-example'].addEventListener('click', () => action(() => routeTo(demoReceipt)));
ui['copy-receipt'].addEventListener('click', () => action(async () => {
  await navigator.clipboard.writeText(receiptUrl(receipt.id).href);
  progress('Receipt link copied.');
}));

ui['find-receipt'].addEventListener('submit', event => {
  event.preventDefault();
  action(() => routeTo(extractId(ui['receipt-query'].value)));
});
ui['pay-form'].addEventListener('submit', event => {
  event.preventDefault();
  action(async () => {
    const recipient = ui['supplier-address'].value.trim();
    if (!isAddress(recipient) || recipient.toLowerCase() === zeroAddress) {
      throw new Error('Enter a valid, nonzero supplier wallet address.');
    }
    const supplier = getAddress(recipient);
    const amount = tokenAmount(ui['payment-amount'].value);
    wallet = await connectWallet();
    if (supplier === wallet.account.address || supplier.toLowerCase() === registry.toLowerCase()) {
      throw new Error('Use a separate supplier wallet.');
    }
    const draftKey = ['pay', registry, wallet.account.address, supplier, amount].join(':');
    const nonce = getDraft(draftKey);
    const id = paymentId(wallet.account.address, nonce);
    if (!(await getReceipt(id))) await settle(wallet, 'pay', [supplier, amount, nonce], amount, progress);
    await routeTo(id);
    sessionStorage.removeItem(draftKey);
    ui['pay-form'].reset();
    progress('Payment confirmed. Share the receipt with your supplier.');
  });
});
ui['return-form'].addEventListener('submit', event => {
  event.preventDefault();
  action(async () => {
    const amount = tokenAmount(ui['return-amount'].value);
    if (!receipt) {
      if (amount > sample.paid - sample.refunded) throw new Error('That amount exceeds what is left to refund.');
      sample.refunded += amount;
      sample.history.push({ label: 'Sample refund', amount });
      render(sample, sample.history);
      ui['return-form'].hidden = sample.paid === sample.refunded;
      progress('Sample refund added.');
    } else {
      wallet = await connectWallet();
      if (wallet.account.address.toLowerCase() !== receipt.supplier.toLowerCase()) {
        throw new Error('Connect the supplier wallet shown on this receipt.');
      }
      const id = receipt.id;
      const draftKey = ['refund', registry, id, amount].join(':');
      const nonce = getDraft(draftKey);
      if (!(await hasRefund(id, nonce))) {
        const latest = await getReceipt(id);
        if (amount > latest.paid - latest.refunded) throw new Error('That amount exceeds what is left to refund.');
        await settle(wallet, 'refund', [id, amount, nonce], amount, progress);
      }
      await openReceipt(id);
      sessionStorage.removeItem(draftKey);
      progress('Refund confirmed. The shared receipt has updated.');
    }
    ui['return-form'].reset();
  }, ui['return-status']);
});

showSample();
if (registry) {
  ui['network-label'].textContent = 'Aevum Testnet';
  for (const control of [ui.wallet, ui['find-receipt'], ui['new-payment']]) control.hidden = false;
  ui['open-testnet-example'].hidden = !idPattern.test(demoReceipt ?? '');
  const fromLink = location.hash.match(/^#receipt\/(0x[0-9a-f]{64})$/i);
  if (fromLink) action(() => openReceipt(fromLink[1]));
}
