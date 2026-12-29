"use client";
import { useCallback, useEffect, useState } from "react";
import type { Check } from "@/lib/rules";
import type { Event, NextStep } from "@/lib/talent/next";
import { STAGE_NAME, STAGES, type Stage } from "@/lib/talent/types";
import type { AiFinding, Job as Plan, Step } from "@/lib/types";
import { Builder } from "../Builder";
import { get, post } from "../talent/api";
import { KINDS, type PJob } from "./Jobs";
import { Blade, Crumbs, day, Head, Loading, Tags, useEnv, useGet } from "./kit";
import { Matches } from "./Matches";
import { Applicants } from "./People";
import { Lines } from "./Portal";
import { Questions } from "./Questions";
import { Share } from "./Share";

export interface JobData {
  job: PJob; client: { id: string; name: string; color: string }; plan: Plan; checks: Check[]; findings: (AiFinding & { part: string })[]; problem: string | null; steps: NextStep[]; generating: boolean;
  count: Record<Stage, number>; total: number; withdrawn: number; wait: { name: string; days: number | null }[]; reasons: { name: string; n: number }[]; activity: Event[]; history: { at: number; who: string; text: string }[];
  pool: { strong: number; asked: { at: number; by: string; note: string; done?: number } | null }; lan: string | null; sims: number;
}
/** Edits to the hiring plan go through the interview engine, for this job only. */
export async function planAct(id: string, a: unknown) {
  const r = await fetch(`/api/s/job.${id}/action`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(a) });
  const j = await r.json().catch(() => ({ error: "Connection problem" }));
  if (!r.ok) throw new Error(j.error ?? "Error");
  return j;
}
const TABS = [["overview", "Overview", "ti-list-check"], ["description", "Description", "ti-file-text"], ["plan", "Hiring plan", "ti-route"], ["questions", "Questions", "ti-message-question"], ["applicants", "Applicants", "ti-users"], ["matches", "Talent pool", "ti-sparkles"], ["share", "Share", "ti-share"], ["activity", "Activity", "ti-history"]] as const;

export function Job({ id, tab }: { id: string; tab: string }) {
  const { st, go, say, reload } = useEnv();
  const { d, err, load } = useGet<JobData>(`job/${id}`, 5000);
  const [busy, setBusy] = useState("");
  const [gone, setGone] = useState(false);
  const run = useCallback(async (what: string, fn: () => Promise<unknown>, done = "") => {
    setBusy(what);
    try { await fn(); await load(); void reload(); if (done) say(done); } catch (e) { say((e as Error).message, true); }
    setBusy("");
  }, [load, reload, say]);
  if (!d) return <div className="z-page"><Crumbs at={[["Home", "home"], ["Jobs", "jobs"]]} /><Loading err={err} /></div>;
  const j = d.job;
  const draft = !j.open && !j.opened;
  const publish = () => run("open", () => post("job.open", { jobId: id, open: true }), "Published. People can apply now.").then(() => go(`job/${id}/share`));
  const act = (s: NextStep) => (s.go === "publish" ? publish() : go(`job/${id}/${s.go}`));
  const base = { d, run, busy, load };
  return (
    <div className="z-page">
      <Crumbs at={[["Home", "home"], ["Jobs", "jobs"], [j.title]]} />
      <Head title={<>{j.title} <span className={`z-chip ${j.open ? "ok" : draft ? "warn" : ""}`} style={{ verticalAlign: "middle" }}>{j.open ? "Open" : draft ? "Draft" : "Closed"}</span></>} sub={[st.team && d.client.name, j.location, j.pay, j.kind].filter(Boolean).join(", ")} />
      <div className="z-cmd">
        {j.open ? <button onClick={() => run("open", () => post("job.open", { jobId: id, open: false }), "Closed. Nobody new can apply.")}><i className="ti ti-player-pause" />Close to new people</button> : <button disabled={!!busy || !!d.problem} title={d.problem ?? undefined} onClick={publish}><i className="ti ti-rocket" />{draft ? "Publish" : "Open again"}</button>}
        <button onClick={() => go(`job/${id}/share`)}><i className="ti ti-share" />Share</button>
        <button onClick={() => go(`live/${id}`)}><i className="ti ti-broadcast" />Live room</button>
        <a href={`/careers/${d.client.id}?job=${id}`} target="_blank" rel="noreferrer"><i className="ti ti-external-link" />See it as a candidate</a>
        <hr />
        <button disabled={!!busy} onClick={async () => { try { const r = await post<{ job: PJob }>("job.copy", { jobId: id }); await reload(); go(`job/${r.job.id}`); say("Copied, questions included"); } catch (e) { say((e as Error).message, true); } }}><i className="ti ti-copy" />Copy</button>
        <button className="bad" onClick={() => setGone(true)}><i className="ti ti-trash" />Delete</button>
      </div>
      <div className="z-res">
        <nav aria-label="Job sections">{TABS.map(([k, n, ic]) => <button key={k} className={tab === k ? "on" : ""} aria-current={tab === k ? "page" : undefined} onClick={() => go(`job/${id}/${k}`)}><i className={`ti ${ic}`} />{n}{k === "applicants" && !!d.total && <em>{d.total}</em>}{k === "plan" && !!(d.checks.filter((c) => c.severity === "block").length) && <em style={{ color: "var(--bad)" }}>!</em>}</button>)}</nav>
        <div style={{ minWidth: 0 }}>
          {tab === "description" ? <Description {...base} /> : tab === "plan" ? <PlanView {...base} /> : tab === "questions" ? <Questions {...base} /> : tab === "applicants" ? <Applicants job={id} /> : tab === "matches" ? <Matches {...base} /> : tab === "share" ? <Share {...base} />
            : tab === "activity" ? <><section className="z-sec"><h2>What happened</h2>{d.activity.length ? <Lines rows={d.activity} full /> : <p className="dim">Nothing yet.</p>}</section>{!!d.history.length && <section className="z-sec"><h2>Changes to the plan</h2>{d.history.map((h, i) => <div className="z-line" key={i}><i className="ti ti-pencil" /><div><b>{h.who}</b> {h.text}</div><time>{day(h.at)}</time></div>)}</section>}</>
            : <OverviewTab d={d} act={act} busy={busy} />}
        </div>
      </div>
      {gone && <Blade title="Delete this job?" onClose={() => setGone(false)} foot={<><button className="z-btn bad" onClick={() => run("del", () => post("job.delete", { jobId: id }), "Job deleted").then(() => go("jobs"))}>Delete it</button><button className="z-btn" onClick={() => setGone(false)}>Keep it</button></>}><p>{j.title}, its hiring plan and its questions will be removed. This can't be undone.</p><p className="dim">A job that people have applied to can be closed, but not deleted.</p></Blade>}
    </div>
  );
}
export interface Part { d: JobData; run: (what: string, fn: () => Promise<unknown>, done?: string) => Promise<void>; busy: string; load: () => Promise<void> }

function OverviewTab({ d, act, busy }: { d: JobData; act: (s: NextStep) => void; busy: string }) {
  const { go } = useEnv();
  const j = d.job;
  const max = Math.max(1, ...STAGES.map((s) => d.count[s]));
  const done = d.steps.filter((s) => s.state === "done").length;
  return (
    <>
      <dl className="z-ess">
        {([["Applicants", d.total ? `${d.total}${d.withdrawn ? `, ${d.withdrawn} withdrew` : ""}` : "None yet"], ["Places to fill", d.count.hired > (j.openings ?? 1) ? `${d.count.hired} hired` : `${d.count.hired} of ${j.openings ?? 1} filled`], ["Page views", String(j.views ?? 0)], ["Published", j.opened ? day(j.opened) : "Not yet"], ["Closes", j.closes ? day(j.closes) : "When you close it"], ["Experience", j.minYears ? `${j.minYears}+ years` : "Any"]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
      <div className="z-two">
        <section><h2 style={{ marginBottom: 20 }}>{done === d.steps.length ? "All done" : "What to do next"}</h2>
          <ol className="z-steps">{d.steps.map((s, i) => <li key={s.key} className={s.state} aria-current={s.state === "now" ? "step" : undefined}><span className="n">{s.state === "done" ? <i className="ti ti-check" /> : i + 1}</span><div><b>{s.name}</b>{s.state !== "todo" && <p>{s.text}</p>}</div>{s.state === "now" ? <button className="z-btn pri" disabled={!!busy} onClick={() => act(s)}>{s.button}</button> : <span />}</li>)}</ol>
        </section>
        <aside className="z-side">
          <div className="z-card"><h2>Where people are</h2>{d.total ? <div className="z-fun">{STAGES.map((s) => <button key={s} onClick={() => go(`job/${j.id}/applicants`)}><span>{STAGE_NAME[s]}</span><span className="bar"><b style={{ width: `${(d.count[s] / max) * 100}%` }} /></span><em>{d.count[s]}</em></button>)}</div> : <p className="dim" style={{ margin: 0 }}>This fills up as people apply.</p>}</div>
          {d.wait.some((w) => w.days !== null) && <div className="z-card"><h2>Time at each step</h2>{d.wait.filter((w) => w.days !== null).map((w) => <div key={w.name} className="z-line" style={{ padding: "6px 0" }}><div>{w.name}</div><b>{w.days! < 0.1 ? "minutes" : `${w.days} days`}</b></div>)}</div>}
          {!!d.reasons.length && <div className="z-card"><h2>Why people weren't selected</h2>{d.reasons.map((r) => <div key={r.name} className="z-line" style={{ padding: "6px 0" }}><div>{r.name}</div><b>{r.n}</b></div>)}</div>}
        </aside>
      </div>
    </>
  );
}

function Description({ d, run, busy }: Part) {
  const { st, o } = useEnv();
  const j = d.job;
  const from = (x: PJob) => ({ title: x.title, location: x.location, pay: x.pay, kind: x.kind ?? "", openings: x.openings ?? 1, closes: x.closes ? new Date(x.closes).toISOString().slice(0, 10) : "", minYears: x.minYears, must: x.must, nice: x.nice, checks: x.checks, sector: x.sector, jd: x.jd });
  const [f, setF] = useState(() => from(j));
  const [sectors, setSectors] = useState<string[]>([]);
  const [about, setAbout] = useState("");
  useEffect(() => { get<{ sectors: string[] }>("types").then((x) => setSectors(x.sectors), () => {}); }, []);
  const same = JSON.stringify(f) === JSON.stringify(from(j));
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const found = d.findings.filter((x) => x.part === "details");
  const redraws = String(f.must) !== String(j.must) || String(f.checks) !== String(j.checks) || f.sector !== j.sector;
  return (
    <div className="z-form" style={{ maxWidth: 860 }}>
      {!!found.length && <div className="z-info"><b>Worth a look</b>{found.map((x, i) => <div key={i} style={{ marginTop: 6 }}>{x.issue} <span className="dim">{x.fix}</span></div>)}</div>}
      <label className="z-f">Job title<input value={f.title} maxLength={100} onChange={set("title")} /></label>
      <div className="z-cols"><label className="z-f">Place<input value={f.location} onChange={set("location")} /></label><label className="z-f">Pay<input value={f.pay} onChange={set("pay")} placeholder="A range" /></label><label className="z-f">Type<select value={f.kind} onChange={set("kind")}><option value="">Not set</option>{KINDS.map((k) => <option key={k}>{k}</option>)}</select></label></div>
      <div className="z-cols"><label className="z-f">People to hire<input type="number" min={1} value={f.openings} onChange={(e) => setF({ ...f, openings: Number(e.target.value) })} /></label><label className="z-f">Last day to apply<input type="date" value={f.closes} onChange={set("closes")} /></label><label className="z-f">Least experience, in years<input type="number" min={0} max={30} value={f.minYears} onChange={(e) => setF({ ...f, minYears: Number(e.target.value) })} /></label>
        <label className="z-f">Industry<select value={f.sector} onChange={set("sector")}>{[...new Set([f.sector, ...sectors])].map((s) => <option key={s}>{s}</option>)}</select></label></div>
      <label className="z-f">Description<textarea style={{ minHeight: 340 }} value={f.jd} onChange={set("jd")} /></label>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}><input className="z-in" style={{ flex: 1, minWidth: 220 }} value={about} onChange={(e) => setAbout(e.target.value)} placeholder="Anything to mention? Shifts, training, the team" aria-label="Anything to mention" /><button className="z-btn" disabled={!!busy} onClick={() => run("write", async () => { const r = await post<{ jd: string }>("job.write", { ...f, clientId: j.clientId, about }); setF((x) => ({ ...x, jd: r.jd })); })}><i className="ti ti-sparkles" /> {busy === "write" ? "Writing…" : "Write it for me"}</button></div>
      <Tags label="Must-have skills" value={f.must} set={(must) => setF({ ...f, must })} />
      <Tags label="Nice to have" value={f.nice} set={(nice) => setF({ ...f, nice })} />
      <Tags label="What must be checked before hiring" value={f.checks} set={(checks) => setF({ ...f, checks })} />
      {redraws && !d.plan.editedAt && <p className="dim" style={{ margin: 0 }}>Changing skills or checks draws the hiring plan and questions again, because you haven't edited them by hand.</p>}
      <div style={{ display: "flex", gap: 10, position: "sticky", bottom: 0, background: "#fff", padding: "12px 0" }}><button className="z-btn pri lg" disabled={same || !!busy || !f.title.trim()} onClick={() => run("save", () => post("job", { ...f, id: j.id, clientId: j.clientId, closes: f.closes ? new Date(`${f.closes}T23:59:00`).getTime() : 0 }), "Saved")}>{same ? "Saved" : "Save changes"}</button>{!same && <button className="z-btn lg" onClick={() => setF(from(j))}>Undo</button>}{st.team && <span className="dim" style={{ alignSelf: "center" }}>{o.clients.find((c) => c.id === j.clientId)?.name}</span>}</div>
    </div>
  );
}

const WHO: Record<string, [string, string]> = { apply: ["ti-file-text", "Candidate"], consent: ["ti-checkbox", "Candidate"], ai_call: ["ti-microphone", "Candidate, with Ava"], assessment: ["ti-list-check", "Candidate"], practical_centre: ["ti-tool", "Candidate, at a test centre"], expert_interview: ["ti-video", "Candidate, with an expert"], human_review: ["ti-shield-check", "Recorem"], human_interview: ["ti-users", "You"], offer: ["ti-certificate", "You"], license_check: ["ti-id", "Recorem"], registry_check: ["ti-id", "Recorem"], id_check: ["ti-id-badge-2", "Recorem"], background_check: ["ti-search", "After an offer"] };
function PlanView({ d, run, busy, load }: Part) {
  const { st, go } = useEnv();
  const [edit, setEdit] = useState(false);
  const bad = d.checks.filter((c) => c.severity === "block");
  const warn = d.checks.filter((c) => c.severity === "warn");
  const found = d.findings.filter((x) => x.level === "fix");
  const by = d.plan.editedAt ? "Edited by hand" : d.plan.generatedBy === "claude" ? "Written by Recorem AI for this job" : "Drawn from this kind of job's standard plan";
  if (edit) return <div className="z-old"><div style={{ display: "flex", gap: 10, marginBottom: 14, alignItems: "center" }}><button className="z-btn" onClick={() => { setEdit(false); void load(); }}><i className="ti ti-arrow-left" /> Done</button><span className="dim">Drag steps in, or move them. Every change is saved and checked.</span></div><Builder job={d.plan} onSave={(steps: Step[]) => planAct(d.job.id, { type: "job.update", jobId: d.plan.id, patch: { steps } }).then(() => load())} /></div>;
  return (
    <div style={{ maxWidth: 860 }}>
      <p className="ink2">Every applicant goes through the same steps, in this order. {by}.</p>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 24 }}>
        {!d.job.ready && !d.job.opened && <button className="z-btn pri" disabled={!!busy} onClick={() => run("ready", () => post("job.ready", { jobId: d.job.id }), "Plan approved").then(() => go(`job/${d.job.id}`))}><i className="ti ti-check" /> Looks good</button>}
        <button className="z-btn" onClick={() => setEdit(true)}><i className="ti ti-pencil" /> Change the steps</button>
        <button className="z-btn" disabled={!!busy || !st.ai || d.generating} title={st.ai ? undefined : "Recorem AI isn't connected on this computer"} onClick={() => run("tailor", () => post("job.tailor", { jobId: d.job.id }), "The plan now fits this description")}><i className="ti ti-sparkles" /> {busy === "tailor" || d.generating ? "Writing…" : "Fit it to this description"}</button>
        <button className="z-btn" onClick={() => go(`job/${d.job.id}/questions`)}>See the questions</button>
      </div>
      {!!(bad.length || found.length) && <div className="z-err"><b>Fix before publishing</b>{bad.map((c) => <div key={c.id} style={{ marginTop: 4 }}>{c.text}</div>)}{found.map((f, i) => <div key={i} style={{ marginTop: 4 }}>{f.where}: {f.issue} {f.fix}</div>)}</div>}
      <ol className="z-steps">{d.plan.steps.map((s, i) => { const [ic, who] = WHO[s.type] ?? ["ti-point", "Recorem"]; return <li key={s.id}><span className="n" style={{ color: "var(--acc-t)" }}>{i + 1}</span><div><b><i className={`ti ${ic}`} style={{ color: "var(--acc)", marginRight: 6 }} />{s.name}</b><p>{s.detail}</p></div><span className="z-chip">{who}</span></li>; })}</ol>
      {!!warn.length && <section style={{ marginTop: 20 }}><h2>Good to know</h2>{warn.map((c) => <div className="z-line" key={c.id}><i className="ti ti-info-circle" /><div>{c.text}</div></div>)}</section>}
      <details style={{ marginTop: 20 }}><summary className="z-lnk" style={{ display: "inline" }}>What was checked ({d.checks.filter((c) => c.severity === "ok").length} rules pass)</summary>{d.checks.filter((c) => c.severity === "ok").map((c) => <div className="z-line" key={c.id}><i className="ti ti-check" style={{ color: "var(--ok)" }} /><div>{c.text}</div></div>)}</details>
    </div>
  );
}
