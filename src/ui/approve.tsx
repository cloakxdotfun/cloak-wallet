import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { WalletApprove } from "../design/WalletApprove";
import { bg } from "./bg";
import "./base.css";

function App() {
  const id = location.hash.replace(/^#/, "");
  const [req, setReq] = useState<{ origin: string; kind: string; detail: string } | null>(null);
  const [armed, setArmed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    void bg<{ origin: string; kind: string; detail: string } | null>({ type: "approval", id })
      .then((r) => setReq(r))
      .catch((e: Error) => setError(e.message));
    const t0 = Date.now();
    const onMove = () => {
      if (Date.now() - t0 < 800) return;
      if (document.hasFocus()) setArmed(true);
    };
    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  }, [id]);

  useEffect(() => {
    const onUnload = () => {
      if (!id) return;
      void bg({ type: "approvalDecision", id, approve: false }).catch(() => undefined);
    };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, [id]);

  if (!req) return <div className="loading-shell">{error ?? "Loading…"}</div>;

  return (
    <WalletApprove
      origin={req.origin}
      kind={req.kind}
      detail={req.detail}
      armed={armed}
      error={error}
      onReject={() => {
        void bg({ type: "approvalDecision", id, approve: false }).finally(() => window.close());
      }}
      onApprove={(choice) => {
        void bg({ type: "approvalDecision", id, approve: true, addressChoice: choice })
          .then(() => window.close())
          .catch((e: Error) => setError(e.message));
      }}
    />
  );
}

createRoot(document.getElementById("root")!).render(<App />);
