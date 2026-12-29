"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Orb, type AvaState } from "@/components/talent/Orb";
import { browserCan, mine as own, type Levels } from "@/components/talent/voice";
import { act, tell, type Said, type View } from "./api";
import { Icon } from "./bits";
import { AvaVoice } from "./voice";

const QUIET: Levels = { l: 0, low: 0, high: 0 };
const PAUSE = 1500; // quiet for this long after a whole sentence means they have finished
const HOLD = 2800; // but "and", "because" or "um" at the end means there is more to come
const MORE = /\b(and|but|so|or|because|then|with|to|the|a|an|of|for|in|on|at|my|our|their|is|was|were|if|when|which|that|like|also|um+|uh+|er+)$/i;
const READY = 900; // "yes, I'm ready" needs no wait
const SHORT = 2000; // a few words into an answer there is often more to come
const SETTLE = 700; // words still being worked out get a little longer
const DEAF = 12_000; // nothing heard for this long: say so, don't just sit there
const flat = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const WORD: Record<AvaState, string> = { off: "Ava", connecting: "Connecting…", listening: "Listening to you", thinking: "Ava is thinking…", speaking: "Ava is speaking" };
type Phase = "intro" | "live" | "over";
interface Turn { role: "agent" | "user"; text: string }

/** The first interview with Ava. Spoken or typed, and the person can change between the two at any point. */
export function Talk({ code, v, close, next }: { code: string; v: View; close: () => void; next: () => void }) {
  const [phase, setPhase] = useState<Phase>("intro");
  const [mode, setMode] = useState<"voice" | "typing">("typing");
  const [ok, setOk] = useState(v.talk.status === "live");
  const [state, setState] = useState<AvaState>("off");
  const [say, setSay] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState(""); // what she has heard so far, or what is being typed
  const [q, setQ] = useState({ i: v.talk.i, of: v.talk.of });
  const [left, setLeft] = useState<Said["left"]>();
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [stop, setStop] = useState(false);
  const [canVoice, setCanVoice] = useState(false);
  const [deaf, setDeaf] = useState(false);
  const voice = useRef<AvaVoice | null>(null);
  const parts = useRef<string[]>([]);
  const partial = useRef("");
  const nth = useRef(-1); // the question she is on
  nth.current = q.i;
  const sent = useRef({ text: "", at: 0 });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const speaking = useRef(false);
  const working = useRef(false);
  const ending = useRef(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const c = v.client;

  useEffect(() => {
    setCanVoice(!!navigator.mediaDevices?.getUserMedia && (v.voice || browserCan()));
    document.body.style.overflow = "hidden";
    wrap.current?.focus();
    return () => { document.body.style.overflow = ""; };
  }, [v.voice]);
  const quiet = useCallback(() => {
    clearTimeout(timer.current);
    voice.current?.stop();
    voice.current = null;
    speaking.current = false;
    parts.current = [];
    partial.current = "";
    setState("off");
  }, []);
  useEffect(() => () => quiet(), [quiet]);
  // The screen stays on while they talk.
  useEffect(() => {
    if (phase !== "live" || mode !== "voice") return;
    let lock: { release(): Promise<void> } | null = null;
    let off = false;
    (navigator as Navigator & { wakeLock?: { request(t: "screen"): Promise<{ release(): Promise<void> }> } }).wakeLock?.request("screen").then((l) => { if (off) void l.release(); else lock = l; }, () => {});
    return () => { off = true; void lock?.release().catch(() => {}); };
  }, [phase, mode]);

  // If she hears nothing at all, she says so.
  useEffect(() => {
    setDeaf(false);
    if (phase !== "live" || mode !== "voice" || state !== "listening" || draft) return;
    const t = setTimeout(() => setDeaf(true), DEAF);
    return () => clearTimeout(t);
  }, [phase, mode, state, draft]);

  const settle = () => { if (voice.current) setState(speaking.current ? "speaking" : working.current ? "thinking" : "listening"); };
  const finish = useCallback((l?: Said["left"]) => { quiet(); setLeft(l); setPhase("over"); }, [quiet]);
  const heardAll = () => [...parts.current, partial.current].join(" ").replace(/\s+/g, " ").trim();

  const answer = useCallback(async (text: string) => {
    const t = text.trim();
    if (!t || working.current) return;
    working.current = true;
    sent.current = { text: flat(t), at: Date.now() };
    clearTimeout(timer.current);
    parts.current = [];
    partial.current = "";
    setBusy(true); setErr(""); setTurns((l) => [...l, { role: "user", text: t }]);
    settle();
    try {
      const r = await tell<Said>(code, "talk.say", { text: t });
      setDraft("");
      setQ({ i: r.i, of: r.of });
      if (r.say) { setSay(r.say); setTurns((l) => [...l, { role: "agent", text: r.say }]); }
      if (!voice.current && !r.over) setTimeout(() => box.current?.focus({ preventScroll: true }), 30);
      if (r.over) {
        // She finishes her sentence before the page moves on.
        if (voice.current && r.say) {
          ending.current = true;
          voice.current.say(r.say);
          setTimeout(() => ending.current && finish(r.left), Math.min(16_000, 4000 + r.say.length * 75));
          setLeft(r.left);
        } else finish(r.left);
      } else if (r.say) voice.current?.say(r.say);
    } catch (e) {
      setTurns((l) => l.slice(0, -1));
      setDraft(t); // nothing they said is lost
      if (voice.current) parts.current = [t];
      setErr((e as Error).message);
    }
    working.current = false;
    setBusy(false);
    settle();
  }, [code, finish]);
  const cb = useRef(answer);
  cb.current = answer;
  const wait = (more = 0) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => cb.current(heardAll()), more + (MORE.test(heardAll().replace(/[^\p{L}\p{N}]+$/u, "")) ? HOLD : nth.current < 0 ? READY : heardAll().split(" ").length < 6 ? SHORT : PAUSE));
  };
  // The last words of an answer can arrive again just after it was sent. They don't belong to the next question.
  const again = (t: string) => Date.now() - sent.current.at < 4000 && ` ${sent.current.text} `.includes(` ${flat(t)} `);

  const begin = async (by: "voice" | "typing") => {
    setBusy(true); setErr("");
    let mine: AvaVoice | null = null;
    if (by === "voice") {
      setMode("voice"); setState("connecting");
      const lang = /Asia\/(Kolkata|Calcutta)/.test(Intl.DateTimeFormat().resolvedOptions().timeZone) ? "en-IN" : "en-US";
      const ev = {
        // Every change starts the clock again, so an answer is sent even if the last words never settle.
        partial: (t: string) => { const x = t.trim(); if (!x || x === partial.current || working.current || ending.current || again(x)) return; partial.current = x; setDraft(heardAll()); wait(SETTLE); },
        heard: (t: string) => { if (!t.trim() || working.current || ending.current || again(t)) return; partial.current = ""; parts.current.push(t); setDraft(heardAll()); wait(); },
        speaking: (on: boolean) => { speaking.current = on; if (!on && ending.current) { ending.current = false; setTimeout(() => finish(leftRef.current), 500); } settle(); },
        barge: () => settle(),
        failed: (m: string) => lost(m),
      };
      mine = new AvaVoice(ev, lang, v.voice ? own(code) : null);
      voice.current = mine;
      try {
        await mine.start();
      } catch (e) {
        if (voice.current === mine) lost((e as Error).message);
        setBusy(false);
        return;
      }
      if (voice.current !== mine) return setBusy(false);
    } else { quiet(); setMode("typing"); }
    try {
      const r = await tell<Said>(code, "talk.start", { by });
      setQ({ i: r.i, of: r.of }); setSay(r.say); setPhase("live");
      setTurns((l) => (l.length ? l : v.talk.lines.length ? v.talk.lines.map((x) => ({ role: x.role, text: x.text })) : [{ role: "agent", text: r.say }]));
      mine?.say(r.say);
      if (by === "typing") setTimeout(() => box.current?.focus(), 50);
    } catch (e) {
      quiet(); setErr((e as Error).message);
    }
    setBusy(false);
    settle();
  };
  const leftRef = useRef<Said["left"]>(undefined);
  leftRef.current = left;
  // The reasons can name a supplier or a setting, so people see our own words, except about their microphone.
  const lost = (m: string) => {
    const kept = heardAll();
    const was = ending.current;
    ending.current = false;
    quiet();
    if (was) return finish(leftRef.current);
    setMode("typing"); setDraft(kept);
    setErr(/microphone|Chrome or Edge|Ava's voice/i.test(m) ? m : "The voice line dropped. Nothing is lost: carry on by typing, or start voice again.");
  };
  const swap = () => { if (mode === "voice") { const kept = heardAll(); quiet(); setMode("typing"); setDraft(kept); setTimeout(() => box.current?.focus(), 50); } else void begin("voice"); };
  const later = () => { quiet(); close(); };
  const endNow = async () => { setBusy(true); try { await tell(code, "talk.end"); quiet(); if (q.i < 0) close(); else finish(); } catch (e) { setErr((e as Error).message); } setBusy(false); };
  const person = async () => { setBusy(true); try { await act(code, { type: "human.request", candidateId: v.state.candidates[0].id }); quiet(); setLeft("person"); setPhase("over"); } catch (e) { setErr((e as Error).message); } setBusy(false); };
  const levels = useCallback(() => voice.current?.levels() ?? QUIET, []);

  return (
    <div className="k-room" role="dialog" aria-modal="true" aria-label="Interview with Ava" tabIndex={-1} ref={wrap}>
      <header><span><b>{v.job.title}</b>{c.name}</span>{phase !== "over" && <button className="k-ghost" onClick={phase === "live" ? () => setStop(true) : later}><Icon n="x" /> {phase === "live" ? "Stop" : "Close"}</button>}</header>

      {phase === "intro" && <div className="k-stage intro">
        <Orb state={state} levels={levels} size={180} label="Ava, Recorem's AI interviewer" />
        <h1>Hi {v.me.first}, I'm Ava</h1>
        <p>I'm an AI interviewer from Recorem. I'll ask {v.talk.of} short questions. It takes about {v.talk.minutes} minutes.</p>
        {!!v.talk.topics.length && <div className="k-topics"><b>What we'll talk about</b>{v.talk.topics.map((t) => <span key={t}>{t}</span>)}</div>}
        <ul className="k-rules">
          <li><Icon n="file-text" /> Your answers are recorded as text. If you speak, your words are written down as you talk.</li>
          <li><Icon n="user-check" /> A person at Recorem reads them, and {c.name} decides. I can't turn anyone down.</li>
          <li><Icon n="hand-stop" /> You can stop, ask me to repeat, or ask for a person at any time. It won't count against you.</li>
        </ul>
        <label className="k-tick dark"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} /><span>I understand that Ava is AI, and I agree to my answers being recorded.</span></label>
        {err && <p className="k-note bad" role="alert"><Icon n="alert-circle" /> {err}</p>}
        <div className="k-row mid">
          {canVoice && <button className="k-btn glow lg" disabled={!ok || busy} onClick={() => begin("voice")}><Icon n="microphone" /> {state === "connecting" ? "Connecting…" : "Talk to Ava"}</button>}
          <button className={`k-btn lg ${canVoice ? "line" : "glow"}`} disabled={!ok || busy} onClick={() => begin("typing")}><Icon n="keyboard" /> {canVoice ? "Type instead" : "Start, and type my answers"}</button>
        </div>
        <button className="k-ghost" disabled={busy} onClick={person}>I'd rather talk to a person</button>
      </div>}

      {phase === "live" && <div className={`k-stage ${mode}`}>
        <div className="k-count"><span>{q.i < 0 ? "Getting started" : `Question ${q.i + 1} of ${q.of}`}</span><div>{Array.from({ length: q.of }, (_, i) => <i key={i} className={i < q.i ? "done" : i === q.i ? "now" : ""} />)}</div></div>
        <Orb state={mode === "typing" ? (busy ? "thinking" : "off") : state} levels={levels} size={mode === "voice" ? 230 : 110} label={mode === "voice" ? WORD[state] : "Ava"} />
        {mode === "voice" && <b className="k-state" role="status">{WORD[state]}</b>}
        <p className={`k-say ${say.length > 170 ? "long" : ""}`} aria-live="polite">{say}</p>
        {mode === "voice" ? <>
          <p className="k-heard">{draft || (state === "listening" && (deaf || voice.current?.silent) ? `I can't hear you yet. ${voice.current?.mic ? `I'm listening through “${voice.current.mic}”. If that's not your microphone, choose another one in your browser's settings` : "Check that your microphone is on"}, or choose “Type instead”.` : state === "listening" ? "I'm listening. Take your time, and I'll wait until you've finished." : "")}</p>
          {err && <p className="k-note bad" role="alert"><Icon n="alert-circle" /> {err}</p>}
          <div className="k-row mid">
            {state === "speaking" && !left
              ? <button key="now" className="k-btn glow lg" onClick={() => voice.current?.hush()}><Icon n="microphone" /> Answer now</button>
              : <button key="done" className="k-btn glow lg" disabled={busy || !draft.trim()} onClick={() => answer(heardAll() || draft)}><Icon n="check" /> I've finished</button>}
            <button className="k-btn line lg" disabled={busy || state === "speaking"} onClick={() => voice.current?.say(say)}><Icon n="repeat" /> Repeat</button>
            <button className="k-btn line lg" disabled={busy} onClick={swap}><Icon n="keyboard" /> Type instead</button>
          </div>
        </> : <form className="k-type" onSubmit={(e) => { e.preventDefault(); void answer(draft); }}>
          <textarea ref={box} value={draft} onChange={(e) => setDraft(e.target.value)} rows={4} maxLength={4000} placeholder={q.i < 0 ? "Type “yes” when you're ready" : "Type your answer. A real example helps."} aria-label="Your answer" readOnly={busy} aria-busy={busy} onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void answer(draft); } }} />
          {err && <p className="k-note bad" role="alert"><Icon n="alert-circle" /> {err}</p>}
          <div className="k-row mid">
            {q.i < 0 && !draft && <button type="button" className="k-btn glow lg" disabled={busy} onClick={() => answer("Yes, I'm ready")}>I'm ready</button>}
            {(q.i >= 0 || draft) && <button className="k-btn glow lg" disabled={busy || !draft.trim()}>{busy ? "Sending…" : "Send my answer"}</button>}
            {canVoice && <button type="button" className="k-btn line lg" disabled={busy} onClick={swap}><Icon n="microphone" /> Speak instead</button>}
          </div>
        </form>}
        {turns.length > 2 && <details className="k-log"><summary>What's been said so far <Icon n="chevron-down" /></summary>{turns.slice(0, -1).map((t, i) => <p key={i} className={t.role}><b>{t.role === "agent" ? "Ava" : "You"}</b>{t.text}</p>)}</details>}
      </div>}

      {phase === "over" && <div className="k-stage over">
        <Icon n={left === "person" ? "user-check" : left === "later" ? "clock" : "circle-check"} />
        <h1>{left === "person" ? "A person will contact you" : left === "later" ? "Come back when you're ready" : `Thank you, ${v.me.first}`}</h1>
        <p>{left === "person" ? "We've told the Recorem team. This won't count against you, and your page stays open." : left === "later" ? "Nothing was recorded. The interview waits for you on your page." : "Your interview is saved. A person at Recorem will read your answers."}</p>
        <button className="k-btn glow lg" onClick={next}>{left ? "Back to my page" : "See my next step"}</button>
      </div>}

      {stop && phase === "live" && <div className="k-over" role="alertdialog" aria-label="Stop the interview"><div>
        <h2>Stop for now?</h2>
        <p>You can come back and carry on from the same question.{q.i > 0 && " Or finish now, and we'll use the answers you've given."}</p>
        <div className="k-stack"><button className="k-btn pri wide" onClick={() => setStop(false)}>Keep going</button><button className="k-btn wide" disabled={busy} onClick={later}>Save and come back later</button>{q.i > 0 && <button className="k-btn wide" disabled={busy} onClick={() => { setStop(false); void endNow(); }}>Finish now with these answers</button>}</div>
      </div></div>}
    </div>
  );
}
