import { useState } from "react";
import { createRoot } from "react-dom/client";
import { WalletActivity } from "../design/WalletActivity";
import { WalletApprove } from "../design/WalletApprove";
import { WalletHome } from "../design/WalletHome";
import { WalletSettings } from "../design/WalletSettings";
import { WalletMove } from "../design/WalletMove";
import { WalletOnboarding } from "../design/WalletOnboarding";
import { WalletReceive } from "../design/WalletReceive";
import { WalletSend } from "../design/WalletSend";
import { WalletUnlock } from "../design/WalletUnlock";
import { SOL_MINT } from "../lib/net";
import type { WalletState, XSuggestion } from "../lib/protocol";
import "./base.css";

const state: WalletState = {
  hasVault: true,
  unlocked: true,
  network: "mainnet",
  autoLockMin: 15,
  accounts: [{ id: "1", name: "Main", kind: "hd", address: "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJ9fQaXY" }],
  activeId: "1",
  hasPhrase: true,
  version: "1.0.0",
  cloakSignedIn: true,
  protected: true,
};

const tokens = [
  { mint: SOL_MINT, sym: "SOL", name: "Solana", amount: "12.48", decimals: 9, uiAmount: "12.4821", icon: "tokens/sol.png" },
  { mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", sym: "USDC", name: "USD Coin", amount: "420.5", decimals: 6, uiAmount: "420.5", icon: "tokens/usdc.webp" },
];

type Tab = "home" | "private" | "send" | "move" | "receive" | "unlock" | "onboard" | "approve" | "settings" | "activity";

function PreviewOnboard() {
  const [step, setStep] = useState<"welcome" | "backup" | "quiz" | "password" | "import" | "done">("welcome");
  const [mode, setMode] = useState<"create" | "import">("create");
  const [quizWord, setQuizWord] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [importText, setImportText] = useState("");
  const phrase = "abandon ability able about above absent absorb abstract absurd abuse access accident";
  return (
    <WalletOnboarding
      compact
      step={step}
      phrase={phrase}
      quizIndex={0}
      quizWord={quizWord}
      password={password}
      confirm={confirm}
      importText={importText}
      mode={mode}
      onMode={setMode}
      onNext={(choice) => {
        if (step === "welcome") {
          const next = choice ?? mode;
          setMode(next);
          setStep(next === "import" ? "import" : "backup");
          return;
        }
        if (step === "backup") setStep("quiz");
        else if (step === "quiz") setStep("password");
        else if (step === "import") setStep("password");
      }}
      onBack={() => {
        if (step === "backup" || step === "import") setStep("welcome");
        else if (step === "quiz") setStep("backup");
        else if (step === "password") setStep(mode === "import" ? "import" : "quiz");
      }}
      onQuiz={setQuizWord}
      onPassword={(p, c) => {
        setPassword(p);
        setConfirm(c);
      }}
      onImportText={setImportText}
      onCreate={() => setStep("done")}
      onImport={() => setStep("done")}
      onDone={() => setStep("welcome")}
      onCopyPhrase={() => undefined}
    />
  );
}

function PreviewSend({ onBack, toast }: { onBack: () => void; toast: string | null }) {
  const [to, setTo] = useState("");
  const [selected, setSelected] = useState<XSuggestion | null>(null);
  const [amount, setAmount] = useState("1.25");
  const [mint, setMint] = useState(SOL_MINT);
  const [step, setStep] = useState<"form" | "review" | "working" | "done" | "fail">("form");
  return (
    <WalletSend
      from="public"
      to={to}
      selectedRecipient={selected}
      amount={amount}
      mint={mint}
      tokens={tokens.map((t) => ({
        ...t,
        icon: t.sym === "SOL" ? "tokens/sol.png" : t.sym === "USDC" ? "tokens/usdc.webp" : null,
      }))}
      step={step}
      fees={{ networkFee: "0.000005 SOL", networkFeeNote: "Estimated network fee." }}
      toast={toast}
      onChange={(p) => {
        if (p.to !== undefined) setTo(p.to);
        if (p.amount !== undefined) setAmount(p.amount);
        if (p.mint !== undefined) setMint(p.mint);
        if (p.selectedRecipient !== undefined) setSelected(p.selectedRecipient);
      }}
      onMax={() => setAmount("12.4821")}
      onReview={() => setStep("review")}
      onConfirm={() => {
        setStep("working");
        window.setTimeout(() => setStep("done"), 500);
      }}
      onBack={() => {
        if (step === "review") setStep("form");
        else onBack();
      }}
      onSearchRecipients={async (query) => {
        const q = query.toLowerCase();
        return [
          { id: "1", handle: "maya", name: "Maya", avatarUrl: null, verified: true, verifiedType: "blue", followers: 12800 },
          { id: "2", handle: "cloak", name: "Cloak", avatarUrl: null, verified: false, verifiedType: null, followers: 4200 },
          { id: "3", handle: "mert", name: "Mert", avatarUrl: null, verified: true, verifiedType: "blue", followers: 210000 },
          { id: "4", handle: "cloakbiz", name: "Cloak Business", avatarUrl: null, verified: true, verifiedType: "business", followers: 803300 },
        ].filter((u) => u.handle.includes(q) || u.name.toLowerCase().includes(q));
      }}
    />
  );
}

function App() {
  const [tab, setTab] = useState<Tab>("home");
  const [balance, setBalance] = useState<"public" | "private">("public");
  const [toast, setToast] = useState<string | null>(null);

  return (
    <div className="preview-page">
      <div className="preview-nav">
        {(["home", "private", "send", "move", "receive", "unlock", "onboard", "approve", "settings", "activity"] as Tab[]).map((t) => (
          <button
            key={t}
            type="button"
            className={tab === t ? "on" : ""}
            onClick={() => {
              setTab(t);
              if (t === "home") setBalance("public");
              if (t === "private") setBalance("private");
            }}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="preview-frame">
        {tab === "home" || tab === "private" ? (
          <WalletHome
            state={state}
            balance={tab === "private" ? "private" : balance}
            onBalance={setBalance}
            tokens={tokens}
            privateView={{
              rows: tokens.map((t) => ({ ...t, uiAmount: t.sym === "SOL" ? "3.1" : "80" })),
              address: "rk7…",
              status: "ready",
            }}
            history={[
              {
                id: "1",
                network: "mainnet",
                account: "1",
                kind: "sent",
                balance: "public",
                who: null,
                amount: "0.5",
                sym: "SOL",
                at: Date.now() - 120000,
                status: "done",
              },
              {
                id: "2",
                network: "mainnet",
                account: "1",
                kind: "madePrivate",
                balance: "private",
                who: null,
                amount: "2",
                sym: "SOL",
                at: Date.now() - 3600000,
                status: "done",
              },
            ]}
            toast={toast}
            onRefresh={() => setToast("Updated")}
            onSend={() => setTab("send")}
            onReceive={() => setTab("receive")}
            onMove={() => setTab("move")}
            onLock={() => setTab("unlock")}
            onCloakLogin={() => undefined}
            onOpenCloak={() => undefined}
            onNetwork={() => undefined}
            onCopyAddress={() => setToast("Copied")}
            onSettings={() => setTab("settings")}
            onActivity={() => setTab("activity")}
            onSelectToken={() => setTab("send")}
            onSetActive={() => undefined}
          />
        ) : null}
        {tab === "send" ? <PreviewSend onBack={() => setTab("home")} toast={toast} /> : null}
        {tab === "move" ? (
          <WalletMove
            direction="toPrivate"
            amount="2"
            available="12.4821"
            onDirection={() => undefined}
            onAmount={() => undefined}
            onMax={() => undefined}
            onConfirm={() => undefined}
            onBack={() => setTab("home")}
          />
        ) : null}
        {tab === "receive" ? (
          <WalletReceive
            address={state.accounts[0]!.address}
            privateAddress="9pQv6YkR2nW8sL4mT1uH7cE3dA5bF0jX2kN8pR4qS6t"
            balance="public"
            toast={toast}
            onCopy={() => {
              setToast("Copied");
              window.setTimeout(() => setToast((current) => (current === "Copied" ? null : current)), 1600);
            }}
            onBack={() => setTab("home")}
          />
        ) : null}
        {tab === "unlock" ? <WalletUnlock password="" onPassword={() => undefined} onUnlock={() => setTab("home")} /> : null}
        {tab === "onboard" ? <PreviewOnboard /> : null}
        {tab === "settings" ? (
          <WalletSettings
            state={state}
            sites={[{ origin: "https://jup.ag", address: state.accounts[0]!.address, connectedAt: Date.now() }]}
            toast={toast}
            onBack={() => setTab("home")}
            onCopy={() => {
              setToast("Copied");
              window.setTimeout(() => setToast((current) => (current === "Copied" ? null : current)), 1600);
            }}
            onSetActive={() => undefined}
            onAddAccount={() => undefined}
            onRename={() => undefined}
            onAutoLock={() => undefined}
            onRevealPhrase={async () => undefined}
            onHidePhrase={() => undefined}
            onDisconnect={() => undefined}
            onLock={() => setTab("unlock")}
            onOpenCloak={() => undefined}
          />
        ) : null}
        {tab === "activity" ? (
          <WalletActivity
            history={[
              {
                id: "1",
                network: "mainnet",
                account: "1",
                kind: "sent",
                balance: "public",
                who: "@maya",
                amount: "0.5",
                sym: "SOL",
                at: Date.now() - 120000,
                status: "done",
                signature: "5".repeat(64),
              },
            ]}
            onBack={() => setTab("home")}
            onOpen={() => setToast("Explorer")}
          />
        ) : null}
        {tab === "approve" ? (
          <WalletApprove
            origin="https://jup.ag"
            kind="connect"
            detail={"Connect to Jupiter\nThis lets the site see your public address."}
            armed
            onApprove={() => undefined}
            onReject={() => undefined}
          />
        ) : null}
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
