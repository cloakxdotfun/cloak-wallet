import { base58, fromBase58 } from "./lib/codec";
import { accountSecret, addressOf, isPhrase, newPhrase, normalizePhrase, parseSecretKey, phraseSeed, privacySeedOf } from "./lib/keys";
import { NETWORKS, SOL_MINT, type Network, type TokenRow } from "./lib/net";
import { resetOffscreen, sprDeposit, sprLock, sprWithdraw, wireSession } from "./lib/offscreen-bridge";
import { ensurePrivacySeed, loadPrivateView, planCloakSend, privacyAddress, submitCloakPay } from "./lib/privacy";
import type { HistoryItem, PrivateView, Reply, Request, WalletState } from "./lib/protocol";
import { ensurePqMaterial } from "./lib/pq";
import { createSession, type CloakSession } from "./lib/session";
import { isSolAddress, parseSolAmount, parseTokenAmount, publicBalances, sendSol, sendSpl } from "./lib/solana";
import { tokenMeta } from "./lib/tokens";
import { WrongPassword, exportKey, importKey, open, openWithKey, reseal, seal, type Account, type Secrets, type VaultBlob } from "./lib/vault";
import {
  decideApproval,
  getApproval,
  queueApproval,
  startProvider,
  type ApprovalDecision,
  type ApprovalRequest,
  type Sites,
} from "./provider/server";

const VERSION = "1.1.0";
const VAULT_KEY = "vault";
const PREFS_KEY = "prefs";
const SESSION_KEY = "unlockKey";
const HISTORY_KEY = "history";
const ALARM = "cloak-autolock";

type Prefs = { network: Network; autoLockMin: number; activeId: string | null };

let secrets: Secrets | null = null;
let vaultKey: CryptoKey | null = null;
let session: CloakSession | null = null;
let cachedPublic: TokenRow[] | null = null;
let cachedPrivate: PrivateView | null = null;
let prefs: Prefs = { network: "mainnet", autoLockMin: 15, activeId: null };
let unlockFails = 0;
let unlockBlockedUntil = 0;

// First-run setup lives in the toolbar popup (360×600), not a full browser tab.

chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === ALARM) void lock();
});

async function loadPrefs() {
  const row = await chrome.storage.local.get(PREFS_KEY);
  if (row[PREFS_KEY]) prefs = { ...prefs, ...(row[PREFS_KEY] as Prefs) };
}

async function savePrefs() {
  await chrome.storage.local.set({ [PREFS_KEY]: prefs });
}

async function loadVaultBlob(): Promise<VaultBlob | null> {
  const row = await chrome.storage.local.get(VAULT_KEY);
  return (row[VAULT_KEY] as VaultBlob | undefined) ?? null;
}

async function saveVault(blob: VaultBlob) {
  await chrome.storage.local.set({ [VAULT_KEY]: blob });
}

function touchAlarm() {
  if (prefs.autoLockMin <= 0) {
    void chrome.alarms.clear(ALARM);
    return;
  }
  void chrome.alarms.create(ALARM, { delayInMinutes: prefs.autoLockMin });
}

function activeAccount(): Account | null {
  if (!secrets) return null;
  const id = prefs.activeId ?? secrets.accounts[0]?.id ?? null;
  return secrets.accounts.find((a) => a.id === id) ?? secrets.accounts[0] ?? null;
}

function activeSecret(): Uint8Array | null {
  if (!secrets) return null;
  const acc = activeAccount();
  if (!acc) return null;
  if (acc.kind === "imported") {
    const raw = secrets.imported[acc.index];
    return raw ? fromBase58(raw) : null;
  }
  if (!secrets.phrase) return null;
  return accountSecret(phraseSeed(secrets.phrase), acc.index);
}

function bindSession() {
  session?.clear();
  session = null;
  const secret = activeSecret();
  if (!secret) return;
  session = createSession(prefs.network, secret, secrets?.protection);
}

/** Ensure ML-DSA protection keys exist; persist when newly created. */
async function ensureProtection(persist: boolean) {
  if (!secrets) return;
  const { material, created } = ensurePqMaterial(secrets.protection);
  if (!created) return;
  secrets = { ...secrets, protection: material };
  if (persist && vaultKey) await persistSecrets();
}

async function persistSecrets() {
  if (!secrets || !vaultKey) return;
  const blob = await loadVaultBlob();
  if (!blob) return;
  await saveVault(await reseal(blob, vaultKey, secrets));
}

async function lock() {
  secrets = null;
  vaultKey = null;
  session?.clear();
  session = null;
  cachedPublic = null;
  cachedPrivate = null;
  await sprLock().catch(() => undefined);
  await chrome.storage.session.remove(SESSION_KEY);
  void chrome.alarms.clear(ALARM);
}

function privacyWire() {
  const secret = activeSecret();
  if (!secret || !secrets) throw new Error("Wallet locked.");
  const seed = secrets.privacySeed ? fromBase58(secrets.privacySeed) : privacySeedOf(secret);
  return wireSession({ network: prefs.network, solanaSecret: secret, privacySeed: seed });
}

async function tryRestoreSession(): Promise<boolean> {
  if (secrets) return true;
  const blob = await loadVaultBlob();
  if (!blob) return false;
  const row = await chrome.storage.session.get(SESSION_KEY);
  const raw = row[SESSION_KEY] as string | undefined;
  if (!raw) return false;
  try {
    vaultKey = await importKey(raw);
    secrets = await openWithKey(blob, vaultKey);
    await ensureProtection(true);
    bindSession();
    touchAlarm();
    return true;
  } catch {
    await chrome.storage.session.remove(SESSION_KEY);
    return false;
  }
}

function stateView(): WalletState {
  return {
    hasVault: true, // overwritten by handler
    unlocked: !!secrets,
    network: prefs.network,
    autoLockMin: prefs.autoLockMin,
    accounts: (secrets?.accounts ?? []).map((a) => ({
      id: a.id,
      name: a.name,
      kind: a.kind,
      address: a.address,
    })),
    activeId: activeAccount()?.id ?? null,
    hasPhrase: !!secrets?.phrase,
    version: VERSION,
    cloakSignedIn: !!session?.signedIn(),
    protected: !!secrets?.protection?.secretKey,
  };
}

function pushHistory(item: Omit<HistoryItem, "id" | "at"> & { at?: number }) {
  void chrome.storage.local.get(HISTORY_KEY).then(async (row) => {
    const list = (row[HISTORY_KEY] as HistoryItem[] | undefined) ?? [];
    list.unshift({
      id: crypto.randomUUID(),
      at: item.at ?? Date.now(),
      ...item,
    } as HistoryItem);
    await chrome.storage.local.set({ [HISTORY_KEY]: list.slice(0, 200) });
  });
}

async function openApprove(req: ApprovalRequest): Promise<ApprovalDecision> {
  return new Promise((resolve) => {
    queueApproval(req.id, resolve, req);
    const timer = setTimeout(() => {
      decideApproval(req.id, { approve: false });
    }, 120_000);
    queueApproval(req.id, (decision) => {
      clearTimeout(timer);
      resolve(decision);
    }, req);
    void chrome.windows.create({
      url: chrome.runtime.getURL(`approve.html#${req.id}`),
      type: "popup",
      width: 376,
      height: 680,
      focused: true,
    });
  });
}

startProvider({
  unlocked: () => !!secrets,
  activeSecret,
  network: () => prefs.network,
  getSites: () => secrets?.sites ?? {},
  setSites: async (sites: Sites) => {
    if (!secrets) return;
    secrets = { ...secrets, sites };
    await persistSecrets();
  },
  openApprove,
  ensureUnlocked: async () => {
    if (secrets) return true;
    return tryRestoreSession();
  },
});

async function handle(req: Request): Promise<unknown> {
  await loadPrefs();
  await tryRestoreSession();

  switch (req.type) {
    case "state": {
      const blob = await loadVaultBlob();
      return { ...stateView(), hasVault: !!blob };
    }
    case "newPhrase":
      return newPhrase(12);
    case "create": {
      if (!isPhrase(req.phrase)) throw new Error("Enter a valid recovery phrase.");
      if (req.password.length < 8) throw new Error("Password must be at least 8 characters.");
      const existing = await loadVaultBlob();
      if (existing && !req.replace) throw new Error("A wallet already exists. Unlock it, or restore to replace it.");
      const seed = phraseSeed(req.phrase);
      const secret = accountSecret(seed, 0);
      const account: Account = {
        id: crypto.randomUUID(),
        name: "Account 1",
        kind: "hd",
        index: 0,
        address: addressOf(secret),
      };
      const { material: protection } = ensurePqMaterial(null);
      const next: Secrets = {
        phrase: normalizePhrase(req.phrase),
        imported: [],
        accounts: [account],
        nextIndex: 1,
        sites: {},
        privacySeed: base58(privacySeedOf(secret)),
        protection,
      };
      const { blob, key } = await seal(next, req.password);
      await saveVault(blob);
      secrets = next;
      vaultKey = key;
      prefs.activeId = account.id;
      await savePrefs();
      await chrome.storage.session.set({ [SESSION_KEY]: await exportKey(key) });
      bindSession();
      touchAlarm();
      return stateView();
    }
    case "importKey": {
      if (req.password.length < 8) throw new Error("Password must be at least 8 characters.");
      const existing = await loadVaultBlob();
      if (existing && !req.replace) throw new Error("A wallet already exists. Unlock it, or restore to replace it.");
      const secret = parseSecretKey(req.key);
      const account: Account = {
        id: crypto.randomUUID(),
        name: "Imported",
        kind: "imported",
        index: 0,
        address: addressOf(secret),
      };
      const { material: protection } = ensurePqMaterial(null);
      const next: Secrets = {
        phrase: null,
        imported: [base58(secret)],
        accounts: [account],
        nextIndex: 0,
        sites: {},
        privacySeed: base58(privacySeedOf(secret)),
        protection,
      };
      const { blob, key } = await seal(next, req.password);
      await saveVault(blob);
      secrets = next;
      vaultKey = key;
      prefs.activeId = account.id;
      await savePrefs();
      await chrome.storage.session.set({ [SESSION_KEY]: await exportKey(key) });
      bindSession();
      touchAlarm();
      return stateView();
    }
    case "unlock": {
      if (Date.now() < unlockBlockedUntil) throw new Error("Too many attempts. Wait a moment and try again.");
      const blob = await loadVaultBlob();
      if (!blob) throw new Error("No wallet found.");
      try {
        const opened = await open(blob, req.password);
        secrets = opened.secrets;
        vaultKey = opened.key;
        if (secrets && !secrets.privacySeed) {
          const s = activeSecret();
          if (s) {
            secrets = { ...secrets, privacySeed: ensurePrivacySeed(s, null) };
            await persistSecrets();
          }
        }
        await ensureProtection(true);
        await chrome.storage.session.set({ [SESSION_KEY]: await exportKey(opened.key) });
        bindSession();
        touchAlarm();
        unlockFails = 0;
        return stateView();
      } catch (e) {
        unlockFails += 1;
        if (unlockFails >= 5) {
          unlockBlockedUntil = Date.now() + 30_000;
          unlockFails = 0;
        }
        if (e instanceof WrongPassword) throw e;
        throw new WrongPassword();
      }
    }
    case "lock":
      await lock();
      return { ...stateView(), hasVault: !!(await loadVaultBlob()) };
    case "revealPhrase": {
      const blob = await loadVaultBlob();
      if (!blob) throw new Error("No wallet found.");
      const opened = await open(blob, req.password);
      if (!opened.secrets.phrase) throw new Error("This wallet was imported from a private key.");
      return opened.secrets.phrase;
    }
    case "setAutoLock":
      prefs.autoLockMin = Math.max(0, Math.min(120, req.minutes));
      await savePrefs();
      touchAlarm();
      return stateView();
    case "setNetwork":
      prefs.network = req.network;
      await savePrefs();
      cachedPublic = null;
      cachedPrivate = null;
      bindSession();
      return stateView();
    case "addAccount": {
      if (!secrets?.phrase) throw new Error("Only recovery-phrase wallets can add accounts.");
      const index = secrets.nextIndex;
      const secret = accountSecret(phraseSeed(secrets.phrase), index);
      const account: Account = {
        id: crypto.randomUUID(),
        name: `Account ${index + 1}`,
        kind: "hd",
        index,
        address: addressOf(secret),
      };
      secrets = {
        ...secrets,
        accounts: [...secrets.accounts, account],
        nextIndex: index + 1,
      };
      prefs.activeId = account.id;
      await savePrefs();
      await persistSecrets();
      bindSession();
      cachedPublic = null;
      cachedPrivate = null;
      return stateView();
    }
    case "renameAccount": {
      if (!secrets) throw new Error("Wallet locked.");
      secrets = {
        ...secrets,
        accounts: secrets.accounts.map((a) => (a.id === req.id ? { ...a, name: req.name.slice(0, 32) } : a)),
      };
      await persistSecrets();
      return stateView();
    }
    case "setActive": {
      if (!secrets?.accounts.some((a) => a.id === req.id)) throw new Error("Unknown account.");
      prefs.activeId = req.id;
      await savePrefs();
      bindSession();
      cachedPublic = null;
      cachedPrivate = null;
      return stateView();
    }
    case "balances": {
      const secret = activeSecret();
      if (!secret) throw new Error("Wallet locked.");
      cachedPublic = await publicBalances(prefs.network, addressOf(secret));
      return cachedPublic;
    }
    case "privateBalances": {
      const secret = activeSecret();
      if (!secret) throw new Error("Wallet locked.");
      cachedPrivate = await loadPrivateView(session, secret, prefs.network, secrets?.privacySeed);
      return cachedPrivate;
    }
    case "cachedBalances":
      return { balances: cachedPublic, privateBalances: cachedPrivate };
    case "classify": {
      if (isSolAddress(req.to)) return "public";
      if (req.to.startsWith("@") || /^\d+$/.test(req.to.trim())) return "private";
      return "invalid";
    }
    case "reviewCosts":
      return {
        networkFee: "0.000005 SOL",
        networkFeeNote: req.from === "private" ? "Paid from private balance when available." : "Paid from your public SOL.",
        cloakNote: req.flow === "send" && req.to?.startsWith("@") ? "Cloak send to @handle uses payments or Slips." : undefined,
      };
    case "send": {
      const secret = activeSecret();
      if (!secret) throw new Error("Wallet locked.");
      const acc = activeAccount()!;
      if (req.from === "public") {
        const isSol = req.mint === SOL_MINT || req.mint === "SOL";
        if (!isSolAddress(req.to)) {
          if (!session) bindSession();
          if (!session) throw new Error("Sign in to Cloak first.");
          await session.login();
          if (!isSol) throw new Error("Cloak @handle / Seat sends are SOL in this build.");
          const lamports = parseSolAmount(req.amount);
          const intent = await planCloakSend(session, req.to);
          if (intent.mode === "address") {
            const done = await sendSol(prefs.network, secret, intent.to, lamports);
            pushHistory({
              network: prefs.network,
              account: acc.address,
              kind: "sent",
              balance: "public",
              who: req.to,
              amount: req.amount,
              sym: "SOL",
              status: "done",
              signature: done.signature,
            });
            return done;
          }
          const result = await submitCloakPay(session, intent, String(lamports));
          pushHistory({
            network: prefs.network,
            account: acc.address,
            kind: result.kind === "slip" ? "slip" : "pay",
            balance: "private",
            who: req.to,
            amount: req.amount,
            sym: "SOL",
            status: "pending",
          });
          return {
            signature: result.id,
            url: `${NETWORKS[prefs.network].cloak}/send`,
          };
        }
        const done = isSol
          ? await sendSol(prefs.network, secret, req.to, parseSolAmount(req.amount))
          : await sendSpl(prefs.network, secret, req.mint, req.to, req.amount);
        pushHistory({
          network: prefs.network,
          account: acc.address,
          kind: "sent",
          balance: "public",
          who: req.to,
          amount: req.amount,
          sym: isSol ? "SOL" : tokenMeta(req.mint).sym,
          status: "done",
          signature: done.signature,
        });
        cachedPublic = null;
        return done;
      }
      // private → address or cloak
      if (!session) throw new Error("Sign in to Cloak first.");
      await session.login();
      const lamports = parseSolAmount(req.amount);
      const intent = await planCloakSend(session, req.to);
      if (intent.mode === "address") {
        throw new Error("Withdraw to a public address with Move → Public, then send.");
      }
      const result = await submitCloakPay(session, intent, String(lamports));
      pushHistory({
        network: prefs.network,
        account: acc.address,
        kind: result.kind === "slip" ? "slip" : "pay",
        balance: "private",
        who: req.to,
        amount: req.amount,
        sym: "SOL",
        status: "pending",
      });
      return { signature: result.id, url: `${NETWORKS[prefs.network].cloak}/send` };
    }
    case "move": {
      const secret = activeSecret();
      if (!secret) throw new Error("Wallet locked.");
      if (!session) bindSession();
      if (session) await session.login().catch(() => undefined);
      const mint = req.mint || SOL_MINT;
      const isSol = mint === SOL_MINT || mint === "SOL";
      const units = isSol ? parseSolAmount(req.amount) : parseTokenAmount(req.amount, 6);
      const wire = privacyWire();
      const done =
        req.direction === "toPrivate"
          ? await sprDeposit(wire, mint, units)
          : await sprWithdraw(wire, mint, units);
      pushHistory({
        network: prefs.network,
        account: activeAccount()!.address,
        kind: req.direction === "toPrivate" ? "madePrivate" : "madePublic",
        balance: req.direction === "toPrivate" ? "public" : "private",
        who: null,
        amount: req.amount,
        sym: isSol ? "SOL" : mint.slice(0, 4),
        status: "done",
        signature: done.signature,
      });
      cachedPublic = null;
      cachedPrivate = null;
      return done;
    }
    case "history": {
      const row = await chrome.storage.local.get(HISTORY_KEY);
      const address = activeAccount()?.address;
      return ((row[HISTORY_KEY] as HistoryItem[] | undefined) ?? []).filter(
        (h) => h.network === prefs.network && (!address || h.account === address),
      );
    }
    case "cloakLogin": {
      if (!session) bindSession();
      if (!session) throw new Error("Wallet locked.");
      await session.login();
      return { ok: true, address: session.address };
    }
    case "cloakMe": {
      if (!session) throw new Error("Sign in to Cloak first.");
      return session.me();
    }
    case "resolveRecipient": {
      if (!session) bindSession();
      if (!session) throw new Error("Unlock the wallet to resolve recipients.");
      await session.login();
      return session.resolve(req.query);
    }
    case "suggestRecipients": {
      if (!session) bindSession();
      if (!session) throw new Error("Unlock the wallet to search recipients.");
      await session.login();
      const data = (await session.suggest(req.query)) as { items?: unknown };
      return { items: Array.isArray(data?.items) ? data.items : [] };
    }
    case "approval": {
      return getApproval(req.id);
    }
    case "approvalDecision": {
      const ok = decideApproval(req.id, {
        approve: req.approve,
        addressChoice: req.addressChoice,
      });
      if (!ok) throw new Error("This request expired.");
      return { ok: true };
    }
    case "sites":
      return Object.values(secrets?.sites ?? {});
    case "disconnectSite": {
      if (!secrets?.sites) return [];
      const sites = { ...secrets.sites };
      delete sites[req.domain];
      secrets = { ...secrets, sites };
      await persistSecrets();
      return Object.values(sites);
    }
    case "touch":
      touchAlarm();
      return { ok: true };
    case "privateAddress": {
      const secret = activeSecret();
      if (!secret) throw new Error("Wallet locked.");
      return privacyAddress(secret);
    }
    case "openCloak": {
      const url = `${NETWORKS[prefs.network].cloak}${req.path ?? "/"}`;
      await chrome.tabs.create({ url });
      return { url };
    }
    default:
      throw new Error("Unknown request.");
  }
}

chrome.runtime.onMessage.addListener((message: Request, _sender, sendResponse) => {
  // Privacy SPR traffic is handled by the offscreen document, not this worker.
  if (message && typeof message === "object" && (message as { channel?: string }).channel === "cloak-spr") {
    return false;
  }
  void handle(message)
    .then((data) => sendResponse({ ok: true, data } satisfies Reply))
    .catch((e: Error) =>
      sendResponse({
        ok: false,
        error: e.message || "Failed",
        code: e instanceof WrongPassword ? "WRONG_PASSWORD" : undefined,
      } satisfies Reply),
    );
  return true;
});

void loadPrefs();
void resetOffscreen();
