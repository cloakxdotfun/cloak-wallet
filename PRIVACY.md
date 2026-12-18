# Cloak Wallet privacy

Cloak Wallet keeps the recovery phrase, private keys, connected sites, and activity history in this browser profile. The vault is encrypted with the wallet password. Keys are not sent to Cloak servers.

The extension contacts:

- `https://cloakx.fun` for Cloak sign-in, recipient lookup, private sends, the Solana RPC relay used for balance reads, and the encrypted prover relay.
- Public Solana RPC hosts, as fallbacks for balance reads and for submitting transactions you approve.
- Helius's signed enclave policy host (`d3gbdb0egjwcw9.cloudfront.net`) to verify the AWS Nitro Enclave attestation before encrypting proof requests with X-Wing (`X25519 + ML-KEM-768`) and AES-256-GCM.

Provider credentials for the Cloak relays stay on Cloak servers. They are not shipped inside the extension.

Cloak Wallet does not include analytics, advertising, or third-party trackers. It does not sell wallet data.

A connected site can see the public address you approve for that site, and can ask you to sign messages or transactions. Each request is shown for approval before it is signed.

Uninstalling the extension, or clearing its storage, removes the local vault. Keep the recovery phrase offline. Cloak cannot restore a lost phrase or password.
