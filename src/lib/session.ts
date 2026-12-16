import { base58 } from "./codec";
import { signBytes, addressOf } from "./keys";
import type { Network } from "./net";
import { NETWORKS } from "./net";
import { authorizePq, type PqSecretMaterial } from "./pq";

const SESSION_COOKIE = "nullbook_session";

export class CloakApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

type Jar = { cookie?: string };

async function readData(response: Response) {
  const text = await response.text();
  const body = text ? (JSON.parse(text) as { data?: unknown; error?: { code?: string; message?: string } }) : {};
  if (!response.ok) {
    throw new CloakApiError(
      body.error?.code ?? `HTTP_${response.status}`,
      body.error?.message ?? `Request failed with ${response.status}.`,
      response.status,
    );
  }
  return body.data;
}

export function createSession(network: Network, secret: Uint8Array, protection?: PqSecretMaterial | null) {
  const origin = NETWORKS[network].cloak;
  const jar: Jar = {};
  let pending: Promise<void> | undefined;
  const address = addressOf(secret);

  async function login() {
    const challengeResponse = await fetch(`${origin}/api/v1/auth/challenge`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Cloak-Client": "extension" },
      body: JSON.stringify({ walletAddress: address }),
    });
    const challenge = (await readData(challengeResponse)) as { id: string; message: string };
    const signature = base58(signBytes(secret, new TextEncoder().encode(challenge.message)));
    const protectionProof = protection
      ? (() => {
          const auth = authorizePq(protection, challenge.message);
          return {
            scheme: auth.scheme,
            publicKey: auth.publicKey,
            signature: auth.signature,
          };
        })()
      : undefined;
    const verifyResponse = await fetch(`${origin}/api/v1/auth/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Cloak-Client": "extension" },
      body: JSON.stringify({
        challengeId: challenge.id,
        signature,
        ...(protectionProof ? { protection: protectionProof } : {}),
      }),
    });
    await readData(verifyResponse);
    const setCookie = typeof verifyResponse.headers.getSetCookie === "function"
      ? verifyResponse.headers.getSetCookie().find((v) => v.startsWith(`${SESSION_COOKIE}=`))
      : undefined;
    if (setCookie) {
      jar.cookie = setCookie.split(";")[0];
      return;
    }
    // Extension fetch may hide Set-Cookie; fall back to credentials include for same-site/dev.
    jar.cookie = "credentialed";
  }

  function ensureLogin() {
    if (jar.cookie) return Promise.resolve();
    pending ??= login().finally(() => {
      pending = undefined;
    });
    return pending;
  }

  async function request(path: string, init: { method?: string; json?: unknown } = {}) {
    await ensureLogin();
    const send = () =>
      fetch(`${origin}${path}`, {
        method: init.method ?? (init.json === undefined ? "GET" : "POST"),
        credentials: "include",
        headers: {
          "X-Cloak-Client": "extension",
          ...(jar.cookie && jar.cookie !== "credentialed" ? { Cookie: jar.cookie } : {}),
          ...(init.json === undefined ? {} : { "Content-Type": "application/json" }),
        },
        body: init.json === undefined ? undefined : JSON.stringify(init.json),
      });
    let response = await send();
    if (response.status === 401) {
      jar.cookie = undefined;
      await ensureLogin();
      response = await send();
    }
    return readData(response);
  }

  return {
    address,
    origin,
    signedIn: () => Boolean(jar.cookie),
    login: ensureLogin,
    clear: () => {
      jar.cookie = undefined;
    },
    me: () => request("/api/v1/me"),
    request,
    suggest: (query: string) =>
      request("/api/v1/directory/suggest", { method: "POST", json: { query } }),
    resolve: (query: string) =>
      request("/api/v1/directory/resolve", { method: "POST", json: { to: query } }),
    createPayment: (body: unknown) => request("/api/v1/payments", { method: "POST", json: body }),
    createSlip: (body: unknown) => request("/api/v1/slips", { method: "POST", json: body }),
  };
}

export type CloakSession = ReturnType<typeof createSession>;
