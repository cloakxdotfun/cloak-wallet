# Cloak Wallet manual checklist

Run against a local `dist/` load (Developer mode → Load unpacked).

1. Create wallet — phrase quiz, password, unlock.
2. Lock and unlock with the password.
3. Public balance refresh on mainnet or devnet.
4. Receive — QR and copy public address. On Private, copy the private address.
4b. Settings — switch/add/rename accounts, auto-lock, reveal phrase, disconnect a site.
5. Public SOL send to a known address (devnet recommended).
6. dApp connect — open a Wallet Standard test page, connect Cloak, approve, disconnect.
7. Sign message from a dApp; reject once and confirm reject closes cleanly.
8. Cloak login from the Private tab (needs reachable Cloak origin).
9. Send to `@handle` or Cloak ID — expects payments/Slips API on that origin.
10. Move → Confirm deposits/withdraws inside the extension (first private use may download proving keys).
11. `npm run release` — release bundles exclude development endpoints.
12. dApp sign — approval lists the transaction actions before signing.
13. Settings has no RPC field. Mainnet reads use the Cloak RPC relay with public Solana fallbacks.
