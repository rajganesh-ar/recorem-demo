"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { FaceLandmarker } from "@mediapipe/tasks-vision";
import type { Candidate, ProctorEnv, ProctorKind, ProctorPhase } from "@/lib/types";
import type { useDemo } from "@/lib/client";
import { PHASE_LABEL, PK, VIRTUAL_CAM, integrityTotal } from "@/lib/integrity";

type Act = ReturnType<typeof useDemo>["act"];

/* ------------------------------------------------------------------ face model */

const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm";
const MODEL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

let facePromise: Promise<FaceLandmarker | null> | null = null;
/** In-browser face landmarks. Counts faces and estimates head direction. Nothing leaves the device. */
export function loadFaceModel() {
  return (facePromise ??= (async () => {
    try {
      const { FaceLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision");
      const files = await FilesetResolver.forVisionTasks(WASM);
      for (const delegate of ["GPU", "CPU"] as const) {
        try {
          return await FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: "VIDEO", numFaces: 3, outputFaceBlendshapes: false, outputFacialTransformationMatrixes: false });
        } catch (e) {
          console.warn("[face]", delegate, e);
        }
      }
    } catch (e) {
      console.warn("[face]", e);
    }
    facePromise = null; // allow a retry later
    return null;
  })());
}

/** Small JPEG from a video element. */
export function grab(v: HTMLVideoElement | null, max = 200, q = 0.55): string | null {
  if (!v || !v.videoWidth) return null;
  const k = Math.min(1, max / Math.max(v.videoWidth, v.videoHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(v.videoWidth * k);
  c.height = Math.round(v.videoHeight * k);
  c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", q);
}

const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

/* -------------------------------------------------------------------- reporter */

export type Report = (kind: ProctorKind, detail?: string, withSnap?: boolean) => void;

/** Sends a signal to the server, at most once every 12 s per kind. */
export function useReporter(act: Act, candidateId: string, phase: ProctorPhase, getVideo: () => HTMLVideoElement | null): Report {
  const last = useRef<Record<string, number>>({});
  return useCallback(
    (kind, detail, withSnap) => {
      const now = Date.now();
      const k = `${phase}:${kind}`;
      if (now - (last.current[k] ?? 0) < 12_000) return;
      last.current[k] = now;
      const snap = withSnap ? grab(getVideo(), 200, 0.55) : null;
      act({ type: "proctor.event", candidateId, phase, kind, detail, snap }).catch(() => {});
    },
    [act, candidateId, phase, getVideo],
  );
}

/* ------------------------------------------------------------------ face watch */

export type FaceStatus = { model: "off" | "loading" | "ready" | "failed"; faces: number | null; away: boolean; dark: boolean };

/**
 * Watches the camera 4 times a second: no face, more than one face, head turned away for a while,
 * camera covered or dark. Each condition must last a few seconds before it is reported.
 */
export function useFaceWatch(opts: { on: boolean; armed: boolean; getVideo: () => HTMLVideoElement | null; report: Report; onSnap?: (img: string) => void; snapEvery?: number }): FaceStatus {
  const { on, getVideo } = opts;
  const [st, setSt] = useState<FaceStatus>({ model: "off", faces: null, away: false, dark: false });
  const ref = useRef(opts);
  ref.current = opts;
  useEffect(() => {
    if (!on) return;
    let stop = false;
    let lm: FaceLandmarker | null = null;
    setSt((s) => ({ ...s, model: "loading" }));
    loadFaceModel().then((m) => {
      if (stop) return;
      lm = m;
      setSt((s) => ({ ...s, model: m ? "ready" : "failed" }));
    });
    const since: Record<string, number | null> = {};
    const fired: Record<string, boolean> = {};
    const base = { yaw: [] as number[], pitch: [] as number[] };
    const cv = document.createElement("canvas");
    cv.width = 32;
    cv.height = 24;
    const g = cv.getContext("2d", { willReadFrequently: true })!;
    let lastTs = 0;
    let tick = 0;
    let dark = false;
    let lastSnap = Date.now();
    let prev = "";
    const cond = (key: string, active: boolean, ms: number, kind: ProctorKind, detail?: string) => {
      const now = Date.now();
      if (!active) {
        since[key] = null;
        fired[key] = false;
        return;
      }
      since[key] ??= now;
      if (!fired[key] && now - since[key]! >= ms && ref.current.armed) {
        fired[key] = true;
        ref.current.report(kind, detail, true);
      }
    };
    const t = setInterval(() => {
      const v = getVideo();
      if (!v || v.readyState < 2 || !v.videoWidth) return;
      tick++;
      if (tick % 4 === 1) {
        g.drawImage(v, 0, 0, 32, 24);
        const d = g.getImageData(0, 0, 32, 24).data;
        let sum = 0;
        for (let i = 0; i < d.length; i += 4) sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        dark = sum / (d.length / 4) < 22;
      }
      let faces: number | null = null;
      let away = false;
      if (lm) {
        let ts = performance.now();
        if (ts <= lastTs) ts = lastTs + 1;
        lastTs = ts;
        try {
          const r = lm.detectForVideo(v, ts);
          faces = r.faceLandmarks.length;
          if (faces >= 1) {
            const f = r.faceLandmarks[0];
            const [L, R, N, T, C] = [f[234], f[454], f[1], f[10], f[152]];
            const yaw = (N.x - L.x) / (R.x - L.x || 1e-6);
            const pitch = (N.y - T.y) / (C.y - T.y || 1e-6);
            if (base.yaw.length < 12) {
              base.yaw.push(yaw);
              base.pitch.push(pitch);
            } else {
              const by = median(base.yaw);
              const bp = median(base.pitch);
              away = Math.abs(yaw - by) > 0.17 || pitch - bp > 0.12 || bp - pitch > 0.14;
            }
          }
        } catch {
          /* a dropped frame is fine */
        }
      }
      cond("dark", dark, 3000, "camera_off");
      if (lm && !dark) {
        cond("none", faces === 0, 4000, "no_face");
        cond("multi", (faces ?? 0) >= 2, 1500, "multi_face", faces ? `${faces} faces` : undefined);
        cond("away", away, 6000, "look_away");
      }
      const o = ref.current;
      if (o.armed && o.onSnap && Date.now() - lastSnap > (o.snapEvery ?? 60_000)) {
        lastSnap = Date.now();
        const s = grab(v, 160, 0.5);
        if (s) o.onSnap(s);
      }
      const key = `${faces}|${away}|${dark}`;
      if (key !== prev) {
        prev = key;
        setSt((s) => ({ ...s, faces, away, dark }));
      }
    }, 250);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [on, getVideo]);
  return on ? st : { model: "off", faces: null, away: false, dark: false };
}

/* -------------------------------------------------------------------- mic watch */

/** Notes sustained talking (about 5 s) during a written test. It does not record or transcribe anything. */
export function useMicWatch(stream: MediaStream | null, armed: boolean, report: Report) {
  const ref = useRef({ armed, report });
  ref.current = { armed, report };
  const [level, setLevel] = useState(0);
  useEffect(() => {
    const track = stream?.getAudioTracks()[0];
    if (!stream || !track) return;
    const ctx = new AudioContext();
    ctx.resume().catch(() => {});
    const src = ctx.createMediaStreamSource(new MediaStream([track]));
    const an = ctx.createAnalyser();
    an.fftSize = 1024;
    src.connect(an);
    const buf = new Float32Array(an.fftSize);
    const hist: boolean[] = [];
    const baseline: number[] = [];
    let fired = 0;
    const t = setInterval(() => {
      an.getFloatTimeDomainData(buf);
      let s = 0;
      for (const x of buf) s += x * x;
      const rms = Math.sqrt(s / buf.length);
      if (baseline.length < 8) baseline.push(rms);
      const thr = Math.max(0.025, median(baseline) * 3);
      hist.push(rms > thr);
      if (hist.length > 20) hist.shift();
      setLevel(Math.min(1, rms / (thr * 2)));
      const talking = hist.length === 20 && hist.filter(Boolean).length >= 14;
      if (talking && Date.now() - fired > 20_000 && ref.current.armed) {
        fired = Date.now();
        ref.current.report("speech");
      }
    }, 250);
    return () => {
      clearInterval(t);
      ctx.close().catch(() => {});
    };
  }, [stream]);
  return level;
}

/* --------------------------------------------------------------------- lockdown */

/** Ask for full screen during a click, without waiting: some browsers never settle the promise. */
const goFull = () => {
  try {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } catch {
    /* not allowed here */
  }
};
const fsSupported = () => typeof document !== "undefined" && !!document.documentElement.requestFullscreen && document.fullscreenEnabled;
const screens = (): ProctorEnv["screens"] => {
  const x = (window.screen as Screen & { isExtended?: boolean }).isExtended;
  return x === true ? "several" : x === false ? "one" : "unknown";
};

/**
 * Browser lockdown for the written tests: full screen required, copy/paste/drag/right-click blocked,
 * leaving the tab or window noted. Copying and pasting inside the candidate's own code editor still works.
 */
export function useLockdown(on: boolean, report: Report, opts: { fullscreen: boolean; block: boolean }) {
  const [paused, setPaused] = useState<null | "fullscreen" | "tab">(null);
  const [fsFailed, setFsFailed] = useState(false); // this browser won't go full screen
  const [fsOff, setFsOff] = useState(false); // candidate continued without it (noted)
  const ref = useRef(report);
  ref.current = report;
  useEffect(() => {
    if (!on) return;
    const r = (k: ProctorKind, d?: string) => ref.current(k, d);
    const needFs = opts.fullscreen && fsSupported() && !fsOff;
    if (needFs && !document.fullscreenElement) setPaused("fullscreen");
    let internal = ""; // text copied inside the candidate's own editor
    const own = (e: Event) => !!(e.target as HTMLElement | null)?.closest?.("[data-own-text]");
    const vis = () => {
      if (document.visibilityState === "hidden") {
        r("tab");
        setPaused((p) => p ?? "tab");
      }
    };
    const blur = () =>
      setTimeout(() => {
        if (document.visibilityState === "visible" && !document.hasFocus()) r("blur");
      }, 400);
    const fs = () => {
      if (needFs && !document.fullscreenElement) {
        r("fullscreen_exit");
        setPaused("fullscreen");
      }
    };
    const copy = (e: ClipboardEvent) => {
      if (!opts.block) return;
      if (own(e)) {
        const el = e.target as HTMLTextAreaElement;
        internal = el.value?.slice(el.selectionStart, el.selectionEnd) ?? "";
        return;
      }
      e.preventDefault();
      r("copy");
    };
    const paste = (e: ClipboardEvent) => {
      if (!opts.block) return;
      const text = e.clipboardData?.getData("text") ?? "";
      if (own(e) && text && text === internal) return;
      e.preventDefault();
      r("paste", text ? `${text.length} characters` : undefined);
    };
    const drop = (e: DragEvent) => {
      if (!opts.block) return;
      e.preventDefault();
      r("drop");
    };
    const over = (e: DragEvent) => opts.block && e.preventDefault();
    const menu = (e: MouseEvent) => {
      if (!opts.block) return;
      e.preventDefault();
      r("right_click");
    };
    const key = (e: KeyboardEvent) => e.key === "PrintScreen" && r("screenshot");
    const scr = () => screens() === "several" && r("multi_screen");
    const sc = window.screen as Screen & EventTarget;
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("blur", blur);
    document.addEventListener("fullscreenchange", fs);
    document.addEventListener("copy", copy);
    document.addEventListener("cut", copy);
    document.addEventListener("paste", paste);
    document.addEventListener("drop", drop);
    document.addEventListener("dragover", over);
    document.addEventListener("contextmenu", menu);
    document.addEventListener("keyup", key);
    sc.addEventListener?.("change", scr);
    return () => {
      document.removeEventListener("visibilitychange", vis);
      window.removeEventListener("blur", blur);
      document.removeEventListener("fullscreenchange", fs);
      document.removeEventListener("copy", copy);
      document.removeEventListener("cut", copy);
      document.removeEventListener("paste", paste);
      document.removeEventListener("drop", drop);
      document.removeEventListener("dragover", over);
      document.removeEventListener("contextmenu", menu);
      document.removeEventListener("keyup", key);
      sc.removeEventListener?.("change", scr);
    };
  }, [on, opts.fullscreen, opts.block, fsOff]);
  const resume = async () => {
    if (paused === "fullscreen" && fsSupported()) {
      goFull();
      for (let i = 0; i < 15 && !document.fullscreenElement; i++) await new Promise((r) => setTimeout(r, 100));
      if (!document.fullscreenElement) {
        setFsFailed(true);
        return; // still paused
      }
    }
    setPaused(null);
  };
  const skipFs = () => {
    ref.current("fullscreen_exit", "full screen not available in this browser; continued without it");
    setFsOff(true);
    setPaused(null);
  };
  return { paused, resume, fsFailed, skipFs };
}

/* ------------------------------------------------- proctored tests (skills + coding) */

/**
 * Wraps the skills check and the coding task. First a camera check with consent (or the no-camera
 * route), then the test runs with the camera monitor, the mic check and the lockdown.
 */
export function Proctored({ c, phase, act, children }: { c: Candidate; phase: ProctorPhase; act: Act; children: ReactNode }) {
  const p = c.proctor;
  const started = !!p?.consentAt;
  const camOn = started && !!p?.camera;
  const vid = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [want, setWant] = useState(false);
  const [tries, setTries] = useState(0);
  const [camErr, setCamErr] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const getVideo = useCallback(() => vid.current, []);
  const report = useReporter(act, c.id, phase, getVideo);
  const needCam = (!started && want) || camOn;

  useEffect(() => {
    if (!needCam || stream) return;
    let stop = false;
    (async () => {
      try {
        let s: MediaStream;
        try {
          s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 } }, audio: true });
        } catch {
          s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 } } });
        }
        if (stop) return s.getTracks().forEach((t) => t.stop());
        setStream(s);
        setCamErr("");
      } catch {
        setCamErr("We couldn't open your camera. Allow camera access in the address bar and try again, or use the no-camera route below.");
      }
    })();
    return () => {
      stop = true;
    };
  }, [needCam, stream, tries]);
  useEffect(() => {
    if (vid.current && stream && vid.current.srcObject !== stream) vid.current.srcObject = stream;
  });
  useEffect(() => () => stream?.getTracks().forEach((t) => t.stop()), [stream]);

  const armed = camOn && !p?.declined;
  const face = useFaceWatch({ on: !!stream, armed, getVideo, report, onSnap: (img) => act({ type: "proctor.snap", candidateId: c.id, phase, img }).catch(() => {}), snapEvery: 60_000 });
  const level = useMicWatch(stream, armed, report);
  // Inside the Recorem Secure desktop app the PC is already locked: no browser full screen needed.
  const inApp = typeof window !== "undefined" && sessionStorage.getItem("recorem-secure") === "1";
  const lock = useLockdown(started, report, { fullscreen: !inApp, block: true });

  const camLabel = stream?.getVideoTracks()[0]?.label ?? "";
  const env: ProctorEnv = {
    camera: camLabel || "none",
    virtualCam: VIRTUAL_CAM.test(camLabel),
    screens: typeof window === "undefined" ? "unknown" : screens(),
    faceModel: face.model === "ready",
    mic: !!stream?.getAudioTracks().length,
    fullscreen: fsSupported(),
  };
  const faceOk = face.model === "failed" || face.faces === 1;
  const canStart = agree && !!stream && faceOk && !env.virtualCam && !face.dark && !busy;

  const start = async () => {
    setBusy(true);
    if (fsSupported()) goFull();
    await act({ type: "proctor.consent", candidateId: c.id, declined: false, camera: true, env }).catch(() => {});
    if (env.screens === "several") report("multi_screen");
    setBusy(false);
  };
  const decline = async () => {
    setBusy(true);
    stream?.getTracks().forEach((t) => t.stop());
    setStream(null);
    if (fsSupported()) goFull();
    await act({ type: "proctor.consent", candidateId: c.id, declined: true, camera: false, env: { ...env, camera: "none", faceModel: false, mic: false } }).catch(() => {});
    setBusy(false);
  };

  const chk = (ok: boolean | null, good: string, bad: string, warn = false) => (
    <div className={`pchk ${ok == null ? "" : ok ? "ok" : warn ? "warn" : "bad"}`}>
      <i className={`ti ${ok == null ? "ti-loader-2 spin" : ok ? "ti-circle-check" : warn ? "ti-alert-triangle" : "ti-circle-x"}`} /> {ok == null ? good.replace(/^/, "Checking: ") : ok ? good : bad}
    </div>
  );

  return (
    <div className={`proc ${started ? "run" : "gate"}`}>
      {!started && (
        <div>
          <span className="chip ok"><i className="ti ti-shield-check" /> Fair-test check</span>
          <h1 style={{ marginTop: 10 }}>Before you start</h1>
          <p style={{ fontSize: 14 }}>To keep the test fair for everyone, it runs in full screen with your camera on.</p>
          <div className="card pad" style={{ fontSize: 13.5, marginBottom: 10 }}>
            <b>What we check</b>
            <ul className="plist">
              <li>Your face is in view, you're the only person, and you're mostly looking at the screen</li>
              <li>Long stretches of talking, which might mean someone is helping</li>
              <li>Leaving full screen or the test, copying questions out, or pasting answers in (these are blocked)</li>
              <li>A few small photos during the test, for the reviewer</li>
            </ul>
            <b>What we don't do</b>
            <ul className="plist">
              <li>No video or audio recording. Face detection runs on your device.</li>
              <li>No reading of emotions or expressions, and no automatic rejection</li>
            </ul>
            <div className="note">Everything is a signal a person reviews with you in mind: looking away often just means thinking. Demo: the real product adds an ID and liveness check.</div>
          </div>
          <label className="consent" style={{ marginTop: 0 }}>
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span>I agree to camera and microphone checks during this test, as described above.</span>
          </label>
          {agree && !stream && !camErr && (
            <button className="btn pri big" onClick={() => setWant(true)}>
              <i className="ti ti-camera" /> Turn on camera
            </button>
          )}
          {camErr && (
            <>
              <div className="err">{camErr}</div>
              <button
                className="btn"
                onClick={() => {
                  setCamErr("");
                  setTries((n) => n + 1);
                }}
              >
                <i className="ti ti-refresh" /> Try the camera again
              </button>
            </>
          )}
        </div>
      )}
      <div className={started ? "pipbox" : "gatebox"} style={{ display: stream && (started ? camOn : true) ? undefined : "none" }}>
        <video ref={vid} autoPlay playsInline muted className={started ? "pip" : "gatecam"} />
        {started && (
          <span className={`pdot ${face.faces === 1 && !face.away && !face.dark ? "ok" : face.model === "ready" ? "warn" : ""}`} title="Camera checks on">
            {face.model !== "ready" ? "Camera on" : face.dark ? "Camera dark" : face.faces === 0 ? "No face" : (face.faces ?? 0) > 1 ? "Others in view" : face.away ? "Look at the screen" : "Checks on"}
          </span>
        )}
      </div>
      {!started && stream && (
        <div style={{ marginTop: 8 }}>
          {chk(env.virtualCam ? false : true, `Camera: ${camLabel || "on"}`, "Virtual camera software detected. Please choose your built-in or USB camera.")}
          {face.model === "loading" ? chk(null, "face detection", "") : face.model === "failed" ? chk(false, "", "Face detection couldn't load on this device. You can still start; photos go to the reviewer.", true) : face.dark ? chk(false, "", "The camera looks covered or too dark") : chk(face.faces === 1, "We can see you", face.faces === 0 ? "We can't see your face yet" : "Only you should be in view")}
          {chk(env.mic ? true : false, "Microphone on", "No microphone. That's fine; talking checks are off.", true)}
          {chk(env.screens !== "several", env.screens === "one" ? "One screen" : "Screen check not supported here (fine)", "More than one screen is connected. Please disconnect the extra one; if you can't, that's noted.", true)}
          {env.mic && (
            <div className="meter" title="Microphone level">
              <b style={{ width: `${Math.round(level * 100)}%` }} />
            </div>
          )}
          <button className="btn pri big" disabled={!canStart} onClick={start}>
            Start in full screen
          </button>
        </div>
      )}
      {!started && (
        <button className="btn sm" style={{ marginTop: 10 }} disabled={busy} onClick={decline}>
          I can't use a camera, or I need an adjustment
        </button>
      )}
      {!started && !inApp && <SecureOffer c={c} act={act} />}
      {inApp && (
        <div className="chip ok" style={{ marginTop: 10 }}>
          <i className="ti ti-lock" /> Recorem Secure: this PC is locked for the test
        </div>
      )}
      {started && (
        <div className="ptest" style={{ position: "relative" }}>
          <div className="wmark" aria-hidden>
            {Array.from({ length: 12 }, (_, i) => (
              <span key={i}>{c.name} · {c.id.slice(-6)}</span>
            ))}
          </div>
          {p?.declined && <div className="note" style={{ marginBottom: 8 }}>No-camera route: in the real product this is a supervised session at a partner centre. Nothing about this counts against you.</div>}
          {children}
        </div>
      )}
      {started && lock.paused && (
        <div className="pause">
          <div className="card pad" style={{ maxWidth: 380, textAlign: "center" }}>
            <i className="ti ti-player-pause" style={{ fontSize: 34, color: "var(--acc)" }} />
            <h2 style={{ marginTop: 6 }}>Test paused</h2>
            <p style={{ fontSize: 14 }}>{lock.paused === "fullscreen" ? "The test runs in full screen. Go back to full screen to carry on." : "You left the test screen. That's noted for the reviewer as a signal, not a penalty."}</p>
            <button className="btn pri big" onClick={lock.resume}>
              {lock.paused === "fullscreen" ? "Return to full screen" : "Continue the test"}
            </button>
            {lock.paused === "fullscreen" && lock.fsFailed && (
              <>
                <p className="note" style={{ marginTop: 10 }}>This browser didn't switch to full screen. You can carry on without it; the reviewer will see that.</p>
                <button className="btn sm" onClick={lock.skipFs}>
                  Continue without full screen
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* --------------------------------------------- Recorem Secure (desktop app) */

/** Offer to take the tests in the Windows lockdown app, with the pairing code to type into it. */
function SecureOffer({ c, act }: { c: Candidate; act: Act }) {
  const [busy, setBusy] = useState(false);
  const sec = c.secure;
  return (
    <div className="card pad secure-offer">
      <b><i className="ti ti-device-desktop-check" /> Strictest mode: Recorem Secure for Windows</b>
      <p style={{ fontSize: 13.5, margin: "4px 0 8px" }}>A small desktop app locks the PC for the test: full screen, no app switching, and interview-help or remote tools closed first. You see everything it checks, and you can leave at any time.</p>
      {!(sec?.pairedAt && !sec?.exitedAt) && (
        <ol className="secure-steps">
          <li>
            <a className="btn ghost sm" href="/download/RecoremSecure.exe" download>
              <i className="ti ti-download" /> Download Recorem Secure for Windows (6.7 MB)
            </a>
            <div className="note">Windows 10 or 11. No install needed: open the file. This demo app isn't signed yet, so if Windows warns, choose More info, then Run anyway.</div>
          </li>
          <li>Get your code below and type it into the app.</li>
        </ol>
      )}
      {!sec ? (
        <button
          className="btn"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await act({ type: "secure.code", candidateId: c.id }).catch(() => {});
            setBusy(false);
          }}
        >
          <i className="ti ti-key" /> Get a code for the desktop app
        </button>
      ) : sec.pairedAt && !sec.exitedAt ? (
        <div className="chip ok"><i className="ti ti-circle-check" /> Paired with {sec.device?.host ?? "your PC"}. Carry on in the app.</div>
      ) : (
        <>
          <div className="note">Open Recorem Secure on your PC and type:</div>
          <div className="mono paircode">{sec.pairCode}</div>
          <div className="note">Waiting for the app…</div>
        </>
      )}
    </div>
  );
}

/* ----------------------------------------------------------- video interview */

/** Camera checks on the candidate's side of the video interview (no lockdown: they may need other windows). */
export function VideoIntegrity({ c, act }: { c: Candidate; act: Act }) {
  const getVideo = useCallback(() => document.querySelector<HTMLVideoElement>(".vself"), []);
  const report = useReporter(act, c.id, "video", getVideo);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const t = setInterval(() => {
      const v = getVideo();
      if (v && v.readyState >= 2 && v.videoWidth) {
        setOn(true);
        const label = (v.srcObject as MediaStream | null)?.getVideoTracks()[0]?.label ?? "";
        if (VIRTUAL_CAM.test(label)) report("virtual_camera", label);
        clearInterval(t);
      }
    }, 1000);
    return () => clearInterval(t);
  }, [getVideo, report]);
  useLockdown(on, report, { fullscreen: false, block: false });
  const face = useFaceWatch({ on, armed: true, getVideo, report });
  if (!on) return null;
  return (
    <div className="note" style={{ marginTop: 6 }}>
      <i className="ti ti-shield-check" /> Camera checks on{face.model === "ready" ? ` · ${face.faces === 1 ? "you're in view" : face.faces === 0 ? "we can't see your face" : "more than one face in view"}` : ""}. Nothing is recorded.
    </div>
  );
}

/* ------------------------------------------------------- timeline for reviewers */

export function IntegrityTimeline({ c, phase, max = 30 }: { c: Candidate; phase?: ProctorPhase; max?: number }) {
  const p = c.proctor;
  if (!p) return <p className="note">No integrity monitoring for this candidate.</p>;
  const ev = p.events.filter((e) => !phase || e.phase === phase).slice(-max).reverse();
  return (
    <div className="ptl">
      {ev.map((e, i) => (
        <div key={i} className="ptl-row">
          <i className={`ti ${PK[e.kind].icon}`} />
          <div style={{ flex: 1 }}>
            <b>{PK[e.kind].label}</b>
            {e.detail && <span className="note"> · {e.detail}</span>}
            <div className="note">{new Date(e.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })} · {PK[e.kind].hint}</div>
          </div>
          {e.snap && <img src={e.snap} alt="" className="ptl-snap" />}
        </div>
      ))}
      {!ev.length && <p className="note">No signals{phase ? " in this step" : ""}.</p>}
    </div>
  );
}

/** Signal counts per step: skills check, coding task, video interview. */
export function PhaseCounts({ c }: { c: Candidate }) {
  const p = c.proctor;
  if (!p) return null;
  const phases = (Object.keys(PHASE_LABEL) as ProctorPhase[]).filter((ph) => p.byPhase[ph]);
  return (
    <div style={{ margin: "8px 0" }}>
      {p.declined && <div className="note">Chose the no-camera route for the tests.</div>}
      {c.secure?.pairedAt && (
        <div className="note">
          <i className="ti ti-device-desktop-check" /> Recorem Secure on {c.secure.device?.os ?? "Windows"} ({c.secure.device?.host}) · {c.secure.exitedAt ? "closed by the candidate" : c.secure.lastSeenAt && Date.now() - c.secure.lastSeenAt < 20_000 ? "locked now" : "last check " + new Date(c.secure.lastSeenAt ?? 0).toLocaleTimeString()}
          {c.secure.closed.length > 0 && <> · closed first: {c.secure.closed.join(", ")}</>}
          {c.secure.open.length > 0 && <> · <b>still running: {c.secure.open.map((x) => x.name).join(", ")}</b></>}
        </div>
      )}
      {p.env && (
        <div className="note">
          Camera: {p.env.camera}
          {p.env.virtualCam ? " (virtual camera software)" : ""} · screens: {p.env.screens}{p.env.faceModel || (Object.keys(PK) as (keyof typeof PK)[]).some((k) => PK[k].camera && p.counts[k]) ? " · face checks: on" : ""}
        </div>
      )}
      {phases.map((ph) => (
        <div key={ph} style={{ fontSize: 12.5, marginTop: 4 }}>
          <b>{PHASE_LABEL[ph]}</b> ({integrityTotal(p.byPhase[ph])}):{" "}
          {(Object.entries(p.byPhase[ph] ?? {}) as [ProctorKind, number][]).map(([k, n]) => `${PK[k].label.toLowerCase()} ×${n}`).join(", ")}
        </div>
      ))}
      {!phases.length && <div className="note">No signals so far.</div>}
    </div>
  );
}
