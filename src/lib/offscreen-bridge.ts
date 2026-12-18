import { b64 } from "./codec";
import type { Network, TokenRow } from "./net";
import { NETWORKS } from "./net";

const OFFSCREEN_URL = "offscreen.html";
const OFFSCREEN_REASON = "DOM_PARSER" as chrome.offscreen.Reason;
/** Poseidon Wasm hashing and attested enclave proving run in an extension document outside the SW. */
const OFFSCREEN_JUSTIFICATION = "Run Cloak private-balance hashing and attested enclave proving outside the service worker.";
export const SPR_CHANNEL = "cloak-spr";

async function hasOffscreen(): Promise<boolean> {
  const contexts = await chrome.runtime.getContexts?.({
    contextTypes: ["OFFSCREEN_DOCUMENT" as chrome.runtime.ContextType],
    documentUrls: [chrome.runtime.getURL(OFFSCREEN_URL)],
  });
  return Boolean(contexts && contexts.length > 0);
}

/** Drop any stale offscreen doc (e.g. after an unpacked reload kept an old page alive). */
export async function resetOffscreen() {
  try {
    if (await hasOffscreen()) await chrome.offscreen.closeDocument();
  } catch {
    /* none */
  }
}

async function ensureOffscreen() {
  if (await hasOffscreen()) return;
  try {
    await chrome.offscreen.createDocument({
      url: OFFSCREEN_URL,
      reasons: [OFFSCREEN_REASON],
      justification: OFFSCREEN_JUSTIFICATION,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (!/already exists/i.test(msg)) throw e;
  }
}

async function callOnce<T>(message: Record<string, unknown>): Promise<T> {
  await ensureOffscreen();
  // Give the offscreen module a tick to attach its listener after createDocument.
  await new Promise((r) => setTimeout(r, 0));
  const reply = (await chrome.runtime.sendMessage({ channel: SPR_CHANNEL, ...message })) as {
    ok?: boolean;
    data?: T;
    error?: string;
  } | undefined;
  if (!reply || reply.ok !== true) throw new Error(reply?.error || "Privacy runtime failed.");
  return reply.data as T;
}

async function call<T>(message: Record<string, unknown>): Promise<T> {
  try {
    return await callOnce<T>(message);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    // Stale/missing receiver after reload — recreate once.
    if (/Receiving end does not exist|Could not establish connection|Privacy runtime failed/i.test(msg)) {
      await resetOffscreen();
      return callOnce<T>(message);
    }
    throw e;
  }
}

export type WireSession = {
  network: Network;
  cloakOrigin: string;
  cookie?: string;
  solanaSecret: string;
  privacySeed?: string;
};

export function wireSession(input: {
  network: Network;
  cookie?: string;
  solanaSecret: Uint8Array;
  privacySeed?: Uint8Array;
}): WireSession {
  return {
    network: input.network,
    cloakOrigin: NETWORKS[input.network].cloak,
    cookie: input.cookie,
    solanaSecret: b64(input.solanaSecret),
    privacySeed: input.privacySeed ? b64(input.privacySeed) : undefined,
  };
}

export const sprLock = () => call({ type: "spr.lock" });
export const sprUnlock = (session: WireSession) => call<{ owner: string }>({ type: "spr.unlock", session });
export const sprBalances = () => call<TokenRow[]>({ type: "spr.balances" });
export const sprOwner = () => call<string | null>({ type: "spr.owner" });
export const sprDeposit = (session: WireSession, mint: string, amount: bigint) =>
  call<{ signature: string; url: string }>({ type: "spr.deposit", session, mint, amount: String(amount) });
export const sprWithdraw = (session: WireSession, mint: string, amount: bigint, to?: string) =>
  call<{ signature: string; url: string }>({
    type: "spr.withdraw",
    session,
    mint,
    amount: String(amount),
    to,
  });
