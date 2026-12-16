/** Validate a custom Solana RPC URL before it is saved. */
export function normalizeRpcUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error("Enter a valid HTTPS RPC URL.");
  }
  if (url.protocol !== "https:") throw new Error("RPC URL must use HTTPS.");
  if (url.username || url.password) throw new Error("RPC URL must not include a username or password.");
  return url.toString();
}
