import { useState } from "react";
import type { AccountView, WalletState } from "../lib/protocol";
import { ScreenHead, Shell, shortAddr } from "./bits";
import { IconCopy } from "./icons";

export type ConnectedSite = { origin: string; address: string; connectedAt: number };

export type SettingsProps = {
  state: WalletState;
  sites: ConnectedSite[];
  toast?: string | null;
  error?: string | null;
  phrase?: string | null;
  onBack: () => void;
  onCopy: (text: string) => void;
  onSetActive: (id: string) => void;
  onAddAccount: () => void;
  onRename: (id: string, name: string) => void;
  onAutoLock: (minutes: number) => void;
  onRevealPhrase: (password: string) => Promise<void>;
  onHidePhrase: () => void;
  onDisconnect: (domain: string) => void;
  onLock: () => void;
  onOpenCloak: () => void;
};

function domainOf(origin: string) {
  try {
    return new URL(origin).hostname;
  } catch {
    return origin;
  }
}

export function WalletSettings(props: SettingsProps) {
  const [revealPw, setRevealPw] = useState("");
  const [showReveal, setShowReveal] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const accounts = props.state.accounts;
  const phraseWallet = props.state.hasPhrase && accounts.some((a) => a.kind === "hd");

  return (
    <Shell toast={props.toast}>
      <div className="shell-body">
        <ScreenHead title="Settings" onBack={props.onBack} />

        <div className="settings-card">
          <div className="section-label">Accounts</div>
          <div className="list">
            {accounts.map((account: AccountView) => (
              <div key={account.id} className={`list-row account-row${account.id === props.state.activeId ? " on" : ""}`}>
                <button
                  type="button"
                  className="account-pick"
                  onClick={() => props.onSetActive(account.id)}
                  aria-pressed={account.id === props.state.activeId}
                >
                  <div className="token-meta">
                    {renaming === account.id ? (
                      <input
                        className="rename-input"
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                        onBlur={() => {
                          props.onRename(account.id, renameValue.trim() || account.name);
                          setRenaming(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            (e.target as HTMLInputElement).blur();
                          }
                          if (e.key === "Escape") {
                            e.stopPropagation();
                            setRenaming(null);
                          }
                        }}
                        autoFocus
                      />
                    ) : (
                      <div className="token-sym">{account.name}</div>
                    )}
                    <div className="token-name mono">{shortAddr(account.address, 4, 4)}</div>
                  </div>
                  {account.id === props.state.activeId ? <span className="status-pill ok">Active</span> : null}
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Copy ${account.name} address`}
                  onClick={() => props.onCopy(account.address)}
                >
                  <IconCopy size={13} />
                </button>
                <button
                  type="button"
                  className="ghost-mini"
                  onClick={() => {
                    setRenaming(account.id);
                    setRenameValue(account.name);
                  }}
                >
                  Rename
                </button>
              </div>
            ))}
          </div>
          {phraseWallet ? (
            <button className="btn secondary btn-block" type="button" onClick={props.onAddAccount}>
              Add account
            </button>
          ) : null}
        </div>

        <div className="settings-card">
          <div className="section-label">Auto-lock</div>
          <div className="chip-row">
            {[1, 5, 15, 30, 60].map((min) => (
              <button
                key={min}
                type="button"
                className={`chip ${props.state.autoLockMin === min ? "on" : ""}`}
                onClick={() => props.onAutoLock(min)}
              >
                {min}m
              </button>
            ))}
            <button
              type="button"
              className={`chip ${props.state.autoLockMin === 0 ? "on" : ""}`}
              onClick={() => props.onAutoLock(0)}
            >
              Off
            </button>
          </div>
        </div>

        {props.state.hasPhrase ? (
          <div className="settings-card">
            <div className="section-label">Recovery phrase</div>
            {props.phrase ? (
              <>
                <div className="phrase-grid compact-phrase">
                  {props.phrase.split(/\s+/).map((word, i) => (
                    <div key={`${i}-${word}`} className="phrase-word">
                      <b>{i + 1}</b>
                      {word}
                    </div>
                  ))}
                </div>
                <div className="row">
                  <button className="btn secondary" type="button" style={{ flex: 1 }} onClick={() => props.onCopy(props.phrase!)}>
                    Copy
                  </button>
                  <button className="btn ghost" type="button" onClick={props.onHidePhrase}>
                    Hide
                  </button>
                </div>
              </>
            ) : (
              <form
                className="stack-tight"
                onSubmit={(e) => {
                  e.preventDefault();
                  void props.onRevealPhrase(revealPw).then(() => setRevealPw(""));
                }}
              >
                <p className="lead" style={{ fontSize: 12.5 }}>
                  Enter your password to view the phrase. Keep it offline.
                </p>
                <div className="field">
                  <label htmlFor="reveal-pw">Password</label>
                  <div className="password-field">
                    <input
                      id="reveal-pw"
                      type={showReveal ? "text" : "password"}
                      value={revealPw}
                      onChange={(e) => setRevealPw(e.target.value)}
                      autoComplete="current-password"
                    />
                    <button className="password-toggle" type="button" onClick={() => setShowReveal((v) => !v)}>
                      {showReveal ? "Hide" : "Show"}
                    </button>
                  </div>
                </div>
                <button className="btn secondary btn-block" type="submit" disabled={!revealPw}>
                  Reveal phrase
                </button>
              </form>
            )}
          </div>
        ) : null}

        <div className="settings-card">
          <div className="section-label">Connected sites</div>
          {props.sites.length === 0 ? <div className="empty">No connected sites</div> : null}
          <div className="list">
            {props.sites.map((site) => (
              <div key={site.origin} className="list-row">
                <div className="token-meta">
                  <div className="token-sym">{domainOf(site.origin)}</div>
                  <div className="token-name">{shortAddr(site.address, 4, 4)}</div>
                </div>
                <button className="ghost-mini" type="button" onClick={() => props.onDisconnect(domainOf(site.origin))}>
                  Disconnect
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="panel stack-tight">
          <div className="section-label">Protection</div>
          <p className="lead" style={{ fontSize: 12.5 }}>
            {props.state.protected
              ? "This wallet is protected. Unlock and send stay the same."
              : "Protection keys are created the next time you unlock."}
          </p>
          <div className="token-name">Version {props.state.version}</div>
        </div>

        {props.error ? <div className="err">{props.error}</div> : null}

        <div className="row footer-actions">
          <button className="btn secondary" type="button" style={{ flex: 1 }} onClick={props.onOpenCloak}>
            Open cloakx.fun
          </button>
          <button className="btn" type="button" style={{ flex: 1 }} onClick={props.onLock}>
            Lock wallet
          </button>
        </div>
      </div>
    </Shell>
  );
}
