export const TO_CONTENT = "cloak-wallet:to-content";
export const TO_PAGE = "cloak-wallet:to-page";
export const PORT_NAME = "cloak-provider";

export type ProviderMethod =
  | "connect"
  | "disconnect"
  | "signTransactions"
  | "signAndSendTransaction"
  | "signMessage"
  | "signIn";

export interface PageRequest {
  target: typeof TO_CONTENT;
  id: string;
  method: ProviderMethod;
  params: unknown;
}

export interface PageResponse {
  target: typeof TO_PAGE;
  id?: string;
  result?: unknown;
  error?: { message: string; code: number };
  event?: "accounts";
  accounts?: string[];
}

export const REJECTED = 4001;
export const UNAUTHORIZED = 4100;
export const INTERNAL = -32603;

export interface ConnectParams {
  silent?: boolean;
}
export interface SignTransactionsParams {
  transactions: string[];
}
export interface SignAndSendParams {
  transaction: string;
  options?: { skipPreflight?: boolean; maxRetries?: number };
}
export interface SignMessageParams {
  message: string;
}
export interface SignInParams {
  input?: Record<string, unknown>;
}
