import { useState, type ReactNode } from "react";
import { assetUrl, tokenMeta } from "../lib/tokens";
import { CloakMark, IconBack } from "./icons";

export function Brand({ size = "sm", wordmark = true }: { size?: "sm" | "lg"; wordmark?: boolean }) {
  if (wordmark) {
    return (
      <div className={`brand brand-word ${size === "lg" ? "brand-lg" : ""}`} aria-label="Cloak">
        <img src="brand/cloak-wordmark.svg" alt="Cloak" className="brand-wordmark" />
      </div>
    );
  }
  return (
    <div className={`brand ${size === "lg" ? "brand-lg" : ""}`} aria-label="Cloak">
      <CloakMark size={size === "lg" ? 28 : 18} className="brand-mark-svg" />
      <span>Cloak</span>
    </div>
  );
}

export function Shell({ children, toast }: { children: ReactNode; toast?: string | null }) {
  return (
    <div className="shell">
      {children}
      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}

export function ScreenHead({ title, onBack, trailing }: { title: string; onBack?: () => void; trailing?: ReactNode }) {
  return (
    <div className="screen-head">
      {onBack ? (
        <button className="icon-btn" type="button" onClick={onBack} aria-label="Back">
          <IconBack />
        </button>
      ) : (
        <span className="icon-btn-spacer" aria-hidden />
      )}
      <h2 className="h2">{title}</h2>
      {trailing ?? <span className="icon-btn-spacer" aria-hidden />}
    </div>
  );
}

export function shortAddr(address: string, left = 4, right = 4) {
  if (!address) return "";
  if (address.length <= left + right + 1) return address;
  return `${address.slice(0, left)}…${address.slice(-right)}`;
}

export function formatAmt(v: string | number) {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return String(v);
  if (n === 0) return "0";
  if (Math.abs(n) < 0.001) return n.toPrecision(2);
  return n.toLocaleString("en-US", { maximumFractionDigits: n < 1 ? 6 : 4 });
}

export function ago(at: number) {
  const s = Math.max(0, (Date.now() - at) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 172800) return "Yesterday";
  return new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function historyLabel(kind: string) {
  switch (kind) {
    case "sent":
      return "Sent";
    case "received":
      return "Received";
    case "madePrivate":
      return "To private";
    case "madePublic":
      return "To public";
    case "slip":
      return "Slip";
    case "pay":
      return "Paid";
    default:
      return kind;
  }
}

export function TokenGlyph({ mint, sym, icon }: { mint?: string; sym: string; icon?: string | null }) {
  const [failed, setFailed] = useState(false);
  const meta = mint ? tokenMeta(mint, sym) : null;
  const src = !failed ? icon || (meta?.icon ? assetUrl(meta.icon) : null) : null;
  const label = (sym || meta?.sym || "?").slice(0, 2).toUpperCase();
  const tone = (sym || "").toUpperCase() === "SOL" ? "sol" : ["USDC", "USDT"].includes((sym || "").toUpperCase()) ? "usd" : "generic";

  return (
    <div className={`token-glyph tone-${tone}`}>
      <span>{label}</span>
      {src ? <img src={src} alt="" onError={() => setFailed(true)} /> : null}
    </div>
  );
}
