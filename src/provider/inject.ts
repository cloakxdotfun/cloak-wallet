import { b64, fromB64, fromBase58 } from "../lib/codec";
import { TO_CONTENT, TO_PAGE, type PageResponse, type ProviderMethod } from "./common";

declare const __CLOAK_ICON__: string;
declare const __RELEASE__: boolean | undefined;

const CHAINS: readonly string[] =
  typeof __RELEASE__ !== "undefined" && __RELEASE__ ? ["solana:mainnet"] : ["solana:mainnet", "solana:devnet"];

function checkChain(chain: unknown) {
  if (chain !== undefined && !CHAINS.includes(String(chain))) {
    throw new Error(`Cloak Wallet doesn't sign for ${String(chain).slice(0, 40)}.`);
  }
}

const ACCOUNT_FEATURES = [
  "solana:signAndSendTransaction",
  "solana:signTransaction",
  "solana:signMessage",
  "solana:signIn",
] as const;

type Listener = (props: { accounts?: readonly CloakAccount[] }) => void;

class CloakAccount {
  readonly address: string;
  readonly publicKey: Uint8Array;
  readonly chains = CHAINS;
  readonly features = ACCOUNT_FEATURES;
  constructor(address: string) {
    this.address = address;
    this.publicKey = fromBase58(address);
    Object.freeze(this);
  }
}

const pending = new Map<string, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
const listeners = new Set<Listener>();
let accounts: CloakAccount[] = [];

function setAccounts(addresses: string[]) {
  if (addresses.length === accounts.length && addresses.every((a, i) => a === accounts[i]?.address)) return;
  accounts = addresses.map((a) => new CloakAccount(a));
  for (const l of listeners) l({ accounts: accounts.slice() });
}

function call<T>(method: ProviderMethod, params: unknown): Promise<T> {
  const id = crypto.randomUUID();
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
    window.postMessage({ target: TO_CONTENT, id, method, params }, window.location.origin);
  });
}

window.addEventListener("message", (event: MessageEvent<PageResponse>) => {
  if (event.source !== window) return;
  const m = event.data;
  if (!m || m.target !== TO_PAGE) return;
  if (m.event === "accounts") return setAccounts(m.accounts ?? []);
  const p = m.id ? pending.get(m.id) : undefined;
  if (!p || !m.id) return;
  pending.delete(m.id);
  if (m.error) p.reject(Object.assign(new Error(m.error.message), { code: m.error.code }));
  else p.resolve(m.result);
});

const wallet = {
  version: "1.0.0" as const,
  name: "Cloak",
  icon: __CLOAK_ICON__ as `data:image/png;base64,${string}`,
  get chains() {
    return CHAINS.slice();
  },
  get accounts() {
    return accounts.slice();
  },
  features: {
    "standard:connect": {
      version: "1.0.0",
      connect: async (input?: { silent?: boolean }) => {
        const r = await call<{ accounts: string[] }>("connect", { silent: !!input?.silent });
        setAccounts(r.accounts);
        return { accounts: accounts.slice() };
      },
    },
    "standard:disconnect": {
      version: "1.0.0",
      disconnect: async () => {
        await call("disconnect", {}).catch(() => undefined);
        setAccounts([]);
      },
    },
    "standard:events": {
      version: "1.0.0",
      on: (event: "change", listener: Listener) => {
        if (event !== "change") return () => undefined;
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
    "solana:signTransaction": {
      version: "1.0.0",
      supportedTransactionVersions: ["legacy", 0],
      signTransaction: async (...inputs: { transaction: Uint8Array; chain?: string }[]) => {
        for (const i of inputs) checkChain(i.chain);
        const r = await call<{ signed: string[] }>("signTransactions", {
          transactions: inputs.map((i) => b64(i.transaction)),
        });
        return r.signed.map((s) => ({ signedTransaction: fromB64(s) }));
      },
    },
    "solana:signAndSendTransaction": {
      version: "1.0.0",
      supportedTransactionVersions: ["legacy", 0],
      signAndSendTransaction: async (...inputs: { transaction: Uint8Array; chain?: string; options?: unknown }[]) => {
        const out = [];
        for (const i of inputs) {
          checkChain(i.chain);
          const r = await call<{ signature: string }>("signAndSendTransaction", {
            transaction: b64(i.transaction),
            options: i.options,
          });
          out.push({ signature: fromB64(r.signature) });
        }
        return out;
      },
    },
    "solana:signMessage": {
      version: "1.0.0",
      signMessage: async (...inputs: { message: Uint8Array }[]) => {
        const out = [];
        for (const i of inputs) {
          const r = await call<{ signedMessage: string; signature: string }>("signMessage", {
            message: b64(i.message),
          });
          out.push({ signedMessage: fromB64(r.signedMessage), signature: fromB64(r.signature) });
        }
        return out;
      },
    },
    "solana:signIn": {
      version: "1.0.0",
      signIn: async (...inputs: { input?: Record<string, unknown> }[]) => {
        const out = [];
        for (const i of inputs) {
          const r = await call<{
            account: string;
            signedMessage: string;
            signature: string;
          }>("signIn", { input: i.input });
          out.push({
            account: new CloakAccount(r.account),
            signedMessage: fromB64(r.signedMessage),
            signature: fromB64(r.signature),
          });
        }
        return out;
      },
    },
  },
};

Object.freeze(wallet);

const register = () => {
  const w = window as unknown as {
    navigator?: { wallets?: { push?: (x: unknown) => void; register?: (x: unknown) => void } };
  };
  try {
    w.navigator?.wallets?.register?.(wallet);
  } catch {
    /* older apps */
  }
  try {
    w.navigator?.wallets?.push?.({ register: (cb: (w: unknown) => void) => cb(wallet) });
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event("wallet-standard:register-app"));
  window.dispatchEvent(
    new CustomEvent("wallet-standard:app-ready", {
      detail: {
        api: {
          register: (cb: (w: typeof wallet) => void) => cb(wallet),
        },
      },
    }),
  );
};

register();
