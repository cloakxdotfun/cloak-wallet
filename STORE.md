# Chrome Web Store listing

Use these fields when submitting `cloak-wallet-1.0.0.zip`.

## Listing

- Name: Cloak Wallet
- Summary: A Solana wallet with Cloak private balance, send, receive, and Wallet Standard.
- Category: Productivity
- Language: English
- Homepage: https://cloakx.fun
- Privacy policy: https://cloakx.fun/wallet-privacy
- Support: https://cloakx.fun/docs

The privacy policy URL must be live before review. Deploy the site that includes `/wallet-privacy` first.

## Single purpose

Cloak Wallet stores a Solana wallet in the browser, shows balances, and asks the user to approve connections, signatures, and sends.

## Permission justifications

- `storage`: saves the encrypted vault, preferences, connected sites, and local activity.
- `alarms`: locks the wallet after the selected idle time.
- `offscreen`: runs private-balance proving in an extension document.
- Host access to `https://cloakx.fun/*`: Cloak sign-in, recipient lookup, and private sends.
- Host access to public Solana RPC hosts: balance reads and transaction submission fallbacks.
- Host access to the proving-key host: downloads proving keys used by private proofs.
- Content scripts on HTTPS pages: exposes the Cloak wallet provider to Solana apps.

## Review notes

The extension does not download executable code. Private proofs use packaged WebAssembly and proving-key data downloaded from the pinned host.

## Screenshots

Store screenshots belong in `store/` when prepared for upload. Use 1280×800 or 640×400 JPEG or 24-bit PNG images.
