import { useState } from "react";
import { Brand, Shell } from "./bits";
import { CloakMark, IconCheck } from "./icons";

export type OnboardStep = "welcome" | "backup" | "quiz" | "password" | "import" | "done";

export type OnboardingProps = {
  step: OnboardStep;
  phrase: string;
  quizIndex: number;
  quizWord: string;
  password: string;
  confirm: string;
  importText: string;
  mode: "create" | "import";
  error?: string | null;
  busy?: boolean;
  /** Toolbar popup (360×600) instead of a full browser tab. */
  compact?: boolean;
  onMode: (m: "create" | "import") => void;
  /** Optional create/import choice from the welcome screen (avoids stale mode state). */
  onNext: (choice?: "create" | "import") => void;
  onBack: () => void;
  onQuiz: (word: string) => void;
  onPassword: (password: string, confirm: string) => void;
  onImportText: (v: string) => void;
  onCreate: () => void;
  onImport: () => void;
  onDone?: () => void;
  onCopyPhrase?: () => void;
};

const STEP_ORDER: OnboardStep[] = ["welcome", "backup", "quiz", "password", "done"];
const IMPORT_ORDER: OnboardStep[] = ["welcome", "import", "password", "done"];

function progress(step: OnboardStep, mode: "create" | "import") {
  const order = mode === "import" ? IMPORT_ORDER : STEP_ORDER;
  const idx = Math.max(0, order.indexOf(step));
  return order.map((_, i) => i <= idx);
}

export function WalletOnboarding(props: OnboardingProps) {
  const [copied, setCopied] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const words = props.phrase.split(/\s+/).filter(Boolean);
  const bars = progress(props.step, props.mode);
  const compact = !!props.compact;
  const titleSize = compact ? 18 : 22;

  const body = (
    <>
      <div className="row-between">
        <Brand wordmark size={compact ? "sm" : props.step === "welcome" || props.step === "done" ? "lg" : "sm"} />
        {props.step !== "welcome" && props.step !== "done" ? (
          <div className="steps" aria-hidden style={{ width: 88 }}>
            {bars.map((on, i) => (
              <i key={i} className={on ? "on" : ""} />
            ))}
          </div>
        ) : null}
      </div>

      {props.step === "welcome" && (
        <>
          <div className="welcome-hero">
            <h1 className="h1" style={compact ? { fontSize: 22 } : undefined}>
              Public and private Solana balances.
            </h1>
            <p className="lead">Send, receive, and connect to Solana apps. Your keys stay in this extension.</p>
          </div>
          <button className="btn btn-block" type="button" onClick={() => props.onNext("create")}>
            Create a new wallet
          </button>
          <button className="btn secondary btn-block" type="button" onClick={() => props.onNext("import")}>
            Import existing wallet
          </button>
        </>
      )}

      {props.step === "backup" && (
        <>
          <div className="stack-tight">
            <h1 className="h1" style={{ fontSize: titleSize }}>
              Save your recovery phrase
            </h1>
            <p className="lead">Write these words down offline. Cloak cannot reset them for you.</p>
          </div>
          <div className="phrase-grid">
            {words.map((w, i) => (
              <div key={`${i}-${w}`} className="phrase-word">
                <b>{i + 1}</b>
                {w}
              </div>
            ))}
          </div>
          {props.onCopyPhrase ? (
            <button
              className="btn secondary btn-block"
              type="button"
              onClick={() => {
                props.onCopyPhrase?.();
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1400);
              }}
            >
              {copied ? "Copied" : "Copy phrase"}
            </button>
          ) : null}
          <button className="btn btn-block" type="button" onClick={() => props.onNext()}>
            I’ve saved it
          </button>
          <button className="btn ghost btn-block" type="button" onClick={props.onBack}>
            Back
          </button>
        </>
      )}

      {props.step === "quiz" && (
        <>
          <div className="stack-tight">
            <h1 className="h1" style={{ fontSize: titleSize }}>
              Confirm word #{props.quizIndex + 1}
            </h1>
            <p className="lead">Enter the word in that position to verify your backup.</p>
          </div>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              if (props.quizWord.trim()) props.onNext();
            }}
          >
            <div className="field">
              <label htmlFor="quiz">Word</label>
              <input id="quiz" value={props.quizWord} onChange={(e) => props.onQuiz(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} autoFocus />
            </div>
            {props.error ? <div className="err">{props.error}</div> : null}
            <button className="btn btn-block" type="submit" disabled={!props.quizWord.trim()}>
              Continue
            </button>
            <button className="btn ghost btn-block" type="button" onClick={props.onBack}>
              Back
            </button>
          </form>
        </>
      )}

      {props.step === "password" && (
        <>
          <div className="stack-tight">
            <h1 className="h1" style={{ fontSize: titleSize }}>
              Set a password
            </h1>
            <p className="lead">Unlocks Cloak Wallet on this device only. At least 8 characters.</p>
          </div>
          <div className="field">
            <label htmlFor="pw">Password</label>
            <div className="password-field">
              <input
                id="pw"
                type={showPassword ? "text" : "password"}
                value={props.password}
                onChange={(e) => props.onPassword(e.target.value, props.confirm)}
                autoComplete="new-password"
              />
              <button className="password-toggle" type="button" onClick={() => setShowPassword((v) => !v)}>
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>
          <div className="field">
            <label htmlFor="pw2">Confirm</label>
            <input
              id="pw2"
              type={showPassword ? "text" : "password"}
              value={props.confirm}
              onChange={(e) => props.onPassword(props.password, e.target.value)}
              autoComplete="new-password"
            />
          </div>
          {props.error ? <div className="err">{props.error}</div> : null}
          <button
            className="btn btn-block"
            type="button"
            disabled={props.busy}
            onClick={props.mode === "create" ? props.onCreate : props.onImport}
          >
            {props.busy ? (props.mode === "create" ? "Creating…" : "Importing…") : props.mode === "create" ? "Create wallet" : "Import wallet"}
          </button>
          <button className="btn ghost btn-block" type="button" onClick={props.onBack} disabled={props.busy}>
            Back
          </button>
        </>
      )}

      {props.step === "import" && (
        <>
          <div className="stack-tight">
            <h1 className="h1" style={{ fontSize: titleSize }}>
              Import wallet
            </h1>
            <p className="lead">Paste a 12/24-word recovery phrase or a Solana private key.</p>
          </div>
          <div className="field">
            <label htmlFor="imp">Phrase or key</label>
            <textarea id="imp" rows={compact ? 3 : 4} value={props.importText} onChange={(e) => props.onImportText(e.target.value)} spellCheck={false} />
          </div>
          <button className="btn btn-block" type="button" onClick={() => props.onNext()} disabled={!props.importText.trim()}>
            Continue
          </button>
          <button className="btn ghost btn-block" type="button" onClick={props.onBack}>
            Back
          </button>
        </>
      )}

      {props.step === "done" && (
        <>
          <div className="unlock-mark" style={{ marginTop: compact ? 8 : 12 }}>
            <CloakMark size={26} />
          </div>
          <div className="done-check" style={{ margin: 0 }}>
            <IconCheck size={22} />
          </div>
          <div className="stack-tight">
            <h1 className="h1" style={{ fontSize: titleSize }}>
              You’re ready
            </h1>
            <p className="lead">
              {compact ? "Your wallet is set up. Start with public or private balances." : "Open Cloak Wallet from the toolbar to send, receive, and move privately."}
            </p>
          </div>
          <button
            className="btn btn-block"
            type="button"
            onClick={() => {
              if (props.onDone) props.onDone();
              else window.close();
            }}
          >
            {compact ? "Open wallet" : "Close this tab"}
          </button>
        </>
      )}

      {props.error && props.step !== "quiz" && props.step !== "password" ? <div className="err">{props.error}</div> : null}
    </>
  );

  if (compact) {
    return (
      <Shell>
        <div className="shell-body">{body}</div>
      </Shell>
    );
  }

  return (
    <div className="shell-page">
      <div className="page-body">{body}</div>
    </div>
  );
}
