# Cloak Wallet

**Public and private Solana balances. One wallet.**

Cloak Wallet is the Chrome extension for [Cloak](https://cloakx.fun). It keeps your keys on device, connects to Solana apps through Wallet Standard, and lets you send to a Cloak ID, an X handle, or an address—without turning privacy into a second product.

---

## Product

| | |
| --- | --- |
| **Public** | SOL and tokens, send, receive, and dApp connections |
| **Private** | Private balance, deposit and withdraw inside the extension |
| **Send** | Address, Cloak ID, or `@handle` |
| **Connect** | Wallet Standard as **Cloak**—approve every connection and signature |

Designed for the same bar as the wallets people already trust: clear approvals, fast balances, and a vault that stays in the browser.

---

## Security

- Recovery phrase and keys are encrypted in a local vault and never leave the extension
- Password unlock with auto-lock
- Private payment details reach the Helius Privacy Rings v0.10 prover over an attested AWS Nitro Enclave channel encrypted with X-Wing (`X25519 + ML-KEM-768`) and AES-256-GCM
- Connected sites see only the address you approve
- Transaction and message requests are summarized before you sign
- No analytics, advertising, or third-party trackers in the extension

Privacy practices: [cloakx.fun/wallet-privacy](https://cloakx.fun/wallet-privacy)

---

## Install

Coming soon on the Chrome Web Store.

Until then, build from this repository and load the unpacked extension in Chrome.

## Develop

Requires Node.js 20 or later.

```sh
npm install
npm test
npm run typecheck
npm run build
```

In Chrome, open `chrome://extensions`, enable Developer mode, and load the `dist/` folder.

```sh
npm run package
```

This writes `cloak-wallet-<version>.zip` from a release build. Release packages exclude development endpoints and the preview page.

---

## Links

- Product — [cloakx.fun](https://cloakx.fun)
- Docs — [cloakx.fun/docs](https://cloakx.fun/docs)
- Privacy — [cloakx.fun/wallet-privacy](https://cloakx.fun/wallet-privacy)
- Protection — [cloakx.fun/docs/protection](https://cloakx.fun/docs/protection)

---

## License

Proprietary. All rights reserved.
