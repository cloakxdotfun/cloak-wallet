import { b64, fromB64, fromBase58 } from "../lib/codec";
import { addressOf, signBytes, siteSecret } from "../lib/keys";
import { rpc } from "../lib/net";
import { confirmSignature, signMessage } from "../lib/solana";
import { describeTransaction } from "../lib/tx-describe";
import { missingSignatures, signSerializedTransaction } from "../lib/tx-sign";
import {
  INTERNAL,
  PORT_NAME,
  REJECTED,
  UNAUTHORIZED,
  type ConnectParams,
  type PageResponse,
  type ProviderMethod,
  type SignAndSendParams,
  type SignInParams,
  type SignMessageParams,
  type SignTransactionsParams,
} from "./common";

export type Sites = Record<string, { origin: string; address: string; connectedAt: number }>;

export interface ProviderDeps {
  unlocked: () => boolean;
  activeSecret: () => Uint8Array | null;
  network: () => "mainnet" | "devnet";
  getSites: () => Sites;
  setSites: (sites: Sites) => Promise<void>;
  openApprove: (req: ApprovalRequest) => Promise<ApprovalDecision>;
  ensureUnlocked: () => Promise<boolean>;
}

export interface ApprovalRequest {
  id: string;
  origin: string;
  kind: "connect" | "signTransaction" | "signMessage" | "signIn";
  detail: string;
}

export type ApprovalDecision = { approve: boolean; addressChoice?: "main" | "fresh" };

const approvals = new Map<string, { resolve: (d: ApprovalDecision) => void; req: ApprovalRequest }>();

export function getApproval(id: string) {
  return approvals.get(id)?.req ?? null;
}

export function decideApproval(id: string, decision: ApprovalDecision) {
  const row = approvals.get(id);
  if (!row) return false;
  approvals.delete(id);
  row.resolve(decision);
  return true;
}

function originOf(sender: chrome.runtime.MessageSender): string {
  try {
    return new URL(sender.url ?? sender.tab?.url ?? "https://unknown.invalid").origin;
  } catch {
    return "https://unknown.invalid";
  }
}

function secretForConnectedSite(active: Uint8Array, origin: string, address: string): Uint8Array | null {
  if (address === addressOf(active)) return active;
  const derived = siteSecret(active, origin);
  if (address === addressOf(derived)) return derived;
  return null;
}

function messagePreview(bytes: Uint8Array) {
  const text = new TextDecoder().decode(bytes);
  const printable = [...text].every((ch) => ch === "\n" || ch === "\t" || ch >= " ");
  if (printable && text.trim()) return text.slice(0, 600);
  return `${bytes.length} bytes`;
}

function signInField(value: unknown, fallback: string, max: number, label: string) {
  const text = String(value ?? fallback);
  if (!text || text.length > max || /[\r\n]/.test(text)) {
    throw Object.assign(new Error(`Sign-in ${label} is invalid.`), { code: REJECTED });
  }
  return text;
}

function domainOf(origin: string) {
  try {
    return new URL(origin).hostname;
  } catch {
    return origin;
  }
}

export function startProvider(deps: ProviderDeps) {
  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== PORT_NAME) return;
    const origin = originOf(port.sender ?? {});
    port.onMessage.addListener((msg: { id?: string; method?: ProviderMethod; params?: unknown; gesture?: boolean }) => {
      void (async () => {
        if (!msg.id || !msg.method) return;
        try {
          const result = await handle(deps, origin, msg.method, msg.params, !!msg.gesture);
          port.postMessage({ target: "cloak-wallet:to-page", id: msg.id, result } satisfies PageResponse);
        } catch (e) {
          const err = e as Error & { code?: number };
          port.postMessage({
            target: "cloak-wallet:to-page",
            id: msg.id,
            error: { message: err.message || "Failed", code: err.code ?? INTERNAL },
          } satisfies PageResponse);
        }
      })();
    });
  });
}

async function handle(
  deps: ProviderDeps,
  origin: string,
  method: ProviderMethod,
  params: unknown,
  gesture: boolean,
): Promise<unknown> {
  if (method === "disconnect") {
    const sites = { ...deps.getSites() };
    delete sites[domainOf(origin)];
    await deps.setSites(sites);
    return {};
  }

  if (method === "connect") {
    const p = (params ?? {}) as ConnectParams;
    const sites = deps.getSites();
    const existing = sites[domainOf(origin)];
    if (p.silent) {
      const active = deps.activeSecret();
      if (!existing || !deps.unlocked() || !active || !secretForConnectedSite(active, origin, existing.address)) {
        const err = Object.assign(new Error("Not connected."), { code: UNAUTHORIZED });
        throw err;
      }
      return { accounts: [existing.address] };
    }
    if (!gesture) throw Object.assign(new Error("User gesture required."), { code: REJECTED });
    if (!(await deps.ensureUnlocked())) throw Object.assign(new Error("Wallet locked."), { code: REJECTED });
    const decision = await deps.openApprove({
      id: crypto.randomUUID(),
      origin,
      kind: "connect",
      detail: `${origin} wants to connect to Cloak Wallet.`,
    });
    if (!decision.approve) throw Object.assign(new Error("User rejected the request."), { code: REJECTED });
    const secret = deps.activeSecret();
    if (!secret) throw Object.assign(new Error("Wallet locked."), { code: UNAUTHORIZED });
    const address =
      decision.addressChoice === "fresh" ? addressOf(siteSecret(secret, origin)) : addressOf(secret);
    const next = {
      ...sites,
      [domainOf(origin)]: { origin, address, connectedAt: Date.now() },
    };
    await deps.setSites(next);
    return { accounts: [address] };
  }

  const sites = deps.getSites();
  const site = sites[domainOf(origin)];
  if (!site) throw Object.assign(new Error("Connect this site first."), { code: UNAUTHORIZED });
  if (!(await deps.ensureUnlocked())) throw Object.assign(new Error("Wallet locked."), { code: REJECTED });
  const active = deps.activeSecret();
  if (!active) throw Object.assign(new Error("Wallet locked."), { code: UNAUTHORIZED });
  const secret = secretForConnectedSite(active, origin, site.address);
  if (!secret) {
    throw Object.assign(new Error("Switch back to the account connected to this site."), { code: UNAUTHORIZED });
  }

  if (method === "signMessage") {
    const p = params as SignMessageParams;
    const message = fromB64(p.message);
    const decision = await deps.openApprove({
      id: crypto.randomUUID(),
      origin,
      kind: "signMessage",
      detail: `Sign a message for ${origin}.\n\n${messagePreview(message)}`,
    });
    if (!decision.approve) throw Object.assign(new Error("User rejected the request."), { code: REJECTED });
    const signed = signMessage(secret, message);
    return { signedMessage: b64(message), signature: b64(signed.signature) };
  }

  if (method === "signIn") {
    const p = (params ?? {}) as SignInParams;
    const input = p.input ?? {};
    const host = domainOf(origin);
    if (input.domain != null && String(input.domain) !== host) {
      throw Object.assign(new Error("Sign-in domain does not match this site."), { code: REJECTED });
    }
    if (input.uri != null) {
      let uriOrigin = "";
      try {
        uriOrigin = new URL(String(input.uri)).origin;
      } catch {
        throw Object.assign(new Error("Sign-in URI is invalid."), { code: REJECTED });
      }
      if (uriOrigin !== origin) {
        throw Object.assign(new Error("Sign-in URI does not match this site."), { code: REJECTED });
      }
    }
    const issuedAt = signInField(input.issuedAt, new Date().toISOString(), 64, "issued time");
    const nonce = signInField(input.nonce, crypto.randomUUID().slice(0, 8), 128, "nonce");
    const statement = signInField(input.statement, "Sign in with Cloak Wallet.", 480, "statement");
    const version = signInField(input.version, "1", 16, "version");
    const chainId = input.chainId == null ? null : signInField(input.chainId, "", 64, "chain");
    const address = addressOf(secret);
    const lines = [
      `${host} wants you to sign in with your Solana account:`,
      address,
      "",
      statement,
      "",
      `URI: ${String(input.uri ?? origin)}`,
      `Version: ${version}`,
      `Nonce: ${nonce}`,
      `Issued At: ${issuedAt}`,
    ];
    if (chainId) lines.splice(7, 0, `Chain ID: ${chainId}`);
    const message = lines.join("\n");
    const bytes = new TextEncoder().encode(message);
    const decision = await deps.openApprove({
      id: crypto.randomUUID(),
      origin,
      kind: "signIn",
      detail: message,
    });
    if (!decision.approve) throw Object.assign(new Error("User rejected the request."), { code: REJECTED });
    const sig = signBytes(secret, bytes);
    return { account: address, signedMessage: b64(bytes), signature: b64(sig) };
  }

  if (method === "signTransactions") {
    const p = params as SignTransactionsParams;
    const summaries = p.transactions.map((t) => describeTransaction(fromB64(t)));
    const decision = await deps.openApprove({
      id: crypto.randomUUID(),
      origin,
      kind: "signTransaction",
      detail: `${origin} asks to sign ${p.transactions.length} transaction(s).\n\n${summaries.join("\n\n")}`,
    });
    if (!decision.approve) throw Object.assign(new Error("User rejected the request."), { code: REJECTED });
    const signed = p.transactions.map((t) => b64(signSerializedTransaction(secret, fromB64(t))));
    return { signed };
  }

  if (method === "signAndSendTransaction") {
    const p = params as SignAndSendParams;
    const bytes = fromB64(p.transaction);
    const decision = await deps.openApprove({
      id: crypto.randomUUID(),
      origin,
      kind: "signTransaction",
      detail: `${origin} asks to sign and send a transaction.\n\n${describeTransaction(bytes)}`,
    });
    if (!decision.approve) throw Object.assign(new Error("User rejected the request."), { code: REJECTED });
    const wire = signSerializedTransaction(secret, bytes);
    if (missingSignatures(wire)) throw new Error("This transaction still needs another signer.");
    const signature = await rpc<string>(deps.network(), "sendTransaction", [
      b64(wire),
      { encoding: "base64", skipPreflight: !!p.options?.skipPreflight, preflightCommitment: "confirmed" },
    ]);
    await confirmSignature(deps.network(), signature);
    return { signature: b64(fromBase58(signature)) };
  }

  throw Object.assign(new Error(`Unknown method ${method}`), { code: INTERNAL });
}

export function queueApproval(id: string, resolve: (d: ApprovalDecision) => void, req: ApprovalRequest) {
  approvals.set(id, { resolve, req });
}
