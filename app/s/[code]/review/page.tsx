"use client";
import { use, useState } from "react";
import { useDemo, ago, mmss } from "@/lib/client";
import type { Candidate, DemoState } from "@/lib/types";
import { IntegrityTimeline, PhaseCounts } from "@/components/Integrity";
import { integrityTotal } from "@/lib/integrity";
import { CountUp, LiveStrip, freshSignal } from "@/components/Live";
import { Feed, Header, Loading, ModeBanner, REC, ScoreList, StageChip, Toasts, ScriptDrawer, Transcript } from "@/components/ui";

const REVIEWER = "Jordan Lee (Recorem reviewer)";

export default function Review({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const { state, modes, error, act, presence } = useDemo(code, 1000, "review");
  const [sel, setSel] = useState<string | null>(null);
  const [showSamples, setShowSamples] = useState(true);
  if (!state) return <Loading error={error} />;
  // live candidates first, newest first; then the fictional samples
  const list = [...state.candidates.filter((c) => !c.sample), ...state.candidates.filter((c) => c.sample && showSamples)];
  const waiting = state.candidates.filter((x) => !x.decision && (x.practical?.submittedAt || (x.callScore && x.assessment.submittedAt && !x.booking))).length;
  const c = state.candidates.find((x) => x.id === sel) ?? list[0];
  return (
    <div className="app">
      <Header product="Review console" who="Jordan Lee · Reviewer" initials="JL" code={code} />
      <ModeBanner modes={modes} error={error} />
      <LiveStrip s={state} presence={presence} />
      <Toasts s={state} match={(e) => e.actor === "Integrity" || (!e.text.startsWith("Simulated") && !/\(simulated\)|auto-dial|\(sample\)/.test(e.text))} />
      <ScriptDrawer s={state} device="Laptop 2" page="review" />
      <div className="body">
        <div style={{ width: 340, borderRight: "1px solid var(--line)", display: "flex", flexDirection: "column", flex: "none", background: "#fff" }}>
          <div className="pane-h">
            <span>Queue · <CountUp value={waiting} /> waiting</span> <label className="note" style={{ fontWeight: 400 }}><input type="checkbox" checked={showSamples} onChange={(e) => setShowSamples(e.target.checked)} /> show samples</label>
          </div>
          <div className="scroll" style={{ flex: 1 }}>
            <table className="t">
              <tbody>
                {list.map((x) => {
                  const j = state.jobs.find((jj) => jj.id === x.jobId)!;
                  return (
                    <tr key={x.id} className={`click ${c?.id === x.id ? "sel" : ""}`} onClick={() => setSel(x.id)}>
                      <td>
                        <b>{x.name}</b> {x.sample ? <span className="chip">sample</span> : x.auto ? <span className="chip">simulated</span> : <span className="chip info">live</span>}
                        {freshSignal(x) && <span className="qdot" title="New integrity signal in the last minute" />}
                        <div className="note">{j.title} · {ago(x.appliedAt)}</div>
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <StageChip c={x} />
                      </td>
                    </tr>
                  );
                })}
                {!list.length && (
                  <tr>
                    <td className="empty">No live candidates yet. Apply from the phone.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        <main className="main">{c ? <Detail key={c.id} s={state} c={c} act={act} /> : <div className="empty">Waiting for candidates…</div>}</main>
      </div>
    </div>
  );
}

function Detail({ s, c, act }: { s: DemoState; c: Candidate; act: ReturnType<typeof useDemo>["act"] }) {
  const j = s.jobs.find((x) => x.id === c.jobId)!;
  const [tab, setTab] = useState<"evidence" | "call" | "ask" | "audit">("evidence");
  const [reason, setReason] = useState("");
  const [err, setErr] = useState("");
  const qs = j.assessment?.questions ?? [];
  const signals = c.proctor ? integrityTotal(c.proctor.counts) : c.assessment.tabSwitches + c.assessment.pastes;
  const decide =async (outcome: "advance" | "human_interview" | "not_now") => {
    setErr("");
    try {
      await act({ type: "decide", candidateId: c.id, outcome, reason, by: REVIEWER });
      setReason("");
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <>
      <div className="crumb">Recorem › Review › {j.title} › <b>{c.name}</b></div>
      <div className="ttl">
        <div className="av" style={{ width: 36, height: 36, background: "var(--acc-s)", color: "var(--acc-t)" }}>
          {c.name.split(" ").map((p) => p[0]).join("").slice(0, 2)}
        </div>
        <div>
          <h3>{c.name}</h3>
          <small>
            {j.title} · {j.employer} · {c.phoneMasked} · interview in {c.language === "es" ? "Spanish" : "English"} · training data: {c.consentTraining ? "opted in" : "not used"}
          </small>
        </div>
        <div style={{ marginLeft: "auto" }}>
          <StageChip c={c} />
        </div>
      </div>
      <div className="tabs">
        {(
          [
            ["evidence", "ti-list-check", "Evidence"],
            ["call", "ti-phone", "Call transcript"],
            ["ask", "ti-sparkles", "Ask Recorem AI"],
            ["audit", "ti-history", "Audit log"],
          ] as const
        ).map(([k, ic, l]) => (
          <span key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)} style={{ cursor: "pointer" }}>
            <i className={`ti ${ic}`} /> {l}
          </span>
        ))}
      </div>
      <div className="cnt">
        <div className="scroll pad" style={{ flex: 1, display: "flex", flexDirection: "column" }}>
          {tab === "evidence" && (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 10, marginBottom: 14 }}>
                <div className="stat">
                  <b>{c.callScore ? c.callScore.overall : c.scoreStatus === "running" ? "…" : "—"}</b>
                  <span>Interview (rubric)</span>
                </div>
                <div className="stat">
                  <b>{c.assessment.correct != null ? `${c.assessment.correct}/${qs.length}` : c.assessment.startedAt ? "…" : "—"}</b>
                  <span>Skills check</span>
                </div>
                <div className="stat">
                  <b>{c.video?.ai?.score ? `${c.video.ai.score.overall}` : c.practical?.submittedAt ? `${c.practical.items.filter((i) => i.ok).length}/${c.practical.items.length}` : c.booking ? "Booked" : "—"}</b>
                  <span>{c.video?.ai?.score ? "AI video interview" : "Practical observed"}</span>
                </div>
                <div className="stat">
                  <b style={{ color: signals ? "var(--warn)" : undefined }}>{signals}</b>
                  <span>Integrity signals</span>
                </div>
              </div>
              <div className="grid2">
                <div className="card pad">
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <b>Phone interview</b>
                    {c.callScore && <span className="chip">{c.callScore.by === "claude" ? "Scored by Recorem AI" : "Simulated scoring"}</span>}
                  </div>
                  {c.scoreStatus === "running" && <p className="note"><i className="ti ti-loader-2 spin" /> Recorem AI is scoring against the rubric…</p>}
                  {c.callScore ? (
                    <>
                      <p style={{ fontSize: 13 }}>{c.callScore.summary}</p>
                      <ScoreList s={c.callScore} />
                    </>
                  ) : (
                    <p className="note">{c.call.status === "none" ? "No call yet." : `Call ${c.call.status}.`}</p>
                  )}
                </div>
                <div>
                  <div className="card pad" style={{ marginBottom: 12 }}>
                    <b>Skills check</b>
                    {c.assessment.submittedAt ? (
                      <>
                        <div className="kv" style={{ marginTop: 8 }}>
                          <dt>Score</dt>
                          <dd>
                            {c.assessment.correct}/{qs.length}
                          </dd>
                          <dt>Time</dt>
                          <dd>{mmss(c.assessment.secs.reduce((a, b) => a + b, 0))}</dd>
                          <dt>Left the tab</dt>
                          <dd>{c.assessment.tabSwitches}×</dd>
                          <dt>Paste events</dt>
                          <dd>{c.assessment.pastes}×</dd>
                        </div>
                        <div style={{ marginTop: 8 }}>
                          {qs.map((q, i) => (
                            <div key={q.id} style={{ fontSize: 12, display: "flex", gap: 6, padding: "2px 0" }}>
                              <i className={`ti ${c.assessment.answers[i] === q.answerIndex ? "ti-check" : "ti-x"}`} style={{ color: c.assessment.answers[i] === q.answerIndex ? "var(--ok)" : "var(--bad)" }} />
                              <span>{q.competency}</span>
                              <span className="mono" style={{ marginLeft: "auto" }}>{c.assessment.secs[i] ?? 0}s</span>
                            </div>
                          ))}
                        </div>
                        <p className="note">Signals are context for the reviewer, never an automatic penalty.</p>
                      </>
                    ) : (
                      <p className="note">{c.assessment.startedAt ? "In progress…" : "Not started."}</p>
                    )}
                  </div>
                  {c.coding && (
                    <div className="card pad" style={{ marginBottom: 12 }}>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <b>Coding task</b>
                        <span className={`chip ${c.coding.passed === c.coding.total ? "ok" : "warn"}`}>
                          {c.coding.passed}/{c.coding.total} tests{c.coding.submittedAt ? "" : " · in progress"}
                        </span>
                      </div>
                      <div className="note">{c.coding.runs} test runs before submitting · {c.assessment.pastes} paste events</div>
                      <pre className="code" style={{ minHeight: 0, maxHeight: 180, overflow: "auto", margin: "8px 0 0", fontSize: 11.5 }}>{c.coding.code}</pre>
                    </div>
                  )}
                  {c.proctor && (
                    <div className="card pad" style={{ marginBottom: 12 }}>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <b>Integrity signals</b>
                        <span className={`chip ${signals ? "warn" : "ok"}`}>{signals} signals</span>
                      </div>
                      <PhaseCounts c={c} />
                      {c.proctor.snaps.length > 0 && (
                        <>
                          <div className="lbl" style={{ marginTop: 6 }}>Photos during the tests</div>
                          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                            {c.proctor.snaps.map((s) => (
                              <img key={s.at} src={s.img} alt={`Photo during the ${s.phase} step`} title={new Date(s.at).toLocaleTimeString()} style={{ height: 48, borderRadius: 4 }} />
                            ))}
                          </div>
                        </>
                      )}
                      <details style={{ marginTop: 6 }}>
                        <summary className="note" style={{ cursor: "pointer" }}>Timeline</summary>
                        <IntegrityTimeline c={c} max={30} />
                      </details>
                      <p className="note">Signals are things to ask the candidate about, never proof of cheating and never an automatic penalty.</p>
                    </div>
                  )}
                  {(c.video || /video/i.test(c.booking?.centre ?? "")) && (
                    <div className="card pad" style={{ marginBottom: 12 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <b>Video interview</b>
                        <a className="btn sm" href={`/s/${s.code}/video/${c.id}?as=interviewer`} target="_blank" rel="noreferrer">
                          <i className="ti ti-video" /> Open as interviewer
                        </a>
                      </div>
                      <div className="kv" style={{ marginTop: 8 }}>
                        <dt>Identity photos</dt>
                        <dd>{c.video?.selfie ? "Taken with consent" : "Not yet"}</dd>
                        <dt>Same-person check</dt>
                        <dd style={{ color: c.video?.identity?.result === "different" ? "var(--bad)" : c.video?.identity?.result === "unsure" ? "var(--warn)" : undefined }}>
                          {c.video?.identity ? `${c.video.identity.result === "same" ? "Same person" : c.video.identity.result === "unsure" ? "Not sure" : "Different person"} (${c.video.identity.by.split(" (")[0]})` : "Not done"}
                        </dd>
                        <dt>Follow-up questions</dt>
                        <dd>{c.video?.followups.length ? `${c.video.followups.length} prepared` : "None yet"}</dd>
                        <dt>Interviewer</dt>
                        <dd>{c.video?.mode === "ai" ? "Ava (AI)" : /AI video/i.test(c.booking?.centre ?? "") ? "Ava (AI), not started" : "Human expert + Recorem AI assistant"}</dd>
                        {c.video?.ai && (
                          <>
                            <dt>AI interview score</dt>
                            <dd>{c.video.ai.score ? `${c.video.ai.score.overall}/100 · ${c.video.ai.score.by === "claude" ? "Recorem AI" : "simulated"}` : c.video.ai.scoreStatus === "running" ? "Scoring…" : c.video.ai.status === "live" ? "In progress" : "—"}</dd>
                          </>
                        )}
                      </div>
                      {c.video?.ai?.score && (
                        <>
                          <p style={{ fontSize: 12.5, margin: "6px 0" }}>{c.video.ai.score.summary}</p>
                          <ScoreList s={c.video.ai.score} />
                        </>
                      )}
                      {(c.video?.transcript?.length ?? 0) > 0 && (
                        <details style={{ marginTop: 6 }}>
                          <summary className="note" style={{ cursor: "pointer" }}>Interview transcript ({c.video!.transcript!.length} lines)</summary>
                          <div style={{ maxHeight: 260, display: "flex", flexDirection: "column" }}>
                            <Transcript lines={c.video!.transcript!} />
                          </div>
                        </details>
                      )}
                      {c.video?.selfie && (
                        <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                          <img src={c.video.selfie} alt="Identity photo" style={{ height: 60, borderRadius: 4 }} />
                          {c.video.selfieTurn && <img src={c.video.selfieTurn} alt="Identity photo, head turned" style={{ height: 60, borderRadius: 4 }} />}
                          {c.video.identity?.snapshot && <img src={c.video.identity.snapshot} alt="Live snapshot" style={{ height: 60, borderRadius: 4 }} />}
                        </div>
                      )}
                      <p className="note">Identity is a signal for you, never an automatic decision.</p>
                    </div>
                  )}
                  <div className="card pad">
                    <b>Practical · {j.assessment?.practical.where}</b>
                    {c.practical?.submittedAt ? (
                      <>
                        <div className="note">{c.practical.assessor} · {c.booking?.centre}</div>
                        {c.practical.items.map((i) => (
                          <div key={i.label} style={{ fontSize: 12.5, display: "flex", gap: 6, padding: "2px 0" }}>
                            <i className={`ti ${i.ok ? "ti-check" : "ti-x"}`} style={{ color: i.ok ? "var(--ok)" : "var(--bad)" }} /> {i.label}
                          </div>
                        ))}
                        {c.practical.notes && <p style={{ fontSize: 12.5 }}>“{c.practical.notes}”</p>}
                        <div style={{ display: "flex", gap: 8 }}>
                          {c.booking?.idPhoto && <img src={c.booking.idPhoto} alt="ID check photo" style={{ height: 70, borderRadius: 4 }} />}
                          {c.practical.photo && <img src={c.practical.photo} alt="Practical photo" style={{ height: 70, borderRadius: 4 }} />}
                        </div>
                      </>
                    ) : (
                      <p className="note">{c.booking ? `Booked: ${c.booking.slot} at ${c.booking.centre}${c.booking.checkedInAt ? " · checked in" : ""}` : "Not booked yet."}</p>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
          {tab === "call" && <Transcript lines={c.call.transcript} lang={c.language} />}
          {tab === "ask" && <Ask c={c} code={s.code} />}
          {tab === "audit" && <Feed s={s} filter={(e) => e.candidateId === c.id} max={100} />}
        </div>
        <aside className="pane" style={{ width: 360 }}>
          <div className="pane-h">Decision</div>
          <div className="pane-b scroll">
            {c.callScore && (
              <div className="card pad" style={{ marginBottom: 12, background: "var(--soft)" }}>
                <span className={`chip ${REC[c.callScore.recommendation][1]}`}>{REC[c.callScore.recommendation][0]}</span>
                <p style={{ fontSize: 13, margin: "6px 0 0" }}>{c.callScore.rationale}</p>
                <p className="note" style={{ margin: "6px 0 0" }}>The AI recommends. You decide. The AI can never reject.</p>
              </div>
            )}
            {c.decision ? (
              <div>
                <span className="chip ok">Decided {ago(c.decision.at)}</span>
                <p style={{ fontSize: 13 }}>
                  <b>{c.decision.outcome.replace("_", " ")}</b> by {c.decision.by}
                  {c.decision.reason && <> · “{c.decision.reason}”</>}
                </p>
                {c.offerAt && <span className="chip ok">Employer sent an offer</span>}
              </div>
            ) : (
              <>
                <div className="lbl">Reason (required for “Not now”; shown to the candidate)</div>
                <textarea className="in" style={{ minHeight: 80 }} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Strong safety answers and practical observed in full." />
                {err && <div className="err">{err}</div>}
                <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}>
                  <button className="btn ok" disabled={!c.callScore} onClick={() => decide("advance")}>
                    <i className="ti ti-arrow-big-right" /> Advance to employer
                  </button>
                  <button className="btn" disabled={!c.callScore} onClick={() => decide("human_interview")}>
                    <i className="ti ti-users" /> Human interview first
                  </button>
                  <button className="btn bad" disabled={!c.callScore} onClick={() => decide("not_now")}>
                    <i className="ti ti-player-pause" /> Not now (with reason)
                  </button>
                </div>
                <p className="note" style={{ marginTop: 10 }}>Signed as {REVIEWER}. Every decision goes in the audit log and the candidate sees their feedback.</p>
              </>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}

const SUGGEST = ["What are the strongest pieces of evidence?", "Where is the evidence weakest, and what should I check?", "Do the integrity signals change anything?", "Summarise this candidate for the employer in 3 lines."];

function Ask({ c, code }: { c: Candidate; code: string }) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const send = async (text: string) => {
    if (!text.trim()) return;
    setBusy(true);
    setErr("");
    const r = await fetch(`/api/s/${code}/ask`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ candidateId: c.id, question: text }) });
    const j = await r.json();
    if (!r.ok) setErr(j.error ?? "Error");
    else setQ("");
    setBusy(false);
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, flex: 1 }}>
      <p className="note" style={{ margin: 0 }}>Recorem AI answers only from this candidate's evidence: the call, the tests and the practical. It won't speculate about personal characteristics, and it never decides.</p>
      <div className="chat scroll" style={{ flex: 1 }}>
        {(c.asks ?? []).map((x) => (
          <div key={x.at} style={{ display: "contents" }}>
            <div className="q">{x.q}</div>
            <div className="a">
              {x.a}
              <div className="note" style={{ marginTop: 4 }}>{x.by === "claude" ? "Recorem AI" : "Recorem AI (simulated)"} · {ago(x.at)}</div>
            </div>
          </div>
        ))}
        {busy && <div className="a"><i className="ti ti-loader-2 spin" /> Reading the evidence…</div>}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {SUGGEST.map((x) => (
          <button key={x} className="btn sm" disabled={busy} onClick={() => send(x)}>
            {x}
          </button>
        ))}
      </div>
      {err && <div className="err">{err}</div>}
      <div style={{ display: "flex", gap: 8 }}>
        <input className="in" value={q} placeholder="Ask about this candidate's evidence…" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send(q)} />
        <button className="btn pri" disabled={busy || !q.trim()} onClick={() => send(q)}>
          Ask
        </button>
      </div>
    </div>
  );
}
