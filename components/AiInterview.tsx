"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Candidate, Line } from "@/lib/types";
import type { useDemo } from "@/lib/client";
import { ago } from "@/lib/client";

type Act = ReturnType<typeof useDemo>["act"];

/* ---------------------------------------------------------------- captions */

type SR = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

/**
 * Live captions from this device's microphone (the browser's built-in speech recognition).
 * Works in Chrome, Edge and Safari. Final phrases go to `onFinal`.
 */
export function useLiveCaptions(on: boolean, onFinal: (text: string) => void, lang = "en-US") {
  const [state, setState] = useState<"off" | "on" | "unsupported" | "blocked">("off");
  const [partial, setPartial] = useState("");
  const cb = useRef(onFinal);
  cb.current = onFinal;
  useEffect(() => {
    if (!on) {
      setState("off");
      return;
    }
    const W = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
    const Ctor = W.SpeechRecognition ?? W.webkitSpeechRecognition;
    if (!Ctor) {
      setState("unsupported");
      return;
    }
    let stop = false;
    let rec: SR | null = null;
    const start = () => {
      rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = lang;
      rec.onresult = (e) => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) {
            const t = r[0].transcript.trim();
            if (t) cb.current(t);
          } else interim += r[0].transcript;
        }
        setPartial(interim);
      };
      rec.onerror = (e) => {
        if (e.error === "not-allowed" || e.error === "service-not-allowed") {
          stop = true;
          setState("blocked");
        }
      };
      rec.onend = () => {
        if (!stop) setTimeout(() => !stop && start(), 300);
      };
      try {
        rec.start();
        setState("on");
      } catch {
        /* already started */
      }
    };
    start();
    return () => {
      stop = true;
      try {
        rec?.stop();
      } catch {
        /* ignore */
      }
    };
  }, [on, lang]);
  return { state, partial };
}

/** Caption switch for one side of a human-led video interview. */
export function CaptionBar({ c, act, role }: { c: Candidate; act: Act; role: "agent" | "user" }) {
  const [on, setOn] = useState(true);
  const send = useCallback((text: string) => act({ type: "video.line", candidateId: c.id, role, text }).catch(() => {}), [act, c.id, role]);
  const cap = useLiveCaptions(on, send, c.language === "es" ? "es-US" : "en-US");
  return (
    <div className="capbar">
      <button className={`btn sm ${on ? "pri" : ""}`} onClick={() => setOn(!on)}>
        <i className={`ti ${on ? "ti-text-recognition" : "ti-text-recognition"}`} /> Live captions {on ? "on" : "off"}
      </button>
      <span className="note">
        {cap.state === "unsupported"
          ? "This browser can't do live captions. Chrome, Edge or Safari can."
          : cap.state === "blocked"
            ? "Microphone blocked for captions."
            : cap.state === "on"
              ? cap.partial || (role === "user" ? "Your words are transcribed for the interviewer." : "Your questions are transcribed for the assistant.")
              : "Captions off."}
      </span>
    </div>
  );
}

/* --------------------------------------------------------- Ava on video */

type Start = { mode: "real"; signedUrl: string; prompt: string; firstMessage: string; language: string } | { mode: "mock"; firstMessage: string; questions: { q: string; why: string }[] };

/** Candidate side: Ava runs the interview by voice while the candidate's camera and integrity checks stay on. */
export function AiInterviewer({ code, c, act }: { code: string; c: Candidate; act: Act }) {
  const v = c.video;
  const done = v?.ai?.status === "done";
  const [phase, setPhase] = useState<"ready" | "connecting" | "live" | "ended">(v?.ai?.status === "live" ? "ready" : done ? "ended" : "ready");
  const [talk, setTalk] = useState<"speaking" | "listening">("listening");
  const [err, setErr] = useState("");
  const [mock, setMock] = useState<{ qs: { q: string }[]; i: number } | null>(null);
  const conv = useRef<{ endSession(): Promise<void>; getId(): string } | null>(null);
  const ended = useRef(false);
  const cam = useRef<HTMLVideoElement>(null);
  const tx = useRef<HTMLDivElement>(null);

  // candidate camera (video only; the voice service opens the microphone itself)
  useEffect(() => {
    let s: MediaStream | null = null;
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 } }, audio: false })
      .then((m) => {
        s = m;
        if (cam.current) cam.current.srcObject = m;
      })
      .catch(() => setErr("Camera blocked. Allow camera access in the address bar, then reload."));
    return () => s?.getTracks().forEach((t) => t.stop());
  }, []);
  useEffect(() => {
    tx.current?.scrollTo({ top: tx.current.scrollHeight, behavior: "smooth" });
  }, [v?.transcript?.length]);

  const line = useCallback((role: "agent" | "user", text: string) => act({ type: "video.line", candidateId: c.id, role, text }).catch(() => {}), [act, c.id]);

  const finish = useCallback(
    async (reason?: string) => {
      if (ended.current) return;
      ended.current = true;
      const id = conv.current?.getId?.() ?? null;
      try {
        await conv.current?.endSession();
      } catch {
        /* already closed */
      }
      window.speechSynthesis?.cancel();
      setPhase("ended");
      await act({ type: "aivideo.end", candidateId: c.id, conversationId: id, reason }).catch(() => {});
    },
    [act, c.id],
  );
  useEffect(() => () => void conv.current?.endSession().catch(() => {}), []);

  // simulated Ava: the browser reads the questions aloud; captions pick up the answers
  const say = (text: string) => {
    line("agent", text);
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1;
    setTalk("speaking");
    // some browsers never fire onend (or have no voices): fall back to an estimate of the speaking time
    const est = setTimeout(() => setTalk("listening"), 1500 + text.split(/\s+/).length * 400);
    u.onend = () => {
      clearTimeout(est);
      setTalk("listening");
    };
    window.speechSynthesis?.speak(u);
  };
  const mockCaps = useLiveCaptions(phase === "live" && !!mock && talk === "listening", (t) => line("user", t), c.language === "es" ? "es-US" : "en-US");

  const start = async () => {
    setErr("");
    setPhase("connecting");
    ended.current = false;
    try {
      const r = await fetch(`/api/s/${code}/ai-interview`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ candidateId: c.id }) });
      const j = (await r.json()) as Start & { error?: string };
      if (!r.ok) throw new Error(j.error ?? "Could not start");
      if (j.mode === "mock") {
        setMock({ qs: j.questions, i: -1 });
        setPhase("live");
        say(j.firstMessage);
        return;
      }
      const { Conversation } = await import("@elevenlabs/client");
      const session = await Conversation.startSession({
        signedUrl: j.signedUrl,
        connectionType: "websocket",
        overrides: { agent: { prompt: { prompt: j.prompt }, firstMessage: j.firstMessage, language: j.language as "en" } },
        onMessage: (m: { message: string; role: "user" | "agent" }) => line(m.role === "agent" ? "agent" : "user", m.message),
        onModeChange: (p: { mode: "speaking" | "listening" }) => setTalk(p.mode),
        onDisconnect: () => finish("conversation closed"),
        onError: (msg: string) => setErr(msg),
      });
      conv.current = session as unknown as { endSession(): Promise<void>; getId(): string };
      setPhase("live");
      fetch(`/api/s/${code}/ai-interview`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ candidateId: c.id, conversationId: session.getId() }) }).catch(() => {});
    } catch (e) {
      setErr((e as Error).message || "Microphone blocked. Allow microphone access, then try again.");
      setPhase("ready");
    }
  };

  const nextMock = () => {
    if (!mock) return;
    const i = mock.i + 1;
    if (i < mock.qs.length) {
      setMock({ ...mock, i });
      say(mock.qs[i].q);
    } else {
      say("Thank you, that's all my questions. A person reviews every decision, and you'll see feedback in the app.");
      setTimeout(() => finish("all questions asked"), 4000);
    }
  };

  const lines: Line[] = (v?.transcript ?? []).slice(-8);
  return (
    <div>
      <div className="vroom">
        <div className="vmain">
          <div className={`ava-stage ${phase === "live" ? talk : ""}`}>
            <div className="ava-orb">
              <span>A</span>
            </div>
            <div className="ava-name">Ava · AI interviewer</div>
            <div className="ava-state">{phase === "live" ? (talk === "speaking" ? "Speaking…" : "Listening…") : phase === "connecting" ? "Connecting…" : phase === "ended" ? "Interview finished" : "Ready when you are"}</div>
          </div>
          <video ref={cam} className="vself" autoPlay playsInline muted />
          <span className={`chip ${v?.ai?.mode === "mock" || mock ? "warn" : "ok"} vbadge`}>{mock ? "Simulated voice" : "AI interviewer"}</span>
        </div>
        {lines.length > 0 && (
          <div className="caps" ref={tx}>
            {lines.map((l, i) => (
              <div key={i} className={l.role === "agent" ? "ca" : "cu"}>
                <b>{l.role === "agent" ? "Ava" : "You"}:</b> {l.text}
              </div>
            ))}
            {mock && mockCaps.partial && <div className="cu partial">{mockCaps.partial}</div>}
          </div>
        )}
        {err && <div className="err">{err}</div>}
        <div className="vctl">
          {phase === "ready" && (
            <button className="btn pri" onClick={start}>
              <i className="ti ti-player-play" /> Start the interview with Ava
            </button>
          )}
          {phase === "live" && mock && (
            <button className="btn pri" disabled={talk === "speaking"} onClick={nextMock}>
              {mock.i < 0 ? "I'm ready" : mock.i < mock.qs.length - 1 ? "I've answered: next question" : "I've answered: finish"}
            </button>
          )}
          <span style={{ flex: 1 }} />
          {phase === "live" && (
            <button className="btn bad" onClick={() => finish("ended by candidate")}>
              <i className="ti ti-phone-off" /> End interview
            </button>
          )}
        </div>
      </div>
      {phase === "ended" && (
        <div className="card pad" style={{ marginTop: 12 }}>
          <b><i className="ti ti-circle-check" /> Thanks, your interview is saved</b>
          <p style={{ fontSize: 14, margin: "6px 0 0" }}>Recorem AI scores it against the questions, and a person reviews every decision. You'll see feedback in the app.</p>
        </div>
      )}
      <button className="btn sm" style={{ marginTop: 10 }} disabled={c.humanRequested} onClick={() => act({ type: "human.request", candidateId: c.id }).catch(() => {})}>
        <i className="ti ti-user" /> {c.humanRequested ? "A person will contact you" : "I'd rather talk to a person"}
      </button>
      {mock && <p className="note">Simulated voice: the browser reads Ava's questions and captions your answers. With the voice service connected, Ava talks with you live.</p>}
    </div>
  );
}

/* ------------------------------------------------ assistant for interviewers */

const COV = { covered: ["ok", "ti-circle-check", "Covered"], partial: ["warn", "ti-circle-half-2", "Partly"], not_yet: ["", "ti-circle-dashed", "Not yet"] } as const;

/** Recorem AI assistant panel for a human interviewer. Refreshes itself while the transcript grows. */
export function Copilot({ code, c }: { code: string; c: Candidate }) {
  const v = c.video;
  const note = v?.copilot;
  const n = v?.transcript?.length ?? 0;
  const [auto, setAuto] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const tx = useRef<HTMLDivElement>(null);
  const refresh = useCallback(async () => {
    setBusy(true);
    setErr("");
    const r = await fetch(`/api/s/${code}/copilot`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ candidateId: c.id }) });
    if (!r.ok) setErr((await r.json().catch(() => ({}))).error ?? "Error");
    setBusy(false);
  }, [code, c.id]);
  // refresh every 25 s when there are at least 3 new lines
  const last = useRef(0);
  useEffect(() => {
    if (!auto) return;
    const t = setInterval(() => {
      if (busy || Date.now() - last.current < 25_000) return;
      if (n - (note?.lines ?? 0) >= 3) {
        last.current = Date.now();
        refresh();
      }
    }, 3000);
    return () => clearInterval(t);
  }, [auto, busy, n, note?.lines, refresh]);
  useEffect(() => {
    tx.current?.scrollTo({ top: tx.current.scrollHeight, behavior: "smooth" });
  }, [n]);
  return (
    <div className="card pad copilot">
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <b><i className="ti ti-sparkles" /> Recorem AI assistant</b>
        <span style={{ flex: 1 }} />
        <label className="note" style={{ display: "flex", gap: 4, alignItems: "center" }}>
          <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> auto
        </label>
        <button className="btn sm" disabled={busy} onClick={refresh}>
          {busy || v?.copilotStatus === "running" ? <i className="ti ti-loader-2 spin" /> : <i className="ti ti-refresh" />} Update
        </button>
      </div>
      <div className="note">Reads the live transcript and the candidate's earlier answers{c.coding ? " and code" : ""}. Suggestions only; you lead the interview, and a reviewer decides.</div>
      <div className="lbl" style={{ marginTop: 8 }}>Live transcript ({n} lines)</div>
      <div className="minitx scroll" ref={tx}>
        {(v?.transcript ?? []).slice(-40).map((l, i) => (
          <div key={i} className={l.role === "agent" ? "ca" : "cu"}>
            <b>{l.role === "agent" ? (v?.mode === "ai" ? "Ava" : "You") : c.name.split(" ")[0]}:</b> {l.text}
          </div>
        ))}
        {!n && <div className="note">Waiting for speech. Both sides need live captions on.</div>}
      </div>
      {note ? (
        <>
          {note.checks.length > 0 && (
            <>
              <div className="lbl" style={{ marginTop: 10 }}>Worth checking</div>
              {note.checks.map((k, i) => (
                <div key={i} className="cpcheck">
                  <div><b>Said:</b> {k.said}</div>
                  <div><b>Earlier:</b> {k.earlier}</div>
                  <div className="ask"><i className="ti ti-message-question" /> {k.ask}</div>
                </div>
              ))}
            </>
          )}
          <div className="lbl" style={{ marginTop: 10 }}>Ask next</div>
          <ol className="fq">
            {note.next.map((x, i) => (
              <li key={i}>
                {x.q}
                <div className="note">{x.why}</div>
              </li>
            ))}
          </ol>
          <div className="lbl">Coverage</div>
          {note.coverage.map((x, i) => (
            <div key={i} className="cov">
              <span className={`chip ${COV[x.status][0]}`}>
                <i className={`ti ${COV[x.status][1]}`} /> {COV[x.status][2]}
              </span>
              <div>
                <div style={{ fontSize: 13 }}>{x.topic}</div>
                <div className="note">{x.note}</div>
              </div>
            </div>
          ))}
          <p style={{ fontSize: 13, marginBottom: 0 }}>{note.summary}</p>
          <div className="note">{note.by === "claude" ? "Recorem AI" : "Recorem AI (simulated)"} · {ago(note.at)} · read {note.lines} lines</div>
        </>
      ) : (
        <p className="note" style={{ marginTop: 8 }}>Suggestions appear once the conversation starts{auto ? " (updates by itself)" : ""}.</p>
      )}
      {err && <div className="err">{err}</div>}
    </div>
  );
}
