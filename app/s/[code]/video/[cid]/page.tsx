"use client";
import { use, useEffect, useRef, useState } from "react";
import { useDemo, ago } from "@/lib/client";
import type { Candidate, Job } from "@/lib/types";
import { Loading, ModeBanner } from "@/components/ui";
import { VideoRoom, snapshot } from "@/components/VideoRoom";
import { IntegrityTimeline, PhaseCounts, VideoIntegrity } from "@/components/Integrity";
import { AiInterviewer, CaptionBar, Copilot } from "@/components/AiInterview";
import { Transcript } from "@/components/ui";

const isAi = (c: Candidate) => c.video?.mode === "ai" || /AI video interview/i.test(c.booking?.centre ?? "");

const INTERVIEWER = "Priya Nair (expert interviewer)";

export default function VideoPage({ params, searchParams }: { params: Promise<{ code: string; cid: string }>; searchParams: Promise<{ as?: string }> }) {
  const { code, cid } = use(params);
  const role = use(searchParams).as === "interviewer" ? "interviewer" : "candidate";
  const { state, modes, error, act } = useDemo(code, 1500, role === "interviewer" ? "interviewer" : "candidate");
  if (!state) return <Loading error={error} />;
  const c = state.candidates.find((x) => x.id === cid);
  const job = state.jobs.find((j) => j.id === c?.jobId);
  if (!c || !job) return <div className="empty">This interview link is not valid for session {code}.</div>;
  return role === "candidate" ? <CandidateSide code={code} c={c} job={job} act={act} modes={modes} error={error} /> : <InterviewerSide code={code} c={c} job={job} act={act} modes={modes} error={error} />;
}

type Act = ReturnType<typeof useDemo>["act"];
type Common = { code: string; c: Candidate; job: Job; act: Act; modes: ReturnType<typeof useDemo>["modes"]; error: string | null };

/* ------------------------------------------------------------ candidate */

function CandidateSide({ code, c, job, act, modes, error }: Common) {
  const real = code.startsWith("app."); // someone who applied through a careers page, not the walkthrough
  const ready = !!c.video?.consentAt;
  const ai = isAi(c);
  return (
    <div style={{ background: "#E9EBF0", minHeight: "100dvh" }}>
      <div className="mob" style={{ maxWidth: 560 }}>
        <div className="mhdr">
          <img src="/logo-dark.svg" alt="Recorem" style={{ height: 20 }} />
        </div>
        {real ? error && <div className="err" style={{ margin: 12 }}>{error}</div> : <ModeBanner modes={modes} error={error} />}
        <div className="mbody">
          <h1>Video interview</h1>
          <p>
            {job.title} · {job.employer}. {ai ? "Ava, Recorem's AI interviewer," : "A senior interviewer"} will ask you to explain your own earlier answers{c.coding ? " and code" : ""}. About {ai ? 12 : 20} minutes.
          </p>
          {ready ? (
            ai ? (
              <>
                <AiInterviewer code={code} c={c} act={act} />
                <VideoIntegrity c={c} act={act} />
              </>
            ) : (
              <>
                <VideoRoom code={code} candidateId={c.id} role="candidate" otherLabel="The interviewer" onJoined={() => act({ type: "video.join", candidateId: c.id, role: "candidate" }).catch(() => {})} />
                <CaptionBar c={c} act={act} role="user" />
                <VideoIntegrity c={c} act={act} />
              </>
            )
          ) : (
            <IdentityPhotos c={c} act={act} ai={ai} real={real} />
          )}
        </div>
      </div>
    </div>
  );
}

function IdentityPhotos({ c, act, ai, real }: { c: Candidate; act: Act; ai: boolean; real: boolean }) {
  const [ok, setOk] = useState(false);
  const [front, setFront] = useState<string | null>(null);
  const [turn, setTurn] = useState<string | null>(null);
  const [cam, setCam] = useState<"off" | "on" | "failed">("off");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const vid = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  useEffect(() => () => stream.current?.getTracks().forEach((t) => t.stop()), []);
  const start = async () => {
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
      if (vid.current) vid.current.srcObject = stream.current;
      setCam("on");
    } catch {
      setCam("failed");
    }
  };
  const take = () => {
    const shot = snapshot(vid.current);
    if (!shot) return;
    if (!front) setFront(shot);
    else setTurn(shot);
  };
  const fromFile = async (f: File) => {
    const { shrinkPhoto } = await import("@/lib/client");
    const shot = await shrinkPhoto(f, 360);
    if (!front) setFront(shot);
    else setTurn(shot);
  };
  const send = async () => {
    setBusy(true);
    setErr("");
    try {
      await act({ type: "video.photos", candidateId: c.id, selfie: front!, selfieTurn: turn! });
      stream.current?.getTracks().forEach((t) => t.stop());
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  };
  const prompt = !front ? "Look straight at the camera" : !turn ? "Now turn your head slightly to the left" : "Done. Check the photos, then continue.";
  return (
    <div className="card pad">
      <b><i className="ti ti-id" /> First: two quick photos</b>
      <p style={{ fontSize: 14, margin: "6px 0" }}>The interviewer compares them with the live video to confirm the same person who applied is in the interview. They are used for nothing else, and deleted {real ? "with the rest of your details whenever you ask" : "when the demo resets"}.</p>
      {!real && <p className="note" style={{ margin: "0 0 8px" }}>Demo: in the real product an ID document and liveness check by a specialist provider does this.</p>}
      <label className="consent" style={{ marginTop: 0 }}>
        <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />
        <span>
          {ai
            ? "I agree to these two photos and to a video interview with Ava, an AI interviewer. The conversation is recorded and transcribed, and a person reviews every decision. I can ask for a person instead."
            : "I agree to these two photos and to a live video interview with a person. The conversation is transcribed live so the interviewer's Recorem AI assistant can suggest questions. I can ask for an in-person alternative instead."}
        </span>
      </label>
      {ok && (
        <>
          <div className="lbl" style={{ marginTop: 10 }}>{prompt}</div>
          {cam === "on" && !(front && turn) && <video ref={vid} autoPlay playsInline muted className="selfiecam" />}
          {cam === "off" && (
            <button className="btn" onClick={start}>
              <i className="ti ti-camera" /> Open camera
            </button>
          )}
          {cam === "failed" && (
            <label className="btn" style={{ cursor: "pointer" }}>
              <i className="ti ti-camera" /> Take photo
              <input type="file" accept="image/*" capture="user" style={{ display: "none" }} onChange={(e) => e.target.files?.[0] && fromFile(e.target.files[0])} />
            </label>
          )}
          {cam === "on" && !(front && turn) && (
            <button className="btn pri" style={{ marginTop: 8 }} onClick={take}>
              <i className="ti ti-camera" /> {front ? "Take second photo" : "Take photo"}
            </button>
          )}
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            {front && <img src={front} alt="Front photo" className="selfie" />}
            {turn && <img src={turn} alt="Head turned photo" className="selfie" />}
          </div>
          {front && (
            <button
              className="btn sm"
              style={{ marginTop: 6 }}
              onClick={() => {
                setFront(null);
                setTurn(null);
              }}
            >
              Retake
            </button>
          )}
          {err && <div className="err">{err}</div>}
          <button className="btn pri big" disabled={!front || !turn || busy} onClick={send}>
            Continue to the video interview
          </button>
        </>
      )}
    </div>
  );
}

/* ---------------------------------------------------------- interviewer */

function InterviewerSide({ code, c, job, act, modes, error }: Common) {
  const v = c.video;
  const checklist = job.assessment?.practical.checklist ?? [];
  const [items, setItems] = useState(() => c.practical?.items?.length ? c.practical.items : checklist.map((label) => ({ label, ok: null as boolean | null })));
  const [notes, setNotes] = useState(c.practical?.notes ?? "");
  const [snap, setSnap] = useState<string | null>(v?.identity?.snapshot ?? null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const submitted = !!c.practical?.submittedAt;
  const run = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(label);
    setErr("");
    try {
      await fn();
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy("");
  };
  const genFollow = () =>
    run("follow", async () => {
      const r = await fetch(`/api/s/${code}/followups`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ candidateId: c.id }) });
      if (!r.ok) throw new Error((await r.json()).error ?? "Error");
    });
  const takeSnap = () => {
    const el = (document.getElementById("remote-video") as HTMLVideoElement | null)?.videoWidth ? (document.getElementById("remote-video") as HTMLVideoElement) : (document.querySelector(".vself") as HTMLVideoElement | null);
    setSnap(snapshot(el));
  };
  return (
    <div className="app">
      <div className="hdr">
        <img src="/logo-white.svg" alt="Recorem" />
        <span className="prod">Video interview · {c.name}</span>
        <span style={{ flex: 1 }} />
        <span className="note" style={{ color: "#fff", opacity: 0.8 }}>{INTERVIEWER}</span>
      </div>
      <ModeBanner modes={modes} error={error} />
      <div className="vgrid">
        <div>
          {isAi(c) ? (
            <div className="card pad">
              <b><i className="ti ti-robot" /> Ava is running this interview</b>
              <div className="note">
                {v?.ai?.status === "live" ? "Live now. You're watching the transcript." : v?.ai?.status === "done" ? `Finished ${ago(v.ai.endedAt)}.` : "Not started yet."} You can review it and decide; Ava never decides.
              </div>
              {v?.ai?.score ? (
                <div style={{ margin: "8px 0" }}>
                  <span className="chip ok">Recorem AI score {v.ai.score.overall}/100</span>
                  <p style={{ fontSize: 13 }}>{v.ai.score.summary}</p>
                </div>
              ) : v?.ai?.scoreStatus === "running" ? (
                <p className="note"><i className="ti ti-loader-2 spin" /> Recorem AI is scoring the interview…</p>
              ) : null}
              <div style={{ height: 360, display: "flex", flexDirection: "column" }}>
                <Transcript lines={v?.transcript ?? []} live={v?.ai?.status === "live"} />
              </div>
            </div>
          ) : (
            <>
              <VideoRoom code={code} candidateId={c.id} role="interviewer" otherLabel="The candidate" onJoined={() => act({ type: "video.join", candidateId: c.id, role: "interviewer" }).catch(() => {})} />
              <CaptionBar c={c} act={act} role="agent" />
            </>
          )}
          <div className="card pad" style={{ marginTop: 12 }}>
            <b>Scorecard · {job.assessment?.practical.title}</b>
            <div className="note">Tick only what you heard or saw in this interview.</div>
            {items.map((it, i) => (
              <div className="item" key={it.label}>
                <span style={{ fontSize: 13.5 }}>{it.label}</span>
                <div className="tog">
                  <button className={it.ok === true ? "y" : ""} disabled={submitted} onClick={() => setItems(items.map((x, k) => (k === i ? { ...x, ok: true } : x)))}>
                    <i className="ti ti-check" /> Shown
                  </button>
                  <button className={it.ok === false ? "n" : ""} disabled={submitted} onClick={() => setItems(items.map((x, k) => (k === i ? { ...x, ok: false } : x)))}>
                    <i className="ti ti-x" /> Not shown
                  </button>
                </div>
              </div>
            ))}
            <textarea className="in" style={{ minHeight: 60, marginTop: 8 }} disabled={submitted} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What you heard, in plain words" />
            {submitted ? (
              <span className="chip ok" style={{ marginTop: 8 }}>Submitted {ago(c.practical!.submittedAt)}</span>
            ) : (
              <button
                className="btn pri"
                style={{ marginTop: 8 }}
                disabled={!!busy || items.some((x) => x.ok == null)}
                onClick={() => run("submit", () => act({ type: "practical.save", candidateId: c.id, items, notes, photo: snap, assessor: INTERVIEWER, submit: true }))}
              >
                Submit interview as {INTERVIEWER.split(" (")[0]}
              </button>
            )}
            <p className="note">You record what you observed. A Recorem reviewer decides.</p>
          </div>
        </div>
        <aside>
          {!isAi(c) && <Copilot code={code} c={c} />}
          <div className="card pad" style={{ marginBottom: 12 }}>
            <b><i className="ti ti-user-scan" /> Same-person check</b>
            <div className="note">Compare the candidate's identity photos with the live video. This is a signal for the reviewer, never a decision.</div>
            <div className="idrow">
              <figure>{v?.selfie ? <img src={v.selfie} alt="Identity photo, front" /> : <div className="ph">No photo yet</div>}<figcaption>Front</figcaption></figure>
              <figure>{v?.selfieTurn ? <img src={v.selfieTurn} alt="Identity photo, head turned" /> : <div className="ph">No photo yet</div>}<figcaption>Head turned</figcaption></figure>
              <figure>{snap ? <img src={snap} alt="Live snapshot" /> : <div className="ph">Live snapshot</div>}<figcaption>Live now</figcaption></figure>
            </div>
            <button className="btn sm" onClick={takeSnap}>
              <i className="ti ti-camera" /> Take live snapshot
            </button>
            <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
              {(
                [
                  ["same", "ok", "Same person"],
                  ["unsure", "", "Not sure"],
                  ["different", "bad", "Different person"],
                ] as const
              ).map(([k, cls, l]) => (
                <button key={k} className={`btn sm ${v?.identity?.result === k ? cls || "pri" : ""}`} disabled={!v?.selfie || !!busy} onClick={() => run("id", () => act({ type: "video.identity", candidateId: c.id, result: k, snapshot: snap, by: INTERVIEWER }))}>
                  {l}
                </button>
              ))}
            </div>
            {v?.identity && <div className="note" style={{ marginTop: 6 }}>Recorded: {v.identity.result === "same" ? "same person" : v.identity.result === "unsure" ? "not sure" : "different person"} · {ago(v.identity.at)}</div>}
            {!v?.selfie && <div className="note" style={{ marginTop: 6 }}>Waiting for the candidate to take their identity photos.</div>}
          </div>
          <div className="card pad" style={{ marginBottom: 12 }}>
            <b><i className="ti ti-shield-check" /> Integrity signals</b>
            <div className="note">Live from the candidate's device during this call, plus earlier tests. Signals to ask about, never a verdict.</div>
            <PhaseCounts c={c} />
            <IntegrityTimeline c={c} phase="video" max={8} />
          </div>
          <div className="card pad">
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <b><i className="ti ti-message-question" /> Explain-your-own-work questions</b>
              <span style={{ flex: 1 }} />
              <button className="btn sm" disabled={!!busy || v?.followupsStatus === "running"} onClick={genFollow}>
                <i className="ti ti-sparkles" /> {v?.followups.length ? "Regenerate" : "Prepare questions"}
              </button>
            </div>
            <div className="note">Built by Recorem AI from this candidate's own {c.coding ? "code, " : ""}phone answers and skills check. Someone who did the work answers these easily.</div>
            {(busy === "follow" || v?.followupsStatus === "running") && <p className="note"><i className="ti ti-loader-2 spin" /> Reading the candidate's evidence…</p>}
            <ol className="fq">
              {(v?.followups ?? []).map((f) => (
                <li key={f.q}>
                  {f.q}
                  <div className="note">{f.why}</div>
                </li>
              ))}
            </ol>
            {v?.followupsBy && <div className="note">{v.followupsBy === "claude" ? "Recorem AI" : "Recorem AI (simulated)"}</div>}
          </div>
          {c.coding && (
            <details className="card pad" style={{ marginTop: 12 }}>
              <summary><b>Their submitted code</b> · {c.coding.passed}/{c.coding.total} tests</summary>
              <pre className="code" style={{ minHeight: 0, maxHeight: 220, overflow: "auto", fontSize: 11.5 }}>{c.coding.code}</pre>
            </details>
          )}
          {err && <div className="err">{err}</div>}
        </aside>
      </div>
    </div>
  );
}
