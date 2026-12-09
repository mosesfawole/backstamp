# Backstamp

Backstamp is a small Aevum testnet app for a buyer and supplier using their own wallets. It links refunds to the original transaction so both parties can see the amount paid, the amount returned and the amount the supplier kept.

[Live app](https://mosesfawole.github.io/backstamp/) · [42-second demo](https://mosesfawole.github.io/backstamp/backstamp-demo.mp4)

## Try it locally

Use Node 24 and run `npm ci` followed by `npm run dev`. Open the published local address. Select **Try a sample refund** and enter `0.10`. The sample receipt will show `0.35` returned and `0.45` retained. The sample intentionally runs in the browser with fictional amounts.

Run `npm test` to exercise the contracts against a local EVM with separate buyer and supplier accounts. Run `npm run build` for the static site in `dist/`.

## Settlement

The buyer supplies a recipient and test amount, then authorizes that exact tUSD8 amount before confirming the payment. The contract transfers tUSD8 directly to the supplier and emits a receipt event. The supplier uses the receipt to send a partial refund back to the buyer. Refunds are limited to the outstanding amount. Payment and refund references prevent duplicate processing of the same operation. The contract does not hold funds.

A public receipt contains wallet addresses, amounts and transaction events. It carries no item descriptions, customer information or original invoice number. Use wallets controlled by the actual payer and supplier. An exchange withdrawal address is unsuitable as a refund destination.

## Aevum integration

The app targets QDay Aevum Testnet, chain 44005. Its transfer currency is the published six-decimal tUSD8 token at `0x456569838f1d43009A91ebA4263147Afd7233483`. The website reads receipt balances over the Aevum RPC and uses Aevum Explorer’s indexed logs for transaction history. viem decodes the events and connects the wallet. A connected Ethereum wallet signs writes on Aevum Testnet.

Run `node scripts/test-wallets.mjs` once to generate dedicated test addresses and print the buyer’s public address. It keeps the keys in the ignored `.env.aevum` file. The demonstrator needs at least 0.10 tQDAY and 0.80 tUSD8 in the demo buyer wallet. The organizer publishes a free Discord faucet for verified members. Use Aevum test tokens for this demo.

Once funded, run `node --env-file=.env.aevum scripts/prove-live.mjs`. It deploys the contract, funds the demo supplier’s test gas, pays 0.80 tUSD8 and records a 0.25 tUSD8 refund. It writes the public contract and example receipt in `src/deployment.json` and the explorer proof in `.build/aevum-proof.json`. Rebuild the site to enable live wallet actions.

The contract is deployed on Aevum Testnet. The example receipt records a payment of 0.80 tUSD8 and a refund of 0.25 tUSD8. The supplier retained 0.55 tUSD8. QDay’s official Discord faucet supplied all demo funds at no cost.

- [Verified receipt contract](https://explorer-test.qday.info/address/0x16871f50fc07d0eb66e98ee3b42f2270eb3174ea)
- [Original payment](https://explorer-test.qday.info/tx/0xb7fb78232f821380a4ef85947fd7f5236d309c4d713ebfd6863753c7696b9c21)
- [Partial refund](https://explorer-test.qday.info/tx/0x2bb92cd51e8bcd0a6f2da5d83c7887b2ab09fd45d0f436f398927387d5a1b7cc)

[Official challenge](https://qday.io/builder-challenge) · [Aevum network configuration](https://wiki.qday.info/guide/start/add-network)

## Verification

The production bundle builds successfully. The local EVM integration test records a payment, rejects a duplicate payment and refunds by an unrelated wallet, records a partial refund, rejects a duplicate refund and an amount above the cap, and returns the remainder. It checks the final buyer and supplier balances and verifies that the receipt contract holds zero tokens. The browser sample was checked at 1280 px and 390 px. A 0.10 tUSD8 sample refund updated the totals, and a refund above the remaining 0.45 was rejected.

The live integration test confirmed the receipt totals, both transaction events and zero tokens in the receipt contract. DoraHacks requires a public source repository and demo video for submission. [Aevum event portal](https://dorahacks.io/hackathon/qday/detail)

## Research and design

See [research](RESEARCH.md) for the scope and alternatives. The interface uses Swiper’s dark canvas and clear type and metric hierarchy with an original paper receipt layout. [Swiper, the free Framer reference](https://www.framer.com/marketplace/templates/swiper/)
