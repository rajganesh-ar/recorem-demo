"use client";
import type { Action } from "@/lib/engine";
import type { MeView } from "@/lib/talent/me";

export type View = MeView;
export class Lost extends Error {}
async function send<T>(url: string, b?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(url, b === undefined ? { cache: "no-store" } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
  } catch {
    throw new Error("We couldn't reach the server. Check your connection and try again.");
  }
  const j = await r.json().catch(() => ({ error: "Something went wrong. Please try again." }));
  if (r.status === 404 && b === undefined) throw new Lost("gone");
  if (!r.ok) throw new Error(j.error ?? "Something went wrong. Please try again.");
  return j as T;
}
export const load = (code: string) => send<View>(`/api/me/${encodeURIComponent(code)}`);
export const tell = <T = unknown>(code: string, op: string, more: Record<string, unknown> = {}) => send<T>(`/api/me/${encodeURIComponent(code)}`, { op, ...more });
export const act = (code: string, a: Action) => send<{ ok: true; candidateId?: string; jobId?: string }>(`/api/s/${encodeURIComponent(code)}/action`, a);
export type Said = { say: string; i: number; of: number; over: boolean; left?: "later" | "person" };
