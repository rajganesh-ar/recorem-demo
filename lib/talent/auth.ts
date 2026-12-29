import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getDb, sha } from "./store";

/*
 * The talent pool holds real people's CVs, so it is closed unless someone has the passcode.
 * On a PC without a passcode it opens only for requests addressed to localhost.
 * Recorem's team sees everything. An employer signs in with its own access code and sees only its own hiring.
 */
const PASS = process.env.DEMO_PASSCODE;
const HOSTED = !!process.env.RAILWAY_ENVIRONMENT || !!process.env.RAILWAY_PROJECT_ID;
const COOKIE = "rt";
/** The employer's current code is part of the signature, so replacing the code signs everyone else out. */
const sign = (exp: number, client = "", code = "") => `${exp}.${client}.${createHmac("sha256", `talent:${PASS ?? "local"}`).update(`${exp}.${client}.${code}`).digest("hex")}`;
const same = (a: string, b: string) => {
  const x = createHmac("sha256", "cmp").update(a).digest();
  const y = createHmac("sha256", "cmp").update(b).digest();
  return timingSafeEqual(x, y);
};
export interface Who { clientId: string | null; staff?: boolean } // clientId null = Recorem's own team; staff = a team member seeing what one employer sees
const VIEW = "va";
/** Recorem's team can look at the portal as one employer. The cookie only narrows what they see, and does nothing for anyone else. */
export async function whoIs(req: Request): Promise<Who | null> {
  const w = await signedIn(req);
  if (!w || w.clientId !== null) return w;
  const id = (await cookies()).get(VIEW)?.value;
  return { clientId: id && (await getDb()).clients.has(id) ? id : null, staff: true };
}
export const viewAs = async (id: string) => (await cookies()).set(VIEW, id, { httpOnly: true, sameSite: "strict", secure: HOSTED, path: "/", maxAge: id ? HOURS * 3600 : 0 });
async function signedIn(req: Request): Promise<Who | null> {
  if (!PASS && HOSTED) return null;
  const v = (await cookies()).get(COOKIE)?.value ?? "";
  const [e, id] = v.split(".");
  const exp = Number(e);
  if (exp > Date.now()) {
    if (!id && PASS && same(v, sign(exp))) return { clientId: null };
    const c = id ? (await getDb()).clients.get(id) : undefined;
    if (c?.loginHash && same(v, sign(exp, c.id, c.loginHash))) return { clientId: c.id };
  }
  return !PASS && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.get("host") ?? "") ? { clientId: null } : null;
}
export const needsPass = () => !!PASS || HOSTED;

const tries = new Map<string, number[]>();
/** At most `max` calls per key in `ms`. In memory, so it resets when the server restarts. */
export function limited(key: string, max: number, ms: number): boolean {
  const now = Date.now();
  const l = (tries.get(key) ?? []).filter((t) => now - t < ms);
  l.push(now);
  tries.set(key, l);
  if (tries.size > 5000) for (const [k, v] of tries) if (now - v[v.length - 1] > 3600_000) tries.delete(k);
  return l.length > max;
}
/** The last address in the list is the one our own proxy added; earlier ones can be made up by the caller. */
export const ipOf = (req: Request) => req.headers.get("x-forwarded-for")?.split(",").pop()?.trim() || "local";
const HOURS = 12;
const put = async (v: string, age: number) => (await cookies()).set(COOKIE, v, { httpOnly: true, sameSite: "strict", secure: HOSTED, path: "/", maxAge: age });
/** The team's passcode, or an employer's access code. */
export async function signIn(pass: string): Promise<boolean> {
  if (!PASS && HOSTED) return false;
  const exp = Date.now() + HOURS * 3600_000;
  if (PASS && same(pass, PASS)) {
    await put(sign(exp), HOURS * 3600);
    return true;
  }
  if (!/^re_[0-9a-f]{32}$/.test(pass)) return false;
  const h = sha(pass);
  const c = [...(await getDb()).clients.values()].find((x) => x.loginHash && same(x.loginHash, h));
  if (!c) return false;
  await put(sign(exp, c.id, c.loginHash), HOURS * 3600);
  return true;
}
export const signOut = () => put("", 0);
