import { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { WalletActivity } from "../design/WalletActivity";
import { WalletHome } from "../design/WalletHome";
import { WalletMove } from "../design/WalletMove";
import { WalletReceive } from "../design/WalletReceive";
import { WalletSend } from "../design/WalletSend";
import { WalletSettings, type ConnectedSite } from "../design/WalletSettings";
import { WalletUnlock } from "../design/WalletUnlock";
import { CloakMark } from "../design/icons";
import { amountError, maxSpendable, sanitizeAmount } from "../lib/amount";
import { SOL_MINT, explorerTx, type TokenRow } from "../lib/net";
import type { CachedBalances, FeesView, HistoryItem, PrivateView, WalletState, XSuggestion } from "../lib/protocol";
import { isSolAddress } from "../lib/solana";
import { OnboardingFlow } from "./OnboardingFlow";
import { bg } from "./bg";
import "./base.css";

type Screen = "home" | "send" | "receive" | "move" | "unlock" | "onboard" | "settings" | "activity";

function App() {
  const [state, setState] = useState<WalletState | null>(null);
  const [screen, setScreen] = useState<Screen>("home");
  const [balance, setBalance] = useState<"public" | "private">("public");
  const [tokens, setTokens] = useState<TokenRow[]>([]);
  const [privateView, setPrivateView] = useState<PrivateView | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [password, setPassword] = useState("");
  const [to, setTo] = useState("");
  const [selectedRecipient, setSelectedRecipient] = useState<XSuggestion | null>(null);
  const [amount, setAmount] = useState("");
  const [mint, setMint] = useState(SOL_MINT);
  const [sendStep, setSendStep] = useState<"form" | "review" | "working" | "done" | "fail">("form");
  const [fees, setFees] = useState<FeesView | undefined>();
  const [resultUrl, setResultUrl] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [moveDir, setMoveDir] = useState<"toPrivate" | "toPublic">("toPrivate");
  const [toast, setToast] = useState<string | null>(null);
  const [sites, setSites] = useState<ConnectedSite[]>([]);
  const [phrase, setPhrase] = useState<string | null>(null);
  const [privateAddress, setPrivateAddress] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  function flash(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 1600);
  }

  async function copyText(text: string) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      flash("Copied");
    } catch {
      flash("Couldn’t copy");
    }
  }

  async function refresh(s?: WalletState) {
    const st = s ?? (await bg<WalletState>({ type: "state" }));
    setState(st);
    if (!st.hasVault) {
      setScreen("onboard");
      return;
    }
    if (!st.unlocked) {
      setScreen("unlock");
      return;
    }
    setScreen((cur) => (cur === "onboard" || cur === "unlock" ? "home" : cur));
    setPhrase(null);
    try {
      const cached = await bg<CachedBalances>({ type: "cachedBalances" });
      if (cached.balances?.length) setTokens(cached.balances);
      if (cached.privateBalances) setPrivateView(cached.privateBalances);
    } catch {
      /* first paint can wait for the live refresh */
    }
    setBusy("Updating…");
    try {
      const [b, p, h] = await Promise.all([
        bg<TokenRow[]>({ type: "balances" }),
        bg<PrivateView>({ type: "privateBalances" }).catch(() => null),
        bg<HistoryItem[]>({ type: "history" }),
      ]);
      setTokens(b);
      setPrivateView(p);
      setHistory(h);
      setError(null);
    } catch (e) {
      const message = e instanceof Error ? e.message : "Failed to load";
      if (/locked/i.test(message)) {
        setScreen("unlock");
        return;
      }
      setError(message);
    } finally {
      setBusy(null);
    }
  }

  useEffect(() => {
    void refresh();
    const onActivity = () => void bg({ type: "touch" });
    const onKey = (e: KeyboardEvent) => {
      onActivity();
      if (e.key !== "Escape") return;
      setScreen((cur) => (cur === "send" || cur === "receive" || cur === "move" || cur === "settings" || cur === "activity" ? "home" : cur));
    };
    const onFocus = () => {
      void bg<WalletState>({ type: "state" })
        .then((st) => {
          setState(st);
          if (st.hasVault && !st.unlocked) setScreen("unlock");
        })
        .catch(() => undefined);
    };
    window.addEventListener("pointerdown", onActivity);
    window.addEventListener("keydown", onKey);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("pointerdown", onActivity);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  const sendTokens = useMemo(() => {
    const rows = balance === "public" ? tokens : (privateView?.rows ?? []);
    return rows.length ? rows : [{ mint: SOL_MINT, sym: "SOL", name: "Solana", amount: "0", decimals: 9, uiAmount: "0", icon: null }];
  }, [balance, tokens, privateView]);

  const moveAvailable = useMemo(() => {
    const rows = moveDir === "toPrivate" ? tokens : (privateView?.rows ?? []);
    return rows.find((t) => t.mint === SOL_MINT || t.sym === "SOL")?.uiAmount ?? "0";
  }, [moveDir, tokens, privateView]);

  const address = state?.accounts.find((a) => a.id === state.activeId)?.address ?? "";

  if (!state) {
    return (
      <div className="loading-shell">
        <div>
          <div className="unlock-mark">
            <CloakMark size={26} />
          </div>
          <div className="loading-dot" />
          <div>Loading Cloak…</div>
        </div>
      </div>
    );
  }

  if (screen === "onboard" || !state.hasVault) {
    return (
      <OnboardingFlow
        compact
        onComplete={() => {
          void refresh();
        }}
      />
    );
  }

  if (screen === "unlock") {
    return (
      <WalletUnlock
        password={password}
        error={error}
        busy={unlockBusy}
        onPassword={setPassword}
        onUnlock={() => {
          setUnlockBusy(true);
          setError(null);
          void bg<WalletState>({ type: "unlock", password })
            .then((st) => {
              setPassword("");
              setScreen("home");
              return refresh(st);
            })
            .catch((e: Error) => setError(e.message))
            .finally(() => setUnlockBusy(false));
        }}
      />
    );
  }

  if (screen === "receive") {
    return (
      <WalletReceive
        address={address}
        privateAddress={privateAddress ?? privateView?.address ?? null}
        balance={balance}
        toast={toast}
        onCopy={(text) => void copyText(text)}
        onBack={() => setScreen("home")}
      />
    );
  }

  if (screen === "settings") {
    return (
      <WalletSettings
        state={state}
        sites={sites}
        toast={toast}
        error={settingsError}
        phrase={phrase}
        onBack={() => {
          setPhrase(null);
          setSettingsError(null);
          setScreen("home");
        }}
        onCopy={(text) => void copyText(text)}
        onSetActive={(id) =>
          void bg<WalletState>({ type: "setActive", id })
            .then((st) => refresh(st))
            .catch((e: Error) => setSettingsError(e.message))
        }
        onAddAccount={() =>
          void bg<WalletState>({ type: "addAccount" })
            .then((st) => refresh(st))
            .catch((e: Error) => setSettingsError(e.message))
        }
        onRename={(id, name) =>
          void bg<WalletState>({ type: "renameAccount", id, name })
            .then((st) => refresh(st))
            .catch((e: Error) => setSettingsError(e.message))
        }
        onAutoLock={(minutes) =>
          void bg<WalletState>({ type: "setAutoLock", minutes })
            .then((st) => setState((cur) => (cur ? { ...cur, autoLockMin: st.autoLockMin } : st)))
            .catch((e: Error) => setSettingsError(e.message))
        }
        onRevealPhrase={async (password) => {
          setSettingsError(null);
          try {
            const next = await bg<string>({ type: "revealPhrase", password });
            setPhrase(next);
          } catch (e) {
            setSettingsError(e instanceof Error ? e.message : "Couldn’t reveal phrase.");
          }
        }}
        onHidePhrase={() => setPhrase(null)}
        onDisconnect={(domain) =>
          void bg<ConnectedSite[]>({ type: "disconnectSite", domain })
            .then((next) => setSites(next))
            .catch((e: Error) => setSettingsError(e.message))
        }
        onLock={() =>
          void bg({ type: "lock" }).then(() => {
            setPhrase(null);
            return refresh();
          })
        }
        onOpenCloak={() => void bg({ type: "openCloak", path: "/" })}
      />
    );
  }

  if (screen === "activity") {
    return (
      <WalletActivity
        history={history}
        toast={toast}
        onBack={() => setScreen("home")}
        onOpen={(item) => {
          if (!item.signature || item.signature.length < 32) return;
          const url = explorerTx(state.network, item.signature);
          if (typeof chrome !== "undefined" && chrome.tabs?.create) {
            void chrome.tabs.create({ url });
          } else {
            window.open(url, "_blank", "noopener,noreferrer");
          }
        }}
      />
    );
  }

  if (screen === "move") {
    return (
      <WalletMove
        direction={moveDir}
        amount={amount}
        available={moveAvailable}
        busy={busy}
        error={error}
        toast={toast}
        onDirection={(d) => {
          setMoveDir(d);
          setError(null);
        }}
        onAmount={(v) => setAmount(sanitizeAmount(v))}
        onMax={() => setAmount(moveDir === "toPrivate" ? maxSpendable(moveAvailable, 0.0001) : moveAvailable)}
        onBack={() => {
          setError(null);
          setBusy(null);
          setScreen("home");
        }}
        onConfirm={() => {
          const problem = amountError(amount, moveAvailable, {
            reserve: moveDir === "toPrivate" ? 0.0001 : undefined,
            label: "SOL",
          });
          if (problem) {
            setError(problem);
            return;
          }
          setBusy(moveDir === "toPrivate" ? "Proving deposit…" : "Proving withdraw…");
          setError(null);
          void bg<{ signature: string; url: string }>({
            type: "move",
            direction: moveDir,
            mint: SOL_MINT,
            amount,
          })
            .then(async (r) => {
              setBusy(null);
              setResultUrl(r.url);
              flash(moveDir === "toPrivate" ? "Deposited" : "Withdrawn");
              setScreen("home");
              await refresh();
            })
            .catch((e: Error) => {
              setBusy(null);
              setError(e.message);
            });
        }}
      />
    );
  }

  if (screen === "send") {
    return (
      <WalletSend
        from={balance}
        to={to}
        selectedRecipient={selectedRecipient}
        amount={amount}
        mint={mint}
        tokens={sendTokens}
        step={sendStep}
        fees={fees}
        resultUrl={resultUrl}
        error={error}
        toast={toast}
        onChange={(p) => {
          if (p.to !== undefined) setTo(p.to);
          if (p.amount !== undefined) setAmount(sanitizeAmount(p.amount));
          if (p.mint !== undefined) setMint(p.mint);
          if (p.selectedRecipient !== undefined) setSelectedRecipient(p.selectedRecipient);
        }}
        onMax={() => {
          const t = sendTokens.find((x) => x.mint === mint) ?? sendTokens[0];
          if (!t) return;
          if ((t.mint === SOL_MINT || t.sym === "SOL") && balance === "public") {
            const left = Math.max(0, Number(t.uiAmount) - 0.0001);
            setAmount(left > 0 ? String(left) : "0");
            return;
          }
          setAmount(t.uiAmount);
        }}
        onBack={() => {
          setError(null);
          if (sendStep === "form" || sendStep === "done") {
            setSendStep("form");
            setScreen("home");
          } else setSendStep("form");
        }}
        onEnsureSession={async () => {
          await bg({ type: "cloakLogin" });
        }}
        onSearchRecipients={async (query) => {
          const data = await bg<{ items: XSuggestion[] }>({ type: "suggestRecipients", query });
          return Array.isArray(data?.items) ? data.items : [];
        }}
        onReview={() => {
          const token = sendTokens.find((x) => x.mint === mint) ?? sendTokens[0];
          const isSol = !token || token.mint === SOL_MINT || token.sym === "SOL";
          const destination = to.trim();
          const problem = amountError(amount, token?.uiAmount ?? "0", {
            reserve: isSol && balance === "public" ? 0.0001 : undefined,
            label: token?.sym ?? "SOL",
          });
          if (problem) {
            setError(problem);
            return;
          }
          if (!destination) {
            setError("Enter an @handle, Seat, or Solana address.");
            return;
          }
          if (!isSol && !isSolAddress(destination)) {
            setError("Token sends need a Solana address.");
            return;
          }
          if (balance === "private" && !isSol) {
            setError("Private sends support SOL.");
            return;
          }
          if (!isSolAddress(destination) && /\s/.test(destination) && !/^(?:seat|cloak\s+id)\s+\d+$/i.test(destination)) {
            setError("Enter an @handle, Seat, or Solana address.");
            return;
          }
          void bg<FeesView>({
            type: "reviewCosts",
            flow: "send",
            from: balance,
            mint,
            amount,
            to,
          })
            .then((f) => {
              setFees(f);
              setSendStep("review");
              setError(null);
            })
            .catch((e: Error) => {
              if (/locked/i.test(e.message)) setScreen("unlock");
              else setError(e.message);
            });
        }}
        onConfirm={() => {
          setSendStep("working");
          void bg<{ signature: string; url: string }>({
            type: "send",
            from: balance,
            mint,
            amount,
            to,
          })
            .then((r) => {
              setResultUrl(r.url);
              setSendStep("done");
              return refresh();
            })
            .catch((e: Error) => {
              if (/locked/i.test(e.message)) {
                setScreen("unlock");
                return;
              }
              setError(e.message);
              setSendStep("review");
            });
        }}
      />
    );
  }

  return (
    <WalletHome
      state={state}
      balance={balance}
      onBalance={setBalance}
      tokens={tokens}
      privateView={privateView}
      history={history}
      busy={busy}
      error={error}
      toast={toast}
      onRefresh={() => void refresh()}
      onSend={() => {
        setTo("");
        setSelectedRecipient(null);
        setAmount("");
        setMint(SOL_MINT);
        setSendStep("form");
        setError(null);
        setScreen("send");
      }}
      onReceive={() => {
        setScreen("receive");
        void bg<string>({ type: "privateAddress" })
          .then(setPrivateAddress)
          .catch(() => setPrivateAddress(privateView?.address ?? null));
      }}
      onMove={() => {
        setAmount("");
        setError(null);
        setMoveDir(balance === "private" ? "toPublic" : "toPrivate");
        setScreen("move");
      }}
      onLock={() => void bg({ type: "lock" }).then(() => refresh())}
      onCloakLogin={() =>
        void bg({ type: "cloakLogin" })
          .then(() => refresh())
          .catch((e: Error) => setError(e.message))
      }
      onOpenCloak={() => void bg({ type: "openCloak", path: "/" })}
      onNetwork={(n) => void bg<WalletState>({ type: "setNetwork", network: n }).then((st) => refresh(st))}
      onCopyAddress={() => {
        if (balance === "private") {
          const ready = privateAddress ?? privateView?.address ?? "";
          if (ready) {
            void copyText(ready);
            return;
          }
          void bg<string>({ type: "privateAddress" })
            .then((next) => {
              setPrivateAddress(next);
              return copyText(next);
            })
            .catch(() => flash("Private address isn’t ready"));
          return;
        }
        void copyText(address);
      }}
      onSettings={() => {
        setSettingsError(null);
        setPhrase(null);
        setScreen("settings");
        void bg<ConnectedSite[]>({ type: "sites" })
          .then((list) => setSites(Array.isArray(list) ? list : []))
          .catch(() => setSites([]));
      }}
      onActivity={() => setScreen("activity")}
      onSetActive={(id) =>
        void bg<WalletState>({ type: "setActive", id })
          .then((st) => refresh(st))
          .catch((e: Error) => setError(e.message))
      }
      onSelectToken={(nextMint) => {
        setTo("");
        setSelectedRecipient(null);
        setAmount("");
        setMint(nextMint);
        setSendStep("form");
        setError(null);
        setScreen("send");
      }}
    />
  );
}

createRoot(document.getElementById("root")!).render(<App />);
