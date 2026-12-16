import { base58, fromBase58 } from "./codec";
import { addressOf, privacySeedOf } from "./keys";
import type { Network } from "./net";
import { NETWORKS, SOL_MINT } from "./net";
import { sprBalances, sprUnlock, wireSession } from "./offscreen-bridge";
import type { CloakSession } from "./session";
import type { PrivateView } from "./protocol";

/** Privacy seed / address helpers and Cloak payment intents. SPR sync runs in the offscreen document. */
export function privacyAddress(solanaSecret: Uint8Array): string {
  const seed = privacySeedOf(solanaSecret);
  try {
    return addressOf(seed);
  } finally {
    seed.fill(0);
  }
}

export function ensurePrivacySeed(solanaSecret: Uint8Array, existing: string | null | undefined): string {
  if (existing) return existing;
  return base58(privacySeedOf(solanaSecret));
}

export async function loadPrivateView(
  session: CloakSession | null,
  solanaSecret: Uint8Array,
  network: Network,
  privacySeedB58?: string | null,
): Promise<PrivateView> {
  const address = privacyAddress(solanaSecret);
  try {
    if (session) await session.login().catch(() => undefined);
    const wire = wireSession({
      network,
      cookie: undefined,
      solanaSecret,
      privacySeed: privacySeedB58 ? fromBase58(privacySeedB58) : privacySeedOf(solanaSecret),
    });
    await sprUnlock(wire);
    const rows = await sprBalances();
    return { rows, address, status: "ready" };
  } catch (e) {
    return {
      rows: [],
      address,
      status: "error",
      error: e instanceof Error ? e.message : "Private sync failed.",
    };
  }
}

export type PayIntent =
  | { mode: "direct"; recipient: unknown }
  | { mode: "slip"; recipient: unknown }
  | { mode: "address"; to: string };

export async function planCloakSend(
  session: CloakSession,
  query: string,
): Promise<PayIntent> {
  const q = query.trim();
  if (q.startsWith("@") || /^[A-Za-z0-9_]{1,15}$/.test(q) || /^\d+$/.test(q)) {
    const resolved = await session.resolve(q.startsWith("@") ? q : q);
    const data = resolved as {
      kind?: string;
      hasPrivateAccount?: boolean;
      seatNumber?: string;
      handle?: string;
    };
    if (data?.hasPrivateAccount) return { mode: "direct", recipient: resolved };
    if (data?.kind === "handle" || data?.handle || q.startsWith("@")) return { mode: "slip", recipient: resolved };
    if (data?.seatNumber) return { mode: "direct", recipient: resolved };
  }
  return { mode: "address", to: q };
}

export async function submitCloakPay(
  session: CloakSession,
  intent: PayIntent,
  amountLamports: string,
): Promise<{ id: string; kind: string; raw: unknown }> {
  if (intent.mode === "address") throw new Error("Use public send for a raw Solana address.");
  if (intent.mode === "slip") {
    const raw = await session.createSlip({
      recipient: intent.recipient,
      amount: amountLamports,
      mint: SOL_MINT,
    });
    return { id: String((raw as { id?: string })?.id ?? "slip"), kind: "slip", raw };
  }
  const raw = await session.createPayment({
    recipient: intent.recipient,
    amount: amountLamports,
    mint: SOL_MINT,
  });
  return { id: String((raw as { id?: string })?.id ?? "pay"), kind: "pay", raw };
}

export function cloakOrigin(network: Network): string {
  return NETWORKS[network].cloak;
}
