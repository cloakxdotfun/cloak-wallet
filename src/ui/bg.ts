import type { Reply, Request } from "../lib/protocol";

export async function bg<T = unknown>(req: Request): Promise<T> {
  const reply = (await chrome.runtime.sendMessage(req)) as Reply<T>;
  if (!reply?.ok) throw Object.assign(new Error(reply?.error || "Request failed"), { code: reply?.code });
  return reply.data;
}
