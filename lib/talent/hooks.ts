import "server-only";
import { createHmac } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import type { Client } from "./types";

const LOCAL_OK = process.env.TALENT_ALLOW_LOCAL_HOOKS === "1";
const inner = (ip: string) => {
  const v4 = ip.replace(/^::ffff:/i, "");
  if (isIP(v4) === 4) {
    const [a, b] = v4.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168);
  }
  return !/^[23]/.test(ip); // only public IPv6
};
/** Only public https addresses, so a webhook can't be pointed at our own network. */
export async function checkHook(url: string): Promise<string | null> {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return "That isn't a web address";
  }
  if (LOCAL_OK && u.hostname === "localhost") return null;
  if (u.protocol !== "https:") return "Use an https address";
  try {
    const ips = await lookup(u.hostname.replace(/^\[|\]$/g, ""), { all: true });
    return ips.some((x) => inner(x.address)) ? "That address is on a private network" : null;
  } catch {
    return "That address can't be found";
  }
}
export async function send(c: Client, event: string, data: Record<string, unknown>): Promise<{ ok: boolean; info: string }> {
  if (!c.webhook) return { ok: false, info: "No webhook set" };
  const bad = await checkHook(c.webhook);
  if (bad) return { ok: false, info: bad };
  const slack = new URL(c.webhook).hostname === "hooks.slack.com";
  const body = JSON.stringify(slack ? { text: `Recorem · ${event}: ${data.name ?? ""} for ${data.job ?? ""}` } : { event, client: c.id, at: new Date().toISOString(), data });
  try {
    const r = await fetch(c.webhook, { method: "POST", redirect: "error", signal: AbortSignal.timeout(8000), headers: { "Content-Type": "application/json", "X-Recorem-Event": event, "X-Recorem-Signature": `sha256=${createHmac("sha256", c.webhookSecret).update(body).digest("hex")}` }, body });
    return { ok: r.ok, info: `Answered ${r.status}` };
  } catch {
    return { ok: false, info: "No answer from that address" };
  }
}
