"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useFaceWatch, useLockdown, useMicWatch, useReporter } from "@/components/Integrity";
import { VIRTUAL_CAM } from "@/lib/integrity";
import { runTests } from "@/lib/runTests";
import type { Action } from "@/lib/engine";
import type { ProctorEnv } from "@/lib/types";
import { act as post, type View } from "./api";
import { Icon } from "./bits";

const canFull = () => !!document.documentElement.requestFullscreen && document.fullscreenEnabled;
const screens = (): ProctorEnv["screens"] => { const x = (window.screen as Screen & { isExtended?: boolean }).isExtended; return x === true ? "several" : x === false ? "one" : "unknown"; };

/** The skills check and the coding task, with the fair-test checks the person agreed to. Every finding is a signal for a person to read. */
export function Check({ code, v, refresh, close }: { code: string; v: View; refresh: () => Promise<void>; close: () => void }) {
  const c = v.state.candidates[0];
  const job = v.state.jobs[0];
  const a = job.assessment!;
  const phase = c.assessment.submittedAt || !a.questions.length ? "coding" : "skills";
  const done = (!!c.assessment.submittedAt || !a.questions.length) && (!a.coding || !!c.coding?.submittedAt);
  const act = useCallback((x: Action) => post(code, x), [code]);
  const [on, setOn] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [wide, setWide] = useState(false);
  const [err, setErr] = useState("");
  const vid = useRef<HTMLVideoElement>(null);
  const getVideo = useCallback(() => vid.current, []);
  const report = useReporter(act, c.id, phase, getVideo);
  const face = useFaceWatch({ on: !!stream, armed: on && !done && !!stream, getVideo, report, onSnap: (img) => { act({ type: "proctor.snap", candidateId: c.id, phase, img }).catch(() => {}); } });
  useMicWatch(stream, on && !done && !!stream, report);
  const lock = useLockdown(on && !done, report, { fullscreen: wide, block: true });

  useEffect(() => { document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = ""; }; }, []);
  useEffect(() => { if (vid.current && stream && vid.current.srcObject !== stream) vid.current.srcObject = stream; });
  useEffect(() => () => stream?.getTracks().forEach((t) => t.stop()), [stream]);
  // Leaving full screen at the end isn't a signal, so it waits until the checks are off.
  useEffect(() => { if (done) { setStream(null); setTimeout(() => document.fullscreenElement && document.exitFullscreen().catch(() => {}), 50); } }, [done]);
  useEffect(() => () => { setTimeout(() => document.fullscreenElement && document.exitFullscreen().catch(() => {}), 50); }, []);

  const start = async (s: MediaStream | null) => {
    const cam = s?.getVideoTracks()[0]?.label ?? "";
    const env: ProctorEnv = { camera: cam || "none", virtualCam: VIRTUAL_CAM.test(cam), screens: screens(), faceModel: false, mic: !!s?.getAudioTracks().length, fullscreen: canFull() };
    // Phones and the Recorem Secure app don't need the browser's full screen.
    const full = canFull() && innerWidth >= 900 && sessionStorage.getItem("recorem-secure") !== "1";
    if (full) await document.documentElement.requestFullscreen().catch(() => {});
    setWide(full);
    try {
      await act({ type: "proctor.consent", candidateId: c.id, declined: !s, camera: !!s, env });
      if (phase === "skills" && !c.assessment.startedAt) await act({ type: "assess.start", candidateId: c.id });
      await refresh();
      setStream(s); setOn(true);
      if (env.virtualCam) report("virtual_camera", cam);
      if (env.screens === "several") report("multi_screen");
    } catch (e) {
      s?.getTracks().forEach((t) => t.stop());
      setErr((e as Error).message);
    }
  };
  return (
    <div className="k-test" role="dialog" aria-modal="true" aria-label={phase === "skills" ? "Skills check" : "Coding task"}>
      <header><div className="k-wrap"><b>{done || phase === "skills" ? "Skills check" : "Coding task"}</b><span>{v.job.title}</span>{stream && <span className={`k-cam ${face.model === "ready" && (face.faces !== 1 || face.away || face.dark) ? "warn" : ""}`} role="status"><i />{face.model !== "ready" ? "Camera on" : face.dark ? "Too dark to see you" : face.faces === 0 ? "We can't see you" : (face.faces ?? 0) > 1 ? "Someone else is in view" : "Camera on"}</span>}{!done && <button className="k-link" onClick={close}>{on ? "Save and close" : "Close"}</button>}</div></header>
      {stream && <video ref={vid} autoPlay playsInline muted className="k-self" aria-label="Your camera" />}
      <main className="k-wrap k-form">
        {done ? <div className="k-sent" role="status"><Icon n="circle-check" /><h1>Skills check done</h1><p>Thank you. A person at Recorem reads your answers with your interview.</p><button className="k-btn pri lg" onClick={close}>See my next step</button></div>
          : !on ? <Gate v={v} phase={phase} start={start} err={err} setErr={setErr} />
          : phase === "skills" ? <Questions key="q" v={v} act={act} refresh={refresh} />
          : <Coding key="c" v={v} act={act} refresh={refresh} report={(d) => report("large_insert", d)} />}
      </main>
      {on && !done && lock.paused && <div className="k-over" role="alertdialog" aria-label="Paused"><div><h2>Paused</h2><p>{lock.paused === "fullscreen" ? "This check runs in full screen. Go back to full screen to carry on." : "You left this page. That's noted for the person who reads your answers. It isn't a penalty."}</p><div className="k-stack"><button className="k-btn pri wide" onClick={lock.resume}>{lock.paused === "fullscreen" ? "Back to full screen" : "Carry on"}</button>{lock.paused === "fullscreen" && <button className="k-btn wide" onClick={lock.skipFs}>Carry on without full screen</button>}</div></div></div>}
    </div>
  );
}

function Gate({ v, phase, start, err, setErr }: { v: View; phase: "skills" | "coding"; start: (s: MediaStream | null) => Promise<void>; err: string; setErr: (e: string) => void }) {
  const a = v.state.jobs[0].assessment!;
  const back = !!v.state.candidates[0].proctor?.consentAt;
  const [cam, setCam] = useState(true);
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true); setErr("");
    let s: MediaStream | null = null;
    if (cam) {
      const video = { facingMode: "user", width: { ideal: 640 } };
      try {
        s = await navigator.mediaDevices.getUserMedia({ video, audio: true }).catch(() => navigator.mediaDevices.getUserMedia({ video }));
      } catch {
        setErr("We couldn't open your camera. Allow it in your browser and try again, or continue without a camera.");
        return setBusy(false);
      }
    }
    await start(s);
    setBusy(false);
  };
  return (
    <>
      <h1>{phase === "coding" ? "One small coding task" : back ? "Carry on with your skills check" : "Your skills check"}</h1>
      <p className="k-lead">{phase === "coding" ? "It's easier on a laptop. You can run the tests as often as you like before you send it." : `${a.questions.length} short work situations, about ${a.minutes} minutes. There's no timer. Pick what you would really do.`}</p>
      <p>{a.accommodationNote} Use “Ask for a person” on your page.</p>
      <h2>Keeping it fair</h2>
      <div className="k-choice" role="radiogroup" aria-label="Camera">
        <button role="radio" aria-checked={cam} className={cam ? "on" : ""} onClick={() => { setCam(true); setOk(false); setErr(""); }}><Icon n="video" /><span><b>With my camera on</b>Checks that you're in view and on your own, and listens for long talking. Takes a small photo now and then for the reviewer. No video or sound is recorded.</span></button>
        <button role="radio" aria-checked={!cam} className={cam ? "" : "on"} onClick={() => { setCam(false); setOk(false); setErr(""); }}><Icon n="video-off" /><span><b>Without a camera</b>That's fine too, and it doesn't count against you. We may ask you to repeat a part with a person.</span></button>
      </div>
      <p className="k-hint">Copy and paste are off, and leaving this page is noted. These are only signals for a person to read. Nothing here can fail you, and we never read emotions.</p>
      <label className="k-tick"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} /><span>{cam ? "I agree to the camera and microphone checks described above." : "I understand how this check works."}</span></label>
      {err && <p className="k-note bad" role="alert"><Icon n="alert-circle" /> {err}</p>}
      <button className="k-btn pri lg wide" disabled={!ok || busy} onClick={go}>{busy ? "Starting…" : back ? "Continue" : "Start"}</button>
    </>
  );
}

type Act = (a: Action) => Promise<unknown>;
function Questions({ v, act, refresh }: { v: View; act: Act; refresh: () => Promise<void> }) {
  const c = v.state.candidates[0];
  const qs = v.state.jobs[0].assessment!.questions;
  const [mine, setMine] = useState<(number | null)[]>(() => qs.map((_, i) => c.assessment.answers[i] ?? null));
  const [i, setI] = useState(() => { const n = c.assessment.answers.findIndex((x) => x === null || x === undefined); return n < 0 ? qs.length - 1 : n; });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const t0 = useRef(Date.now());
  const top = useRef<HTMLHeadingElement>(null);
  useEffect(() => { t0.current = Date.now(); top.current?.focus(); top.current?.closest(".k-test")?.scrollTo({ top: 0 }); }, [i]);
  const q = qs[i];
  const last = i === qs.length - 1;
  const next = async () => {
    setBusy(true); setErr("");
    try {
      await act({ type: "assess.answer", candidateId: c.id, index: i, answer: mine[i]!, secs: Math.round((Date.now() - t0.current) / 1000) });
      if (last) { await act({ type: "assess.submit", candidateId: c.id }); await refresh(); } else setI(i + 1);
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  return (
    <>
      <div className="k-meter" role="img" aria-label={`Question ${i + 1} of ${qs.length}`}>{qs.map((_, k) => <i key={k} className={k < i ? "done" : k === i ? "now" : ""} />)}</div>
      <p className="k-hint">Question {i + 1} of {qs.length}</p>
      <h1 className="k-q" tabIndex={-1} ref={top}>{q.prompt}</h1>
      <div className="k-opts" role="radiogroup" aria-label="Answers">{q.options.map((o, k) => <button key={k} role="radio" aria-checked={mine[i] === k} className={mine[i] === k ? "on" : ""} onClick={() => setMine((m) => m.map((x, n) => (n === i ? k : x)))}><i />{o}</button>)}</div>
      {err && <p className="k-note bad" role="alert"><Icon n="alert-circle" /> {err}</p>}
      <div className="k-row">{i > 0 && <button className="k-btn lg" disabled={busy} onClick={() => setI(i - 1)}>Back</button>}<button className="k-btn pri lg grow" disabled={mine[i] === null || busy} onClick={next}>{busy ? "Saving…" : last ? "Finish and send" : "Next"}</button></div>
    </>
  );
}

function Coding({ v, act, refresh, report }: { v: View; act: Act; refresh: () => Promise<void>; report: (d: string) => void }) {
  const c = v.state.candidates[0];
  const task = v.state.jobs[0].assessment!.coding!;
  const [text, setText] = useState(c.coding?.code || task.starter);
  const [res, setRes] = useState(c.coding?.results ?? []);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const run = async (submit: boolean) => {
    setBusy(true); setErr("");
    try {
      const r = await runTests(task, text);
      setRes(r);
      await act({ type: "coding.save", candidateId: c.id, code: text, results: r, submit });
      if (submit) await refresh();
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const good = res.filter((r) => r.ok).length;
  return (
    <>
      <h1 className="k-q">{task.title}</h1><p>{task.prompt}</p>
      <textarea className="k-code" spellCheck={false} autoComplete="off" autoCorrect="off" autoCapitalize="off" data-own-text aria-label="Your code" value={text}
        onChange={(e) => { const grew = e.target.value.length - text.length; if (grew > 80) report(`${grew} characters at once`); setText(e.target.value); }}
        onKeyDown={(e) => { if (e.key !== "Tab" || e.shiftKey) return; e.preventDefault(); const t = e.currentTarget; const i = t.selectionStart; setText(`${text.slice(0, i)}  ${text.slice(t.selectionEnd)}`); requestAnimationFrame(() => (t.selectionStart = t.selectionEnd = i + 2)); }} />
      {!!res.length && <div className="k-tests" role="status"><b>{good} of {res.length} tests pass</b><ul>{res.map((r) => <li key={r.name} className={r.ok ? "ok" : ""}><Icon n={r.ok ? "circle-check" : "circle-x"} /> {r.name}{!r.ok && <small>Your code gave {r.got}</small>}</li>)}</ul></div>}
      {err && <p className="k-note bad" role="alert"><Icon n="alert-circle" /> {err}</p>}
      <div className="k-row"><button className="k-btn lg" disabled={busy} onClick={() => run(false)}><Icon n="player-play" /> Run the tests</button><button className="k-btn pri lg grow" disabled={busy || !res.length} onClick={() => run(true)}>Send my code</button></div>
      <p className="k-hint">You can send it even if some tests fail. You may be asked to explain your code later.</p>
    </>
  );
}
