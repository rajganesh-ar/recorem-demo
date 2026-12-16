"use client";
import { use, useEffect, useRef, useState } from "react";
import { useDemo } from "@/lib/client";
import type { Candidate, DemoState, Job } from "@/lib/types";
import { CallTimer, Loading, ModeBanner, QR, Toasts, Transcript } from "@/components/ui";
import { PhoneNotify } from "@/components/Live";
import { runTests } from "@/lib/runTests";
import { Proctored } from "@/components/Integrity";

const T = {
  en: { jobs: "Open jobs", apply: "Apply", name: "Full name", phone: "Mobile number", consent: "I agree that Recorem's AI interviewer, Ava, may call me now for a 7-minute interview. The call is recorded and transcribed. A person reviews every decision, and I can ask for a human at any time.", calling: "Ava from Recorem is calling you now", answer: "Answer your phone. Ava will introduce herself as an AI and ask if it's a good time." },
  es: { jobs: "Empleos", apply: "Aplicar", name: "Nombre completo", phone: "Número de celular", consent: "Acepto que Ava, la entrevistadora de IA de Recorem, me llame ahora para una entrevista de 7 minutos. La llamada se graba y se transcribe. Una persona revisa cada decisión y puedo pedir hablar con una persona en cualquier momento.", calling: "Ava de Recorem te está llamando", answer: "Contesta tu teléfono. Ava se presentará como IA y te preguntará si es buen momento." },
};

export default function CandidatePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const { state, modes, error, act } = useDemo(code, 1000, "candidate");
  const key = `recorem-cand-${code}`;
  const [cid, setCid] = useState<string | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  useEffect(() => {
    // opened by the Recorem Secure desktop app: ?cid=…&secure=1
    const q = new URLSearchParams(location.search);
    const fromApp = q.get("cid");
    if (fromApp) localStorage.setItem(key, fromApp);
    if (q.get("secure") === "1") sessionStorage.setItem("recorem-secure", "1");
    setCid(fromApp ?? localStorage.getItem(key));
  }, [key]);
  if (!state) return <Loading />;
  const me = state.candidates.find((c) => c.id === cid);
  const clear = () => {
    localStorage.removeItem(key);
    setCid(null);
    setJobId(null);
  };
  return (
    <div style={{ background: "#E9EBF0", minHeight: "100dvh" }}>
      <div className="mob">
        <div className="mhdr" style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <img src="/logo-dark.svg" alt="Recorem" style={{ height: 20 }} />
          {me ? (
            <button className="btn sm" onClick={clear}>
              Start over
            </button>
          ) : (
            <span className="note">Jobs</span>
          )}
        </div>
        <ModeBanner modes={modes} error={error} />
        {me && <PhoneNotify c={me} employer={state.jobs.find((j) => j.id === me.jobId)?.employer ?? "the employer"} />}
        {me && <Toasts s={state} match={(e) => e.candidateId === me.id && e.actor !== "Candidate" && !e.text.startsWith("Simulated")} />}
        <div className="mbody">
          {me ? (
            <Journey s={state} c={me} act={act} code={code} />
          ) : jobId ? (
            <Apply
              job={state.jobs.find((j) => j.id === jobId)!}
              back={() => setJobId(null)}
              submit={async (name, phone, language, training) => {
                const r = await act({ type: "apply", jobId, name, phone, language, consent: true, training });
                if (r.candidateId) {
                  localStorage.setItem(key, r.candidateId);
                  setCid(r.candidateId);
                }
              }}
            />
          ) : (
            <JobList
              s={state}
              pick={setJobId}
              resume={(id) => {
                localStorage.setItem(key, id);
                setCid(id);
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function JobList({ s, pick, resume }: { s: DemoState; pick: (id: string) => void; resume: (id: string) => void }) {
  const open = s.jobs.filter((j) => j.status === "published");
  const mine = s.candidates.filter((c) => !c.sample && !c.auto).slice(0, 4);
  return (
    <>
      <h1>Open jobs near Dallas–Fort Worth</h1>
      <p>Apply in 1 minute. You'll get a short AI phone interview right away, then a skills check. A person reviews every decision.</p>
      {open.map((j) => (
        <button key={j.id} className="jobcard" onClick={() => pick(j.id)}>
          <b>{j.title}</b>
          <span>
            {j.employer} · {j.location} · {j.pay}
          </span>
          <div style={{ marginTop: 6, display: "flex", gap: 6, flexWrap: "wrap" }}>
            <span className="chip acc">
              <i className="ti ti-phone-call" /> AI interview
            </span>
            {j.blueprint?.languages.includes("es") && <span className="chip info">English o Español</span>}
            {j.steps.some((x) => x.type === "practical_centre") && <span className="chip">Practical at a test centre</span>}
          </div>
        </button>
      ))}
      {!open.length && <div className="empty">No jobs published yet. The employer is drafting one now.</div>}
      {mine.length > 0 && (
        <div className="handoff">
          <b><i className="ti ti-devices" /> Applied on your phone? Continue here</b>
          <div className="note">Do the skills check, coding task or video interview on a laptop. (Demo shortcut: the real app sends a sign-in link to your phone.)</div>
          {mine.map((c) => (
            <button key={c.id} className="btn sm" onClick={() => resume(c.id)}>
              Continue as {c.name}
            </button>
          ))}
        </div>
      )}
      <p className="note" style={{ marginTop: 14 }}>Demo: all employers are fictional.</p>
    </>
  );
}

/** Expert interviews for software roles are booked as a video call rather than a centre visit. */
const isVideo = (centre: string) => /video/i.test(centre);

const INDIA = /india|chennai|bengaluru|bangalore|mumbai|delhi|hyderabad|pune|kolkata|kochi|coimbatore|noida|gurgaon|gurugram/i;

/** "+919342198457" → "+91 93421 98457"; "+12145550100" → "+1 214 555 0100". */
function fmtPhone(p: string) {
  const d = p.replace(/\D/g, "");
  if (d.startsWith("91") && d.length === 12) return `+91 ${d.slice(2, 7)} ${d.slice(7)}`;
  if (d.startsWith("1") && d.length === 11) return `+1 ${d.slice(1, 4)} ${d.slice(4, 7)} ${d.slice(7)}`;
  return "+" + d;
}

function Apply({ job, back, submit }: { job: Job; back: () => void; submit: (name: string, phone: string, lang: "en" | "es", training: boolean) => Promise<void> }) {
  const bi = job.blueprint?.languages.includes("es");
  const [lang, setLang] = useState<"en" | "es">("en");
  const [name, setName] = useState("");
  // Start on the job's country so an India job doesn't default to +1.
  const jobIn = INDIA.test(job.location) ? "+91" : "+1";
  const [cc, setCc] = useState<"+1" | "+91">(jobIn);
  const [phone, setPhone] = useState("");
  // Full number: typed "+…" wins; otherwise country code + digits (drop a leading trunk 0, common in India).
  const typedIntl = phone.trim().startsWith("+");
  const local = phone.replace(/\D/g, "").replace(/^0+/, "");
  const full = typedIntl ? "+" + phone.replace(/\D/g, "") : `${cc}${local}`;
  // Exactly 10 local digits for both countries; Indian mobiles start with 6–9, US area codes with 2–9.
  const valid = typedIntl ? full.length >= 11 : local.length === 10 && (cc === "+91" ? /^[6-9]/.test(local) : /^[2-9]/.test(local));
  const mismatch = !typedIntl && cc !== jobIn;
  const [ok, setOk] = useState(false);
  const [train, setTrain] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const t = T[lang];
  return (
    <>
      <button className="btn sm" onClick={back}>
        <i className="ti ti-arrow-left" /> {t.jobs}
      </button>
      <h1 style={{ marginTop: 12 }}>{job.title}</h1>
      <p>
        {job.employer} · {job.location} · {job.pay}
      </p>
      {bi && (
        <div className="tog" style={{ marginBottom: 12 }}>
          <button className={lang === "en" ? "y" : ""} onClick={() => setLang("en")}>
            English
          </button>
          <button className={lang === "es" ? "y" : ""} onClick={() => setLang("es")}>
            Español
          </button>
        </div>
      )}
      <div className="lbl">{t.name}</div>
      <input className="in" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="Alex Rivera" />
      <div className="lbl" style={{ marginTop: 12 }}>{t.phone}</div>
      <div style={{ display: "flex", gap: 8 }}>
        <select className="in" style={{ width: 110, flex: "none" }} value={cc} onChange={(e) => setCc(e.target.value as "+1" | "+91")} aria-label="Country code">
          <option value="+1">🇺🇸 +1</option>
          <option value="+91">🇮🇳 +91</option>
        </select>
        <input className="in" style={{ flex: 1 }} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel-national" placeholder={cc === "+91" ? "98765 43210" : "214 555 0100"} />
      </div>
      {valid ? (
        <div className="callto">
          <i className="ti ti-phone-call" /> {lang === "es" ? "Ava llamará al" : "Ava will call"} <b>{fmtPhone(full)}</b>
        </div>
      ) : (
        <p className="note" style={{ marginTop: 4 }}>{lang === "es" ? "Elige el país y escribe tu número de 10 dígitos." : "Pick the country, then type your 10-digit number."}</p>
      )}
      {mismatch && (
        <div className="warnline">
          <i className="ti ti-alert-triangle" />{" "}
          {lang === "es"
            ? `Este empleo está en ${jobIn === "+91" ? "India" : "EE. UU."}. ¿Seguro que tu número es ${cc === "+1" ? "de EE. UU. (+1)" : "de India (+91)"}?`
            : `This job is in ${jobIn === "+91" ? "India" : "the US"}. Is your number really ${cc === "+1" ? "a US (+1)" : "an Indian (+91)"} number?`}
        </div>
      )}
      <label className="consent">
        <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />
        <span>{t.consent}</span>
      </label>
      <label className="consent" style={{ marginTop: 0 }}>
        <input type="checkbox" checked={train} onChange={(e) => setTrain(e.target.checked)} />
        <span>{lang === "es" ? "Opcional: Recorem puede usar mi entrevista para entrenar a Recorem AI. Puedo retirar este permiso en cualquier momento." : "Optional: Recorem may use my interview to help train Recorem AI. I can withdraw this at any time."}</span>
      </label>
      {err && <div className="err">{err}</div>}
      <button
        className="btn pri big"
        disabled={!ok || !name.trim() || !valid || busy}
        onClick={async () => {
          setBusy(true);
          setErr("");
          try {
            await submit(name, full, lang, train);
          } catch (e) {
            setErr((e as Error).message);
          }
          setBusy(false);
        }}
      >
        {busy ? "…" : t.apply}
      </button>
      <p className="note" style={{ marginTop: 10 }}>Prefer no AI call? Leave the box unticked and contact the employer directly. Saying no to either box never counts against you.</p>
    </>
  );
}

function Journey({ s, c, act, code }: { s: DemoState; c: Candidate; act: ReturnType<typeof useDemo>["act"]; code: string }) {
  const job = s.jobs.find((j) => j.id === c.jobId)!;
  const t = T[c.language];
  const st = c.call.status;
  if (c.offerAt) return <Record s={s} c={c} job={job} code={code} offer />;
  if (c.decision) return <Record s={s} c={c} job={job} code={code} />;
  if (["queued", "dialling", "in-progress", "processing", "none"].includes(st) && !c.callScore)
    return (
      <div style={{ textAlign: "center" }}>
        <div className="ring">
          <i className="ti ti-phone-call" />
        </div>
        <h1>{st === "in-progress" ? (c.language === "es" ? "En llamada con Ava" : "On the call with Ava") : st === "processing" ? "Saving your interview…" : t.calling}</h1>
        <p>{st === "in-progress" ? (c.call.mode === "mock" ? "Simulated call: the conversation plays below." : "Talk naturally. You can ask for a person at any time.") : t.answer}</p>
        {c.call.startedAt && <p className="mono"><CallTimer c={c} /></p>}
        {c.call.mode === "mock" && st === "in-progress" && (
          <div style={{ textAlign: "left", height: 340, display: "flex", flexDirection: "column" }}>
            <Transcript lines={c.call.transcript} live lang={c.language} />
          </div>
        )}
        <HumanAsk c={c} act={act} />
      </div>
    );
  if (st === "failed")
    return (
      <>
        <h1>We couldn't reach you</h1>
        <p>{c.call.error}</p>
        <p>The employer can call again from their console.</p>
      </>
    );
  if (!c.callScore)
    return (
      <div style={{ textAlign: "center", paddingTop: 30 }}>
        <i className="ti ti-loader-2 spin" style={{ fontSize: 40, color: "var(--acc)" }} />
        <h1>Thanks, {c.name.split(" ")[0]}</h1>
        <p>Your interview is saved. Your skills check link is on its way.</p>
      </div>
    );
  if (!c.assessment.submittedAt || (job.assessment?.coding && !c.coding?.submittedAt)) {
    const phase = !c.assessment.submittedAt ? "skills" : "coding";
    return (
      <Proctored c={c} phase={phase} act={act}>
        {phase === "skills" ? <Assess c={c} job={job} act={act} /> : <Coding c={c} job={job} act={act} />}
      </Proctored>
    );
  }
  if (!c.booking && job.assessment?.practical && job.steps.some((x) => x.type === "practical_centre" || x.type === "expert_interview")) return <Book c={c} job={job} act={act} />;
  return (
    <>
      <h1>You're all set</h1>
      {c.booking && isVideo(c.booking.centre) && !c.practical?.submittedAt && (
        <div className="card pad" style={{ marginBottom: 12 }}>
          <b><i className="ti ti-video" /> Video interview · {c.booking.slot}</b>
          <p style={{ fontSize: 14, margin: "6px 0 10px" }}>A senior interviewer talks with you about your own answers{c.coding ? " and code" : ""}. You'll take two quick identity photos first, with your consent.</p>
          <a className="btn pri big" href={`/s/${code}/video/${c.id}`} style={{ textDecoration: "none", display: "flex", justifyContent: "center" }}>
            {c.video?.candidateJoinedAt ? "Rejoin video interview" : "Join video interview"}
          </a>
        </div>
      )}
      {c.booking && !isVideo(c.booking.centre) && (
        <div className="card pad" style={{ textAlign: "center" }}>
          <div className="lbl">Show this at check-in</div>
          <QR text={c.booking.code} size={170} />
          <div className="mono" style={{ fontSize: 26, letterSpacing: ".25em", marginTop: 6 }}>{c.booking.code}</div>
          <p style={{ margin: "8px 0 0" }}>
            {c.booking.centre}
            <br />
            {c.booking.slot}
          </p>
          {c.booking.checkedInAt && <span className="chip ok">Checked in</span>}
          {c.practical?.submittedAt && <span className="chip ok" style={{ marginLeft: 6 }}>Practical done</span>}
        </div>
      )}
      <h2>Where you are</h2>
      <ul className="tl">
        <li className="done"><i className="ti ti-circle-check-filled" /> Phone interview</li>
        <li className="done"><i className="ti ti-circle-check-filled" /> Skills check ({c.assessment.correct}/{job.assessment?.questions.length})</li>
        <li className={c.practical?.submittedAt ? "done" : "now"}><i className={`ti ${c.practical?.submittedAt ? "ti-circle-check-filled" : "ti-clock"}`} /> {job.assessment?.practical.where}</li>
        <li className={c.practical?.submittedAt ? "now" : ""}><i className="ti ti-user-check" /> A Recorem reviewer decides</li>
      </ul>
      <p className="note">You'll see your feedback here, whatever the outcome.</p>
    </>
  );
}

function Assess({ c, job, act }: { c: Candidate; job: Job; act: ReturnType<typeof useDemo>["act"] }) {
  const a = job.assessment!;
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const t0 = useRef(Date.now());
  const started = !!c.assessment.startedAt;
  // Leaving the screen, copy and paste are handled by the surrounding <Proctored> lockdown.
  if (!started)
    return (
      <>
        <span className="chip ok"><i className="ti ti-message" /> New text from Recorem</span>
        <h1 style={{ marginTop: 10 }}>Your skills check</h1>
        <p>{a.intro}</p>
        <div className="card pad" style={{ marginBottom: 12 }}>
          <div className="kv">
            <dt>Interview</dt>
            <dd>Done · thank you</dd>
            <dt>Questions</dt>
            <dd>{a.questions.length}</dd>
            <dt>Time</dt>
            <dd>About {a.minutes} min, no timer</dd>
          </div>
        </div>
        <p className="note">{a.accommodationNote} Copy and paste are off during the test, and leaving the screen pauses it. These are signals for the reviewer, not penalties.</p>
        <button className="btn pri big" onClick={() => act({ type: "assess.start", candidateId: c.id })}>
          Start
        </button>
      </>
    );
  const q = a.questions[i];
  const last = i === a.questions.length - 1;
  return (
    <>
      <div className="note">
        Question {i + 1} of {a.questions.length}
      </div>
      <div className="bar" style={{ margin: "6px 0 14px" }}>
        <b style={{ width: `${((i + 1) / a.questions.length) * 100}%` }} />
      </div>
      <h2 style={{ marginTop: 0 }}>{q.prompt}</h2>
      {q.options.map((o, k) => (
        <button key={k} className={`opt ${pick === k ? "sel" : ""}`} onClick={() => setPick(k)}>
          <span className="rb" /> <span>{o}</span>
        </button>
      ))}
      <button
        className="btn pri big"
        disabled={pick == null}
        onClick={async () => {
          await act({ type: "assess.answer", candidateId: c.id, index: i, answer: pick!, secs: Math.round((Date.now() - t0.current) / 1000) });
          t0.current = Date.now();
          setPick(null);
          if (last) await act({ type: "assess.submit", candidateId: c.id });
          else setI(i + 1);
        }}
      >
        {last ? "Submit" : "Next"}
      </button>
    </>
  );
}

function Coding({ c, job, act }: { c: Candidate; job: Job; act: ReturnType<typeof useDemo>["act"] }) {
  const task = job.assessment!.coding!;
  const [code, setCode] = useState(c.coding?.code || task.starter);
  const [res, setRes] = useState(c.coding?.results ?? []);
  const [busy, setBusy] = useState(false);
  const run = async (submit: boolean) => {
    setBusy(true);
    const r = await runTests(task, code);
    setRes(r);
    await act({ type: "coding.save", candidateId: c.id, code, results: r, submit });
    setBusy(false);
  };
  const passed = res.filter((r) => r.ok).length;
  return (
    <>
      <span className="chip ok">Questions done · {c.assessment.correct}/{job.assessment!.questions.length}</span>
      <h1 style={{ marginTop: 10 }}>{task.title}</h1>
      <p>{task.prompt}</p>
      <textarea
        className="code"
        spellCheck={false}
        autoComplete="off"
        autoCorrect="off"
        data-own-text
        value={code}
        onChange={(e) => {
          const grew = e.target.value.length - code.length;
          // big chunk appearing at once without a paste (autotyper, drag, extension)
          if (grew > 80) act({ type: "proctor.event", candidateId: c.id, phase: "coding", kind: "large_insert", detail: `${grew} characters at once` }).catch(() => {});
          setCode(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Tab") {
            e.preventDefault();
            const t = e.currentTarget;
            const i = t.selectionStart;
            setCode(code.slice(0, i) + "  " + code.slice(t.selectionEnd));
            requestAnimationFrame(() => (t.selectionStart = t.selectionEnd = i + 2));
          }
        }}
      />
      <div style={{ display: "flex", gap: 8, margin: "10px 0" }}>
        <button className="btn" disabled={busy} onClick={() => run(false)}>
          <i className="ti ti-player-play" /> Run tests
        </button>
        <span style={{ flex: 1 }} />
        <button className="btn pri" disabled={busy || !res.length} onClick={() => run(true)}>
          Submit
        </button>
      </div>
      {res.length > 0 && (
        <div className="card pad">
          <b style={{ fontSize: 14, color: passed === res.length ? "var(--ok)" : "var(--warn)" }}>
            {passed}/{res.length} tests pass
          </b>
          {res.map((r) => (
            <div className="trow" key={r.name}>
              <i className={`ti ${r.ok ? "ti-check" : "ti-x"}`} style={{ color: r.ok ? "var(--ok)" : "var(--bad)" }} />
              <span>{r.name}</span>
              {!r.ok && <span className="note" style={{ marginLeft: "auto", maxWidth: "55%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>got {r.got}</span>}
            </div>
          ))}
        </div>
      )}
      <p className="note" style={{ marginTop: 10 }}>Tests run on your device. Pasting from outside the editor is off; copying and pasting within your own code works. In the video interview you'll be asked to explain this code.</p>
    </>
  );
}

function Book({ c, job, act }: { c: Candidate; job: Job; act: ReturnType<typeof useDemo>["act"] }) {
  const p = job.assessment!.practical;
  const expert = !job.steps.some((x) => x.type === "practical_centre");
  const centres = expert ? ["AI video interview with Ava (start now)", "Video call with a senior engineer"] : job.slug === "electrician" ? ["DFW Trades Academy, Dallas", "North Texas Electrical JATC, Irving"] : ["Recorem Partner Centre, Dallas (Medical District)", "Tarrant Skills Hub, Fort Worth"];
  const day = new Date(Date.now() + 86400000).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
  const slots = [`Today, in 15 minutes`, `${day}, 9:00 AM`, `${day}, 1:30 PM`];
  const [centre, setCentre] = useState(centres[0]);
  const [slot, setSlot] = useState(slots[0]);
  return (
    <>
      <span className="chip ok">Skills check done · {c.assessment.correct}/{job.assessment!.questions.length}</span>
      <h1 style={{ marginTop: 10 }}>Book your {expert ? "expert interview" : "practical"}</h1>
      <p>{p.title}</p>
      <div className="lbl">{expert ? "Where" : "Partner centre"}</div>
      {centres.map((x) => (
        <button key={x} className={`opt ${centre === x ? "sel" : ""}`} onClick={() => setCentre(x)}>
          <span className="rb" /> {x}
        </button>
      ))}
      <div className="lbl">Time</div>
      {slots.map((x) => (
        <button key={x} className={`opt ${slot === x ? "sel" : ""}`} onClick={() => setSlot(x)}>
          <span className="rb" /> {x}
        </button>
      ))}
      <button className="btn pri big" onClick={() => act({ type: "book", candidateId: c.id, centre, slot })}>
        Book
      </button>
    </>
  );
}

function Record({ s, c, job, code, offer }: { s: DemoState; c: Candidate; job: Job; code: string; offer?: boolean }) {
  const d = c.decision!;
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(location.origin), []);
  const out = d.outcome === "advance" ? "You're moving forward" : d.outcome === "human_interview" ? "Next: a conversation with the team" : "Not this time";
  return (
    <>
      {offer && (
        <div className="card pad" style={{ borderColor: "var(--ok)", background: "var(--ok-s)", marginBottom: 12 }}>
          <b style={{ color: "var(--ok)" }}><i className="ti ti-mail-check" /> Conditional offer from {job.employer}</b>
          <div style={{ fontSize: 14 }}>{job.title} · {job.pay}. Check your email to accept.</div>
        </div>
      )}
      <h1>{out}</h1>
      <p>{d.outcome === "not_now" ? d.reason : `Decided by ${d.by.split(" (")[0]}, a Recorem reviewer.`}</p>
      <div className="cred">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start" }}>
          <div>
            <div style={{ fontSize: 12, opacity: 0.85 }}>RECOREM VERIFIED</div>
            <b style={{ fontSize: 20 }}>{c.name}</b>
            <div style={{ fontSize: 13, opacity: 0.9 }}>{job.title}</div>
          </div>
          {origin && <QR text={`${origin}/s/${code}/record/${c.id}`} size={74} />}
        </div>
        {c.callScore && <div className="badge"><i className="ti ti-phone-check" /> AI phone interview · {c.callScore.overall}/100 · human reviewed</div>}
        {c.assessment.correct != null && <div className="badge"><i className="ti ti-checklist" /> Skills check · {c.assessment.correct}/{job.assessment?.questions.length}</div>}
        {c.practical?.submittedAt && <div className="badge"><i className="ti ti-building" /> {job.assessment?.practical.title.split("(")[0]} · observed by {c.practical.assessor.split(" (")[0]}</div>}
        {c.booking?.idPhoto && <div className="badge"><i className="ti ti-id" /> ID seen at centre (simulated check)</div>}
      </div>
      {c.callScore && (
        <>
          <h2>Your feedback</h2>
          <div className="lbl">What went well</div>
          <ul style={{ marginTop: 0 }}>{c.callScore.strengths.map((x) => <li key={x}>{x}</li>)}</ul>
          <div className="lbl">To work on</div>
          <ul style={{ marginTop: 0 }}>{c.callScore.growth.map((x) => <li key={x}>{x}</li>)}</ul>
        </>
      )}
      <p className="note">This record is yours. You can share it with any employer. {s.jobs.length > 1 && "No trust score and no criminal pass/fail badge, ever."}</p>
    </>
  );
}

function HumanAsk({ c, act }: { c: Candidate; act: ReturnType<typeof useDemo>["act"] }) {
  const es = c.language === "es";
  if (c.humanRequested)
    return (
      <div className="card" style={{ padding: 10, marginTop: 10, fontSize: 13, textAlign: "left" }}>
        <i className="ti ti-user-check" style={{ color: "var(--ok)" }} /> {es ? "Listo. Una persona del equipo de Recorem te contactará. Esto no cuenta en tu contra." : "Done. A person from the Recorem team will contact you. This doesn't count against you."}
      </div>
    );
  return (
    <button className="btn" style={{ marginTop: 10 }} onClick={() => act({ type: "human.request", candidateId: c.id })}>
      <i className="ti ti-user" /> {es ? "Prefiero hablar con una persona" : "I'd rather talk to a person"}
    </button>
  );
}
