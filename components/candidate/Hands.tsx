"use client";
import { useEffect, useState } from "react";
import { Icon } from "./bits";
import type { View } from "./api";

/* The hands-on practical or video interview. Recorem confirms the place itself, so no test centre is ever made up here. */
const AI = "AI video interview with Ava";
const HUMAN = "Video call with a person from Recorem";
const HOURS = [9, 11, 14, 16];
const days = () => { const out: Date[] = []; for (const d = new Date(); out.length < 5;) { d.setDate(d.getDate() + 1); if (d.getDay() % 6) out.push(new Date(d)); } return out; };
const dayName = (d: Date) => d.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });
const hour = (h: number) => new Date(2026, 0, 1, h).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
/* "GMT+5:30": the person and Recorem may be in different countries, so a time always says whose clock it is. */
const zone = () => new Intl.DateTimeFormat("en", { timeZoneName: "shortOffset" }).formatToParts(new Date()).find((p) => p.type === "timeZoneName")?.value ?? "";

export function Hands({ v, book, close, err }: { v: View; book: (centre: string, slot: string) => Promise<boolean>; close: () => void; err: string }) {
  const job = v.state.jobs[0];
  const centre = job.steps.some((s) => s.type === "practical_centre");
  const ava = !centre && v.modes.voice === "real";
  const [how, setHow] = useState(centre ? `Partner test centre near ${v.job.location || "you"}` : ava ? AI : HUMAN);
  const [d, setD] = useState(0);
  const [h, setH] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [list] = useState(days);
  useEffect(() => { document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = ""; }; }, []);
  const now = how === AI;
  const send = async () => { setBusy(true); if (await book(how, now ? "Any time" : `${dayName(list[d])}, ${hour(h!)} ${zone()}`.trim())) close(); else setBusy(false); };
  return (
    <div className="k-test" role="dialog" aria-modal="true" aria-label="Choose a time">
      <header><div className="k-wrap"><b>{centre ? "Hands-on practical" : "Video interview"}</b><span>{v.job.title}</span><button className="k-link" onClick={close}>Close</button></div></header>
      <main className="k-wrap k-form">
        <h1>{centre ? "When could you come in?" : "When suits you?"}</h1>
        <p className="k-lead">{centre ? `The task is “${job.assessment?.practical.title ?? "a set task"}”. An assessor watches and notes what you do. Bring photo ID.` : `You'll talk about your own work and the answers you gave${v.state.candidates[0].coding ? ", and explain your code" : ""}. About 20 minutes.`}</p>
        {ava && <div className="k-choice" role="radiogroup" aria-label="Who with">{[[AI, "sparkles", "With Ava, any time", "Recorem's AI interviewer. Start whenever you like."], [HUMAN, "user", "With a person", "Someone from Recorem calls you at a time you choose."]].map(([k, i, t, s]) => <button key={k} role="radio" aria-checked={how === k} className={how === k ? "on" : ""} onClick={() => setHow(k)}><Icon n={i} /><span><b>{t}</b>{s}</span></button>)}</div>}
        {!now && <><h2>Day</h2><div className="k-slots five" role="radiogroup" aria-label="Day">{list.map((x, i) => <button key={i} role="radio" aria-checked={d === i} className={d === i ? "on" : ""} onClick={() => setD(i)}>{dayName(x)}</button>)}</div>
          <h2>Time <small>your local time</small></h2><div className="k-slots five" role="radiogroup" aria-label="Time">{HOURS.map((x) => <button key={x} role="radio" aria-checked={h === x} className={h === x ? "on" : ""} onClick={() => setH(x)}>{hour(x)}</button>)}</div>
          <p className="k-note"><Icon n="info-circle" /> {centre ? "Recorem confirms the exact place and time in your messages before you travel." : "Recorem confirms the time in your messages."}</p></>}
        {err && <p className="k-note bad" role="alert"><Icon n="alert-circle" /> {err}</p>}
        <button className="k-btn pri lg wide" disabled={busy || (!now && h === null)} onClick={send}>{busy ? "Saving…" : now ? "Continue" : "Ask for this time"}</button>
      </main>
    </div>
  );
}
export function Booked({ v, code, change }: { v: View; code: string; change: () => void }) {
  const c = v.state.candidates[0];
  const b = c.booking!;
  const video = /video/i.test(b.centre);
  const ava = b.centre === AI;
  return (
    <section className="k-next" aria-label="Your next step"><Icon n={video ? "video" : "tool"} /><div>
      <h2>{ava ? "Your video interview is ready" : video ? "Your video interview" : "Your hands-on practical"}</h2>
      {ava ? <p>Start when you're somewhere quiet. You'll need a camera and a microphone.</p> : <><p className="k-when">{b.slot}</p><p>{b.centre}. We'll confirm it in your messages.</p></>}
      {!video && <p className="k-codebox">Show this code when you arrive <b>{b.code}</b></p>}
      <div className="k-row">{video && <a className="k-btn pri lg" href={`/s/${code}/video/${c.id}`}>{c.video?.candidateJoinedAt ? "Rejoin" : ava ? "Start" : "Open the video room"}</a>}{!b.checkedInAt && !c.video?.candidateJoinedAt && <button className="k-link" onClick={change}>Change this</button>}</div>
    </div></section>
  );
}
