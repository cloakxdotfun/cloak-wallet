import { useMemo, useState } from "react";
import { qrModules } from "../lib/qr";
import { ScreenHead, Shell } from "./bits";
import { IconCopy } from "./icons";

function AddressQr({ value }: { value: string }) {
  const modules = useMemo(() => {
    try {
      return qrModules(value);
    } catch {
      return null;
    }
  }, [value]);
  if (!modules) return null;
  const quiet = 4;
  const size = modules.length + quiet * 2;
  return (
    <svg className="address-qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Address QR code">
      <rect width={size} height={size} fill="#fff" />
      {modules.flatMap((row, r) =>
        row.map((on, c) => (on ? <rect key={`${r}-${c}`} x={c + quiet} y={r + quiet} width={1} height={1} fill="#111" /> : null)),
      )}
    </svg>
  );
}

export type ReceiveProps = {
  address: string;
  privateAddress?: string | null;
  balance: "public" | "private";
  toast?: string | null;
  onCopy: (text: string) => void;
  onBack: () => void;
};

export function WalletReceive(props: ReceiveProps) {
  const [tab, setTab] = useState<"public" | "private">(props.balance);
  const showPrivate = tab === "private";
  const shown = showPrivate ? props.privateAddress || "" : props.address;
  return (
    <Shell toast={props.toast}>
      <div className="shell-body">
        <ScreenHead title="Receive" onBack={props.onBack} />
        <div className="tabs" role="tablist" aria-label="Receive address">
          <button type="button" role="tab" aria-selected={!showPrivate} className={!showPrivate ? "active" : ""} onClick={() => setTab("public")}>
            Public
          </button>
          <button type="button" role="tab" aria-selected={showPrivate} className={showPrivate ? "active private" : ""} onClick={() => setTab("private")}>
            Private
          </button>
        </div>
        <p className="lead" style={{ marginTop: -2 }}>
          {showPrivate
            ? "Private address for deposits into your private balance. Share only with people you trust."
            : "Public Solana address. Send only assets you trust."}
        </p>
        <div className="panel stack address-panel">
          <div className="section-label">{showPrivate ? "Private address" : "Public address"}</div>
          {shown ? <AddressQr value={shown} /> : null}
          <div className="mono">
            {shown || (showPrivate ? "Private address isn’t ready yet. Sign in to Cloak, then open Receive again." : "No address")}
          </div>
        </div>
        <button className="btn btn-block" type="button" onClick={() => props.onCopy(shown)} disabled={!shown}>
          <IconCopy size={14} />
          Copy address
        </button>
        <button className="btn ghost btn-block" type="button" onClick={props.onBack}>
          Done
        </button>
      </div>
    </Shell>
  );
}
