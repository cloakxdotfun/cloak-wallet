import { Brand, Shell } from "./bits";

export type ApproveProps = {
  origin: string;
  kind: string;
  detail: string;
  armed: boolean;
  error?: string | null;
  onApprove: (choice: "main" | "fresh") => void;
  onReject: () => void;
};

function kindLabel(kind: string) {
  switch (kind) {
    case "connect":
      return "Connect";
    case "signMessage":
      return "Sign message";
    case "signTransaction":
      return "Sign transaction";
    case "signAndSendTransaction":
      return "Sign & send";
    case "signIn":
      return "Sign in";
    default:
      return kind;
  }
}

export function WalletApprove(props: ApproveProps) {
  let host = props.origin;
  try {
    host = new URL(props.origin).host || props.origin;
  } catch {
    /* keep */
  }

  return (
    <Shell>
      <div className="shell-body">
        <Brand />
        <div className="stack-tight">
          <h1 className="h1" style={{ fontSize: 20 }}>
            {kindLabel(props.kind)}
          </h1>
          <p className="lead">{host} is requesting approval.</p>
        </div>
        <div className="panel stack">
          <div>
            <div className="section-label">Site</div>
            <div className="mono" style={{ fontSize: 12, marginTop: 4 }}>
              {props.origin}
            </div>
          </div>
          <div>
            <div className="section-label">Details</div>
            <div className="approve-detail" style={{ marginTop: 6 }}>
              {props.detail || "No extra details."}
            </div>
          </div>
        </div>
        {!props.armed ? <div className="status-bar">Move your pointer here to enable approval.</div> : null}
        {props.error ? <div className="err">{props.error}</div> : null}
        <div className="row" style={{ marginTop: "auto" }}>
          <button className="btn secondary" type="button" onClick={props.onReject}>
            Reject
          </button>
          <button className="btn" type="button" disabled={!props.armed} onClick={() => props.onApprove("main")} style={{ flex: 1 }}>
            Approve
          </button>
        </div>
        {props.kind === "connect" ? (
          <button className="btn ghost btn-block" type="button" disabled={!props.armed} onClick={() => props.onApprove("fresh")}>
            Connect a site-only address
          </button>
        ) : null}
      </div>
    </Shell>
  );
}
