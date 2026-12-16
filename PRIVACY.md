# Cloak Wallet privacy

Cloak Wallet keeps the recovery phrase, private keys, connected sites, and activity history in this browser profile. The vault is encrypted with the wallet password. Keys are not sent to Cloak servers.

The extension contacts:

- `https://cloakx.fun` for Cloak sign-in, recipient lookup, private sends, and the Solana RPC relay used for balance reads.
- Public Solana RPC hosts, as fallbacks for balance reads and for submitting transactions you approve.
- The pinned proving-key host, the first time a private proof is created.

Provider credentials for the Cloak RPC relay stay on Cloak servers. They are not shipped inside the extension.

Cloak Wallet does not include analytics, advertising, or third-party trackers. It does not sell wallet data.

A connected site can see the public address you approve for that site, and can ask you to sign messages or transactions. Each request is shown for approval before it is signed.

Uninstalling the extension, or clearing its storage, removes the local vault. Keep the recovery phrase offline. Cloak cannot restore a lost phrase or password.
