"use client";
import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import type { Candidate, CallScore, DemoState, Line, Modes, Stage } from "@/lib/types";
import { clock, mmss } from "@/lib/client";
import { scenarioById } from "@/lib/scenarios";

export function Header({ product, who, initials, code, right }: { product: string; who: string; initials: string; code: string; right?: React.ReactNode }) {
  return (
    <div className="hdr">
      <a href={`/s/${code}`} style={{ display: "flex" }}>
        <img src="/logo-white.svg" alt="Recorem" />
      </a>
      <span className="prod">{product}</span>
      <div className="srch">
        <i className="ti ti-search" /> Search jobs, candidates, records
      </div>
      {right}
      <span className="chip mono" style={{ background: "#1B2335", color: "#C8CEE0" }}>
        Demo {code}
      </span>
      <div className="who">
        <div className="av">{initials}</div>
        <div>{who}</div>
      </div>
    </div>
  );
}

export function ModeBanner({ modes, error }: { modes: Modes | null; error?: string | null }) {
  if (error) return <div className="banner">{error}</div>;
  if (!modes) return null;
  const mock = [modes.ai === "mock" && "Recorem AI", modes.voice === "mock" && "phone calls"].filter(Boolean);
  if (!mock.length) return null;
  return <div className="banner">Simulated: {mock.join(", ")} (keys not set). Everything else is live.</div>;
}

export function QR({ text, size = 140 }: { text: string; size?: number }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    QRCode.toDataURL(text, { margin: 1, width: size * 2, color: { dark: "#0B1220", light: "#FFFFFF" } }).then(setSrc);
  }, [text, size]);
  return <span className="qr">{src ? <img src={src} width={size} height={size} alt="QR code" /> : <span style={{ display: "block", width: size, height: size }} />}</span>;
}

export const STAGE: Record<Stage, [string, string]> = {
  applied: ["Applied", ""],
  calling: ["On AI call", "info"],
  interviewed: ["Scoring", "acc"],
  assessment: ["Skills check", "acc"],
  booked: ["Practical booked", "warn"],
  practical_done: ["Ready for review", "warn"],
  decided: ["Decided", "ok"],
  offered: ["Offer sent", "ok"],
};

export function StageChip({ c }: { c: Candidate }) {
  let [label, cls] = STAGE[c.stage];
  if (c.stage === "decided" && c.decision) {
    label = c.decision.outcome === "advance" ? "Advanced" : c.decision.outcome === "human_interview" ? "Human interview" : "Not now";
    cls = c.decision.outcome === "not_now" ? "" : "ok";
  }
  if (c.call.status === "failed" && c.stage === "applied") {
    label = c.call.direction === "inbound" ? "No interview" : "Call failed";
    cls = "bad";
  }
  if (c.callIn && c.call.status === "none") label = c.callIn.confirmedAt ? "Role confirmed, about to phone" : "Checking the role";
  return (
    <>
      <span className={`chip ${cls}`}>{label}</span>
      {c.humanRequested && <span className="chip warn" title="The candidate asked to speak with a person"> <i className="ti ti-user" /> Wants a person</span>}
      {c.auto && <span className="chip" title="Simulated candidate from autopilot">sim</span>}
    </>
  );
}

export function Transcript({ lines, live, lang }: { lines: Line[]; live?: boolean; lang?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: "smooth" });
  }, [lines.length]);
  return (
    <div ref={ref} className="tx scroll" style={{ flex: 1 }}>
      {lines.length === 0 && <div className="empty">{live ? "Waiting for the first words…" : "No transcript yet."}</div>}
      {lines.map((l, i) => (
        <div key={i} className={`bub ${l.role}`}>
          <small>
            {l.role === "agent" ? "Ava (AI)" : "Candidate"} · {mmss(l.t)}
            {lang === "es" ? " · ES" : ""}
          </small>
          {l.text}
        </div>
      ))}
    </div>
  );
}

export function Pips({ n }: { n: number }) {
  return (
    <span className="pips">
      {[1, 2, 3, 4].map((i) => (
        <b key={i} className={i <= n ? "on" : ""} />
      ))}
    </span>
  );
}

export function ScoreList({ s }: { s: CallScore }) {
  return (
    <div>
      {s.scores.map((x) => (
        <div className="score" key={x.competencyId}>
          <span style={{ fontSize: 13 }}>{x.name}</span>
          <Pips n={x.score} />
          {x.evidence ? <span className="ev">“{x.evidence}”</span> : x.note ? <span className="ev note">{x.note}</span> : null}
        </div>
      ))}
    </div>
  );
}

export const REC: Record<CallScore["recommendation"], [string, string]> = {
  advance: ["Recommend: advance", "ok"],
  human_interview: ["Recommend: human interview", "info"],
  needs_review: ["Recommend: needs a closer look", "warn"],
};

export function Feed({ s, filter, max = 40 }: { s: DemoState; filter?: (e: DemoState["audit"][number]) => boolean; max?: number }) {
  const items = (filter ? s.audit.filter(filter) : s.audit).slice(0, max);
  return (
    <div className="feed">
      {items.map((e, i) => (
        <div key={i}>
          <time>{clock(e.at)}</time>
          <b>{e.actor}</b> · {e.text}
        </div>
      ))}
    </div>
  );
}

export function useNow(every = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(t);
  }, [every]);
  return now;
}

export function CallTimer({ c }: { c: Candidate }) {
  const now = useNow();
  if (!c.call.startedAt) return null;
  const end = c.call.endedAt ?? now;
  const s = Math.max(0, (end - c.call.startedAt) / 1000);
  return <span className="mono">{mmss(c.call.durationSecs && c.call.status === "done" ? c.call.durationSecs : s)}</span>;
}

export function Loading({ error }: { error?: string | null }) {
  if (error && !/Connection lost/.test(error))
    return (
      <div className="empty">
        <b>Session not found</b>
        <p>Check the code or the link. Codes have four letters or numbers.</p>
        <a className="btn" href="/s">Enter another code</a>
      </div>
    );
  return (
    <div className="empty">
      <i className="ti ti-loader-2 spin" /> Loading demo…
    </div>
  );
}

/* ------------------------------------------------ live toasts (all devices) */
type Toast = { id: number; actor: string; text: string };
export function Toasts({ s, match }: { s: DemoState; match?: (e: DemoState["audit"][number]) => boolean }) {
  const seen = useRef<number | null>(null);
  const [items, setItems] = useState<Toast[]>([]);
  const [sound, setSound] = useState(false);
  useEffect(() => {
    const newest = s.audit[0]?.at ?? 0;
    if (seen.current == null) {
      seen.current = newest;
      return;
    }
    const fresh = s.audit.filter((e) => e.at > (seen.current as number) && (!match || match(e))).slice(0, 3);
    seen.current = Math.max(seen.current, newest);
    if (!fresh.length) return;
    const add = fresh.reverse().map((e, i) => ({ id: e.at + i + Math.random(), actor: e.actor, text: e.text }));
    setItems((x) => [...x, ...add].slice(-4));
    if (sound) chime();
    add.forEach((t) => setTimeout(() => setItems((x) => x.filter((y) => y.id !== t.id)), 6000));
  }, [s.audit, match, sound]);
  return (
    <>
      <div className="toasts">
        {items.map((t) => (
          <div className="toast" key={t.id}>
            <i className="ti ti-bolt" />
            <div>
              <b>{t.actor}</b>
              <div>{t.text}</div>
            </div>
          </div>
        ))}
      </div>
      <button className="soundbtn" title={sound ? "Sound on" : "Sound off"} onClick={() => setSound(!sound)}>
        <i className={`ti ${sound ? "ti-volume" : "ti-volume-off"}`} />
      </button>
    </>
  );
}

function chime() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const a = new Ctx();
    [660, 880].forEach((f, i) => {
      const o = a.createOscillator();
      const g = a.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, a.currentTime + i * 0.12);
      g.gain.exponentialRampToValueAtTime(0.12, a.currentTime + i * 0.12 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + i * 0.12 + 0.25);
      o.connect(g).connect(a.destination);
      o.start(a.currentTime + i * 0.12);
      o.stop(a.currentTime + i * 0.12 + 0.3);
    });
  } catch {}
}

/* ------------------------------------------- live interview coverage */
export function coverage(c: Candidate, names: string[]) {
  const agent = c.call.transcript.filter((l) => l.role === "agent");
  const done = c.call.status === "done";
  // Ava asks one area per turn after the greeting; the closing line is not a question.
  const asked = Math.max(0, agent.length - 1 - (done ? 1 : 0));
  return names.map((name, i) => ({ name, state: asked > i + 1 || (done && asked > i) ? "done" : asked === i + 1 ? "now" : "todo" }));
}

export function Coverage({ c, names }: { c: Candidate; names: string[] }) {
  const cov = coverage(c, names);
  const n = cov.filter((x) => x.state === "done").length;
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <b style={{ fontSize: 13 }}>Interview coverage</b>
        <span className="mono note">{n}/{names.length}</span>
      </div>
      <div className="bar" style={{ margin: "6px 0 8px" }}>
        <b style={{ width: `${(n / names.length) * 100}%`, transition: "width .6s" }} />
      </div>
      {cov.map((x) => (
        <div key={x.name} className={`cov ${x.state}`}>
          <i className={`ti ${x.state === "done" ? "ti-circle-check-filled" : x.state === "now" ? "ti-message-circle-2" : "ti-circle-dashed"}`} /> {x.name}
          {x.state === "now" && <span className="chip info" style={{ marginLeft: "auto" }}>asking</span>}
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------ presenter script drawer */

export function ScriptDrawer({ s, device, page }: { s: DemoState; device: string; page?: string }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<Record<number, boolean>>({});
  const sc = scenarioById(s.scenario);
  const mine = sc.script.map((x, i) => ({ ...x, i })).filter((x) => device === "Presenter" || x.device === "Any" || (x.page ? x.page === page : x.device === device));
  useEffect(() => setDone({}), [s.scenario]);
  return (
    <>
      <button className="scriptbtn" onClick={() => setOpen(!open)} title="Presenter script">
        <i className="ti ti-script" /> Script{mine.length ? ` · ${mine.filter((x) => !done[x.i]).length}` : ""}
      </button>
      {open && (
        <div className="scriptpanel">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <i className={`ti ${sc.icon}`} style={{ color: "var(--acc)", fontSize: 18 }} />
            <b style={{ fontSize: 13.5 }}>{sc.title}</b>
            <span style={{ flex: 1 }} />
            <button className="btn sm" onClick={() => setOpen(false)}><i className="ti ti-x" /></button>
          </div>
          <div className="note" style={{ margin: "4px 0 8px" }}>{device === "Presenter" ? "All devices" : `Steps for ${device}`} · about {sc.minutes} min · only you see this</div>
          {mine.length === 0 && <p className="note">Nothing to do on this device in this scenario.</p>}
          {mine.map((x) => (
            <label key={x.i} className={`sstep ${done[x.i] ? "done" : ""}`}>
              <input type="checkbox" checked={!!done[x.i]} onChange={(e) => setDone({ ...done, [x.i]: e.target.checked })} />
              <div>
                <div><span className="chip">{x.i + 1}</span> {device === "Presenter" && <b>{x.device}: </b>}{x.do}</div>
                <div className="say">“{x.say}”</div>
              </div>
            </label>
          ))}
        </div>
      )}
    </>
  );
}
