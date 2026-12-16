/**
 * In-extension private balance runtime. Runs in an extension page (offscreen), not the
 * service worker — SprWebProver needs a document + Worker.
 */
import {
  SOL_MINT as SPR_SOL_MINT,
  SigningKey,
  ShieldedKeypair,
  Wallet,
  buildDepositTransaction,
  buildRegistrationTransaction,
  buildWithdrawalTransaction,
  createSprClient,
  fetchAssetMetadata,
  getPrivateTokenBalances,
  initializePoseidon,
  syncWallet,
  type WalletKeys,
} from "@heliuslabs/spr";
import { LocalKeys, SprClient } from "@heliuslabs/spr/client";
import { bytes32 } from "@heliuslabs/spr/keypair";
import { isWalletRegistered } from "@heliuslabs/spr/wallet";
import { SprWebProver } from "@heliuslabs/spr-web-prover";
import { address as kitAddress } from "@solana/kit";
import { addressOf, privacySeedOf, signBytes } from "./keys";
import { b64, fromB64 } from "./codec";
import type { Network, TokenRow } from "./net";
import { explorerTx, rpc } from "./net";

const LOCAL_PROVER = "http://127.0.0.1:15319";

export type SprSession = {
  network: Network;
  cloakOrigin: string;
  cookie?: string;
  /** 32-byte Solana account secret (public fee payer). */
  solanaSecret: Uint8Array;
  /** Optional stored privacy seed; derived if missing. */
  privacySeed?: Uint8Array;
};

type Active = {
  client: SprClient;
  prover: SprWebProver;
  keys: WalletKeys;
  wallet: Wallet;
  account: ShieldedKeypair;
  owner: string;
  feePayer: string;
  network: Network;
};

let active: Active | null = null;

function authFetch(cookie?: string): typeof fetch {
  return (input, init) => {
    const headers = new Headers(init?.headers);
    if (cookie && cookie !== "credentialed") headers.set("Cookie", cookie);
    return fetch(input, {
      ...init,
      credentials: cookie ? "include" : init?.credentials,
      headers,
    });
  };
}

export async function lockSpr() {
  try {
    active?.prover.terminate();
  } catch {
    /* ignore */
  }
  try {
    (active?.keys as { destroy?: () => void } | undefined)?.destroy?.();
  } catch {
    /* ignore */
  }
  try {
    active?.account.destroy();
  } catch {
    /* ignore */
  }
  active = null;
}

export async function unlockSpr(session: SprSession): Promise<{ owner: string }> {
  await lockSpr();
  await initializePoseidon();
  const feePayer = addressOf(session.solanaSecret);
  const seed = new Uint8Array(session.privacySeed ?? privacySeedOf(session.solanaSecret));
  const copy = bytes32(seed);
  const signing = SigningKey.fromEd25519Bytes(copy);
  seed.fill(0);
  let account: ShieldedKeypair;
  try {
    account = ShieldedKeypair.fromKeypair(signing);
  } catch (e) {
    signing.destroy();
    throw e;
  }
  const owner = account.shieldedAddress().solanaAddress();

  const baseFetch = authFetch(session.cookie);
  const guardedFetch: typeof fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), session.cloakOrigin);
    if (url.origin === new URL(LOCAL_PROVER).origin) throw new Error("Unsupported local proof request.");
    if (url.origin === new URL(session.cloakOrigin).origin || url.hostname.endsWith("cloudfront.net")) {
      return baseFetch(input, init);
    }
    return baseFetch(input, init);
  };

  const workerFactory = () =>
    new Worker(chrome.runtime.getURL("vendor/spr-web-prover/prover.worker.js"), { type: "module" });

  const prover = new SprWebProver({
    proverUrl: LOCAL_PROVER,
    threads: 0,
    fetch: guardedFetch,
    workerFactory,
  });
  await prover.start();

  const client = await createSprClient({
    solanaRpcUrl: new URL("/api/v1/chain/rpc", session.cloakOrigin),
    indexerUrl: new URL("/api/v1/chain/spr", session.cloakOrigin),
    proverUrl: LOCAL_PROVER,
    proofDataSource: "client",
    fetch: prover.createFetch(),
    commitment: "confirmed",
    priorityFeeLamports: 5000n,
  });

  const keys = LocalKeys.fromKeypair(account, client.proofService);
  const wallet = new Wallet({ identity: keys.address() });
  active = { client, prover, keys, wallet, account, owner, feePayer, network: session.network };

  // Register the shielded identity on first use when the pool has no record yet.
  const registered = await isWalletRegistered({ rpc: client, owner: kitAddress(owner) }).catch(() => false);
  if (!registered) {
    const tx = await buildRegistrationTransaction({
      client,
      owner: kitAddress(owner),
      address: keys.address(),
    });
    await signAndSendKitTx(session.solanaSecret, account, tx, session.network, "complete");
  }

  await syncWallet({
    wallet,
    keys,
    client,
    config: { pageLimit: 100, queryChunk: 64 },
  });

  return { owner };
}

export async function privateBalances(): Promise<TokenRow[]> {
  if (!active) throw new Error("Private runtime is locked.");
  await syncWallet({
    wallet: active.wallet,
    keys: active.keys,
    client: active.client,
    config: { pageLimit: 100, queryChunk: 64 },
  });
  const rows = getPrivateTokenBalances(active.wallet);
  const out: TokenRow[] = [];
  for (const row of rows) {
    const mint = String(row.mint);
    const isSol = mint === String(SPR_SOL_MINT) || mint === "11111111111111111111111111111111";
    let decimals = isSol ? 9 : 6;
    if (!isSol) {
      try {
        decimals = (await fetchAssetMetadata(active.client, kitAddress(mint))).decimals;
      } catch {
        /* keep default */
      }
    }
    const amount = row.amount;
    const ui = Number(amount) / 10 ** decimals;
    const mappedMint = isSol ? "So11111111111111111111111111111111111111112" : mint;
    const { assetUrl, tokenMeta } = await import("./tokens");
    const meta = tokenMeta(mappedMint, isSol ? "SOL" : undefined, isSol ? "Private SOL" : undefined);
    out.push({
      mint: mappedMint,
      sym: meta.sym,
      name: isSol ? "Private SOL" : meta.name,
      amount: String(amount),
      decimals,
      uiAmount: ui.toFixed(Math.min(decimals, 9)).replace(/\.?0+$/, "") || "0",
      icon: assetUrl(meta.icon),
    });
  }
  return out;
}

export function privateOwner(): string | null {
  return active?.owner ?? null;
}

function toSprMint(mint: string): string {
  if (mint === "So11111111111111111111111111111111111111112" || mint === "SOL") return String(SPR_SOL_MINT);
  return mint;
}

export async function deposit(session: SprSession, mint: string, amount: bigint): Promise<{ signature: string; url: string }> {
  if (!active) await unlockSpr(session);
  if (!active) throw new Error("Private runtime is locked.");
  const asset = kitAddress(toSprMint(mint));
  let splTokenProgram;
  if (String(asset) !== String(SPR_SOL_MINT)) {
    const { SPL_TOKEN_PROGRAM_ID, SPL_TOKEN_2022_PROGRAM_ID } = await import("@heliuslabs/spr/interface");
    const tokenProgram = (await active.client.getAccount(asset))?.owner;
    if (tokenProgram !== SPL_TOKEN_PROGRAM_ID && tokenProgram !== SPL_TOKEN_2022_PROGRAM_ID) {
      throw new Error("The token mint could not be verified on this network.");
    }
    splTokenProgram = tokenProgram;
  }
  const tx = await buildDepositTransaction({
    client: active.client,
    feePayer: kitAddress(active.feePayer),
    recipient: active.keys.address(),
    asset,
    amount,
    ...(splTokenProgram ? { splTokenProgram } : {}),
  });
  return signAndSendKitTx(session.solanaSecret, active.account, tx, active.network, "complete");
}

export async function withdraw(session: SprSession, mint: string, amount: bigint, to?: string): Promise<{ signature: string; url: string }> {
  if (!active) await unlockSpr(session);
  if (!active) throw new Error("Private runtime is locked.");
  await syncWallet({
    wallet: active.wallet,
    keys: active.keys,
    client: active.client,
    config: { pageLimit: 100, queryChunk: 64 },
  });
  const asset = kitAddress(toSprMint(mint));
  let splTokenProgram;
  if (String(asset) !== String(SPR_SOL_MINT)) {
    const { SPL_TOKEN_PROGRAM_ID, SPL_TOKEN_2022_PROGRAM_ID } = await import("@heliuslabs/spr/interface");
    const tokenProgram = (await active.client.getAccount(asset))?.owner;
    if (tokenProgram !== SPL_TOKEN_PROGRAM_ID && tokenProgram !== SPL_TOKEN_2022_PROGRAM_ID) {
      throw new Error("The token mint could not be verified on this network.");
    }
    splTokenProgram = tokenProgram;
  }
  const tx = await buildWithdrawalTransaction({
    client: active.client,
    wallet: active.wallet,
    keys: active.keys,
    feePayer: kitAddress(active.feePayer),
    recipient: kitAddress(to ?? active.feePayer),
    asset,
    amount,
    ...(splTokenProgram ? { splTokenProgram } : {}),
  });
  return signAndSendKitTx(session.solanaSecret, active.account, tx, active.network, "complete");
}

async function signAndSendKitTx(
  solanaSecret: Uint8Array,
  account: ShieldedKeypair,
  transaction: unknown,
  network: Network,
  mode: "complete",
): Promise<{ signature: string; url: string }> {
  const kit = await import("@solana/kit");
  const encoded = new Uint8Array(kit.getTransactionEncoder().encode(transaction as never));
  const decoded = kit.getTransactionDecoder().decode(encoded) as unknown as {
    messageBytes: Uint8Array;
    signatures: Record<string, Uint8Array | null | undefined>;
  };
  const feePayer = addressOf(solanaSecret);
  const privateSigner = account.toSolanaSigner();
  const messageBytes = new Uint8Array(decoded.messageBytes);
  const signatures: Record<string, Uint8Array> = { ...(decoded.signatures as Record<string, Uint8Array>) };

  if (privateSigner.address in signatures) {
    signatures[privateSigner.address] = kit.signatureBytes(account.sign(messageBytes));
  }
  if (mode === "complete" || feePayer in signatures) {
    signatures[feePayer] = kit.signatureBytes(signBytes(solanaSecret, messageBytes));
  }

  const wire = new Uint8Array(
    kit.getTransactionEncoder().encode({
      messageBytes: decoded.messageBytes,
      signatures,
    } as never),
  );
  const signature = await rpc<string>(network, "sendTransaction", [
    b64(wire),
    { encoding: "base64", skipPreflight: false, preflightCommitment: "confirmed" },
  ]);
  return { signature, url: explorerTx(network, signature) };
}

export function serializeSessionSecrets(session: SprSession) {
  return {
    network: session.network,
    cloakOrigin: session.cloakOrigin,
    cookie: session.cookie,
    solanaSecret: b64(session.solanaSecret),
    privacySeed: session.privacySeed ? b64(session.privacySeed) : undefined,
  };
}

export function deserializeSessionSecrets(raw: {
  network: Network;
  cloakOrigin: string;
  cookie?: string;
  solanaSecret: string;
  privacySeed?: string;
}): SprSession {
  return {
    network: raw.network,
    cloakOrigin: raw.cloakOrigin,
    cookie: raw.cookie,
    solanaSecret: fromB64(raw.solanaSecret),
    privacySeed: raw.privacySeed ? fromB64(raw.privacySeed) : undefined,
  };
}

export { SPR_SOL_MINT };
