"use client";
import { useState } from "react";
import type { Assessment, Blueprint, Competency, Question } from "@/lib/types";
import { AssistButtons, AssistPanel } from "../AiAssist";
import { planAct, type Part } from "./Job";
import { Blade, useEnv } from "./kit";

const id = (p: string) => `${p}-${Math.random().toString(36).slice(2, 9)}`;
const move = <T,>(xs: T[], i: number, d: number) => { const a = xs.slice(); const j = i + d; if (j < 0 || j >= a.length) return a; [a[i], a[j]] = [a[j], a[i]]; return a; };
type Open = { kind: "talk"; i: number; v: Competency } | { kind: "check"; i: number; v: Question } | { kind: "hands"; v: Assessment["practical"] };

/** What Ava asks, the work scenarios and the hands-on checklist. Every applicant gets the same ones. */
export function Questions({ d, run, busy }: Part) {
  const { st } = useEnv();
  const [open, setOpen] = useState<Open | null>(null);
  const job = d.plan;
  const bp = job.blueprint ?? { persona: "Ava", languages: ["en"], minutes: 7, competencies: [] };
  const as = job.assessment ?? { intro: "A few short work situations. Pick the best answer.", minutes: 8, questions: [], practical: { title: "Hands-on check", where: "Partner test centre", checklist: [] }, accommodationNote: "" };
  const act = (a: unknown) => planAct(d.job.id, a);
  const save = (b: Blueprint, a: Assessment) => run("plan", () => act({ type: "job.update", jobId: job.id, patch: { blueprint: b, assessment: a }, edit: "changed the questions by hand" }));
  const add = (x: object) => run("plan", () => act({ type: "job.append", jobId: job.id, ...x }));
  const code = `job.${d.job.id}`;
  const found = d.findings.filter((x) => x.part !== "details" && (d.plan.editedAt || x.level === "fix"));
  const tools = (name: string, xs: unknown[], i: number, go: { edit: () => void; to: (n: number) => void; del: () => void }) => <span style={{ display: "flex" }}><button className="z-ic" aria-label={`Move ${name} up`} disabled={!i} onClick={() => go.to(-1)}><i className="ti ti-arrow-up" /></button><button className="z-ic" aria-label={`Move ${name} down`} disabled={i === xs.length - 1} onClick={() => go.to(1)}><i className="ti ti-arrow-down" /></button><button className="z-ic" aria-label={`Edit ${name}`} onClick={go.edit}><i className="ti ti-pencil" /></button><button className="z-ic" aria-label={`Delete ${name}`} onClick={go.del}><i className="ti ti-trash" /></button></span>;
  const done = () => {
    if (!open) return;
    if (open.kind === "talk") { const c = bp.competencies.slice(); open.i < 0 ? c.push(open.v) : (c[open.i] = open.v); void save({ ...bp, competencies: c }, as); }
    else if (open.kind === "check") { const q = as.questions.slice(); open.i < 0 ? q.push(open.v) : (q[open.i] = open.v); void save(bp, { ...as, questions: q }); }
    else void save(bp, { ...as, practical: { ...open.v, checklist: open.v.checklist.map((x) => x.trim()).filter(Boolean) } });
    setOpen(null);
  };
  return (
    <div style={{ maxWidth: 900 }}>
      {d.job.open && <div className="z-info" style={{ marginBottom: 20 }}>This job is open. Changes apply to people who apply from now on.</div>}
      {!!found.length && <div className="z-info" style={{ marginBottom: 20 }}><b>Worth a look</b>{found.map((x, i) => <div key={i} style={{ marginTop: 6 }}>{x.where}: {x.issue} <span className="dim">{x.fix}</span></div>)}</div>}
      <section className="z-sec"><header><h2>Interview with Ava <span className="dim" style={{ fontWeight: 400 }}>about {bp.minutes} minutes</span></h2><button className="z-btn" onClick={() => setOpen({ kind: "talk", i: -1, v: { id: id("c"), name: "", question: "", lookFor: "" } })}><i className="ti ti-plus" /> Add a question</button></header>
        <p className="dim">Ava asks these out loud, follows up once when an answer is thin, and always says she's an AI.</p>
        {st.ai && <div className="cmd mini" style={{ border: 0, padding: "0 0 10px" }}><AssistButtons code={code} job={job} part="interview" label="interview questions" /></div>}
        <AssistPanel job={job} part="interview" act={act} apply={{ competencies: (x) => add({ competencies: x }) }} />
        {bp.competencies.map((c, i) => <article className="z-q" key={c.id}><header><div><span className="z-chip acc">{c.name || "No topic"}</span><p style={{ margin: "8px 0 4px", fontSize: 15 }}>{c.question}</p><p className="dim" style={{ margin: 0 }}>A strong answer: {c.lookFor}</p></div>{tools(c.name, bp.competencies, i, { edit: () => setOpen({ kind: "talk", i, v: c }), to: (n) => save({ ...bp, competencies: move(bp.competencies, i, n) }, as), del: () => save({ ...bp, competencies: bp.competencies.filter((_, k) => k !== i) }, as) })}</header></article>)}
        {!bp.competencies.length && <p className="dim">No questions yet.</p>}
      </section>
      <section className="z-sec"><header><h2>Skills check <span className="dim" style={{ fontWeight: 400 }}>about {as.minutes} minutes</span></h2><button className="z-btn" onClick={() => setOpen({ kind: "check", i: -1, v: { id: id("q"), prompt: "", options: ["", "", "", ""], answerIndex: 0, competency: bp.competencies[0]?.name ?? "", why: "" } })}><i className="ti ti-plus" /> Add a situation</button></header>
        <p className="dim">Short work situations with one best answer. Candidates see why once they've finished.</p>
        {st.ai && <div className="cmd mini" style={{ border: 0, padding: "0 0 10px" }}><AssistButtons code={code} job={job} part="assessment" label="skills check" /></div>}
        <AssistPanel job={job} part="assessment" act={act} apply={{ questions: (x) => add({ questions: x }), checklist: (x) => add({ checklist: x }) }} />
        {as.questions.map((q, i) => <article className="z-q" key={q.id}><header><div>{q.competency && <span className="z-chip acc">{q.competency}</span>}<p style={{ margin: "8px 0 0", fontSize: 15 }}>{q.prompt}</p></div>{tools(`situation ${i + 1}`, as.questions, i, { edit: () => setOpen({ kind: "check", i, v: q }), to: (n) => save(bp, { ...as, questions: move(as.questions, i, n) }), del: () => save(bp, { ...as, questions: as.questions.filter((_, k) => k !== i) }) })}</header><ol type="A">{q.options.map((x, k) => <li key={k} className={k === q.answerIndex ? "right" : ""}>{x}</li>)}</ol>{q.why && <p className="dim" style={{ margin: "8px 0 0" }}>Why: {q.why}</p>}</article>)}
        {!as.questions.length && <p className="dim">No situations yet.</p>}
        {as.coding && <article className="z-q"><b>Coding task: {as.coding.title}</b><p className="dim" style={{ margin: "4px 0 0" }}>{as.coding.tests.length} automatic tests.</p></article>}
      </section>
      <section className="z-sec"><header><h2>Hands-on step</h2><button className="z-btn" onClick={() => setOpen({ kind: "hands", v: as.practical })}><i className="ti ti-pencil" /> Edit</button></header>
        <article className="z-q"><b>{as.practical.title}</b><p className="dim" style={{ margin: "2px 0 0" }}>{as.practical.where}</p>{!!as.practical.checklist.length && <ol>{as.practical.checklist.map((x, i) => <li key={i}>{x}</li>)}</ol>}</article>
      </section>
      {open && <Blade title={open.kind === "talk" ? "Interview question" : open.kind === "check" ? "Work situation" : "Hands-on step"} onClose={() => setOpen(null)} foot={<><button className="z-btn pri" disabled={!!busy || (open.kind === "talk" ? !open.v.name.trim() || !open.v.question.trim() : open.kind === "check" ? !open.v.prompt.trim() || open.v.options.some((x) => !x.trim()) : !open.v.title.trim())} onClick={done}>Save</button><button className="z-btn" onClick={() => setOpen(null)}>Cancel</button></>}>
        {open.kind === "talk" ? <div className="z-form"><label className="z-f">Topic<input autoFocus value={open.v.name} placeholder="Safety, for example" onChange={(e) => setOpen({ ...open, v: { ...open.v, name: e.target.value } })} /></label><label className="z-f">What Ava asks<textarea value={open.v.question} placeholder="Tell me about a time…" onChange={(e) => setOpen({ ...open, v: { ...open.v, question: e.target.value } })} /></label><label className="z-f">What a strong answer has in it<small>Things a person says or did, not how they come across.</small><textarea value={open.v.lookFor} onChange={(e) => setOpen({ ...open, v: { ...open.v, lookFor: e.target.value } })} /></label></div>
          : open.kind === "check" ? <div className="z-form"><label className="z-f">The situation<textarea autoFocus value={open.v.prompt} onChange={(e) => setOpen({ ...open, v: { ...open.v, prompt: e.target.value } })} /></label><fieldset style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 8 }}><legend style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Answers. Tick the best one.</legend>{open.v.options.map((x, k) => <div key={k} style={{ display: "flex", gap: 10, alignItems: "center" }}><input type="radio" name="best" aria-label={`Answer ${"ABCDEF"[k]} is the best one`} checked={open.v.answerIndex === k} onChange={() => setOpen({ ...open, v: { ...open.v, answerIndex: k } })} /><input className="z-in" style={{ flex: 1 }} aria-label={`Answer ${"ABCDEF"[k]}`} value={x} onChange={(e) => setOpen({ ...open, v: { ...open.v, options: open.v.options.map((y, m) => (m === k ? e.target.value : y)) } })} /></div>)}</fieldset><label className="z-f">Why it's the best answer<small>The candidate reads this afterwards.</small><textarea value={open.v.why} onChange={(e) => setOpen({ ...open, v: { ...open.v, why: e.target.value } })} /></label><label className="z-f">Topic<select value={open.v.competency} onChange={(e) => setOpen({ ...open, v: { ...open.v, competency: e.target.value } })}>{[...new Set(["", ...bp.competencies.map((c) => c.name), open.v.competency])].map((n) => <option key={n} value={n}>{n || "None"}</option>)}</select></label></div>
          : <div className="z-form"><label className="z-f">Name<input autoFocus value={open.v.title} onChange={(e) => setOpen({ ...open, v: { ...open.v, title: e.target.value } })} /></label><label className="z-f">Where<select value={open.v.where} onChange={(e) => setOpen({ ...open, v: { ...open.v, where: e.target.value } })}>{[...new Set([open.v.where, "Partner test centre", "Expert interview", "On site with the employer"])].map((w) => <option key={w}>{w}</option>)}</select></label><label className="z-f">What the assessor looks for<small>One on each line. Things they can see.</small><textarea style={{ minHeight: 200 }} value={open.v.checklist.join("\n")} onChange={(e) => setOpen({ ...open, v: { ...open.v, checklist: e.target.value.split("\n") } })} /></label></div>}
      </Blade>}
    </div>
  );
}
