"use client";
import { use, useEffect, useMemo, useState } from "react";
import { useDemo, ago } from "@/lib/client";
import type { Candidate, DemoState, Job, Location, StepType } from "@/lib/types";
import { applyFix, blocking, funnel, LOCATIONS, runChecks } from "@/lib/rules";
import { STEP_LIBRARY, mkStep } from "@/lib/seed";
import { Builder } from "@/components/Builder";
import { CallTimer, Coverage, Feed, Header, Loading, ModeBanner, REC, ScoreList, StageChip, Toasts, ScriptDrawer, Transcript, useNow } from "@/components/ui";

type View = "jobs" | "draft" | "designer" | "assessment" | "calls" | "records" | "insights";

export default function Employer({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const { state, modes, error, act, generate } = useDemo(code);
  const [view, setView] = useState<View>("jobs");
  const [jobId, setJobId] = useState("job-cna");
  const [candId, setCandId] = useState<string | null>(null);
  const [err, setErr] = useState("");

  if (!state) return <Loading />;
  const job = state.jobs.find((j) => j.id === jobId) ?? state.jobs[0];
  const run = async (f: () => Promise<unknown>) => {
    setErr("");
    try {
      await f();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const nav: [View, string, string][] = [
    ["jobs", "ti-briefcase", "Jobs"],
    ["draft", "ti-sparkles", "Draft with Recorem AI"],
    ["designer", "ti-route", "Workflow builder"],
    ["assessment", "ti-checklist", "Interview and assessment"],
    ["calls", "ti-phone-call", "Live calls"],
    ["records", "ti-rosette-discount-check", "Verified records"],
    ["insights", "ti-chart-dots", "Insights and fairness"],
  ];
  const liveCalls = state.candidates.filter((c) => ["dialling", "in-progress", "processing"].includes(c.call.status)).length;

  return (
    <div className="app l" style={{ width: "100%", height: "100dvh", borderRadius: 0 }}>
      <Header product="Employer console" who="Dana Ruiz · Talent lead" initials="DR" code={code} />
      <ModeBanner modes={modes} error={error} />
      <Toasts s={state} match={(e) => !e.text.startsWith("Simulated") && !/\(simulated\)|auto-dial/.test(e.text)} />
      <ScriptDrawer s={state} device="Laptop 1" />
      <div className="body">
        <nav className="rail">
          <div className="grp">HIRING</div>
          {nav.map(([v, ic, label]) => (
            <a key={v} className={view === v ? "on" : ""} onClick={() => setView(v)}>
              <i className={`ti ${ic}`} /> {label}
              {v === "calls" && liveCalls > 0 && <span className="chip bad" style={{ marginLeft: "auto" }}>{liveCalls}</span>}
            </a>
          ))}
          <div className="grp">CURRENT JOB</div>
          <div style={{ padding: "4px 16px" }}>
            <select className="in" value={job.id} onChange={(e) => setJobId(e.target.value)}>
              {state.jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}
                </option>
              ))}
            </select>
          </div>
          <div style={{ flex: 1 }} />
          <div className="note" style={{ padding: "8px 16px" }}>Sunrise, Pecan Grove, Brightpath and Kestrel are fictional employers.</div>
        </nav>
        <main className="main">
          {err && <div className="err" style={{ margin: "8px 20px 0" }}>{err}</div>}
          {view === "jobs" && <Jobs s={state} open={(id, v) => (setJobId(id), setView(v))} />}
          {view === "draft" && <Draft s={state} job={job} generate={generate} run={run} next={() => setView("designer")} newJob={async (jd) => { const r = await act({ type: "job.new", jd }); if (r.jobId) { setJobId(r.jobId); await generate(r.jobId, jd); } }} />}
          {view === "designer" && <Designer s={state} job={job} act={act} run={run} next={() => setView("assessment")} />}
          {view === "assessment" && <AssessmentView job={job} act={act} run={run} />}
          {view === "calls" && <Calls s={state} job={job} candId={candId} setCandId={setCandId} act={act} run={run} />}
          {view === "records" && <Records s={state} act={act} run={run} code={code} />}
          {view === "insights" && <Insights s={state} />}
        </main>
      </div>
    </div>
  );
}

type Act = ReturnType<typeof useDemo>["act"];
type Run = (f: () => Promise<unknown>) => Promise<void>;

function Title({ icon, title, sub, chips }: { icon: string; title: string; sub: string; chips?: React.ReactNode }) {
  return (
    <div className="ttl">
      <div className="tile">
        <i className={`ti ${icon}`} />
      </div>
      <div>
        <h3>{title}</h3>
        <small>{sub}</small>
      </div>
      <div style={{ marginLeft: "auto", display: "flex", gap: 6 }}>{chips}</div>
    </div>
  );
}

/* ---------------------------------------------------------------- A0 jobs */
function Jobs({ s, open }: { s: DemoState; open: (id: string, v: View) => void }) {
  const live = s.candidates.filter((c) => !c.sample);
  return (
    <>
      <div className="crumb">Recorem › Employer › <b>Jobs</b></div>
      <Title icon="ti-briefcase" title="Jobs" sub="Four roles across care, trades, tech and logistics" chips={<span className="chip ok">{s.jobs.filter((j) => j.status === "published").length} published</span>} />
      <div className="cmd">
        <button onClick={() => open(s.jobs[0].id, "draft")}>
          <i className="ti ti-sparkles" /> New job from description
        </button>
        <span className="sep" />
        <button onClick={() => open(s.jobs[0].id, "calls")}>
          <i className="ti ti-phone-call" /> Live calls
        </button>
      </div>
      <div className="cnt">
        <div className="scroll" style={{ flex: 1 }}>
          <table className="t">
            <thead>
              <tr>
                <th>Job</th>
                <th>Location</th>
                <th>Pay</th>
                <th>Status</th>
                <th>Applicants</th>
                <th>On call now</th>
                <th>Awaiting review</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {s.jobs.map((j) => {
                const cs = s.candidates.filter((c) => c.jobId === j.id);
                return (
                  <tr key={j.id} className="click" onClick={() => open(j.id, j.status === "published" ? "calls" : j.steps.length ? "designer" : "draft")}>
                    <td>
                      <b>{j.title}</b>
                      <div className="note">{j.employer || "—"}</div>
                    </td>
                    <td>{j.location}</td>
                    <td>{j.pay}</td>
                    <td>{j.status === "published" ? <span className="chip ok">Published</span> : <span className="chip warn">Draft{j.steps.length ? "" : " · not generated"}</span>}</td>
                    <td>{cs.length}</td>
                    <td>{cs.filter((c) => ["dialling", "in-progress"].includes(c.call.status)).length || "—"}</td>
                    <td>{cs.filter((c) => !c.decision && c.callScore).length || "—"}</td>
                    <td>
                      <i className="ti ti-chevron-right" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <aside className="pane">
          <div className="pane-h">
            Activity <span className="chip">{live.length} live candidates</span>
          </div>
          <div className="pane-b scroll">
            <Feed s={s} max={30} />
          </div>
        </aside>
      </div>
    </>
  );
}

/* ---------------------------------------------------------------- A draft */
function Draft({ s, job, generate, run, next, newJob }: { s: DemoState; job: Job; generate: (id: string, jd?: string) => Promise<unknown>; run: Run; next: () => void; newJob: (jd: string) => Promise<void> }) {
  const [jd, setJd] = useState(job.jd);
  useEffect(() => setJd(job.jd), [job.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const gen = s.generating;
  const now = useNow(500);
  const busy = !!gen;
  return (
    <>
      <div className="crumb">Recorem › Employer › {job.title} › <b>Draft with Recorem AI</b></div>
      <Title icon="ti-sparkles" title="Draft with Recorem AI" sub="Paste a job description. Recorem AI drafts the workflow, the phone interview and the assessment. You review before anything goes live." />
      <div className="cmd">
        <button disabled={busy} onClick={() => run(() => generate(job.id, jd))}>
          <i className="ti ti-sparkles" /> {job.steps.length ? "Regenerate for this job" : "Generate for this job"}
        </button>
        <button disabled={busy} onClick={() => run(() => newJob(jd))}>
          <i className="ti ti-file-plus" /> Create as a new job
        </button>
        <span className="sp" />
        {job.generatedBy && <span className="chip acc">Drafted by {job.generatedBy === "claude" ? "Recorem AI" : job.generatedBy === "seed" ? "template" : "Recorem AI (simulated)"} {ago(job.generatedAt)}</span>}
      </div>
      <div className="cnt">
        <div className="pad scroll" style={{ flex: 1 }}>
          <div className="lbl">Job description</div>
          <textarea className="in" style={{ minHeight: 420 }} value={jd} onChange={(e) => setJd(e.target.value)} />
        </div>
        <aside className="pane">
          <div className="pane-h">Recorem AI</div>
          <div className="pane-b">
            {busy ? (
              <div>
                <p>
                  <i className="ti ti-loader-2 spin" /> Drafting… {Math.round((now - gen!.startedAt) / 1000)}s
                </p>
                <ul className="tl">
                  {["Reading the job description", "Ordering the workflow and required checks", "Writing a 6-part phone interview", "Writing the skills check and practical", "Applying Recorem's red lines"].map((t, i) => (
                    <li key={t} className={(now - gen!.startedAt) / 1000 > i * 5 ? "now" : ""}>
                      <i className="ti ti-point-filled" /> {t}
                    </li>
                  ))}
                </ul>
              </div>
            ) : job.steps.length ? (
              <div>
                <p style={{ fontSize: 13 }}>
                  Draft ready: <b>{job.steps.length}</b> steps, <b>{job.blueprint?.competencies.length}</b> interview areas, <b>{job.assessment?.questions.length}</b> questions.
                </p>
                <button className="btn pri" onClick={next}>
                  Review the workflow <i className="ti ti-arrow-right" />
                </button>
              </div>
            ) : (
              <p className="note">Nothing drafted yet for this job.</p>
            )}
            <p className="note" style={{ marginTop: 16 }}>Recorem AI never decides on candidates. It drafts, and later scores against the rubric it drafted here; a named human makes every decision.</p>
          </div>
        </aside>
      </div>
    </>
  );
}

/* ------------------------------------------------------------- B designer */
const PALETTE: StepType[] = ["consent", "ai_call", "assessment", "practical_centre", "expert_interview", "id_check", "registry_check", "license_check", "aedt_notice", "human_review", "human_interview", "offer", "background_check", "auto_reject"];

function Designer({ s, job, act, run, next }: { s: DemoState; job: Job; act: Act; run: Run; next: () => void }) {
  const checks = useMemo(() => runChecks(job, job.steps), [job]);
  const blocks = blocking(checks);
  const f = useMemo(() => funnel(job.steps), [job.steps]);
  const save = (steps: Job["steps"]) => run(() => act({ type: "job.update", jobId: job.id, patch: { steps } }));
  const move = (i: number, d: number) => {
    const a = job.steps.slice();
    const [x] = a.splice(i, 1);
    a.splice(Math.max(0, Math.min(a.length, i + d)), 0, x);
    save(a);
  };
  const badTypes = new Set(blocks.map((b) => b.fix?.remove).filter(Boolean));
  if (!job.steps.length) return <div className="empty">This job has no workflow yet. Use “Draft with Recorem AI” first.</div>;
  return (
    <>
      <div className="crumb">Recorem › Employer › {job.title} › <b>Workflow builder</b></div>
      <Title
        icon="ti-route"
        title={`${job.title} · ${job.employer}`}
        sub={`${job.pay} · ${job.steps.length} steps · checks run on every change`}
        chips={
          <>
            {job.status === "published" ? <span className="chip ok">Published</span> : <span className="chip warn">Draft</span>}
            {blocks.length ? <span className="chip bad">{blocks.length} blocking</span> : <span className="chip ok">All checks pass</span>}
          </>
        }
      />
      <div className="cmd">
        <span style={{ fontSize: 13, color: "var(--ink2)", padding: "0 6px" }}>Location</span>
        <select className="in" style={{ width: 170, height: 30, padding: "2px 6px" }} value={job.location} onChange={(e) => run(() => act({ type: "job.update", jobId: job.id, patch: { location: e.target.value as Location } }))}>
          {LOCATIONS.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
        <span className="sep" />
        <label style={{ fontSize: 13, display: "flex", gap: 6, alignItems: "center", padding: "0 6px" }}>
          <input type="checkbox" checked={job.autoCall} onChange={(e) => run(() => act({ type: "job.update", jobId: job.id, patch: { autoCall: e.target.checked } }))} /> Auto-dial applicants
        </label>
        <span className="sp" />
        {job.status === "published" ? (
          <button onClick={() => run(() => act({ type: "job.unpublish", jobId: job.id }))}>
            <i className="ti ti-eye-off" /> Unpublish
          </button>
        ) : (
          <button className="btn pri" disabled={blocks.length > 0} onClick={() => run(() => act({ type: "job.publish", jobId: job.id }))} style={{ height: 30 }}>
            <i className="ti ti-rocket" style={{ color: "#fff" }} /> Publish
          </button>
        )}
        <button onClick={next}>
          <i className="ti ti-arrow-right" /> Interview and assessment
        </button>
      </div>
      <Builder job={job} onSave={(steps) => act({ type: "job.update", jobId: job.id, patch: { steps } })} />
    </>
  );
}

/* ------------------------------------------------------- C assessment */
function AssessmentView({ job, act, run }: { job: Job; act: Act; run: Run }) {
  const a = job.assessment;
  const bp = job.blueprint;
  if (!a || !bp) return <div className="empty">Nothing drafted yet. Use “Draft with Recorem AI” first.</div>;
  return (
    <>
      <div className="crumb">Recorem › Employer › {job.title} › <b>Interview and assessment</b></div>
      <Title icon="ti-checklist" title="Interview and assessment" sub={`Drafted by ${job.generatedBy === "claude" ? "Recorem AI" : job.generatedBy === "seed" ? "template" : "Recorem AI (simulated)"} · the same rubric scores the call`} chips={<span className="chip info">Languages: {bp.languages.map((l) => l.toUpperCase()).join(", ")}</span>} />
      <div className="cmd">
        {job.status !== "published" && (
          <button onClick={() => run(() => act({ type: "job.publish", jobId: job.id }))}>
            <i className="ti ti-rocket" /> Publish
          </button>
        )}
        <span className="sp" />
        <span className="note">{a.accommodationNote}</span>
      </div>
      <div className="cnt">
        <div className="pad scroll" style={{ flex: 1 }}>
          <div className="lbl">Skills check · {a.questions.length} questions · about {a.minutes} min</div>
          <p style={{ fontSize: 13, marginTop: 0 }}>{a.intro}</p>
          {a.questions.map((q, i) => (
            <div className="qa" key={q.id}>
              <div style={{ display: "flex", gap: 8, justifyContent: "space-between" }}>
                <b style={{ fontSize: 13.5 }}>
                  {i + 1}. {q.prompt}
                </b>
                <span className="chip acc">{q.competency}</span>
              </div>
              <ol type="A">
                {q.options.map((o, k) => (
                  <li key={k} className={k === q.answerIndex ? "right" : ""}>
                    {o}
                  </li>
                ))}
              </ol>
              <div className="note" style={{ marginTop: 4 }}>Why: {q.why}</div>
            </div>
          ))}
          <div className="lbl" style={{ marginTop: 14 }}>Hands-on step · {a.practical.where}</div>
          <div className="qa">
            <b>{a.practical.title}</b>
            <ol>
              {a.practical.checklist.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ol>
          </div>
        </div>
        <aside className="pane" style={{ width: 400 }}>
          <div className="pane-h">
            Phone interview · Ava <span className="chip">{bp.minutes} min</span>
          </div>
          <div className="pane-b scroll">
            {bp.competencies.map((c, i) => (
              <div key={c.id} style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
                <b style={{ fontSize: 13 }}>
                  {i + 1}. {c.name}
                </b>
                <div style={{ fontSize: 13 }}>“{c.question}”</div>
                <div className="note">Strong answer: {c.lookFor}</div>
              </div>
            ))}
            <p className="note" style={{ marginTop: 10 }}>Every call opens with an AI and recording disclosure, and the candidate can ask for a human at any time.</p>
          </div>
        </aside>
      </div>
    </>
  );
}

/* ---------------------------------------------------------- D calls */
function Calls({ s, job, candId, setCandId, act, run }: { s: DemoState; job: Job; candId: string | null; setCandId: (id: string) => void; act: Act; run: Run }) {
  const cs = s.candidates.filter((c) => c.jobId === job.id);
  const active = s.candidates.find((c) => ["dialling", "in-progress", "processing"].includes(c.call.status) && !c.sample);
  const sel = s.candidates.find((c) => c.id === candId) ?? active ?? cs.find((c) => !c.sample) ?? cs[0];
  return (
    <>
      <div className="crumb">Recorem › Employer › {job.title} › <b>Live calls</b></div>
      <Title icon="ti-phone-call" title="Applicants and live calls" sub="Ava calls each applicant within a minute of applying (auto-dial on)" chips={active ? <span className="live">LIVE · {active.name}</span> : undefined} />
      <div className="cmd">
        <button disabled={!sel || sel.sample || ["dialling", "in-progress"].includes(sel.call.status)} onClick={() => sel && run(() => act({ type: "call.start", candidateId: sel.id }))}>
          <i className="ti ti-phone-outgoing" /> Call candidate
        </button>
        {sel?.call.mode === "mock" && sel.call.status === "in-progress" && (
          <button onClick={() => run(() => act({ type: "call.end", candidateId: sel.id }))}>
            <i className="ti ti-phone-off" /> End simulated call
          </button>
        )}
        {sel?.scoreStatus === "failed" && (
          <button onClick={() => run(() => act({ type: "score.retry", candidateId: sel.id }))}>
            <i className="ti ti-refresh" /> Retry scoring
          </button>
        )}
      </div>
      <div className="cnt">
        <div className="scroll" style={{ width: 380, borderRight: "1px solid var(--line)", flex: "none" }}>
          <table className="t">
            <thead>
              <tr>
                <th>Candidate</th>
                <th>Stage</th>
                <th>Score</th>
              </tr>
            </thead>
            <tbody>
              {cs.map((c) => (
                <tr key={c.id} className={`click ${sel?.id === c.id ? "sel" : ""}`} onClick={() => setCandId(c.id)}>
                  <td>
                    <b>{c.name}</b>
                    {c.sample && <span className="chip" style={{ marginLeft: 6 }}>sample</span>}
                    <div className="note">
                      {c.phoneMasked} · {c.language.toUpperCase()} · {ago(c.appliedAt)}
                    </div>
                  </td>
                  <td>
                    <StageChip c={c} />
                  </td>
                  <td className="mono">{c.callScore ? c.callScore.overall : "—"}</td>
                </tr>
              ))}
              {!cs.length && (
                <tr>
                  <td colSpan={3} className="empty">
                    No applicants yet. Apply from the phone.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {sel ? <CallDetail c={sel} names={(s.jobs.find((x) => x.id === sel.jobId)?.blueprint?.competencies ?? []).map((k) => k.name)} /> : <div className="empty" style={{ flex: 1 }}>Select a candidate</div>}
      </div>
    </>
  );
}

function CallDetail({ c, names }: { c: Candidate; names: string[] }) {
  const st = c.call.status;
  const steps: [string, boolean, boolean][] = [
    ["Applied, consent ticked by candidate", true, false],
    [`Auto-dialled ${c.phoneMasked}${c.call.mode === "real" ? " (real call)" : c.call.startedAt ? " (simulated)" : ""}`, !!c.call.startedAt, st === "dialling"],
    ["Answered · AI and recording disclosed", ["in-progress", "processing", "done"].includes(st), st === "in-progress"],
    ["Call ended · transcript saved", st === "done", st === "processing"],
    [c.scoreStatus === "failed" ? "Scoring failed" : "Scored against the rubric (Recorem AI)", c.scoreStatus === "done", c.scoreStatus === "running"],
    ["Skills check link sent", c.scoreStatus === "done", false],
  ];
  return (
    <div style={{ flex: 1, display: "flex", minWidth: 0 }}>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "14px 18px", minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
          <b style={{ fontSize: 16 }}>{c.name}</b>
          {["in-progress"].includes(st) && <span className="live">LIVE</span>}
          {st === "dialling" && <span className="chip info"><i className="ti ti-phone-calling" /> Ringing…</span>}
          {st === "failed" && <span className="chip bad">Call failed</span>}
          <span style={{ marginLeft: "auto" }}>
            <CallTimer c={c} />
          </span>
        </div>
        {c.call.error && <div className="err">{c.call.error}</div>}
        <Transcript lines={c.call.transcript} live={["dialling", "in-progress"].includes(st)} lang={c.language} />
        {c.call.mode === "real" && st === "in-progress" && c.call.transcript.length === 0 && <p className="note">The live transcript appears if the voice provider shares it during the call; it always arrives when the call ends.</p>}
      </div>
      <aside className="pane">
        <div className="pane-h">Timeline</div>
        <div className="pane-b scroll">
          <ul className="tl">
            {steps.map(([t, done, now]) => (
              <li key={t} className={done ? "done" : now ? "now" : ""}>
                <i className={`ti ${done ? "ti-circle-check-filled" : now ? "ti-loader-2 spin" : "ti-circle"}`} /> {t}
              </li>
            ))}
          </ul>
          {!c.callScore && c.call.startedAt && names.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <Coverage c={c} names={names} />
              <p className="note">Estimated live from Ava's turns.</p>
            </div>
          )}
          {c.callScore && (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 12 }}>
                <b>Interview score {c.callScore.overall}/100</b>
                <span className={`chip ${REC[c.callScore.recommendation][1]}`}>{REC[c.callScore.recommendation][0]}</span>
              </div>
              <p style={{ fontSize: 13 }}>{c.callScore.summary}</p>
              <ScoreList s={c.callScore} />
              <p className="note">AI recommends only. A named Recorem reviewer decides.</p>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}

/* -------------------------------------------------------- records */
function Records({ s, act, run, code }: { s: DemoState; act: Act; run: Run; code: string }) {
  const done = s.candidates.filter((c) => c.decision && !c.sample);
  const samples = s.candidates.filter((c) => c.decision && c.sample);
  return (
    <>
      <div className="crumb">Recorem › Employer › <b>Verified records</b></div>
      <Title icon="ti-rosette-discount-check" title="Verified records" sub="Candidates a Recorem reviewer has decided on, with the evidence behind each badge" />
      <div className="scroll pad" style={{ flex: 1 }}>
        <table className="t">
          <thead>
            <tr>
              <th>Candidate</th>
              <th>Job</th>
              <th>Interview</th>
              <th>Skills check</th>
              <th>Practical</th>
              <th>Decision</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {[...done, ...samples].map((c) => {
              const j = s.jobs.find((x) => x.id === c.jobId)!;
              return (
                <tr key={c.id}>
                  <td>
                    <b>{c.name}</b> {c.sample && <span className="chip">sample</span>}
                  </td>
                  <td>{j.title}</td>
                  <td className="mono">{c.callScore?.overall ?? "—"}</td>
                  <td className="mono">{c.assessment.correct != null ? `${c.assessment.correct}/${j.assessment?.questions.length}` : "—"}</td>
                  <td>{c.practical?.passed == null ? "—" : c.practical.passed ? <span className="chip ok">Observed</span> : <span className="chip warn">Partly</span>}</td>
                  <td>
                    <StageChip c={c} />
                    <div className="note">{c.decision?.by}</div>
                  </td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <a className="btn sm" href={`/s/${code}/record/${c.id}`} target="_blank">
                      Record
                    </a>{" "}
                    {c.decision?.outcome !== "not_now" && !c.offerAt && (
                      <button className="btn sm pri" onClick={() => run(() => act({ type: "offer", candidateId: c.id }))}>
                        Make offer
                      </button>
                    )}
                    {c.offerAt && <span className="chip ok">Offer sent</span>}
                  </td>
                </tr>
              );
            })}
            {!done.length && !samples.length && (
              <tr>
                <td colSpan={7} className="empty">
                  No decisions yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

/* -------------------------------------------------------- insights */
const MIN_GROUP = 5;

function median(a: number[]) {
  if (!a.length) return null;
  const b = [...a].sort((x, y) => x - y);
  return b[Math.floor(b.length / 2)];
}

function Insights({ s }: { s: DemoState }) {
  const all = s.candidates;
  const live = all.filter((c) => !c.sample);
  const toCall = live.filter((c) => c.call.startedAt).map((c) => Math.max(0, (c.call.startedAt! - c.appliedAt) / 1000));
  const scored = all.filter((c) => c.callScore);
  const avg = scored.length ? Math.round(scored.reduce((a, c) => a + c.callScore!.overall, 0) / scored.length) : null;
  const decided = all.filter((c) => c.decision);
  const agree = decided.filter((c) => c.callScore && (c.decision!.outcome === "advance") === (c.callScore.recommendation === "advance")).length;
  const groups = (["en", "es"] as const).map((lang) => {
    const g = scored.filter((c) => c.language === lang);
    const adv = g.filter((c) => c.callScore!.recommendation === "advance").length;
    return { lang, n: g.length, adv, rate: g.length ? adv / g.length : null };
  });
  const top = Math.max(...groups.map((g) => g.rate ?? 0));
  const stages: [string, (c: Candidate) => boolean][] = [
    ["Applied", () => true],
    ["Interviewed", (c) => c.call.status === "done"],
    ["Skills check done", (c) => !!c.assessment.submittedAt],
    ["Practical done", (c) => !!c.practical?.submittedAt],
    ["Decided", (c) => !!c.decision],
    ["Offer", (c) => !!c.offerAt],
  ];
  return (
    <>
      <div className="crumb">Recorem › Employer › <b>Insights and fairness</b></div>
      <Title icon="ti-chart-dots" title="Insights and fairness" sub="Live numbers from this demo session, sample candidates included" />
      <div className="scroll pad" style={{ flex: 1 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 10 }}>
          <div className="stat"><b>{all.length}</b><span>Applicants ({live.length} live)</span></div>
          <div className="stat"><b>{median(toCall) != null ? `${Math.round(median(toCall)!)}s` : "—"}</b><span>Median time from apply to call</span></div>
          <div className="stat"><b>{avg ?? "—"}</b><span>Average interview score</span></div>
          <div className="stat"><b>{decided.length ? `${agree}/${decided.length}` : "—"}</b><span>Human decisions matching AI advice</span></div>
          <div className="stat"><b>0</b><span>Candidates rejected by AI (never allowed)</span></div>
        </div>
        <div className="grid2" style={{ marginTop: 16 }}>
          <div className="card pad">
            <b>Pipeline by job</b>
            <table className="t" style={{ marginTop: 8 }}>
              <thead>
                <tr>
                  <th>Job</th>
                  {stages.map(([n]) => <th key={n}>{n}</th>)}
                </tr>
              </thead>
              <tbody>
                {s.jobs.map((j) => {
                  const cs = all.filter((c) => c.jobId === j.id);
                  return (
                    <tr key={j.id}>
                      <td>{j.title}</td>
                      {stages.map(([n, f]) => <td key={n} className="mono">{cs.filter(f).length}</td>)}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="card pad">
            <b>Fairness monitor · interview language</b>
            <p className="note" style={{ margin: "4px 0 8px" }}>Share of scored interviews where the AI advised “advance”, by language, and each group's ratio to the highest group (the four-fifths rule of thumb). Recorem watches this per job and per rubric area.</p>
            <table className="t">
              <thead>
                <tr><th>Group</th><th>Scored</th><th>AI advised advance</th><th>Rate</th><th>Ratio</th></tr>
              </thead>
              <tbody>
                {groups.map((g) => {
                  const ratio = g.rate != null && top > 0 && groups.every((x) => x.n >= MIN_GROUP) ? g.rate / top : null;
                  return (
                    <tr key={g.lang}>
                      <td>{g.lang === "en" ? "English" : "Spanish"}</td>
                      <td className="mono">{g.n}</td>
                      <td className="mono">{g.adv}</td>
                      <td className="mono">{g.rate != null ? `${Math.round(g.rate * 100)}%` : "—"}</td>
                      <td>{ratio == null ? <span className="note">too few to compare</span> : <span className={`chip ${ratio >= 0.8 ? "ok" : "warn"}`}>{ratio.toFixed(2)}{ratio < 0.8 ? " · review" : ""}</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="note">A ratio is shown only when every group has at least {MIN_GROUP} scored interviews. Any ratio under 0.80 is flagged and investigated by a person. Scoring ignores accent, grammar and language.</p>
          </div>
        </div>
      </div>
    </>
  );
}
