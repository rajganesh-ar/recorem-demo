"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { STAGE_NAME, type Msg, type Stage, type Sum } from "@/lib/talent/types";
import { get, type Overview } from "../talent/api";

/* Small shared parts of the portal, and what every page needs to know. */
export interface Status { in: boolean; team: boolean; staff: boolean; clientId: string | null; employers: { id: string; name: string; sample: boolean }[]; employer: string | null; needsPass: boolean; ai: boolean; voice: boolean; store: string }
export interface Env { st: Status; o: Overview; reload: () => Promise<unknown>; go: (to: string) => void; person: (id: string) => void; say: (t: string, bad?: boolean) => void }
export const EnvCtx = createContext<Env>(null!);
export const useEnv = () => useContext(EnvCtx);

/** Reads from the portal's API and keeps it fresh. */
export function useGet<T>(path: string | null, every = 0): { d: T | null; err: string; load: () => Promise<void> } {
  const [s, setS] = useState<{ p: string | null; d: T | null; err: string }>({ p: path, d: null, err: "" });
  const now = useRef(path);
  now.current = path;
  const load = useCallback(async () => {
    if (!path) return;
    try {
      const d = await get<T>(path);
      if (now.current === path) setS({ p: path, d, err: "" });
    } catch (e) {
      if (now.current === path) setS((x) => ({ p: path, d: x.p === path ? x.d : null, err: (e as Error).message }));
    }
  }, [path]);
  useEffect(() => {
    let off = false;
    let t: ReturnType<typeof setTimeout>;
    const run = async () => {
      if (!document.hidden) await load();
      if (!off && every) t = setTimeout(run, every);
    };
    void run();
    return () => { off = true; clearTimeout(t); };
  }, [load, every]);
  return { d: s.p === path ? s.d : null, err: s.p === path ? s.err : "", load };
}

export const initials = (n: string) => n.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
export const Avatar = ({ name, lg }: { name: string; lg?: boolean }) => <span className={`z-av ${lg ? "lg" : ""}`} aria-hidden>{initials(name)}</span>;
export function Crumbs({ at }: { at: [string, string?][] }) {
  return <nav className="z-crumb" aria-label="Where you are">{at.map(([n, to], i) => <span key={i} style={{ display: "contents" }}>{i > 0 && <i className="ti ti-chevron-right" />}{to ? <a href={`#/${to}`}>{n}</a> : <span aria-current="page">{n}</span>}</span>)}</nav>;
}
export function Head({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return <div className="z-head"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{children}</div>;
}
export const None = ({ icon, text, children }: { icon: string; text: string; children?: ReactNode }) => <div className="z-none"><i className={`ti ${icon}`} />{text}{children && <div>{children}</div>}</div>;
export const Loading = ({ err }: { err?: string }) => (err ? <div className="z-err" role="alert">{err}</div> : <div className="z-none">Loading…</div>);

const TONE: Record<Stage, string> = { applied: "", screening: "acc", assessment: "acc", review: "warn", interview: "ok", offer: "ok", hired: "ok", rejected: "" };
export const StagePill = ({ s, live, gone }: { s: Stage; live?: boolean; gone?: boolean }) => (gone ? <span className="z-chip">Withdrew</span> : live ? <span className="z-chip live">With Ava now</span> : <span className={`z-chip ${TONE[s]}`}>{STAGE_NAME[s]}</span>);
export const Sample = () => <span className="z-chip" title="Made up for demonstrations">simulated</span>;

/** A panel that slides in from the right. Escape or a click outside closes it. */
export function Blade({ title, onClose, wide, foot, children }: { title: ReactNode; onClose: () => void; wide?: boolean; foot?: ReactNode; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", k);
    return () => { removeEventListener("keydown", k); was?.focus?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <><div className="z-shade" onClick={onClose} /><div className={`z-blade ${wide ? "wide" : ""}`} role="dialog" aria-modal="true" tabIndex={-1} ref={box}><header><h2>{title}</h2><button className="z-ic" onClick={onClose} aria-label="Close"><i className="ti ti-x" /></button></header><div>{children}</div>{foot && <footer>{foot}</footer>}</div></>;
}
export function Copy({ text, label }: { text: string; label: string }) {
  const [ok, setOk] = useState(false);
  return <div className="z-code"><pre>{text}</pre><button className="z-btn" onClick={() => navigator.clipboard.writeText(text).then(() => { setOk(true); setTimeout(() => setOk(false), 1500); }, () => {})} aria-label={`Copy ${label}`}>{ok ? "Copied" : "Copy"}</button></div>;
}
/** Words as removable tags; Enter or a comma adds one. */
export function Tags({ value, set, label, hint, list }: { value: string[]; set: (v: string[]) => void; label: string; hint?: string; list?: string }) {
  const [t, setT] = useState("");
  const add = (s: string) => { const l = s.split(",").map((x) => x.trim()).filter((x) => x && !value.includes(x)); if (l.length) set([...value, ...l]); setT(""); };
  return (
    <label className="z-f">{label}{hint && <small>{hint}</small>}
      <div className="z-tags">{value.map((x) => <span key={x}>{x}<button type="button" aria-label={`Remove ${x}`} onClick={(e) => { e.preventDefault(); set(value.filter((y) => y !== x)); }}><i className="ti ti-x" /></button></span>)}
        <input value={t} list={list} placeholder={value.length ? "Add another" : "Type and press Enter"} onChange={(e) => (e.target.value.endsWith(",") ? add(e.target.value) : setT(e.target.value))} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(t); } if (e.key === "Backspace" && !t && value.length) set(value.slice(0, -1)); }} onBlur={() => t.trim() && add(t)} /></div>
    </label>
  );
}
/** A score out of 100. It informs a person; it decides nothing. */
export function Ring({ n, label }: { n: number | null; label: string }) {
  const r = 27;
  const c = 2 * Math.PI * r;
  return <svg className="z-ring" viewBox="0 0 64 64" role="img" aria-label={`${label}: ${n === null ? "none yet" : `${n} out of 100`}`}><circle cx="32" cy="32" r={r} fill="none" stroke="#EAEBF3" strokeWidth="6" />{n !== null && <circle cx="32" cy="32" r={r} fill="none" stroke="var(--acc)" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${(c * n) / 100} ${c}`} transform="rotate(-90 32 32)" />}<text x="32" y="38" textAnchor="middle">{n ?? "–"}</text></svg>;
}
export const Level = ({ n }: { n: number }) => <span className="z-lvl" role="img" aria-label={`${n} of 4`}>{[1, 2, 3, 4].map((i) => <i key={i} className={i <= n ? "f" : ""} />)}</span>;
export const when = (t: number) => new Date(t).toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const day = (t: number) => new Date(t).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });

export interface AppRow {
  id: string; candidateId: string; name: string; title: string; location: string; years: number | null; sample: boolean; jobId: string; job: string; employer: string; stage: Stage; stageAt: number; at: number; via: string; match: number; summary: string; summaryBy: "ai" | "rules"; met: number; must: number;
  sum: Sum | null; review: { outcome: "verified" | "unsure"; levels: number[]; at: number } | null; stars: number | null; notes: number; unread: boolean; meet: number | null; offer: string | null; withdrawn: boolean; by?: string;
}
export function Chat({ msgs, mine, send, hint }: { msgs: Msg[]; mine: (m: Msg) => boolean; send: (t: string) => Promise<unknown>; hint: string }) {
  const [t, setT] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async () => { if (!t.trim() || busy) return; setBusy(true); try { await send(t); setT(""); } catch { /* the page shows why */ } setBusy(false); };
  return (
    <div>
      <div className="z-chat">{msgs.length ? msgs.map((m) => <div key={m.id} className={`z-msg ${mine(m) ? "me" : ""}`}>{m.text}<small>{m.name}, {when(m.at)}</small></div>) : <p className="dim">{hint}</p>}</div>
      <form style={{ display: "flex", gap: 8 }} onSubmit={(e) => { e.preventDefault(); void go(); }}><input className="z-in" style={{ flex: 1 }} value={t} onChange={(e) => setT(e.target.value)} placeholder="Write a message" aria-label="Message" maxLength={1500} /><button className="z-btn pri" disabled={!t.trim() || busy}>Send</button></form>
    </div>
  );
}
