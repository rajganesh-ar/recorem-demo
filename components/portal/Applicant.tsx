"use client";
import { useState } from "react";
import { ago, mmss } from "@/lib/client";
import { integrityTotal } from "@/lib/integrity";
import type { Event } from "@/lib/talent/next";
import type { JobFit } from "@/lib/talent/summary";
import { LEVELS, stageLow, type Applicant as Person, type Application, type Level as Lvl, type Review, type Stage } from "@/lib/talent/types";
import type { AuditEvent, Candidate, Job as Plan } from "@/lib/types";
import { IntegrityTimeline, PhaseCounts } from "../Integrity";
import { post, REGION, yrs } from "../talent/api";
import { Avatar, Blade, Chat, Crumbs, day, Level, Loading, Ring, Sample, StagePill, useEnv, useGet, when, type AppRow } from "./kit";
import type { PJob } from "./Jobs";
import { Lines } from "./Portal";

export interface Full {
  app: Application & { shared: boolean }; row: AppRow; job: PJob; client: { id: string; name: string }; person: Person; cv: { line: string; points: string[] }; fit: JobFit; ai: Review | null;
  record: { c: Candidate; job: Plan; log: AuditEvent[] } | null; page: string | null; events: Event[]; others: { id: string; job: string; stage: Stage }[]; prev: string | null; next: string | null;
}
type Ask = "" | "verdict" | "meet" | "offer" | "no" | "redo" | "erase";
const FINAL = ["hired", "rejected"];

export function Applicant({ id, tab }: { id: string; tab: string }) {
  const { st, go, say, reload } = useEnv();
  const { d, err, load } = useGet<Full>(`applicant/${id}`, 3000);
  const [ask, setAsk] = useState<Ask>("");
  if (!d) return <div className="z-page"><Crumbs at={[["Home", "home"], ["Candidates", "candidates"]]} /><Loading err={err} /></div>;
  const { app: a, person: p, job: j } = d;
  const c = d.record?.c;
  const run = async (fn: () => Promise<unknown>, done: string) => { try { await fn(); setAsk(""); await load(); void reload(); say(done); return true; } catch (e) { say((e as Error).message, true); return false; } };
  const first = p.name.split(/\s+/)[0];
  const closed = FINAL.includes(a.stage) || !!a.withdrawn;
  const checked = !!a.review || a.id.startsWith("sample-") || ["interview", "offer", "hired"].includes(a.stage);
  const hands = c && (c.booking || c.practical || c.video);
  const unread = a.messages?.at(-1)?.from === "candidate";
  const tabs: [string, string, number?][] = [["summary", "Summary"], ["interview", "Interview"], ["skills", "Skills check"], ...(hands ? [["hands", "Hands-on"] as [string, string]] : []), ["cv", "CV"], ["messages", "Messages", unread ? 1 : 0], ["notes", "Team notes", a.notes?.length ?? 0], ["activity", "Activity"]];
  return (
    <div className="z-page">
      <div style={{ display: "flex", alignItems: "center" }}><Crumbs at={[["Home", "home"], ["Jobs", "jobs"], [j.title, `job/${j.id}/applicants`], [p.name]]} /><span style={{ marginLeft: "auto", display: "flex" }}><button className="z-ic" disabled={!d.prev} aria-label="Previous applicant" onClick={() => go(`applicant/${d.prev}/${tab}`)}><i className="ti ti-chevron-left" /></button><button className="z-ic" disabled={!d.next} aria-label="Next applicant" onClick={() => go(`applicant/${d.next}/${tab}`)}><i className="ti ti-chevron-right" /></button></span></div>
      <div className="z-head"><div className="z-who" style={{ gap: 16 }}><Avatar name={p.name} lg /><div><h1>{p.name} <StagePill s={a.stage} live={a.sum?.talk === "live"} gone={!!a.withdrawn} /> {p.sample && <Sample />}</h1><p>{[p.title, p.years !== null && yrs(p.years), p.location].filter(Boolean).join(", ")}. Applied for {j.title}{st.team ? ` at ${d.client.name}` : ""} {ago(a.at)}.</p></div></div></div>
      <div className="z-cmd">
        {st.team ? <button disabled={closed} onClick={() => setAsk("verdict")}><i className="ti ti-shield-check" />{a.review ? "Change the review" : "Review the evidence"}</button>
          : <><button disabled={closed || !checked} title={checked ? undefined : "Recorem is still checking this person"} onClick={() => setAsk("meet")}><i className="ti ti-calendar-plus" />Offer interview times</button><button disabled={closed || !checked} title={checked ? undefined : "Recorem is still checking this person"} onClick={() => setAsk("offer")}><i className="ti ti-certificate" />Make an offer</button></>}
        <button onClick={() => go(`applicant/${id}/messages`)}><i className="ti ti-message" />Message</button>
        <button onClick={() => go(`applicant/${id}/notes`)}><i className="ti ti-note" />Add a note</button>
        <button disabled={closed || !c || !!p.sample} onClick={() => setAsk("redo")}><i className="ti ti-refresh" />Let them try again</button>
        {!st.team && <><hr /><button className="bad" disabled={closed} onClick={() => setAsk("no")}><i className="ti ti-user-x" />Not going further</button></>}
        {st.team && <><hr />{d.page && <a href={d.page} target="_blank" rel="noreferrer"><i className="ti ti-external-link" />Their page</a>}<button className="bad" onClick={() => setAsk("erase")}><i className="ti ti-trash" />Delete their data</button></>}
      </div>
      <div className="z-two">
        <div style={{ minWidth: 0 }}>
          <div className="z-tabs" role="tablist">{tabs.map(([k, n, x]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => go(`applicant/${id}/${k}`)}>{n}{!!x && <em>{x}</em>}</button>)}</div>
          {tab === "interview" ? <Interview d={d} /> : tab === "skills" ? <Skills d={d} /> : tab === "hands" && c ? <Hands d={d} run={run} />
            : tab === "cv" ? <><p className="ink2">{p.email || "No email in the CV"}{p.phone && `, ${p.phone}`}</p>{!!p.degrees.length && <p><b>Education:</b> {p.degrees.join(", ")}</p>}{!!p.certs.length && <p><b>Certificates:</b> {p.certs.join(", ")}</p>}<pre className="t-cv" style={{ maxHeight: "none" }}>{p.text}</pre></>
            : tab === "messages" ? <Chat msgs={a.messages ?? []} mine={(m) => m.from !== "candidate"} hint={`${first} sees these on their own page.`} send={(text) => run(() => post("message", { id, text }), "Sent").then((x) => { if (!x) throw new Error(); })} />
            : tab === "notes" ? <Notes a={a} id={id} run={run} /> : tab === "activity" ? <>{d.events.length ? <Lines rows={d.events} /> : <p className="dim">Nothing yet.</p>}</> : <Summary d={d} run={run} />}
        </div>
        <aside className="z-side">
          <NextCard d={d} open={setAsk} run={run} />
          <div className="z-card"><h2>Contact</h2><div style={{ overflowWrap: "anywhere" }}>{p.email || <span className="dim">No email</span>}<br />{p.phone || <span className="dim">No phone number</span>}<br />{p.location || ""}{p.region !== "Other" && <span className="dim">{p.location ? ", " : ""}{REGION[p.region]}</span>}</div><p className="dim" style={{ margin: "10px 0 0" }}>Came from: {a.via}. AI training: {p.consentTraining ? "opted in" : "not used"}.</p></div>
          {!!d.others.length && <div className="z-card"><h2>Also applied for</h2>{d.others.map((x) => <div key={x.id}><a className="z-lnk" href={`#/applicant/${x.id}`}>{x.job}</a> <span className="dim">{stageLow(x.stage)}</span></div>)}</div>}
        </aside>
      </div>
      {ask === "verdict" && <Verdict d={d} onClose={() => setAsk("")} run={run} />}
      {ask === "meet" && <Meet id={id} first={first} onClose={() => setAsk("")} run={run} />}
      {ask === "offer" && <Offer d={d} onClose={() => setAsk("")} run={run} />}
      {ask === "no" && <TurnDown id={id} first={first} onClose={() => setAsk("")} run={run} />}
      {ask === "redo" && <Redo id={id} first={first} onClose={() => setAsk("")} run={run} />}
      {ask === "erase" && <Blade title={`Delete ${p.name}'s data?`} onClose={() => setAsk("")} foot={<><button className="z-btn bad" onClick={() => run(() => post("forget", { candidateId: p.id }), "Deleted").then((x) => x && go("candidates"))}>Delete everything</button><button className="z-btn" onClick={() => setAsk("")}>Keep it</button></>}><p>Their CV, applications, interview, results and messages are removed for every job. This can't be undone.</p></Blade>}
    </div>
  );
}
type Run = (fn: () => Promise<unknown>, done: string) => Promise<boolean>;

/** One thing to do for this person, in plain words. */
/** Feedback is written to the candidate. The employer reads it as being about them. */
const about = (t: string) => t.replace(/^You('ve| have)? (?=\w)/, "").replace(/\byourself\b/gi, "themselves").replace(/\byour\b/gi, "their").replace(/\byou\b/gi, "they").replace(/^[a-z]/, (x) => x.toUpperCase());

function NextCard({ d, open, run }: { d: Full; open: (a: Ask) => void; run: Run }) {
  const { st } = useEnv();
  const { app: a, person: p } = d;
  const x = a.sum;
  const first = p.name.split(/\s+/)[0];
  const m = a.meet;
  const o = a.offer;
  let title = "";
  let text: React.ReactNode = "";
  let btn: React.ReactNode = null;
  if (a.withdrawn) [title, text] = ["Withdrew", `${first} took back this application ${ago(a.withdrawn)}.`];
  else if (a.stage === "hired") [title, text] = ["Hired", o ? `Accepted ${o.pay}, starting ${o.start}.` : "This place is filled."];
  else if (a.stage === "rejected") [title, text] = ["Not going further", <>{a.log.at(-1)?.reason}{a.feedback ? `. ${first} can read your feedback.` : ""}</>];
  else if (x?.person) { title = `${first} asked for a person`; text = "Please contact them. Their other steps wait until then."; btn = <button className="z-btn pri" onClick={() => run(() => post("person.done", { id: a.id }), "Marked as contacted")}>I've contacted them</button>; }
  else if (a.stage === "offer" && o) { title = o.answer === "declined" ? "Offer declined" : "Waiting for an answer"; text = <>{o.pay}, starting {o.start}.{o.why ? ` “${o.why}”` : ""}{o.until && !o.answer ? ` Open until ${day(o.until)}.` : ""}</>; btn = st.team ? null : o.answer === "declined" ? <button className="z-btn pri" onClick={() => open("offer")}>Make a new offer</button> : <button className="z-btn" onClick={() => run(() => post("offer", { id: a.id, cancel: true }), "Offer withdrawn")}>Withdraw the offer</button>; }
  else if (a.stage === "interview") {
    if (m?.picked) { title = m.picked > Date.now() ? "Interview booked" : "How did it go?"; text = <>{when(m.picked)}, {m.minutes} minutes, {m.how}{m.place ? `. ${m.place}` : ""}</>; btn = st.team ? null : m.picked > Date.now() ? <a className="z-btn" href={ics(d)} download="interview.ics"><i className="ti ti-calendar" /> Add to your calendar</a> : <button className="z-btn pri" onClick={() => open("offer")}>Make an offer</button>; }
    else if (m) { title = `${first} is choosing a time`; text = `You offered ${m.slots.length} time${m.slots.length > 1 ? "s" : ""}.`; btn = st.team ? null : <button className="z-btn" onClick={() => open("meet")}>Change the times</button>; }
    else { title = st.team ? "With the employer" : `Meet ${first}`; text = st.team ? `${d.client.name} can now offer interview times.` : "Recorem has checked the evidence. Offer a few times and they pick one."; btn = st.team ? null : <button className="z-btn pri" onClick={() => open("meet")}>Offer interview times</button>; }
  } else if (a.stage === "review") { title = st.team ? "Ready for your review" : "Recorem is checking the results"; text = st.team ? "Read the evidence, then tell the employer what was checked." : "Usually within one working day. You can already read everything here."; btn = st.team ? <button className="z-btn pri" onClick={() => open("verdict")}>Review the evidence</button> : null; }
  else { title = x?.talk === "live" ? "Talking to Ava now" : "Working through their steps"; text = x?.next ? `Next: ${x.next}` : `${first} does this in their own time.`; }
  return <div className="z-card" style={{ background: "linear-gradient(135deg,#F3F2FF,#EAF9FE)", borderColor: "#DAD9FA" }}><h2 style={{ marginBottom: 6 }}>{title}</h2><p className="ink2" style={{ marginBottom: btn ? 14 : 0 }}>{text}</p>{btn}</div>;
}
const ics = (d: Full) => {
  const m = d.app.meet!;
  const f = (t: number) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const clean = (s: string) => s.replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Recorem//EN", "BEGIN:VEVENT", `UID:${d.app.id}@recorem.com`, `DTSTAMP:${f(Date.now())}`, `DTSTART:${f(m.picked!)}`, `DTEND:${f(m.picked! + m.minutes * 60_000)}`, `SUMMARY:${clean(`Interview: ${d.person.name}, ${d.job.title}`)}`, `LOCATION:${clean(m.place || m.how)}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n"))}`;
};

export function Verified({ r }: { r: NonNullable<Application["review"]> }) {
  const top = [...r.levels].sort((a, b) => b.n - a.n)[0];
  return (
    <section className="z-card">
      {r.outcome === "verified" && top ? <div className="z-badge" style={{ border: 0, padding: 0 }}><img src="/brand/verified-by-recorem-stacked-colour.svg" alt="Verified by Recorem" /><span>Level {top.n}: {LEVELS[top.n].name}<small>{day(r.at)}</small></span></div> : <h2>Recorem passed this on with a question</h2>}
      <div style={{ marginTop: 14 }}>{[...r.levels].sort((a, b) => a.n - b.n).map((l) => <div className="z-line" key={l.n}><i className="ti ti-circle-check" style={{ color: "var(--ok)" }} /><div><b>{LEVELS[l.n].name}</b> <span className="ink2">{l.how}</span></div></div>)}</div>
      <p style={{ margin: "12px 0 0" }}>{r.note}</p><p className="dim" style={{ margin: "4px 0 0" }}>{r.by}, Recorem. You make the hiring decision.</p>
    </section>
  );
}

function Summary({ d, run }: { d: Full; run: Run }) {
  const { st } = useEnv();
  const { app: a, fit, cv, person: p } = d;
  const [busy, setBusy] = useState(false);
  const x = a.sum;
  const c = d.record?.c;
  const pct = x && x.right !== null && x.of ? Math.round((x.right / x.of) * 100) : null;
  const scored = x?.scoreBy === "ai" ? "scored by Recorem AI" : x?.scoreBy === "simulated" ? "simulated" : x?.scoreBy === "rules" ? "what was covered, not how well" : "not done yet";
  return (
    <div className="z-grid" style={{ gap: 28 }}>
      <div style={{ display: "flex", gap: 36, flexWrap: "wrap" }}>{([[d.row.match, "Match", `${fit.met.length} of ${d.job.must.length} must-have skills`], [x?.score ?? null, "Interview", scored], [pct, "Skills check", x && x.right !== null ? `${x.right} of ${x.of} right` : x?.check === "skip" ? "not part of this job" : "not done yet"]] as const).map(([n, l, s]) => <div className="z-score" key={l}><Ring n={n} label={l} /><div><b>{l}</b><div className="dim" style={{ maxWidth: 150 }}>{s}</div></div></div>)}</div>
      {a.review && <Verified r={a.review} />}
      <section><h2>In short</h2><p style={{ fontSize: 15 }}>{p.brief?.text ?? cv.line} {!p.brief && fit.line}</p>
        <ul style={{ margin: "0 0 12px", paddingLeft: 20 }} className="ink2">{(p.brief?.points.length ? p.brief.points : cv.points).map((t) => <li key={t}>{t}</li>)}</ul>
        <div className="z-chips">{fit.met.map((s) => <span key={s} className="z-chip ok"><i className="ti ti-check" />{s}</span>)}{fit.missing.map((s) => <span key={s} className="z-chip" title="Not found in the CV">{s} not found</span>)}{fit.extra.slice(0, 5).map((s) => <span key={s} className="z-chip acc">{s}</span>)}</div>
        <p className="dim" style={{ margin: "12px 0 0" }}>{p.brief ? "Written by Recorem AI from the CV." : "Read from the CV by rules."} {st.ai && !p.sample && <button className="z-lnk" disabled={busy} onClick={async () => { setBusy(true); await run(() => post("brief", { candidateId: p.id }), "Summary written"); setBusy(false); }}>{busy ? "Writing…" : p.brief ? "Write it again" : "Write a fuller one with Recorem AI"}</button>}</p>
      </section>
      {!!fit.ask.length && <section><h2>Worth asking</h2><ul style={{ margin: 0, paddingLeft: 20 }}>{fit.ask.map((t) => <li key={t}>{t}</li>)}{d.ai && <li>{d.ai.ask}</li>}</ul></section>}
      {c?.callScore && <section><h2>From the interview</h2><p>{c.callScore.summary}</p><div className="z-half">{!!c.callScore.strengths.length && <div><h3>Strong points</h3><ul style={{ paddingLeft: 20, margin: "6px 0" }}>{c.callScore.strengths.map((s) => <li key={s}>{about(s)}</li>)}</ul></div>}{!!c.callScore.growth.length && <div><h3>Less clear</h3><ul style={{ paddingLeft: 20, margin: "6px 0" }}>{c.callScore.growth.map((s) => <li key={s}>{about(s)}</li>)}</ul></div>}</div></section>}
    </div>
  );
}

function Interview({ d }: { d: Full }) {
  const c = d.record?.c;
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const { say, st } = useEnv();
  if (!c || (!c.call.transcript.length && !c.callScore)) return <p className="ink2">{d.app.sum?.person ? `${d.person.name.split(/\s+/)[0]} asked for a person, so Ava stopped the interview. It never counts against them.` : `${d.person.name.split(/\s+/)[0]} hasn't started the interview with Ava yet.`}</p>;
  const s = c.callScore;
  const send = async (text: string) => {
    setBusy(true);
    const r = await fetch(`/api/s/app.${d.app.id}/ask`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ candidateId: c.id, question: text }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) say(j.error ?? "Recorem AI couldn't answer", true); else setQ("");
    setBusy(false);
  };
  return (
    <div className="z-grid" style={{ gap: 32 }}>
      {c.call.status === "in-progress" && <div className="z-info"><span className="z-wave" aria-hidden><i /><i /><i /><i /></span> Live now. This page updates by itself.</div>}
      {s ? <section><h2>Answer by answer</h2><p>{s.summary}</p>{s.scores.map((x) => <div className="z-ans" key={x.competencyId}><header><b>{x.name}</b><Level n={x.score} /></header>{x.evidence && <q>{x.evidence}</q>}{x.note && <p className="dim" style={{ margin: "6px 0 0" }}>{x.note}</p>}</div>)}<p className="dim" style={{ marginTop: 12 }}>{s.by === "claude" ? "Scored by Recorem AI against what you said a strong answer has in it." : s.by === "rules" ? "Recorem AI isn't connected here, so this only shows which points came up. A person should read the answers." : "Simulated scoring."} Scores never reject anyone.</p></section>
        : c.scoreStatus === "running" || c.scoreStatus === "pending" ? <p className="ink2">Reading the answers…</p> : null}
      <section><h2>Ask about these answers</h2>
        {c.asks.map((x) => <div key={x.at} className="z-ans"><b>{x.q}</b><p style={{ margin: "6px 0 0" }}>{x.a}</p>{x.by !== "claude" && <span className="dim">Simulated answer</span>}</div>)}
        <div className="z-pill" style={{ margin: "10px 0" }}>{["What are the strongest pieces of evidence?", "What should I check when we meet?", "Sum this person up in three lines"].map((t) => <button key={t} disabled={busy} onClick={() => send(t)}>{t}</button>)}</div>
        <form style={{ display: "flex", gap: 8 }} onSubmit={(e) => { e.preventDefault(); if (q.trim()) void send(q); }}><input className="z-in" style={{ flex: 1 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Anything about their answers" aria-label="Your question" /><button className="z-btn pri" disabled={busy || !q.trim()}>{busy ? "Reading…" : "Ask"}</button></form>
        {!st.ai && <p className="dim" style={{ margin: "8px 0 0" }}>Recorem AI isn't connected here, so answers are simulated.</p>}
      </section>
      <section><h2>What was said</h2><p className="dim">{c.call.mode === "web" ? c.call.web?.by === "voice" ? "Spoken in the browser" : "Typed in the browser" : "Phone"}{c.call.durationSecs ? `, ${mmss(c.call.durationSecs)}` : ""}. {c.name.split(/\s+/)[0]} was told Ava is an AI.</p><div className="z-talk" lang={c.language}>{c.call.transcript.map((l, i) => <p key={i} className={l.role === "agent" ? "a" : ""}><b>{l.role === "agent" ? "Ava" : c.name.split(/\s+/)[0]}</b><span>{l.text}</span></p>)}</div></section>
    </div>
  );
}

function Skills({ d }: { d: Full }) {
  const c = d.record?.c;
  const qs = d.record?.job.assessment?.questions ?? [];
  const signals = c?.proctor ? integrityTotal(c.proctor.counts) : (c?.assessment.tabSwitches ?? 0) + (c?.assessment.pastes ?? 0);
  if (!c?.assessment.startedAt) return <p className="ink2">{d.app.sum?.check === "skip" ? "This job has no skills check." : "Not started yet. It opens after the interview."}</p>;
  if (!c.assessment.submittedAt) return <p className="ink2">In progress: {c.assessment.answers.filter((x) => x !== null).length} of {qs.length} answered.</p>;
  return (
    <div className="z-grid" style={{ gap: 28 }}>
      <section><h2>{c.assessment.correct} of {qs.length} right</h2><p className="dim">Took {mmss(c.assessment.secs.reduce((a, b) => a + b, 0))}.</p>{qs.map((q, i) => { const ok = c.assessment.answers[i] === q.answerIndex; return <div className="z-ans" key={q.id}><header><i className={`ti ${ok ? "ti-check" : "ti-x"}`} style={{ color: ok ? "var(--ok)" : "var(--bad)" }} aria-label={ok ? "Right" : "Wrong"} /><b>{q.prompt}</b><span className="dim">{c.assessment.secs[i] ?? 0}s</span></header>{!ok && c.assessment.answers[i] !== null && c.assessment.answers[i] !== undefined && <p style={{ margin: "6px 0 0" }}>Chose: {q.options[c.assessment.answers[i]!]}</p>}<p className="dim" style={{ margin: "4px 0 0" }}>Best answer: {q.options[q.answerIndex]}</p></div>; })}</section>
      {c.coding && <section><h2>Coding task: {c.coding.passed} of {c.coding.total} tests pass</h2><pre className="t-cv">{c.coding.code}</pre></section>}
      <section><h2>During the check</h2>{c.proctor ? <><PhaseCounts c={c} />{!!c.proctor.snaps.length && <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "8px 0" }}>{c.proctor.snaps.map((s) => <img key={s.at} src={s.img} alt="Taken during the check" style={{ height: 56, borderRadius: 6 }} />)}</div>}<details><summary className="z-lnk" style={{ display: "inline" }}>See when</summary><IntegrityTimeline c={c} max={30} /></details></> : <p className="ink2">{signals ? `Left the page ${c.assessment.tabSwitches} times, pasted ${c.assessment.pastes} times.` : "Nothing unusual was noticed."}</p>}<p className="dim" style={{ marginTop: 8 }}>These are things to ask about. They don't prove anything and never lower a score.</p></section>
    </div>
  );
}

function Hands({ d, run }: { d: Full; run: Run }) {
  const { st } = useEnv();
  const c = d.record!.c;
  const plan = d.record!.job.assessment!.practical;
  const [items, setItems] = useState(() => plan.checklist.map((label) => ({ label, ok: null as boolean | null })));
  const [notes, setNotes] = useState("");
  const video = /video/i.test(c.booking?.centre ?? "") || !!c.video;
  const v = c.video?.ai?.score;
  const act = (a: object) => fetch(`/api/s/app.${d.app.id}/action`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(a) }).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error); });
  return (
    <div className="z-grid" style={{ gap: 28 }}>
      {c.booking && <section><h2>{plan.title}</h2><p className="ink2">{c.booking.centre}, {c.booking.slot}{c.booking.checkedInAt ? ". Checked in." : "."}</p>{video && !c.video?.ai?.score && !d.app.withdrawn && <a className="z-btn pri" href={`/s/app.${d.app.id}/video/${c.id}?as=interviewer`} target="_blank" rel="noreferrer"><i className="ti ti-video" /> Join the video interview</a>}</section>}
      {v && <section><h2>Video interview: {v.overall} of 100</h2><p>{v.summary}</p>{v.scores.map((x) => <div className="z-ans" key={x.competencyId}><header><b>{x.name}</b><Level n={x.score} /></header>{x.evidence && <q>{x.evidence}</q>}</div>)}</section>}
      {c.practical?.submittedAt ? <section><h2>What the assessor saw</h2>{c.practical.items.map((i) => <div className="z-line" key={i.label}><i className={`ti ${i.ok ? "ti-check" : "ti-x"}`} style={{ color: i.ok ? "var(--ok)" : "var(--bad)" }} /><div>{i.label}</div></div>)}{c.practical.notes && <p>{c.practical.notes}</p>}<p className="dim">{c.practical.assessor}</p></section>
        : st.team && !video && c.booking && <section><h2>Record what the assessor saw</h2>{items.map((x, i) => <div className="z-line" key={x.label}><div>{x.label}</div><div className="z-pill">{([[true, "Yes"], [false, "No"]] as const).map(([k, l]) => <button key={l} className={x.ok === k ? "on" : ""} aria-pressed={x.ok === k} onClick={() => setItems(items.map((y, m) => (m === i ? { ...y, ok: k } : y)))}>{l}</button>)}</div></div>)}<label className="z-f" style={{ marginTop: 14 }}>Notes<textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></label><button className="z-btn pri" style={{ marginTop: 12 }} disabled={items.some((x) => x.ok === null)} onClick={() => run(() => act({ type: "practical.save", candidateId: c.id, items, notes, photo: null, assessor: "Recorem assessor", submit: true }), "Saved")}>Save the result</button></section>}
    </div>
  );
}

function Notes({ a, id, run }: { a: Full["app"]; id: string; run: Run }) {
  const [t, setT] = useState("");
  const [stars, setStars] = useState(0);
  return <div><p className="dim">Only your team and Recorem see these. {`The candidate doesn't.`}</p>
    <div className="z-form" style={{ marginBottom: 24 }}><div role="radiogroup" aria-label="Rating" style={{ display: "flex", gap: 2 }}>{[1, 2, 3, 4, 5].map((n) => <button key={n} role="radio" aria-checked={stars === n} aria-label={`${n} of 5`} className="z-ic" style={{ fontSize: 22, color: n <= stars ? "var(--acc)" : undefined }} onClick={() => setStars(n === stars ? 0 : n)}><i className={`ti ti-star${n <= stars ? "-filled" : ""}`} /></button>)}</div><textarea className="z-in" style={{ minHeight: 80, resize: "vertical" }} value={t} onChange={(e) => setT(e.target.value)} placeholder="What did you notice? Keep it about the job." aria-label="Note" /><div><button className="z-btn pri" disabled={!t.trim() && !stars} onClick={() => run(() => post("note", { id, text: t, stars }), "Saved").then((x) => { if (x) { setT(""); setStars(0); } })}>Save note</button></div></div>
    {[...(a.notes ?? [])].reverse().map((n) => <div className="z-line" key={n.id}><i className="ti ti-note" /><div><b>{n.by}</b>{n.stars && <span style={{ color: "var(--acc-t)" }}> {n.stars} of 5</span>}<div>{n.text}</div></div><time>{ago(n.at)}</time></div>)}</div>;
}

/** Recorem's review: which levels were checked and how. */
function Verdict({ d, onClose, run }: { d: Full; onClose: () => void; run: Run }) {
  const x = d.app.sum;
  const c = d.record?.c;
  const can: Record<Lvl, boolean> = { 1: true, 2: true, 3: x?.talk === "done" && ["done", "skip"].includes(x.check), 4: x?.hands === "done" };
  const how: Record<Lvl, string> = { 1: "", 2: "", 3: can[3] ? `Interview${x?.score !== null && x?.score !== undefined ? ` ${x.score} of 100` : " read by a reviewer"}${x?.right !== null && x?.right !== undefined ? `, skills check ${x.right} of ${x.of}` : ""}` : "", 4: can[4] ? (c?.practical?.submittedAt ? `Hands-on practical, ${c.practical.items.filter((i) => i.ok).length} of ${c.practical.items.length} tasks seen` : "Video interview with follow-up questions") : "" };
  const old = d.app.review;
  const [lv, setLv] = useState<Record<number, string | null>>(() => Object.fromEntries([1, 2, 3, 4].map((n) => [n, old?.levels.find((l) => l.n === n)?.how ?? null])));
  const [note, setNote] = useState(old?.note ?? "");
  const [name, setName] = useState(old?.by ?? "");
  const levels = [1, 2, 3, 4].filter((n) => lv[n] !== null).map((n) => ({ n, how: lv[n]! }));
  const send = (outcome: string) => run(() => post("verdict", { id: d.app.id, outcome, levels, note, name }), "The employer can see your review");
  return (
    <Blade title="What did you check?" onClose={onClose} foot={<><button className="z-btn pri" disabled={!levels.length || levels.some((l) => !l.how.trim()) || !note.trim()} onClick={() => send("verified")}>Verify and pass on</button><button className="z-btn" disabled={!note.trim()} onClick={() => send("unsure")}>Pass on with a question</button></>}>
      <p className="ink2">Tick only what was really checked, and say how. The employer and {d.person.name.split(/\s+/)[0]} both see this.</p>
      <div className="z-form">{([1, 2, 3, 4] as Lvl[]).map((n) => <div key={n} className="z-card" style={{ padding: "14px 16px", opacity: can[n] ? 1 : 0.6 }}><label className="z-tick"><input type="checkbox" disabled={!can[n]} checked={lv[n] !== null} onChange={(e) => setLv({ ...lv, [n]: e.target.checked ? how[n] : null })} /><span><b>Level {n}: {LEVELS[n].name}</b><small>{can[n] ? LEVELS[n].what : n === 3 ? "Needs a finished interview and skills check" : "Needs a finished hands-on or video step"}</small></span></label>{lv[n] !== null && <input className="z-in" style={{ width: "100%", marginTop: 10 }} maxLength={160} value={lv[n]!} placeholder={n === 1 ? "Photo ID compared on video, for example" : n === 2 ? "Licence number looked up in the state register, for example" : "How was it checked?"} aria-label={`How level ${n} was checked`} onChange={(e) => setLv({ ...lv, [n]: e.target.value })} />}</div>)}
        <label className="z-f">Note for the employer<small>What stands out, and what to ask when they meet.</small><textarea value={note} maxLength={600} onChange={(e) => setNote(e.target.value)} /></label><label className="z-f">Your name<input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Shown with the review" /></label></div>
    </Blade>
  );
}
const local = (t: number) => { const x = new Date(t - new Date().getTimezoneOffset() * 60_000); return x.toISOString().slice(0, 16); };
function Meet({ id, first, onClose, run }: { id: string; first: string; onClose: () => void; run: Run }) {
  const at = (days: number, h: number) => { const x = new Date(); x.setDate(x.getDate() + days); while ([0, 6].includes(x.getDay())) x.setDate(x.getDate() + 1); x.setHours(h, 0, 0, 0); return local(x.getTime()); };
  const [slots, setSlots] = useState([at(1, 10), at(2, 14), at(3, 11)]);
  const [f, setF] = useState({ minutes: 30, how: "video", place: "" });
  return (
    <Blade title={`Offer ${first} some times`} onClose={onClose} foot={<><button className="z-btn pri" onClick={() => run(() => post("meet", { id, slots: slots.filter(Boolean).map((s) => new Date(s).getTime()), ...f }), `${first} can pick a time now`)}>Send the times</button><button className="z-btn" onClick={onClose}>Cancel</button></>}>
      <div className="z-form"><div className="z-f">Times, in your time zone<small>{first} picks one on their page. It shows in their own time zone.</small>{slots.map((s, i) => <div key={i} style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="datetime-local" aria-label={`Time ${i + 1}`} value={s} min={local(Date.now())} onChange={(e) => setSlots(slots.map((x, k) => (k === i ? e.target.value : x)))} />{slots.length > 1 && <button className="z-ic" aria-label="Remove this time" onClick={() => setSlots(slots.filter((_, k) => k !== i))}><i className="ti ti-x" /></button>}</div>)}{slots.length < 6 && <button className="z-lnk" style={{ marginTop: 8 }} onClick={() => setSlots([...slots, at(slots.length + 1, 15)])}>Add another time</button>}</div>
        <div className="z-cols"><label className="z-f">Length<select value={f.minutes} onChange={(e) => setF({ ...f, minutes: Number(e.target.value) })}>{[15, 30, 45, 60, 90].map((m) => <option key={m} value={m}>{m} minutes</option>)}</select></label><label className="z-f">How<select value={f.how} onChange={(e) => setF({ ...f, how: e.target.value })}><option value="video">Video call</option><option value="phone">Phone</option><option value="in person">In person</option></select></label></div>
        <label className="z-f">{f.how === "video" ? "Meeting link" : f.how === "phone" ? "Who calls whom" : "Address"}<input value={f.place} placeholder={f.how === "video" ? "Paste your Teams, Meet or Zoom link" : ""} onChange={(e) => setF({ ...f, place: e.target.value })} /></label></div>
    </Blade>
  );
}
function Offer({ d, onClose, run }: { d: Full; onClose: () => void; run: Run }) {
  const first = d.person.name.split(/\s+/)[0];
  const [f, setF] = useState({ pay: d.app.offer?.pay ?? d.job.pay, start: "", note: `We'd love you to join us as ${d.job.title}.`, days: 7 });
  return (
    <Blade title={`Offer ${first} the job`} onClose={onClose} foot={<><button className="z-btn pri" disabled={!f.pay.trim() || !f.start} onClick={() => run(() => post("offer", { id: d.app.id, ...f, start: new Date(`${f.start}T12:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) }), `${first} has your offer`)}>Send the offer</button><button className="z-btn" onClick={onClose}>Cancel</button></>}>
      <div className="z-form"><label className="z-f">Pay<input value={f.pay} onChange={(e) => setF({ ...f, pay: e.target.value })} /></label><div className="z-cols"><label className="z-f">Start date<input type="date" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></label><label className="z-f">Open for<select value={f.days} onChange={(e) => setF({ ...f, days: Number(e.target.value) })}>{[3, 7, 14].map((n) => <option key={n} value={n}>{n} days</option>)}</select></label></div><label className="z-f">Message<textarea value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label><p className="dim" style={{ margin: 0 }}>{first} accepts or declines on their page. Your own contract still needs signing.</p></div>
    </Blade>
  );
}
const WHY = ["Missing a must-have skill", "Not enough experience for this role", "Not available when needed", "Another person was a closer match", "The job is filled"];
function TurnDown({ id, first, onClose, run }: { id: string; first: string; onClose: () => void; run: Run }) {
  const [why, setWhy] = useState("");
  const [share, setShare] = useState(true);
  const [text, setText] = useState("");
  return (
    <Blade title={`${first} isn't going further`} onClose={onClose} foot={<><button className="z-btn pri" disabled={!why.trim()} onClick={() => run(() => post("stage", { id, stage: "rejected", reason: why, share, feedback: text }), share ? `Saved. ${first} can read your feedback.` : "Saved")}>Confirm</button><button className="z-btn" onClick={onClose}>Cancel</button></>}>
      <div className="z-form"><div className="z-f">Reason<small>It must be about the job.</small><div className="z-pill" style={{ marginTop: 8 }}>{WHY.map((w) => <button key={w} className={why === w ? "on" : ""} aria-pressed={why === w} onClick={() => setWhy(w)}>{w}</button>)}</div><input aria-label="Reason in your own words" value={why} maxLength={200} placeholder="Or in your own words" onChange={(e) => setWhy(e.target.value)} /></div>
        <label className="z-tick"><input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} /><span>Tell {first} why<small>People remember employers who do.</small></span></label>{share && <label className="z-f">Your words to {first}<textarea value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} placeholder="What went well, and what would make the difference next time" /></label>}</div>
    </Blade>
  );
}
function Redo({ id, first, onClose, run }: { id: string; first: string; onClose: () => void; run: Run }) {
  const [what, setWhat] = useState("talk");
  const [note, setNote] = useState("");
  return <Blade title={`Let ${first} try again`} onClose={onClose} foot={<><button className="z-btn pri" onClick={() => run(() => post("redo", { id, what, note }), `${first} can start again`)}>Offer another go</button><button className="z-btn" onClick={onClose}>Cancel</button></>}><div className="z-form"><p className="ink2" style={{ margin: 0 }}>For a bad line, a problem with their computer, or something they've explained. Their earlier answers for that step are replaced.</p><label className="z-f">Which step<select value={what} onChange={(e) => setWhat(e.target.value)}><option value="talk">Interview with Ava</option><option value="check">Skills check</option></select></label><label className="z-f">Message to {first}<input value={note} onChange={(e) => setNote(e.target.value)} /></label></div></Blade>;
}
