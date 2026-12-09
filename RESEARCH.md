# Return Receipt research — December 9, 2026

## Buyer and problem

A small business buys from a supplier using wallets both parties control. The supplier ships fewer units than invoiced and needs to make a partial refund. A direct ERC-20 transfer moves a token amount. The two teams still need to link the refund to the original payment and agree on the amount left refundable.

- Stripe documents inventory shortfalls and overbilling as reasons to issue credit notes against a paid invoice. [Stripe credit notes](https://docs.stripe.com/invoicing/dashboard/credit-notes)
- Tempo describes each direct-wallet refund as a new transfer. It advises tracking submitted and confirmed refunds, prior partial refunds and the recipient of the refund. Its payment memo offers a way to reference the original transfer. [Tempo payment guide](https://tempo.com/learn/how-to-accept-stablecoin-payments/#treat-refunds-as-a-separate-payment)

These are documented workflows. Customer interviews and demand validation are pending.

## Alternatives and build decision

- Stripe and Coinbase Business already handle full and partial refunds for payments processed through their checkouts. Stripe returns stablecoins to the original wallet and settles merchant proceeds into a Stripe balance. Coinbase Business credits the merchant's Coinbase Business account. [Stripe stablecoins](https://docs.stripe.com/payments/stablecoin-payments) · [Coinbase Business checkouts](https://docs.cdp.coinbase.com/coinbase-business/checkout-apis/overview)
- Request Network already supports direct settlement and on-chain reconciliation. Its documentation describes escrow for conditional settlement and refunds. Its direct-payment tooling sets a high bar for an alternative invoice product. [Request Network comparison](https://docs.request.network/use-cases/why-request-network)
- Coinbase's open Commerce protocol specifies a refund address in a signed transfer intent. Its operator registers with the transfers contract and prepares merchants' payments. [Coinbase Commerce protocol](https://github.com/coinbase/commerce-onchain-payment-protocol)
- The visible Aevum builds included PayWarrant, InvoiceLink and other exact-amount or confirmation-of-payee projects. This sample informed the scope. [Aevum public builds](https://dorahacks.io/hackathon/qday/build)

Build one shared receipt for a direct buyer-to-supplier Aevum testnet payment and its subsequent refunds. The contract lets the recorded supplier return no more than the remaining amount and sends the refund to the buyer that initiated the payment. Both sides can inspect what was paid, returned and retained, with links to the confirmed transactions. Use self-custodied wallets and keep invoice details out of public transaction data. A buyer who already uses a processor with integrated refunds has little reason to switch.

## Feasibility

The official RPC responded on chain ID 44005. The official tUSD8 contract returned 6 decimals. The web faucet requires the recipient to hold a minimum Ethereum mainnet balance. The wiki widget needs existing tQDAY for its claim transaction. The organizer publishes a one-time Discord faucet for verified members. At this checkpoint, live deployment and a testnet settlement are pending. [Challenge](https://qday.io/builder-challenge) · [Web faucet](https://faucet.qday.info/en) · [Wiki faucet](https://wiki.qday.info/guide/start/faucet)

## UI reference

[Swiper by Stefan at Pixco](https://www.framer.com/marketplace/templates/swiper/) is a free Framer finance template. Its live preview pairs an ink-dark canvas and clear type hierarchy with a legible specimen of the product. Return Receipt uses that relationship between explanation and evidence, adapting it to a paper-like ledger with paid, returned and retained amounts and the corresponding activity. The template is visual reference material.

