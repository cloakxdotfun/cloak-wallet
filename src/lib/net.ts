export type Network = "mainnet" | "devnet";

/** Devnet controls stay in development builds only. */
export const SHOW_DEVNET = !(typeof __RELEASE__ !== "undefined" && __RELEASE__);

export const SOL_MINT = "So11111111111111111111111111111111111111112";

export interface NetworkConfig {
  label: string;
  /** Cloak origin for API + auth. */
  cloak: string;
  /** JSON-RPC endpoint for public chain reads/sends. */
  rpc: string;
  explorer: string;
}

declare const __RELEASE__: boolean | undefined;
/** Optional private/local override injected at build time. Never used in release packages. */
declare const __WALLET_RPC_URL__: string | undefined;

const PUBLIC_MAINNET_RPC = "https://api.mainnet-beta.solana.com";
const PUBLIC_MAINNET_FALLBACKS = ["https://solana-rpc.publicnode.com"];

const MAINNET: NetworkConfig = {
  label: "Mainnet",
  cloak: "https://cloakx.fun",
  // Public builds relay through Cloak. Provider credentials stay on the server.
  rpc: "https://cloakx.fun/api/v1/chain/rpc",
  explorer: "https://explorer.solana.com",
};

function networks(): Record<Network, NetworkConfig> {
  if (typeof __RELEASE__ !== "undefined" && __RELEASE__) {
    return { mainnet: MAINNET, devnet: MAINNET };
  }
  // Dev-only endpoints — kept out of the release branch so they are not bundled.
  return {
    mainnet: MAINNET,
    devnet: {
      label: "Devnet",
      cloak: "http://" + "localhost:3000",
      rpc: "https://" + "api.devnet.solana.com",
      explorer: "https://explorer.solana.com/?cluster=devnet",
    },
  };
}

export const NETWORKS: Record<Network, NetworkConfig> = networks();

export interface TokenRow {
  mint: string;
  sym: string;
  name: string;
  amount: string;
  decimals: number;
  uiAmount: string;
  icon: string | null;
}

function privateRpcOverride(): string | null {
  if (typeof __WALLET_RPC_URL__ === "string" && __WALLET_RPC_URL__.startsWith("https://")) {
    return __WALLET_RPC_URL__;
  }
  return null;
}

/** URL for libraries that open a single Connection and cannot fall through a list. */
export function activeRpcUrl(network: Network) {
  const override = privateRpcOverride();
  if (network === "mainnet" && override) return override;
  if (network === "mainnet") return PUBLIC_MAINNET_RPC;
  return NETWORKS[network].rpc;
}

function endpoints(network: Network) {
  const override = privateRpcOverride();
  if (network === "mainnet" && override) return [override, PUBLIC_MAINNET_RPC, ...PUBLIC_MAINNET_FALLBACKS];
  if (network === "mainnet") return [NETWORKS.mainnet.rpc, PUBLIC_MAINNET_RPC, ...PUBLIC_MAINNET_FALLBACKS];
  return [NETWORKS[network].rpc];
}

function rpcHeaders(url: string): HeadersInit {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (url.includes("/api/v1/chain/rpc")) headers["X-Cloak-Client"] = "extension";
  return headers;
}

async function rpcOnce<T>(url: string, method: string, params: unknown[]): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: rpcHeaders(url),
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`RPC request failed (${res.status}).`);
  const body = (await res.json()) as { result?: T; error?: { message?: string } };
  if (body.error) throw new Error(body.error.message ?? "RPC error");
  return body.result as T;
}

export async function rpc<T>(network: Network, method: string, params: unknown[]): Promise<T> {
  const urls = endpoints(network);
  let last: Error | null = null;
  for (const url of urls) {
    try {
      return await rpcOnce<T>(url, method, params);
    } catch (error) {
      last = error instanceof Error ? error : new Error("RPC error");
      if (urls.length === 1) break;
    }
  }
  throw last ?? new Error("RPC error");
}

export function explorerTx(network: Network, signature: string) {
  const base = NETWORKS[network].explorer.split("?")[0];
  const q = network === "devnet" ? "?cluster=devnet" : "";
  return `${base}/tx/${signature}${q}`;
}
