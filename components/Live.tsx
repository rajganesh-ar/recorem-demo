"use client";
/** Real-time pieces shared by every screen: who is connected, what is happening now, live counters, phone notifications. */
import { useEffect, useRef, useState } from "react";
import type { Candidate, DemoState } from "@/lib/types";
import type { Seat } from "@/lib/presence";
import { ago } from "@/lib/client";

const SEATS: [Seat, string, string][] = [
  ["employer", "Employer", "ti-device-laptop"],
  ["review", "Reviewer", "ti-device-desktop"],
  ["candidate", "Candidate", "ti-device-mobile"],
  ["centre", "Test centre", "ti-device-ipad"],
  ["interviewer", "Interviewer", "ti-video"],
  ["present", "Presenter", "ti-presentation"],
];

export type LiveItem = { id: string; icon: string; text: string; tone: "call" | "video" | "lock" | "test" | "centre" };

/** Everything happening right now for real (non-sample) candidates. */
export function liveNow(s: DemoState, now = Date.now()): LiveItem[] {
  const out: LiveItem[] = [];
  for (const c of s.candidates) {
    if (c.sample) continue;
    const first = c.name.split(" ")[0];
    if (c.call.status === "dialling") out.push({ id: c.id + "d", icon: c.call.direction === "inbound" ? "ti-phone-incoming" : "ti-phone-outgoing", text: c.call.direction === "inbound" ? `${first} is calling Ava` : `Ava is calling ${first}`, tone: "call" });
    if (c.call.status === "in-progress") out.push({ id: c.id + "c", icon: "ti-phone-call", text: `Ava is interviewing ${first} by phone${c.language === "es" ? " (Spanish)" : ""}`, tone: "call" });
    if (c.call.status === "processing" || c.scoreStatus === "running") out.push({ id: c.id + "s", icon: "ti-sparkles", text: `Recorem AI is scoring ${first}'s interview`, tone: "call" });
    const v = c.video;
    if (v?.mode === "ai" && v.ai?.status === "live") out.push({ id: c.id + "v", icon: "ti-video", text: `Ava is interviewing ${first} on video`, tone: "video" });
    else if (v && v.candidateJoinedAt && !c.practical?.submittedAt && v.mode !== "ai") out.push({ id: c.id + "v", icon: "ti-video", text: v.interviewerJoinedAt ? `Video interview live: ${first} with Priya` : `${first} is waiting in the video room`, tone: "video" });
    const sec = c.secure;
    if (sec?.pairedAt && !sec.exitedAt && sec.lastSeenAt && now - sec.lastSeenAt < 20_000) out.push({ id: c.id + "l", icon: "ti-lock", text: `${first}'s PC is locked by Recorem Secure${sec.open.length ? " (paused)" : ""}`, tone: "lock" });
    if (c.assessment.startedAt && !c.assessment.submittedAt) out.push({ id: c.id + "a", icon: "ti-checklist", text: `${first} is taking the skills check`, tone: "test" });
    else if (c.coding && !c.coding.submittedAt) out.push({ id: c.id + "k", icon: "ti-code", text: `${first} is on the coding task (${c.coding.runs} test runs)`, tone: "test" });
    if (c.booking?.checkedInAt && !c.practical?.submittedAt && !/video/i.test(c.booking.centre)) out.push({ id: c.id + "p", icon: "ti-building", text: `${first} is at the test centre`, tone: "centre" });
  }
  return out;
}

/** Thin bar under the header: connected screens, live activity, latest event. */
export function LiveStrip({ s, presence, compact }: { s: DemoState; presence: Partial<Record<Seat, number>>; compact?: boolean }) {
  const items = liveNow(s);
  const last = s.audit[0];
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className={`livestrip ${compact ? "compact" : ""}`}>
      <div className="seats" title="Screens connected to this demo session">
        {SEATS.filter(([k]) => !compact || (presence[k] ?? 99) <= 8).map(([k, label, icon]) => {
          const on = (presence[k] ?? 99) <= 8;
          return (
            <span key={k} className={`seat ${on ? "on" : ""}`}>
              <i className={`ti ${icon}`} /> <span className="lab">{label}</span>
            </span>
          );
        })}
      </div>
      <div className="now">
        {items.length ? (
          <>
            <span className="livedot" /> <b>LIVE</b>
            {items.slice(0, 3).map((x) => (
              <span key={x.id} className={`nowitem ${x.tone}`}>
                <i className={`ti ${x.icon}`} /> {x.text}
              </span>
            ))}
            {items.length > 3 && <span className="note">+{items.length - 3} more</span>}
          </>
        ) : (
          <span className="note">Nothing live right now</span>
        )}
      </div>
      {last && !compact && (
        <div className="lastev" key={last.at}>
          <i className="ti ti-activity" /> <b>{last.actor}:</b> <span>{last.text}</span> <span className="note">{ago(last.at)}</span>
        </div>
      )}
    </div>
  );
}

/** A number that counts up or down to its new value. */
export function CountUp({ value, suffix = "" }: { value: number | null; suffix?: string }) {
  const [shown, setShown] = useState(value ?? 0);
  const from = useRef(value ?? 0);
  const [flash, setFlash] = useState(false);
  useEffect(() => {
    if (value == null) return;
    const start = from.current;
    if (start === value) return;
    setFlash(true);
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 700);
      setShown(Math.round(start + (value - start) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
      else {
        from.current = value;
        setTimeout(() => setFlash(false), 600);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  if (value == null) return <>—</>;
  return <span className={flash ? "countflash" : ""}>{shown}{suffix}</span>;
}

type Note = { id: number; icon: string; title: string; text: string };

/** Phone-style notifications for the candidate when something changes on their record. */
export function PhoneNotify({ c, employer }: { c: Candidate; employer: string }) {
  const prev = useRef<Candidate | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  useEffect(() => {
    const p = prev.current;
    prev.current = c;
    if (!p || p.id !== c.id) return;
    const add: Omit<Note, "id">[] = [];
    if (!p.callScore && c.callScore) add.push({ icon: "ti-sparkles", title: "Interview received", text: "Thanks for talking to Ava. Your next step is ready: a short skills check." });
    if (!p.video?.interviewerJoinedAt && c.video?.interviewerJoinedAt) add.push({ icon: "ti-video", title: "Your interviewer has joined", text: "Priya is in the video room now." });
    if (!p.booking?.checkedInAt && c.booking?.checkedInAt && !/video/i.test(c.booking.centre)) add.push({ icon: "ti-building", title: "Checked in", text: "Your assessor will call your name shortly." });
    if (!p.practical?.submittedAt && c.practical?.submittedAt) add.push({ icon: "ti-clipboard-check", title: "Result recorded", text: "A Recorem reviewer will look at everything next." });
    if (!p.decision && c.decision) add.push({ icon: "ti-user-check", title: "A person has reviewed your application", text: "Open Recorem to see your feedback." });
    if (!p.offerAt && c.offerAt) add.push({ icon: "ti-mail-check", title: `Offer from ${employer}`, text: "You have a conditional offer. Open Recorem to see it." });
    if (!add.length) return;
    const withId = add.map((n, i) => ({ ...n, id: Date.now() + i }));
    setNotes((x) => [...x, ...withId].slice(-3));
    try {
      navigator.vibrate?.(180);
    } catch {}
    withId.forEach((n) => setTimeout(() => setNotes((x) => x.filter((y) => y.id !== n.id)), 7000));
  }, [c, employer]);
  return (
    <div className="pnotes">
      {notes.map((n) => (
        <div key={n.id} className="pnote" onClick={() => setNotes((x) => x.filter((y) => y.id !== n.id))}>
          <div className="pnapp">
            <img src="/logo-dark.svg" alt="" /> RECOREM · now
          </div>
          <b>
            <i className={`ti ${n.icon}`} /> {n.title}
          </b>
          <div>{n.text}</div>
        </div>
      ))}
    </div>
  );
}

/** True when a candidate got a new integrity signal in the last minute (for a pulsing dot in queues). */
export const freshSignal = (c: Candidate, now = Date.now()) => {
  const e = c.proctor?.events.filter((x) => x.kind !== "app_closed");
  return !!e?.length && now - e[e.length - 1].at < 60_000;
};
