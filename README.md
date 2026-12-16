# Cloak Wallet

Chrome extension for Cloak. It holds a seed-phrase vault, shows public Solana balances, connects to dApps through Wallet Standard, and sends to a Cloak ID, an X handle, or an address.

Keys stay in the extension service worker. The popup, onboarding flow, and approval window talk to that worker. Page scripts only expose the Cloak wallet provider.

## Develop

```bash
cd packages/cloak-wallet   # or the root of a standalone cloak-wallet repo
npm install
npm run build
```

Load unpacked from `dist` in `chrome://extensions` (Developer mode).

This package is self-contained. For a separate GitHub repo, copy this folder, keep `.gitignore`, run `npm install`, then commit source only — not `node_modules/`, `dist/`, `release/`, or `cloak-wallet-*.zip`.

UI preview (no Chrome extension needed): open `dist/preview.html` via a local static server after build.

Settings holds accounts, auto-lock, recovery phrase, and connected sites. Receive shows a QR code and the public address, or the private address on the Private tab. The account name on Home switches the active account. Public builds relay mainnet reads through `https://cloakx.fun/api/v1/chain/rpc` and fall back to public Solana RPC hosts. For a private local build only, set `CLOAK_WALLET_RPC_URL` before `npm run build` (never used by `npm run release`).

```bash
npm run watch   # rebuild on change
npm test
npm run typecheck
npm run release # store-oriented build into release/
npm run package # release zip for distribution
# Store listing fields are in STORE.md. Privacy policy path: /wallet-privacy
```

## Surfaces

| File | Role |
| --- | --- |
| `background.js` | Vault, keys, send, Cloak session, provider |
| `popup` | Home (public/private), send, move, activity |
| `onboarding` | Create / import |
| `approve` | dApp connect and sign |
| `content.js` + `inject.js` | Wallet Standard (`name: Cloak`) |

## Notes

- Private balances, deposit, and withdraw run inside the extension via an offscreen SPR prover (`threads: 0`). They do not open the Cloak website.
- Proving keys download from the pinned Zolana CDN on first private proof (large; cached by the browser).
- Default Cloak origin for RPC/indexer auth: `https://cloakx.fun` (mainnet) or `http://localhost:3000` (devnet).
- Cloak Seat / `@handle` / Slips use Cloak HTTP APIs from the background; recipient claim UI remains on the web.
