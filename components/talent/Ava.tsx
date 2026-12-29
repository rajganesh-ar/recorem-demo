"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Action } from "@/lib/talent/read";
import type { Board, Tile, TileData } from "@/lib/talent/types";
import { lines, type Row } from "./api";
import { People } from "./Bits";
import { Chart } from "./Charts";
import { Orb, type AvaState } from "./Orb";
import { browserCan, BrowserVoice, LiveVoice, type Levels, type Voice } from "./voice";

export type Draft = Omit<Board, "at" | "by">;
export interface Turn { id: number; q: string; a: string; instant: string; rows: Row[]; tiles: { tile: Tile; data: TileData }[]; board: Draft | null; by: "engine" | "ai" | null; ms: number | null; note?: string; error?: string }
const NONE: Levels = { l: 0, low: 0, high: 0 };
const IDLE_MS = 90_000; // stops listening by herself after a quiet minute and a half
export const IDEAS = ["Applications by stage for every employer", "Build a dashboard for healthcare with the funnel, applicants by city and applications by week", "How many people know SAP FICO with 8+ years?", "Open jobs by industry", "Best people for the SAP FICO Consultant job"];

/** One conversation with Ava, shared by every page: typed or spoken, with charts, people and dashboard drafts. */
export function useAva({ live, page, onAction, onDraft }: { live: boolean; page: string; onAction: (a: Action, last: Tile | null) => void; onDraft: (d: Draft) => void }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<AvaState>("off");
  const [heard, setHeard] = useState("");
  const [err, setErr] = useState("");
  const [lang, setLang] = useState("en-IN");
  const [std, setStd] = useState(false); // the live service was busy, so she uses the browser's voice
  const voice = useRef<Voice | null>(null);
  const tref = useRef<Turn[]>([]);
  const run = useRef(0);
  const speaking = useRef(false);
  const working = useRef(false);
  const idle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cb = useRef({ onAction, onDraft, page });
  tref.current = turns;
  cb.current = { onAction, onDraft, page };

  const end = useCallback((why = "") => {
    clearTimeout(idle.current);
    voice.current?.stop();
    voice.current = null;
    speaking.current = false;
    setState("off");
    setHeard("");
    if (why) setErr(why);
  }, []);
  const settle = useCallback(() => {
    if (!voice.current) return;
    setState(speaking.current ? "speaking" : working.current ? "thinking" : "listening");
    clearTimeout(idle.current);
    if (!speaking.current && !working.current) idle.current = setTimeout(() => end("Ava stopped listening because it was quiet."), IDLE_MS);
  }, [end]);
  useEffect(() => () => end(), [end]);

  const ask = useCallback(async (text: string, spoken = false) => {
    const me = ++run.current;
    const mine = () => run.current === me;
    const v = spoken ? voice.current : null;
    const history = tref.current.filter((t) => !t.error && (t.a || t.instant)).slice(-4).map((t) => ({ q: t.q, a: t.a || t.instant }));
    const last = [...tref.current].reverse().flatMap((t) => t.tiles.at(-1)?.tile ?? [])[0] ?? null;
    let cur: Turn = { id: me, q: text, a: "", instant: "", rows: [], tiles: [], board: null, by: null, ms: null };
    const put = (p: Partial<Turn>) => {
      cur = { ...cur, ...p };
      setTurns((l) => l.map((t) => (t.id === me ? cur : t)));
    };
    working.current = true;
    setBusy(true);
    setErr("");
    setTurns((l) => [...l.slice(-30), cur]);
    if (v) settle();
    // Sentences are spoken as soon as they are complete, not when the whole answer is.
    let buf = "";
    let said = false;
    let bye = false;
    const tell = (s: string) => {
      if (!v || voice.current !== v || !mine() || !s.trim()) return;
      said = true;
      v.say(s.trim());
    };
    const filler = v && setTimeout(() => !said && tell("Let me check."), 1500);
    try {
      await lines("ask", { q: text, history, voice: spoken, page: cb.current.page }, (o) => {
        if (!mine()) return;
        if (o.type === "instant") put({ instant: o.text as string, rows: o.rows as Row[], ms: o.ms as number });
        else if (o.type === "tile") put({ tiles: [...cur.tiles, { tile: o.tile as Tile, data: o.data as TileData }] });
        else if (o.type === "board") {
          put({ board: o.board as Draft });
          if (v) cb.current.onDraft(o.board as Draft);
        } else if (o.type === "action") {
          const a = o.action as Action;
          if (a.do === "stop") bye = true;
          else cb.current.onAction(a, last);
        } else if (o.type === "text") {
          put({ a: cur.a + (o.text as string) });
          buf += o.text as string;
          for (let m = /^([\s\S]{12,}?[.!?])(?=\s)\s*/.exec(buf); m; m = /^([\s\S]{12,}?[.!?])(?=\s)\s*/.exec(buf)) {
            tell(m[1]);
            buf = buf.slice(m[0].length);
          }
        } else if (o.type === "done") {
          put({ by: o.by as Turn["by"], ...(o.by === "engine" ? { a: "" } : {}), rows: (o.rows as Row[]) ?? cur.rows, note: o.note as string, ms: (o.ms as number) ?? cur.ms });
          tell(o.by === "engine" ? cur.instant : buf);
        } else if (o.type === "error") put({ error: o.error as string });
      });
    } catch (e) {
      put({ error: (e as Error).message });
    }
    if (filler) clearTimeout(filler);
    if (!mine()) return;
    if (cur.error) tell("Sorry, that didn't work. Please try again.");
    working.current = false;
    setBusy(false);
    if (v) {
      settle();
      if (bye) setTimeout(() => voice.current === v && end(), 1400);
    }
  }, [settle, end]);

  const start = useCallback(async () => {
    setErr("");
    setHeard("");
    if (!live && !browserCan()) return setErr("Voice needs Chrome or Edge here. Typing works everywhere.");
    setState("connecting");
    const ev = {
      partial: (t: string) => { setHeard(t); clearTimeout(idle.current); },
      heard: (t: string) => {
        setHeard("");
        voice.current?.hush();
        void ask(t, true);
      },
      speaking: (on: boolean) => { speaking.current = on; settle(); },
      barge: () => { run.current++; working.current = false; setBusy(false); settle(); },
      failed: (m: string) => end(m),
      note: (m: string) => { setErr(m); setStd(true); },
    };
    const v: Voice = live ? new LiveVoice(ev, lang) : new BrowserVoice(ev, lang);
    voice.current = v;
    try {
      await v.start();
      if (voice.current === v) settle();
    } catch (e) {
      if (voice.current === v) end((e as Error).message);
    }
  }, [live, lang, ask, settle, end]);
  const levels = useCallback(() => voice.current?.levels() ?? NONE, []);
  const now = useCallback(() => voice.current?.now() ?? null, []);
  return { turns, busy, state, heard, err, lang, setLang, ask, start, end, levels, now, live, std, toggle: () => (voice.current ? end() : void start()) };
}
export type Ava = ReturnType<typeof useAva>;

const WORD: Record<AvaState, string> = { off: "Tap to talk to Ava", connecting: "Connecting…", listening: "Listening", thinking: "Thinking", speaking: "Speaking" };

/** What she is saying, each word lighting up as it is spoken; or what she hears. */
function Caption({ ava }: { ava: Ava }) {
  const [c, setC] = useState<{ text: string; upto: number } | null>(null);
  useEffect(() => {
    if (ava.state !== "speaking") return setC(null);
    const id = setInterval(() => {
      const n = ava.now();
      if (n) setC({ text: n.text, upto: Math.round(n.text.length * n.part) });
    }, 70);
    return () => clearInterval(id);
  }, [ava.state, ava.now]); // eslint-disable-line react-hooks/exhaustive-deps
  if (c) {
    let i = 0;
    return <p className="v-cap">{c.text.split(/(\s+)/).map((w, k) => { const on = i < c.upto; i += w.length; return <span key={k} className={on ? "on" : ""}>{w}</span>; })}</p>;
  }
  if (ava.heard) return <p className="v-cap you">{ava.heard}</p>;
  return null;
}

/** The full-size Ava on her own page. */
export function AvaPage({ ava, ai, ideas, onOpen, onDraft, onAdd }: { ava: Ava; ai: boolean; ideas?: string[]; onOpen: (id: string) => void; onDraft: (d: Draft) => void; onAdd: (t: Tile) => void }) {
  const [q, setQ] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Braces matter: newer browsers return a promise here, which React would take for a clean-up function.
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [ava.turns.length, ava.busy]);
  const big = !ava.turns.length;
  return (
    <div className="v-page">
      <section className={`v-stage ${big ? "hero" : ""} ${ava.state}`} aria-label="Voice">
        <button className="v-orb" onClick={ava.toggle} aria-pressed={ava.state !== "off"} aria-label={ava.state === "off" ? "Start talking to Ava" : "Stop talking to Ava"}><Orb state={ava.state} levels={ava.levels} size={big ? 300 : 190} label={`Ava, ${WORD[ava.state].toLowerCase()}`} /></button>
        <div className="v-say">
          <b role="status">{WORD[ava.state]}</b>
          <Caption ava={ava} />
          {!ava.heard && ava.state !== "speaking" && <p className="v-hint">{ava.state === "off" ? "Ask about people, jobs and employers, or have her build a dashboard." : ava.state === "listening" ? "Just speak. You can interrupt her at any time. Say “stop” to finish." : ""}</p>}
          {ava.err && <p className="v-err" role="alert">{ava.err}</p>}
          <div className="v-row">
            {ava.state !== "off" && <button className="v-btn" onClick={() => ava.end()}><i className="ti ti-player-stop" /> Stop</button>}
            <label><span className="v-sr">Accent</span><select value={ava.lang} disabled={ava.state !== "off"} onChange={(e) => ava.setLang(e.target.value)}><option value="en-IN">Indian English</option><option value="en-US">US English</option></select></label>
            <span className="v-src">{ava.live && !ava.std ? "Live voice" : "Standard voice"}</span>
          </div>
        </div>
      </section>
      <div className="t-turns" aria-live="polite">
        {big && <div className="v-ideas">{(ideas ?? IDEAS).map((x) => <button key={x} className="btn" onClick={() => ava.ask(x)}>{x}</button>)}</div>}
        {ava.turns.map((t) => <TurnView key={t.id} t={t} onOpen={onOpen} onDraft={onDraft} onAdd={onAdd} />)}
        <div ref={end} />
      </div>
      <form className="t-askbar" onSubmit={(e) => { e.preventDefault(); if (q.trim() && !ava.busy) { void ava.ask(q.trim()); setQ(""); } }}>
        <input className="in" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask a question, or describe a dashboard to build" aria-label="Question" />
        <button className="btn pri" disabled={ava.busy || !q.trim()}>{ava.busy ? "Working…" : "Ask"}</button>
      </form>
      {!ai && <p className="note" style={{ textAlign: "center", margin: "6px 0 0" }}>Recorem AI isn't connected on this server, so answers come from the instant search only.</p>}
    </div>
  );
}
function TurnView({ t, onOpen, onDraft, onAdd }: { t: Turn; onOpen: (id: string) => void; onDraft: (d: Draft) => void; onAdd: (t: Tile) => void }) {
  return (
    <div className="t-turn">
      <div className="bub user" style={{ marginLeft: "auto", width: "fit-content" }}>{t.q}</div>
      <div className="card pad">
        {t.error ? <div className="err">{t.error}</div> : <p style={{ margin: 0, whiteSpace: "pre-wrap", fontSize: 15 }}>{t.a || t.instant || "Working on it…"}</p>}
        <div className="note" style={{ margin: "6px 0" }}>
          {t.by === "ai" ? "Recorem AI, from live data" : t.by === "engine" ? "Instant answer" : t.instant ? "Instant answer. Recorem AI is writing a fuller one…" : ""}
          {t.by && t.ms !== null && ` · ${t.ms < 1000 ? `${t.ms} ms` : `${(t.ms / 1000).toFixed(1)} s`}`}{t.note && <> · {t.note}</>}
        </div>
        {t.tiles.map((x, i) => <section key={i} className="v-tile"><header><b>{x.tile.title}</b><button className="btn sm" onClick={() => onAdd(x.tile)}><i className="ti ti-layout-dashboard" /> Add to dashboard</button></header><div style={{ height: x.tile.kind === "kpi" ? 70 : 260 }}><Chart t={x.tile} d={x.data} /></div></section>)}
        {t.board && <section className="v-tile"><header><b>{t.board.name}</b><button className="btn sm pri" onClick={() => onDraft(t.board!)}>Open the draft</button></header><ul>{t.board.tiles.map((x) => <li key={x.id}>{x.title}</li>)}</ul></section>}
        {!!t.rows.length && !t.tiles.length && <div className="t-scrollx"><People rows={t.rows} onOpen={onOpen} /></div>}
      </div>
    </div>
  );
}

/** Ava on every other page: a small orb that opens into a caption panel while she talks. */
export function AvaDock({ ava, open }: { ava: Ava; open: () => void }) {
  const on = ava.state !== "off";
  const t = ava.turns.at(-1);
  return (
    <div className={`v-dock ${on || ava.err ? "on" : ""}`}>
      {(on || ava.err) && <div className="v-panel">
        <div className="v-top"><b role="status">{on ? WORD[ava.state] : "Ava"}</b><button onClick={open}>Open conversation</button></div>
        <Caption ava={ava} />
        {!ava.heard && ava.state !== "speaking" && t && on && <p className="v-hint">{t.a || t.instant}</p>}
        {ava.err && <p className="v-err" role="alert">{ava.err}</p>}
      </div>}
      <button className="v-orb" onClick={ava.toggle} aria-pressed={on} aria-label={on ? "Stop talking to Ava" : "Talk to Ava"} title={on ? "Stop" : "Talk to Ava"}><Orb state={ava.state} levels={ava.levels} size={on ? 104 : 84} label={`Ava, ${WORD[ava.state].toLowerCase()}`} /></button>
    </div>
  );
}
