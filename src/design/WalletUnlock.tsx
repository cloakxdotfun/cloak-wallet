import { useEffect, useRef, useState } from "react";
import { Shell } from "./bits";
import { CloakMark } from "./icons";

export type UnlockProps = {
  password: string;
  error?: string | null;
  busy?: boolean;
  onPassword: (v: string) => void;
  onUnlock: () => void;
};

export function WalletUnlock(props: UnlockProps) {
  const ref = useRef<HTMLInputElement>(null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    ref.current?.focus();
  }, []);

  return (
    <Shell>
      <div className="shell-body" style={{ justifyContent: "center" }}>
        <div className="unlock-hero">
          <div className="unlock-mark">
            <CloakMark size={26} />
          </div>
          <div className="stack-tight">
            <h1 className="h1" style={{ fontSize: 22 }}>
              Unlock Cloak
            </h1>
            <p className="lead">Enter your password to open this wallet.</p>
          </div>
        </div>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            if (!props.busy) props.onUnlock();
          }}
        >
          <div className="field">
            <label htmlFor="pw">Password</label>
            <div className="password-field">
              <input
                ref={ref}
                id="pw"
                type={show ? "text" : "password"}
                value={props.password}
                onChange={(e) => props.onPassword(e.target.value)}
                autoComplete="current-password"
              />
              <button className="password-toggle" type="button" onClick={() => setShow((v) => !v)}>
                {show ? "Hide" : "Show"}
              </button>
            </div>
          </div>
          {props.error ? <div className="err">{props.error}</div> : null}
          <button className="btn btn-block" type="submit" disabled={props.busy || !props.password}>
            {props.busy ? "Unlocking…" : "Unlock"}
          </button>
        </form>
      </div>
    </Shell>
  );
}
