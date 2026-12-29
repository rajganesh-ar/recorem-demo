"use client";
export async function get<T>(p: string): Promise<T> {
  const r = await fetch(`/api/talent/${p}`, { cache: "no-store" });
  const j = await r.json().catch(() => ({ error: "Connection problem" }));
  if (!r.ok) throw new Error(j.error ?? "Error");
  return j as T;
}
export async function post<T>(p: string, b: unknown): Promise<T> {
  const r = await fetch(`/api/talent/${p}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
  const j = await r.json().catch(() => ({ error: "Connection problem" }));
  if (!r.ok) throw new Error(j.error ?? "Error");
  return j as T;
}
/** Reads a reply that arrives one JSON line at a time. */
export async function lines(p: string, b: unknown, on: (o: Record<string, unknown> & { type: string }) => void) {
  const r = await fetch(`/api/talent/${p}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
  if (!r.ok || !r.body) throw new Error((await r.json().catch(() => ({}))).error ?? "Error");
  const rd = r.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await rd.read();
    buf += dec.decode(value, { stream: !done });
    const parts = buf.split("\n");
    buf = parts.pop()!;
    for (const l of parts) if (l.trim()) on(JSON.parse(l));
    if (done) return;
  }
}
export interface Row { id: string; name: string; title: string; years: number | null; location: string; region: string; skills: string[]; more: number; noticeDays: number | null; source: string; at: number; needsReview: string | null; sample?: boolean; note?: string }
export interface ClientRow { id: string; name: string; region: string; color: string; tagline: string; sample: boolean; webhook: string; apiKeyHint: string; hasKey: boolean; hasLogin: boolean; loginHint?: string; sector?: string; jobs: number; applications: number; labels: number; tuning: number | null }
export interface JobRow { id: string; clientId: string; title: string; location: string; pay: string; jd: string; must: string[]; nice: string[]; minYears: number; open: boolean; at: number; source: string; sector: string; checks: string[]; applications: number }
export interface Overview {
  ai: boolean; store: string; team: boolean; samples: number; samplesOn: boolean; total: number; optedIn: number; needsReview: number;
  skills: { name: string; n: number }[]; locations: { name: string; n: number }[]; regions: { name: string; n: number }[]; years: { name: string; n: number }[]; sources: { name: string; n: number }[];
  clients: ClientRow[]; jobs: JobRow[]; recent: { id: string; name: string; job: string; via: string; at: number }[];
}
export const REGION: Record<string, string> = { US: "United States", IN: "India", GCC: "Gulf (GCC)", SEA: "Southeast Asia", Other: "Not stated" };
export const yrs = (y: number | null) => (y === null ? "Not stated" : `${y} yr${y === 1 ? "" : "s"}`);
