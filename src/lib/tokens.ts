import { SOL_MINT } from "./net";

export type KnownToken = { sym: string; name: string; icon: string };

/** Local + well-known mint metadata for the extension UI. */
export const KNOWN_TOKENS: Record<string, KnownToken> = {
  [SOL_MINT]: { sym: "SOL", name: "Solana", icon: "tokens/sol.png" },
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: { sym: "USDC", name: "USD Coin", icon: "tokens/usdc.webp" },
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: { sym: "USDT", name: "Tether USD", icon: "" },
};

export function tokenMeta(mint: string, fallbackSym?: string, fallbackName?: string): KnownToken {
  const known = KNOWN_TOKENS[mint];
  if (known) return known;
  return {
    sym: fallbackSym && fallbackSym.length <= 8 ? fallbackSym : mint.slice(0, 4),
    name: fallbackName && fallbackName.length > 2 ? fallbackName : mint.slice(0, 8),
    icon: `https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/${mint}/logo.png`,
  };
}

export function assetUrl(path: string) {
  if (!path) return null;
  if (path.startsWith("http://") || path.startsWith("https://") || path.startsWith("data:")) return path;
  try {
    if (typeof chrome !== "undefined" && chrome.runtime?.getURL) return chrome.runtime.getURL(path);
  } catch {
    /* preview / tests */
  }
  return path;
}
