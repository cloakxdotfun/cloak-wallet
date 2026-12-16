import { ScreenHead, Shell, formatAmt } from "./bits";

export type MoveProps = {
  direction: "toPrivate" | "toPublic";
  amount: string;
  available: string;
  busy?: string | null;
  error?: string | null;
  toast?: string | null;
  onDirection: (d: "toPrivate" | "toPublic") => void;
  onAmount: (v: string) => void;
  onMax: () => void;
  onConfirm: () => void;
  onBack: () => void;
};

export function WalletMove(props: MoveProps) {
  const toPrivate = props.direction === "toPrivate";
  return (
    <Shell toast={props.toast}>
      <div className="shell-body">
        <ScreenHead title="Move" onBack={props.busy ? undefined : props.onBack} />
        <p className="lead" style={{ marginTop: -2 }}>
          {toPrivate ? "Move SOL into your private balance inside the extension." : "Withdraw SOL back to your public balance."}
        </p>
        <div className="tabs" role="tablist" aria-label="Move direction">
          <button type="button" className={toPrivate ? "active private" : ""} onClick={() => props.onDirection("toPrivate")}>
            To private
          </button>
          <button type="button" className={!toPrivate ? "active" : ""} onClick={() => props.onDirection("toPublic")}>
            To public
          </button>
        </div>
        <div className="panel stack-tight">
          <div className="section-label">{toPrivate ? "From public" : "From private"}</div>
          <div className="balance-amount" style={{ fontSize: 26 }}>
            <span>{formatAmt(props.available)}</span>
            <span className="balance-unit">SOL</span>
          </div>
        </div>
        <div className="field">
          <label htmlFor="mamt">Amount</label>
          <div className="amount-row">
            <input id="mamt" className="amount-input" value={props.amount} onChange={(e) => props.onAmount(e.target.value)} placeholder="0.00" inputMode="decimal" disabled={!!props.busy} autoComplete="off" />
            <button className="max-btn" type="button" onClick={props.onMax} disabled={!!props.busy}>
              Max
            </button>
          </div>
        </div>
        {props.error ? <div className="err">{props.error}</div> : null}
        {props.busy ? <div className="status-bar busy">{props.busy}</div> : null}
        <div className="row" style={{ marginTop: "auto" }}>
          <button className="btn secondary" type="button" onClick={props.onBack} disabled={!!props.busy}>
            Back
          </button>
          <button className="btn" type="button" style={{ flex: 1 }} disabled={!!props.busy || !props.amount.trim()} onClick={props.onConfirm}>
            {props.busy ? "Working…" : toPrivate ? "Deposit" : "Withdraw"}
          </button>
        </div>
      </div>
    </Shell>
  );
}
