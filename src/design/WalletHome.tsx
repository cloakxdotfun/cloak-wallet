import { useState } from "react";
import type { HistoryItem, PrivateView, WalletState } from "../lib/protocol";
import { SHOW_DEVNET, type TokenRow } from "../lib/net";
import { Brand, Shell, TokenGlyph, ago, formatAmt, historyLabel, shortAddr } from "./bits";
import { IconCopy, IconLock, IconMove, IconReceive, IconRefresh, IconSend, IconSettings } from "./icons";

export type HomeProps = {
  state: WalletState;
  balance: "public" | "private";
  onBalance: (v: "public" | "private") => void;
  tokens: TokenRow[];
  privateView: PrivateView | null;
  history: HistoryItem[];
  busy?: string | null;
  error?: string | null;
  toast?: string | null;
  onRefresh: () => void;
  onSend: () => void;
  onReceive: () => void;
  onMove: () => void;
  onLock: () => void;
  onCloakLogin: () => void;
  onOpenCloak: () => void;
  onNetwork: (n: "mainnet" | "devnet") => void;
  onCopyAddress: () => void;
  onSettings: () => void;
  onActivity: () => void;
  onSelectToken?: (mint: string) => void;
  onSetActive?: (id: string) => void;
};

export function WalletHome(props: HomeProps) {
  const active = props.state.accounts.find((a) => a.id === props.state.activeId);
  const address = active?.address ?? "";
  const rows = props.balance === "public" ? props.tokens : (props.privateView?.rows ?? []);
  const sol = rows.find((t) => t.sym === "SOL")?.uiAmount ?? "0";
  const priv = props.privateView;
  const unsigned = props.balance === "private" && priv?.status === "unsigned";
  const syncing = props.balance === "private" && (priv?.status === "syncing" || (!priv && !!props.busy));
  const [accountsOpen, setAccountsOpen] = useState(false);
  const shownAddress = props.balance === "private" ? priv?.address || "" : address;

  return (
    <Shell toast={props.toast}>
      <div className="shell-body">
        <div className="topbar">
          <Brand />
          <div className="topbar-actions">
            {SHOW_DEVNET ? (
              <select
                className="net-chip"
                value={props.state.network}
                onChange={(e) => props.onNetwork(e.target.value as "mainnet" | "devnet")}
                aria-label="Network"
              >
                <option value="mainnet">Mainnet</option>
                <option value="devnet">Devnet</option>
              </select>
            ) : (
              <span className="net-chip net-static">Mainnet</span>
            )}
            <button
              className={`icon-btn${props.busy ? " spin" : ""}`}
              type="button"
              onClick={props.onRefresh}
              aria-label="Refresh"
              title="Refresh"
            >
              <IconRefresh />
            </button>
            <button className="icon-btn" type="button" onClick={props.onSettings} aria-label="Settings" title="Settings">
              <IconSettings />
            </button>
            <button className="icon-btn" type="button" onClick={props.onLock} aria-label="Lock" title="Lock">
              <IconLock />
            </button>
          </div>
        </div>

        <div className="tabs" role="tablist" aria-label="Balance type">
          <button
            type="button"
            role="tab"
            aria-selected={props.balance === "public"}
            className={props.balance === "public" ? "active" : ""}
            onClick={() => props.onBalance("public")}
          >
            Public
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={props.balance === "private"}
            className={props.balance === "private" ? "active private" : ""}
            onClick={() => props.onBalance("private")}
          >
            Private
          </button>
        </div>

        <div className="balance-hero">
          <div className="section-label" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span>{props.balance === "public" ? "Public balance" : "Private balance"}</span>
            {props.state.protected ? (
              <span className="protect-chip" title="Protected by Cloak">
                Protected
              </span>
            ) : null}
          </div>
          {active?.name ? (
            <div className="account-switch">
              <button
                className="account-kicker"
                type="button"
                aria-expanded={accountsOpen}
                aria-haspopup="listbox"
                onClick={() => setAccountsOpen((open) => !open)}
              >
                {active.name}
              </button>
              {accountsOpen ? (
                <div className="account-menu" role="listbox" aria-label="Accounts">
                  {props.state.accounts.map((account) => (
                    <button
                      key={account.id}
                      type="button"
                      role="option"
                      aria-selected={account.id === props.state.activeId}
                      className={account.id === props.state.activeId ? "on" : ""}
                      onClick={() => {
                        setAccountsOpen(false);
                        if (account.id !== props.state.activeId) props.onSetActive?.(account.id);
                      }}
                    >
                      <span>{account.name}</span>
                      <span className="mono">{shortAddr(account.address, 4, 4)}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    className="account-menu-manage"
                    onClick={() => {
                      setAccountsOpen(false);
                      props.onSettings();
                    }}
                  >
                    Manage accounts
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
          <div className={`balance-amount${syncing ? " is-syncing" : ""}`}>
            <span>{syncing ? "—" : formatAmt(sol)}</span>
            <span className="balance-unit">SOL</span>
          </div>
          <button
            className="address-chip"
            type="button"
            onClick={props.onCopyAddress}
            title={props.balance === "private" ? "Copy private address" : "Copy address"}
          >
            <span className="mono">
              {shownAddress ? shortAddr(shownAddress, 4, 4) : props.balance === "private" ? "Private address" : ""}
            </span>
            <IconCopy size={13} />
          </button>
        </div>

        {unsigned ? (
          <div className="panel-callout">
            <div className="h2" style={{ fontSize: 14 }}>
              Connect private balance
            </div>
            <p className="lead" style={{ fontSize: 12.5 }}>
              Sign in once. Sync and proofs stay inside this extension.
            </p>
            <button className="btn btn-block" type="button" onClick={props.onCloakLogin}>
              Sign in to Cloak
            </button>
          </div>
        ) : null}

        {props.balance === "private" && priv?.error ? <div className="err">{priv.error}</div> : null}

        <div className="actions">
          <button className="action" type="button" onClick={props.onSend}>
            <span className="action-icon">
              <IconSend size={15} />
            </span>
            <span>Send</span>
          </button>
          <button className="action" type="button" onClick={props.onReceive}>
            <span className="action-icon">
              <IconReceive size={15} />
            </span>
            <span>Receive</span>
          </button>
          <button className="action" type="button" onClick={props.onMove}>
            <span className="action-icon">
              <IconMove size={15} />
            </span>
            <span>Move</span>
          </button>
        </div>

        <div className="home-block">
          <div className="section-label">Tokens</div>
          <div className="list-card">
          <div className="list">
            {rows.length === 0 && !syncing ? <div className="empty">No tokens yet</div> : null}
            {syncing && rows.length === 0 ? <div className="empty">Syncing private balances…</div> : null}
            {rows.map((t, i) => (
              <button
                key={t.mint}
                type="button"
                className="list-row list-btn"
                style={{ animationDelay: `${i * 40}ms` }}
                onClick={() => props.onSelectToken?.(t.mint)}
              >
                <TokenGlyph mint={t.mint} sym={t.sym} icon={t.icon} />
                <div className="token-meta">
                  <div className="token-sym">{t.sym}</div>
                  <div className="token-name">{t.name || t.sym}</div>
                </div>
                <div className="token-amt">{formatAmt(t.uiAmount)}</div>
              </button>
            ))}
          </div>
          </div>
        </div>

        <div className="home-block">
          <div className="row-between">
            <div className="section-label">Activity</div>
            {props.history.length > 0 ? (
              <button className="text-link" type="button" onClick={props.onActivity}>
                See all
              </button>
            ) : null}
          </div>
          <div className="list-card">
          <div className="list">
            {props.history.length === 0 ? <div className="empty">No activity yet</div> : null}
            {props.history.slice(0, 4).map((h) => (
              <button key={h.id} type="button" className="list-row list-btn" onClick={props.onActivity}>
                <div className="token-meta">
                  <div className="token-sym">
                    {historyLabel(h.kind)} · {h.amount} {h.sym}
                  </div>
                  <div className="token-name">{ago(h.at)}</div>
                </div>
                <div
                  className={`status-pill ${h.status === "done" ? "ok" : h.status === "failed" ? "bad" : h.status === "pending" ? "pending" : ""}`}
                >
                  {h.status === "done" ? "Confirmed" : h.status === "failed" ? "Failed" : h.status === "pending" ? "Pending" : h.status}
                </div>
              </button>
            ))}
          </div>
          </div>
        </div>

        {props.error ? <div className="err">{props.error}</div> : null}
        {props.busy ? <div className="status-bar busy">{props.busy}</div> : null}

        <div className="footer-quiet">
          <button type="button" onClick={props.onOpenCloak}>
            cloakx.fun
          </button>
        </div>
      </div>
    </Shell>
  );
}
