import type { TokenRow } from "../lib/net";
import type { XSuggestion } from "../lib/protocol";
import { RecipientField } from "./RecipientField";
import { ScreenHead, Shell, TokenGlyph, formatAmt, shortAddr } from "./bits";
import { IconCheck, IconVerifiedX } from "./icons";

export type SendProps = {
  from: "public" | "private";
  to: string;
  selectedRecipient: XSuggestion | null;
  amount: string;
  mint: string;
  tokens: TokenRow[];
  step: "form" | "review" | "working" | "done" | "fail";
  fees?: { networkFee: string; networkFeeNote: string; cloakNote?: string };
  resultUrl?: string;
  error?: string | null;
  toast?: string | null;
  onChange: (patch: { to?: string; amount?: string; mint?: string; selectedRecipient?: XSuggestion | null }) => void;
  onMax: () => void;
  onReview: () => void;
  onConfirm: () => void;
  onBack: () => void;
  onSearchRecipients: (query: string) => Promise<XSuggestion[]>;
  onEnsureSession?: () => Promise<void>;
};

export function WalletSend(props: SendProps) {
  const token = props.tokens.find((t) => t.mint === props.mint) ?? props.tokens[0];
  const sym = token?.sym ?? "SOL";

  if (props.step === "done") {
    return (
      <Shell toast={props.toast}>
        <div className="shell-body shell-center">
          <div className="done-check pop-in">
            <IconCheck size={22} />
          </div>
          <div className="stack-tight" style={{ textAlign: "center" }}>
            <h2 className="h2">Sent</h2>
            <p className="lead">
              {formatAmt(props.amount)} {sym}
              {props.selectedRecipient ? ` to @${props.selectedRecipient.handle}` : ""} submitted.
            </p>
          </div>
          {props.resultUrl ? (
            <a href={props.resultUrl} target="_blank" rel="noreferrer">
              View on explorer
            </a>
          ) : null}
          <button className="btn btn-block" type="button" onClick={props.onBack}>
            Done
          </button>
        </div>
      </Shell>
    );
  }

  if (props.step === "review" || props.step === "working") {
    return (
      <Shell toast={props.toast}>
        <div className="shell-body">
          <ScreenHead title="Review" onBack={props.step === "working" ? undefined : props.onBack} />
          <div className="panel review-rows">
            <div>
              <div className="muted">From</div>
              <div>{props.from === "public" ? "Public balance" : "Private balance"}</div>
            </div>
            <div>
              <div className="muted">To</div>
              {props.selectedRecipient ? (
                <div className="row" style={{ gap: 10 }}>
                  <span className="recipient-avatar recipient-avatar-lg">
                    <span>{(props.selectedRecipient.name || props.selectedRecipient.handle).slice(0, 1).toUpperCase()}</span>
                    {props.selectedRecipient.avatarUrl ? (
                      <img src={props.selectedRecipient.avatarUrl} alt="" referrerPolicy="no-referrer" />
                    ) : null}
                  </span>
                  <div>
                    <div className="recipient-chip-name">
                      {props.selectedRecipient.name}
                      {props.selectedRecipient.verified ? (
                        <span className="verified" title="Verified on X">
                          <IconVerifiedX size={15} kind={props.selectedRecipient.verifiedType} />
                        </span>
                      ) : null}
                    </div>
                    <div className="faint">@{props.selectedRecipient.handle}</div>
                  </div>
                </div>
              ) : (
                <div className="mono" style={{ fontSize: 12.5 }}>
                  {props.to.startsWith("@") || props.to.includes(".") ? props.to : shortAddr(props.to, 6, 6)}
                </div>
              )}
            </div>
            <div>
              <div className="muted">Amount</div>
              <div className="row" style={{ gap: 8 }}>
                <TokenGlyph mint={token?.mint} sym={sym} icon={token?.icon} />
                <span>
                  {formatAmt(props.amount)} {sym}
                </span>
              </div>
            </div>
            {props.fees ? (
              <>
                <div>
                  <div className="muted">Network fee</div>
                  <div>{props.fees.networkFee}</div>
                </div>
                {props.fees.networkFeeNote ? <div className="field-hint">{props.fees.networkFeeNote}</div> : null}
                {props.fees.cloakNote ? <div className="field-hint">{props.fees.cloakNote}</div> : null}
              </>
            ) : null}
          </div>
          {props.error ? <div className="err">{props.error}</div> : null}
          {props.step === "working" ? <div className="status-bar busy">Sending…</div> : null}
          <div className="row footer-actions">
            <button className="btn secondary" type="button" onClick={props.onBack} disabled={props.step === "working"}>
              Back
            </button>
            <button className="btn" type="button" onClick={props.onConfirm} disabled={props.step === "working"} style={{ flex: 1 }}>
              {props.step === "working" ? "Sending…" : "Confirm"}
            </button>
          </div>
        </div>
      </Shell>
    );
  }

  return (
    <Shell toast={props.toast}>
      <div className="shell-body">
        <ScreenHead title={`Send · ${props.from}`} onBack={props.onBack} />
        <p className="lead lead-tight">Search an X @handle, Cloak Seat, or paste an address.</p>

        <RecipientField
          value={props.to}
          selected={props.selectedRecipient}
          onChange={(to, selectedRecipient) => props.onChange({ to, selectedRecipient })}
          onSearch={props.onSearchRecipients}
          onEnsureSession={props.onEnsureSession}
        />

        {props.tokens.length > 1 ? (
          <div className="field">
            <label htmlFor="mint">Token</label>
            <div className="token-select">
              <TokenGlyph mint={token?.mint} sym={sym} icon={token?.icon} />
              <select id="mint" value={props.mint} onChange={(e) => props.onChange({ mint: e.target.value })}>
                {props.tokens.map((t) => (
                  <option key={t.mint} value={t.mint}>
                    {t.sym} · {formatAmt(t.uiAmount)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : null}

        <div className="field">
          <div className="row-between">
            <label htmlFor="amount">Amount</label>
            <span className="field-hint">
              {formatAmt(token?.uiAmount ?? "0")} {sym} available
            </span>
          </div>
          <div className="amount-row">
            <input
              id="amount"
              className="amount-input"
              value={props.amount}
              onChange={(e) => props.onChange({ amount: e.target.value })}
              placeholder="0.00"
              inputMode="decimal"
              autoComplete="off"
            />
            <button className="max-btn" type="button" onClick={props.onMax}>
              Max
            </button>
          </div>
        </div>

        {props.error ? <div className="err">{props.error}</div> : null}

        <div className="row footer-actions">
          <button className="btn secondary" type="button" onClick={props.onBack}>
            Back
          </button>
          <button className="btn" type="button" onClick={props.onReview} style={{ flex: 1 }} disabled={!props.to.trim() || !props.amount.trim()}>
            Review
          </button>
        </div>
      </div>
    </Shell>
  );
}
