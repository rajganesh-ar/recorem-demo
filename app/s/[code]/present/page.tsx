"use client";
import { use, useEffect, useState } from "react";
import { useDemo, ago } from "@/lib/client";
import type { Candidate, DemoState } from "@/lib/types";
import { CallTimer, Coverage, Feed, Loading, QR, Toasts, ScriptDrawer, Transcript } from "@/components/ui";

/** Big-screen view for the client: where the story is, what is happening live. */
export default function Present({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const { state, modes } = useDemo(code);
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(location.origin), []);
  if (!state) return <Loading />;
  const live = state.candidates.filter((c) => !c.sample);
  const c = live[0];
  const job = c ? state.jobs.find((j) => j.id === c.jobId) : state.jobs.find((j) => j.status === "draft") ?? state.jobs[0];
  const steps = story(state, c);
  const lastDone = steps.map((x) => x.done).lastIndexOf(true);
  const nowIdx = steps.findIndex((x, i) => !x.done && i > lastDone);
  const onCall = c && ["dialling", "in-progress", "processing"].includes(c.call.status);
  return (
    <div className="app" style={{ background: "var(--bg)" }}>
      <div className="hdr" style={{ height: 56 }}>
        <img src="/logo-white.svg" alt="Recorem" style={{ height: 24 }} />
        <span className="prod" style={{ fontSize: 15 }}>Live demo · verified hiring in one journey</span>
        <span style={{ flex: 1 }} />
        {modes && (
          <span className="note" style={{ color: "#C8CEE0" }}>
            Recorem AI: {modes.ai === "claude" ? "live" : "simulated"} · Calls: {modes.voice === "real" ? "real phone" : "simulated"}
          </span>
        )}
        {origin && (
          <span style={{ display: "flex", alignItems: "center", gap: 8, color: "#C8CEE0", fontSize: 12 }}>
            Candidate phone <QR text={`${origin}/s/${code}/candidate`} size={40} />
          </span>
        )}
      </div>
      <div style={{ flex: 1, display: "grid", gridTemplateColumns: "minmax(320px,0.9fr) minmax(0,1.4fr) minmax(280px,0.8fr)", gap: 18, padding: 18, minHeight: 0 }}>
        <div className="scroll">
          <div className="lbl" style={{ fontSize: 13 }}>THE JOURNEY</div>
          <ol className="steps6">
            {steps.map((x, i) => (
              <li key={x.t} className={x.done ? "done" : i === nowIdx ? "now" : ""}>
                <span className="k">{x.done ? <i className="ti ti-check" /> : i + 1}</span>
                <div>
                  <b>{x.t}</b>
                  <div className="note" style={{ fontSize: 13 }}>{x.d}</div>
                  <div className="chip" style={{ marginTop: 4 }}><i className={`ti ${x.icon}`} /> {x.device}</div>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="card" style={{ display: "flex", flexDirection: "column", minHeight: 0, padding: 20 }}>
          {c ? (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div>
                  <div className="note">{job?.title} · {job?.employer}</div>
                  <h2 style={{ margin: "2px 0 0", fontSize: 26 }}>{c.name}</h2>
                </div>
                <span style={{ marginLeft: "auto", fontSize: 22 }}>
                  {onCall && <span className="live" style={{ fontSize: 15, marginRight: 12 }}>LIVE CALL</span>}
                  <CallTimer c={c} />
                </span>
              </div>
              <div style={{ display: "flex", gap: 16, flex: 1, minHeight: 0, marginTop: 14 }}>
                <div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0, fontSize: 15 }}>
                  <Transcript lines={c.call.transcript} live={onCall} lang={c.language} />
                </div>
                <div style={{ width: 250, flex: "none" }}>
                  {job?.blueprint && <Coverage c={c} names={job.blueprint.competencies.map((k) => k.name)} />}
                  {c.callScore && (
                    <div className="stat" style={{ marginTop: 14 }}>
                      <b style={{ fontSize: 34 }}>{c.callScore.overall}</b>
                      <span>Interview score · {c.callScore.by === "claude" ? "Recorem AI" : "simulated"} · human decides</span>
                    </div>
                  )}
                  {c.assessment.correct != null && (
                    <div className="stat" style={{ marginTop: 10 }}>
                      <b>{c.assessment.correct}/{job?.assessment?.questions.length}</b>
                      <span>Skills check{c.coding ? ` · code ${c.coding.passed}/${c.coding.total} tests` : ""}</span>
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div style={{ margin: "auto", textAlign: "center" }}>
              <h2 style={{ fontSize: 28, margin: 0 }}>Scan to apply</h2>
              <p className="note" style={{ fontSize: 15 }}>Pick a job, tick consent, and Ava calls you within seconds.</p>
              {origin && <QR text={`${origin}/s/${code}/candidate`} size={240} />}
            </div>
          )}
        </div>
        <div className="card" style={{ padding: 16, display: "flex", flexDirection: "column", minHeight: 0 }}>
          <div className="lbl" style={{ fontSize: 13 }}>AUDIT LOG · EVERY ACTION RECORDED</div>
          <div className="scroll" style={{ flex: 1 }}>
            <Feed s={state} max={40} />
          </div>
          {c && <div className="note">Latest candidate applied {ago(c.appliedAt)}</div>}
        </div>
      </div>
      <Toasts s={state} match={(e) => !e.text.startsWith("Simulated")} />
      <ScriptDrawer s={state} device="Presenter" />
    </div>
  );
}

function story(s: DemoState, c?: Candidate) {
  const published = s.jobs.some((j) => j.status === "published" && j.generatedBy !== "seed");
  return [
    { t: "Recorem AI drafts the job", d: "Workflow, phone interview and skills check from a pasted job description. Red lines block unsafe steps.", device: "Laptop 1 · Employer", icon: "ti-device-laptop", done: published },
    { t: "Candidate applies and consents", d: "One-minute form on the phone. The consent box starts unticked.", device: "Mobile", icon: "ti-device-mobile", done: !!c },
    { t: "Ava calls within seconds", d: "AI and recording disclosed. Structured interview against the rubric.", device: "Mobile · phone call", icon: "ti-phone-call", done: c?.call.status === "done" },
    { t: "Skills check and booking", d: "Scenario questions, integrity signals, practical booked.", device: "Mobile", icon: "ti-checklist", done: !!c?.assessment.submittedAt && (!!c?.booking || !s.jobs.find((j) => j.id === c?.jobId)?.steps.some((x) => x.type === "practical_centre")) },
    { t: "Practical at a partner centre", d: "Kiosk check-in by code; certified assessor records what they observed.", device: "iPad", icon: "ti-device-ipad", done: !!c?.practical?.submittedAt },
    { t: "A human decides", d: "Reviewer sees all evidence and the AI's advice. AI never rejects.", device: "Laptop 2 · Reviewer", icon: "ti-user-check", done: !!c?.decision },
    { t: "Verified record and offer", d: "Candidate gets feedback and a portable record; employer sends the offer.", device: "Mobile + Laptop 1", icon: "ti-rosette-discount-check", done: !!c?.offerAt },
  ];
}
