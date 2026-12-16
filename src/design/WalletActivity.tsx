import type { HistoryItem } from "../lib/protocol";
import { ScreenHead, Shell, ago, historyLabel, shortAddr } from "./bits";

export type ActivityProps = {
  history: HistoryItem[];
  toast?: string | null;
  onBack: () => void;
  onOpen?: (item: HistoryItem) => void;
};

export function WalletActivity(props: ActivityProps) {
  return (
    <Shell toast={props.toast}>
      <div className="shell-body">
        <ScreenHead title="Activity" onBack={props.onBack} />
        {props.history.length === 0 ? <div className="empty">No activity yet</div> : (
        <div className="list-card">
        <div className="list">
          {props.history.map((h) => {
            const clickable = Boolean(h.signature && props.onOpen);
            const body = (
              <>
                <div className="token-meta">
                  <div className="token-sym">
                    {historyLabel(h.kind)} · {h.amount} {h.sym}
                  </div>
                  <div className="token-name">
                    {h.who ? `${h.who.startsWith("@") ? h.who : shortAddr(h.who, 4, 4)} · ` : ""}
                    {ago(h.at)}
                  </div>
                </div>
                <div
                  className={`status-pill ${h.status === "done" ? "ok" : h.status === "failed" ? "bad" : h.status === "pending" ? "pending" : ""}`}
                >
                  {h.status === "done" ? "Confirmed" : h.status === "failed" ? "Failed" : h.status === "pending" ? "Pending" : h.status}
                </div>
              </>
            );
            return clickable ? (
              <button key={h.id} type="button" className="list-row list-btn" onClick={() => props.onOpen?.(h)}>
                {body}
              </button>
            ) : (
              <div key={h.id} className="list-row">
                {body}
              </div>
            );
          })}
        </div>
        </div>
        )}
      </div>
    </Shell>
  );
}
