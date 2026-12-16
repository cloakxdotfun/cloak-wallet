/**
 * Canonical message format for future Cloak PQ vault program executes.
 * On-chain verification is gated on Solana CU budgets — see docs/CLOAK_PQ.md.
 */
import { authorizePq, type PqAuthorization, type PqSecretMaterial } from "./pq";

export type PqVaultIntent = {
  v: 1;
  program: "cloak-pq-vault";
  /** Base58 Solana fee-payer / gas key (cannot alter intent). */
  gasAddress: string;
  /** Vault account id (PDA address once deployed). */
  vault: string;
  /** Opaque action id, e.g. "transfer". */
  action: string;
  /** Hex or base58 payload hash of the CPI args. */
  payloadHash: string;
  nonce: string;
  /** Unix seconds. */
  deadline: number;
};

export function encodeVaultIntent(intent: PqVaultIntent): string {
  return [
    "cloak-pq-vault/v1",
    intent.gasAddress,
    intent.vault,
    intent.action,
    intent.payloadHash,
    intent.nonce,
    String(intent.deadline),
  ].join("\n");
}

export function authorizeVaultIntent(
  material: PqSecretMaterial,
  intent: PqVaultIntent,
): { message: string; authorization: PqAuthorization } {
  const message = encodeVaultIntent(intent);
  return { message, authorization: authorizePq(material, message) };
}
