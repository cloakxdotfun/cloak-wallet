import type { Network, TokenRow } from "./net";

export interface AccountView {
  id: string;
  name: string;
  kind: "hd" | "imported";
  address: string;
}

export interface WalletState {
  hasVault: boolean;
  unlocked: boolean;
  network: Network;
  autoLockMin: number;
  accounts: AccountView[];
  activeId: string | null;
  hasPhrase: boolean;
  version: string;
  cloakSignedIn: boolean;
  /** True when ML-DSA protection keys are present in the unlocked vault. */
  protected: boolean;
}

export type Request =
  | { type: "state" }
  | { type: "newPhrase" }
  | { type: "create"; phrase: string; password: string; replace?: boolean }
  | { type: "importKey"; key: string; password: string; replace?: boolean }
  | { type: "unlock"; password: string }
  | { type: "lock" }
  | { type: "revealPhrase"; password: string }
  | { type: "setAutoLock"; minutes: number }
  | { type: "setNetwork"; network: Network }
  | { type: "addAccount" }
  | { type: "renameAccount"; id: string; name: string }
  | { type: "setActive"; id: string }
  | { type: "balances" }
  | { type: "privateBalances" }
  | { type: "cachedBalances" }
  | { type: "classify"; to: string }
  | { type: "send"; from: "public" | "private"; mint: string; amount: string; to: string }
  | { type: "move"; direction: "toPrivate" | "toPublic"; mint: string; amount: string }
  | { type: "history" }
  | { type: "reviewCosts"; flow: "send" | "move"; from: "public" | "private"; direction?: "toPrivate" | "toPublic"; mint: string; amount: string; to?: string }
  | { type: "cloakLogin" }
  | { type: "cloakMe" }
  | { type: "resolveRecipient"; query: string }
  | { type: "suggestRecipients"; query: string }
  | { type: "approval"; id: string }
  | { type: "approvalDecision"; id: string; approve: boolean; addressChoice?: "main" | "fresh" }
  | { type: "sites" }
  | { type: "disconnectSite"; domain: string }
  | { type: "touch" }
  | { type: "privateAddress" }
  | { type: "openCloak"; path?: string };

export type Reply<T = unknown> = { ok: true; data: T } | { ok: false; error: string; code?: string };

export interface FeesView {
  networkFee: string;
  networkFeeNote: string;
  cloakNote?: string;
}

export interface PrivateView {
  rows: TokenRow[];
  address: string;
  status: "ready" | "syncing" | "error" | "unsigned";
  error?: string;
}

export interface CachedBalances {
  balances: TokenRow[] | null;
  privateBalances: PrivateView | null;
}

export interface Done {
  signature: string;
  url: string;
}

export interface HistoryItem {
  id: string;
  network: Network;
  account: string;
  kind: "sent" | "madePrivate" | "madePublic" | "received" | "slip" | "pay";
  balance: "public" | "private";
  who: string | null;
  amount: string;
  sym: string;
  at: number;
  status: "done" | "failed" | "pending";
  signature?: string;
  error?: string;
}

export interface RecipientView {
  kind: "seat" | "handle" | "address" | "unknown";
  label: string;
  seat?: string;
  handle?: string;
  address?: string;
  hasPrivateAccount?: boolean;
  raw: unknown;
}

/** Matches Cloak web `/api/v1/directory/suggest` items. */
export interface XSuggestion {
  id: string;
  handle: string;
  name: string;
  avatarUrl: string | null;
  verified: boolean;
  verifiedType?: "blue" | "business" | "government" | string | null;
  followers: number | null;
}
