/** Keep typed amounts numeric, with a single decimal point. */
export function sanitizeAmount(value: string, maxDecimals = 9): string {
  const cleaned = value.replace(/[^0-9.]/g, "");
  const dot = cleaned.indexOf(".");
  if (dot < 0) return cleaned.replace(/^0+(?=\d)/, "");
  const whole = cleaned.slice(0, dot).replace(/^0+(?=\d)/, "") || "0";
  const frac = cleaned.slice(dot + 1).replace(/\./g, "").slice(0, maxDecimals);
  return `${whole}.${frac}`;
}

export function amountError(amount: string, available: string, opts?: { reserve?: number; label?: string }): string | null {
  const raw = amount.trim().replace(/\.$/, "");
  if (!raw) return "Enter an amount.";
  if (!/^\d+(\.\d+)?$/.test(raw)) return "Enter a valid amount.";
  const value = Number(raw);
  const balance = Number(available);
  if (!Number.isFinite(value) || value <= 0) return "Enter an amount greater than zero.";
  if (Number.isFinite(balance) && value > balance) return `Not enough ${opts?.label ?? "balance"}.`;
  if (opts?.reserve && Number.isFinite(balance) && value > Math.max(0, balance - opts.reserve) && Math.abs(value - balance) < 1e-12) {
    return "Leave a little SOL for the network fee.";
  }
  return null;
}

export function maxSpendable(available: string, reserve = 0): string {
  const balance = Number(available);
  if (!Number.isFinite(balance) || balance <= 0) return "0";
  const left = Math.max(0, balance - reserve);
  if (left === 0) return "0";
  return left.toFixed(9).replace(/\.?0+$/, "") || "0";
}
