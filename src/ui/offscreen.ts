/** Offscreen privacy host. Listener registers immediately; SPR loads on first spr.* call. */

const CHANNEL = "cloak-spr";

type SprApi = typeof import("../lib/spr-runtime");

let spr: SprApi | null = null;
let sprLoading: Promise<SprApi> | null = null;

function loadSpr(): Promise<SprApi> {
  sprLoading ??= import("../lib/spr-runtime")
    .then((mod) => {
      spr = mod;
      return mod;
    })
    .catch((e) => {
      sprLoading = null;
      throw e;
    });
  return sprLoading;
}

function isSprRequest(message: unknown): message is { channel: string; type: string } & Record<string, unknown> {
  return (
    !!message &&
    typeof message === "object" &&
    (message as { channel?: string }).channel === CHANNEL &&
    typeof (message as { type?: string }).type === "string" &&
    String((message as { type: string }).type).startsWith("spr.")
  );
}

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  // Never answer popup/background protocol traffic.
  if (!isSprRequest(message)) return false;

  void (async () => {
    try {
      const api = spr ?? (await loadSpr());
      switch (message.type) {
        case "spr.ping":
          sendResponse({ ok: true, data: { ready: true } });
          return;
        case "spr.lock":
          await api.lockSpr();
          sendResponse({ ok: true, data: null });
          return;
        case "spr.unlock": {
          const data = await api.unlockSpr(api.deserializeSessionSecrets(message.session as never));
          sendResponse({ ok: true, data });
          return;
        }
        case "spr.balances":
          sendResponse({ ok: true, data: await api.privateBalances() });
          return;
        case "spr.owner":
          sendResponse({ ok: true, data: api.privateOwner() });
          return;
        case "spr.deposit": {
          const session = api.deserializeSessionSecrets(message.session as never);
          sendResponse({
            ok: true,
            data: await api.deposit(session, String(message.mint), BigInt(String(message.amount))),
          });
          return;
        }
        case "spr.withdraw": {
          const session = api.deserializeSessionSecrets(message.session as never);
          sendResponse({
            ok: true,
            data: await api.withdraw(
              session,
              String(message.mint),
              BigInt(String(message.amount)),
              message.to ? String(message.to) : undefined,
            ),
          });
          return;
        }
        default:
          // Unknown spr.* — do not throw into the console as an uncaught rejection path for other callers.
          sendResponse({ ok: false, error: `Unsupported privacy op: ${message.type}` });
      }
    } catch (e) {
      sendResponse({ ok: false, error: e instanceof Error ? e.message : "Privacy operation failed." });
    }
  })();
  return true;
});
