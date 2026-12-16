import { useMemo, useState } from "react";
import { classifyImport, isPhrase } from "../lib/keys";
import { WalletOnboarding, type OnboardStep } from "../design/WalletOnboarding";
import { bg } from "./bg";

export function OnboardingFlow({ compact = false, onComplete }: { compact?: boolean; onComplete?: () => void }) {
  const [step, setStep] = useState<OnboardStep>("welcome");
  const [mode, setMode] = useState<"create" | "import">("create");
  const [phrase, setPhrase] = useState("");
  const [quizWord, setQuizWord] = useState("");
  const [quizRound, setQuizRound] = useState(0);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [importText, setImportText] = useState("");
  const [importKind, setImportKind] = useState<"phrase" | "key" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const words = useMemo(() => phrase.split(/\s+/).filter(Boolean), [phrase]);
  const quizIndexes = useMemo(() => {
    if (words.length < 3) return [0, 1, 2];
    const picks = new Set<number>();
    while (picks.size < 3) picks.add(Math.floor(Math.random() * words.length));
    return [...picks];
  }, [words]);

  async function startCreate() {
    const p = await bg<string>({ type: "newPhrase" });
    setPhrase(p);
    setStep("backup");
  }

  return (
    <WalletOnboarding
      compact={compact}
      step={step}
      phrase={phrase}
      quizIndex={quizIndexes[quizRound] ?? 0}
      quizWord={quizWord}
      password={password}
      confirm={confirm}
      importText={importText}
      mode={mode}
      error={error}
      busy={busy}
      onMode={setMode}
      onQuiz={setQuizWord}
      onPassword={(p, c) => {
        setPassword(p);
        setConfirm(c);
      }}
      onCopyPhrase={() => {
        void navigator.clipboard.writeText(phrase).catch(() => undefined);
      }}
      onImportText={(v) => {
        setImportText(v);
        setImportKind(null);
        setError(null);
      }}
      onDone={onComplete}
      onBack={() => {
        setError(null);
        if (step === "backup" || step === "import") setStep("welcome");
        else if (step === "quiz") setStep("backup");
        else if (step === "password") setStep(mode === "import" ? "import" : "quiz");
      }}
      onNext={(choice) => {
        setError(null);
        if (step === "welcome") {
          const nextMode = choice ?? mode;
          setMode(nextMode);
          if (nextMode === "import") {
            setImportText("");
            setImportKind(null);
            setStep("import");
          } else {
            void startCreate();
          }
          return;
        }
        if (step === "backup") {
          setQuizRound(0);
          setQuizWord("");
          setStep("quiz");
          return;
        }
        if (step === "quiz") {
          const idx = quizIndexes[quizRound] ?? 0;
          if (quizWord.trim().toLowerCase() !== words[idx]?.toLowerCase()) {
            setError("That word doesn’t match.");
            return;
          }
          if (quizRound < 2) {
            setQuizRound((r) => r + 1);
            setQuizWord("");
            return;
          }
          setStep("password");
          return;
        }
        if (step === "import") {
          const classified = classifyImport(importText);
          if ("error" in classified) {
            setError(classified.error);
            return;
          }
          setImportKind(classified.kind);
          setStep("password");
        }
      }}
      onCreate={() => {
        if (password.length < 8) return setError("Password must be at least 8 characters.");
        if (password !== confirm) return setError("Passwords don’t match.");
        setBusy(true);
        void bg({ type: "create", phrase, password })
          .then(() => setStep("done"))
          .catch((e: Error) => setError(e.message))
          .finally(() => setBusy(false));
      }}
      onImport={() => {
        if (password.length < 8) return setError("Password must be at least 8 characters.");
        if (password !== confirm) return setError("Passwords don’t match.");
        const classified = importKind ? { kind: importKind } : classifyImport(importText);
        if ("error" in classified) {
          setError(classified.error);
          setStep("import");
          return;
        }
        const text = importText.trim();
        setBusy(true);
        void bg(
          classified.kind === "phrase" || isPhrase(text)
            ? { type: "create", phrase: text, password, replace: true }
            : { type: "importKey", key: text, password, replace: true },
        )
          .then(() => setStep("done"))
          .catch((e: Error) => {
            const msg = e.message || "Import failed.";
            // Secret material errors belong on the import step, not the password form.
            if (/phrase|private key|address, not a private/i.test(msg)) {
              setError(msg);
              setStep("import");
              return;
            }
            setError(msg);
          })
          .finally(() => setBusy(false));
      }}
    />
  );
}
