/**
 * Cloak post-quantum protection (FIPS 204 ML-DSA-65).
 *
 * Spend / Cloak-auth authority uses ML-DSA. Solana L1 transaction signatures
 * remain Ed25519 until the chain verifies PQ schemes — see docs/CLOAK_PQ.md.
 */
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { b64, fromB64, utf8 } from "./codec";

export const PQ_SCHEME = "ml-dsa-65" as const;
export type PqScheme = typeof PQ_SCHEME;

/** Public identity material stored / sent to the API (never the secret). */
export type PqPublic = {
  scheme: PqScheme;
  /** Base64 of the ML-DSA-65 public key. */
  publicKey: string;
};

/** Sealed inside the password vault. */
export type PqSecretMaterial = PqPublic & {
  /** Base64 of the ML-DSA-65 secret key. */
  secretKey: string;
  createdAt: number;
};

export type PqKeypair = {
  publicKey: Uint8Array;
  secretKey: Uint8Array;
};

export function generatePqKeypair(seed = crypto.getRandomValues(new Uint8Array(32))): PqKeypair {
  if (seed.length !== 32) throw new Error("PQ seed must be 32 bytes.");
  const { publicKey, secretKey } = ml_dsa65.keygen(seed);
  return { publicKey, secretKey };
}

export function sealPqMaterial(keys: PqKeypair, createdAt = Date.now()): PqSecretMaterial {
  return {
    scheme: PQ_SCHEME,
    publicKey: b64(keys.publicKey),
    secretKey: b64(keys.secretKey),
    createdAt,
  };
}

export function parsePqMaterial(material: PqSecretMaterial): PqKeypair {
  if (material.scheme !== PQ_SCHEME) throw new Error("Unsupported protection scheme.");
  const publicKey = fromB64(material.publicKey);
  const secretKey = fromB64(material.secretKey);
  if (publicKey.length !== 1952 || secretKey.length !== 4032) {
    throw new Error("Protection keys are corrupted.");
  }
  return { publicKey, secretKey };
}

export function pqPublicOf(material: PqSecretMaterial): PqPublic {
  return { scheme: material.scheme, publicKey: material.publicKey };
}

export function signPq(secretKey: Uint8Array, message: Uint8Array | string): Uint8Array {
  const msg = typeof message === "string" ? utf8(message) : message;
  return ml_dsa65.sign(msg, secretKey);
}

export function verifyPq(publicKey: Uint8Array, message: Uint8Array | string, signature: Uint8Array): boolean {
  const msg = typeof message === "string" ? utf8(message) : message;
  try {
    return ml_dsa65.verify(signature, msg, publicKey);
  } catch {
    return false;
  }
}

export function signPqB64(material: PqSecretMaterial, message: Uint8Array | string): string {
  const { secretKey } = parsePqMaterial(material);
  return b64(signPq(secretKey, message));
}

export function verifyPqB64(publicKeyB64: string, message: Uint8Array | string, signatureB64: string): boolean {
  try {
    return verifyPq(fromB64(publicKeyB64), message, fromB64(signatureB64));
  } catch {
    return false;
  }
}

/** Authorization blob for Cloak API / vault intents (not a Solana tx signature). */
export type PqAuthorization = PqPublic & {
  signature: string;
  /** Unix ms when this authorization was created. */
  signedAt: number;
};

export function authorizePq(material: PqSecretMaterial, message: Uint8Array | string): PqAuthorization {
  return {
    ...pqPublicOf(material),
    signature: signPqB64(material, message),
    signedAt: Date.now(),
  };
}

export function ensurePqMaterial(existing: PqSecretMaterial | null | undefined): {
  material: PqSecretMaterial;
  created: boolean;
} {
  if (existing?.scheme === PQ_SCHEME && existing.secretKey && existing.publicKey) {
    parsePqMaterial(existing);
    return { material: existing, created: false };
  }
  return { material: sealPqMaterial(generatePqKeypair()), created: true };
}
