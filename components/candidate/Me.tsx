"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { act, load, Lost, tell, type View } from "./api";
import { Badge } from "./Badge";
import { CopyLink, Foot, Gone, Icon, Logo, Prose } from "./bits";
import { Check } from "./Check";
import { Booked, Hands } from "./Hands";
import { day, look, start, when } from "./look";
import { Talk } from "./Talk";
import "./candidate.css";

type Open = "" | "talk" | "check" | "hands";
const EVERY = 5000;

/** A candidate's own page: what to do next, where they are, messages, and their choices. */
export function Me({ code }: { code: string }) {
  const [v, setV] = useState<View | null>(null);
  const [lost, setLost] = useState<"" | "gone" | "net" | "erased">("");
  const [open, setOpen] = useState<Open>("");
  const [err, setErr] = useState("");
  const latest = useRef(0);
  const gone = useRef(false);
  const refresh = useCallback(async () => {
    const me = ++latest.current;
    try {
      const x = await load(code);
      if (me === latest.current) { setV(x); setLost(""); }
    } catch (e) {
      if (me !== latest.current) return;
      if (e instanceof Lost) { gone.current = true; setLost((l) => l || "gone"); }
      else setLost((l) => l || "net");
    }
  }, [code]);
  useEffect(() => {
    // The Recorem Secure desktop app opens this page itself.
    if (new URLSearchParams(location.search).get("secure") === "1") sessionStorage.setItem("recorem-secure", "1");
    let off = false;
    let t: ReturnType<typeof setTimeout>;
    // The first load always happens, even in a background tab; after that a hidden page waits until it's looked at again.
    const run = async (first?: boolean) => { if (first || !document.hidden) await refresh(); clearTimeout(t); if (!off && !gone.current) t = setTimeout(run, EVERY); };
    const back = () => { if (!document.hidden && !gone.current) void refresh(); };
    document.addEventListener("visibilitychange", back);
    void run(true);
    return () => { off = true; clearTimeout(t); document.removeEventListener("visibilitychange", back); };
  }, [refresh]);
  /** Does something, then shows the new state. */
  const run = async (f: () => Promise<unknown>) => {
    setErr("");
    try { await f(); await refresh(); return true; } catch (e) { setErr((e as Error).message); return false; }
  };
  const shut = () => { setOpen(""); void refresh(); scrollTo({ top: 0 }); };

  if (lost === "erased") return <div className="k"><Gone title="Your details are deleted"><p>This page and everything you sent for this job are gone. You can apply again at any time.</p><a className="k-btn pri" href="/careers">See open jobs</a></Gone><Foot /></div>;
  if (lost === "gone") return <div className="k"><Gone title="We can't find this page"><p>Check that you opened the full link. It may also have been deleted at the candidate's request.</p><a className="k-btn pri" href="/careers">See open jobs</a></Gone><Foot /></div>;
  if (!v) return <div className="k"><div className="k-wrap" aria-busy={!lost}>{lost ? <Gone title="We couldn't open your page"><p>Check your connection. We'll keep trying.</p><button className="k-btn pri" onClick={refresh}>Try again</button></Gone> : <><div className="k-sk" style={{ height: 60, marginTop: 24 }} /><div className="k-sk" style={{ height: 240, marginTop: 20 }} /></>}</div></div>;

  const c = v.client;
  const p = v.state.candidates[0];
  const done = v.path.filter((h) => h.state === "done").length;
  const msgs = v.app.messages;
  const fresh = msgs.at(-1)?.from !== "candidate" ? msgs.at(-1) : undefined;
  const over = !!v.app.withdrawn || ["rejected", "hired"].includes(v.app.stage);
  return (
    <div className="k" style={look(c.color)}>
      {open === "talk" && <Talk code={code} v={v} close={shut} next={() => { setOpen(""); void refresh(); }} />}
      {open === "check" && <Check code={code} v={v} refresh={refresh} close={shut} />}
      {open === "hands" && <Hands v={v} book={(centre, slot) => run(() => act(code, { type: "book", candidateId: p.id, centre, slot }))} close={shut} err={err} />}
      <header className="k-bar"><div className="k-wrap"><div className="k-brand plain"><Logo name={c.name} logo={c.logo} /><b>{c.name}</b></div><MyLink email={v.me.email} title={v.job.title} /></div></header>
      <main className="k-wrap k-me">
        <h1>Hi {v.me.first}</h1>
        <p className="k-lead">Your application for <b>{v.job.title}</b>{v.job.location && `, ${v.job.location}`}</p>
        {v.me.sample && <p className="k-note"><Icon n="info-circle" /> This is a made-up person, shown as an example.</p>}
        {lost === "net" && <p className="k-note warn" role="status"><Icon n="wifi-off" /> You're offline. We'll update this page when you're back.</p>}
        {err && !open && <p className="k-note bad" role="alert"><Icon n="alert-circle" /> {err}</p>}
        <div className="k-cols">
          <div>
            <Next v={v} code={code} open={setOpen} run={run} />
            {fresh && <a className="k-newmsg" href="#messages"><Icon n="message-circle" /><span><b>{fresh.name || "Recorem"} wrote to you</b><small>{fresh.text.slice(0, 90)}{fresh.text.length > 90 && "…"}</small></span><Icon n="chevron-down" /></a>}
            <section className="k-path" aria-label="Your progress">
              <div className="k-listhead"><h2>Your progress</h2><span>{done} of {v.path.length} done</span></div>
              <div className="k-meter" role="img" aria-label={`${done} of ${v.path.length} steps done`}>{v.path.map((h) => <i key={h.key} className={h.state} />)}</div>
              <ol className="k-steps">{v.path.map((h, i) => (
                <li key={h.key} className={over && h.state !== "done" ? "todo" : h.state} aria-current={h.state === "now" && !over ? "step" : undefined}>
                  <span className="n">{h.state === "done" ? <Icon n="check" /> : i + 1}</span>
                  <div><b>{h.name}</b><em>{h.state === "done" ? "Done" : over ? "" : h.who === "you" ? "You" : h.who === "employer" ? c.name : h.who}</em>{h.state !== "done" && !over && <p>{h.text}</p>}</div>
                </li>))}
              </ol>
            </section>
            {(v.app.feedback || (["interview", "offer", "hired", "rejected"].includes(v.app.stage) && !!v.talk.strengths.length)) && <Feedback v={v} />}
            <Messages v={v} send={(text) => run(() => tell(code, "message", { text }))} />
          </div>
          <aside className="k-side">
            {v.app.verified && <section className="k-card"><h2>Your verified results</h2><Badge verified={v.app.verified} role={v.job.title} href={v.app.share ? `/me/verified/${v.app.share}` : undefined} /><Share v={v} set={(on) => run(() => tell(code, "share", { on }))} /></section>}
            {!over && <Person asked={p.humanRequested} ask={() => run(() => act(code, { type: "human.request", candidateId: p.id }))} />}
            <details className="k-card k-fold"><summary>About the job <Icon n="chevron-down" /></summary><dl className="k-key">{v.job.pay && <div><dt>Pay</dt><dd>{v.job.pay}</dd></div>}{v.job.kind && <div><dt>Type</dt><dd>{v.job.kind}</dd></div>}<div><dt>Applied</dt><dd>{day(v.app.at)}</dd></div></dl><Prose text={v.job.jd} /></details>
            <Yours v={v} over={over} withdraw={() => run(() => tell(code, "withdraw"))} erase={async () => { setErr(""); try { await tell(code, "erase", { sure: true }); latest.current++; setLost("erased"); } catch (e) { setErr((e as Error).message); } }} />
          </aside>
        </div>
      </main>
      <Foot>A person makes every decision about your application.</Foot>
    </div>
  );
}

/* ---------------------------------------------------------------- what to do now */

function Next({ v, code, open, run }: { v: View; code: string; open: (o: Open) => void; run: (f: () => Promise<unknown>) => Promise<boolean> }) {
  const { app, client: c, job, talk } = v;
  const p = v.state.candidates[0];
  const now = v.path.find((h) => h.state === "now")?.key;
  const card = (icon: string, title: string, body: ReactNode, more?: ReactNode, tone = "") => <section className={`k-next ${tone}`} aria-label="Your next step"><Icon n={icon} /><div><h2>{title}</h2>{body}{more}</div></section>;
  if (app.withdrawn) return card("logout", "You withdrew from this job", <p>That was on {day(app.withdrawn)}. Nothing more will happen with this application.</p>, <a className="k-btn" href={`/careers/${c.id}`}>See other jobs</a>, "calm");
  if (app.stage === "rejected") return card("mail", `${c.name} isn't going ahead this time`, <p>A person made this decision{app.stageAt ? ` on ${day(app.stageAt)}` : ""}. Thank you for the time you gave it.</p>, <a className="k-btn" href={`/careers/${c.id}`}>See other jobs</a>, "calm");
  if (app.stage === "hired") return card("confetti", "You got the job", <p>Congratulations. {c.name} will contact you about your first day{app.offer?.start ? `, ${start(app.offer.start)}` : ""}.</p>, null, "good");
  if (app.offer && !app.offer.answer) return <OfferCard v={v} run={run} code={code} />;
  if (app.offer?.answer === "declined") return card("mail", "You declined the offer", <p>We've told {c.name}. You can still send them a message below.</p>, null, "calm");
  if (app.meet) return <Meeting v={v} run={run} code={code} />;
  if (v.me.sample) return card("player-play", "Example application", <p>Made-up people move through the steps by themselves.</p>, null, "calm");
  if (now === "talk") {
    if (p.call.status === "done") return card("clock", "Your interview is saved", <p>We're still checking it. You don't need to do anything.</p>, null, "calm");
    const live = talk.status === "live";
    return card("microphone", live ? "Carry on with Ava" : "Talk to Ava", <p>{live ? "Your interview is still open. You'll pick up where you stopped." : `Ava is Recorem's AI interviewer. She asks ${talk.of} short questions, about ${talk.minutes} minutes. Speak or type, whichever you prefer.`}</p>, <><button className="k-btn pri lg" onClick={() => open("talk")}>{live ? "Continue the interview" : "Start the interview"}</button>{p.humanRequested && <p className="k-hint">You asked for a person. Someone from Recorem will contact you, so you can also wait.</p>}</>);
  }
  if (now === "check") {
    const a = v.state.jobs[0].assessment;
    const code2 = !!p.assessment.submittedAt;
    return card(code2 ? "code" : "checklist", code2 ? "One small coding task" : p.assessment.startedAt ? "Finish your skills check" : "Take the skills check", <p>{code2 ? "Easier on a laptop. You can open this page there with your link." : `${a?.questions.length ?? "A few"} short work situations. Take the time you need, there's no timer.`}</p>, <button className="k-btn pri lg" onClick={() => open("check")}>{code2 ? "Open the task" : p.assessment.startedAt ? "Continue" : "Start the skills check"}</button>);
  }
  if (now === "hands") {
    if (p.booking) return <Booked v={v} code={code} change={() => open("hands")} />;
    const centre = v.state.jobs[0].steps.some((s) => s.type === "practical_centre");
    return card(centre ? "tool" : "video", centre ? "Book your hands-on practical" : "Book your video interview", <p>{centre ? "A set task at a partner test centre. Choose a time that suits you." : "A conversation about your own work. Choose a time that suits you."}</p>, <button className="k-btn pri lg" onClick={() => open("hands")}>Choose a time</button>);
  }
  if (now === "review") return card("user-check", "Nothing to do right now", <p>A person at Recorem is reading your answers. This usually takes one working day, and the result shows here.</p>, null, "calm");
  return card("calendar", `${c.name} has your results`, <p>They'll offer you a few interview times here. Check back, or send them a message below.</p>, null, "calm");
}

function OfferCard({ v, code, run }: { v: View; code: string; run: (f: () => Promise<unknown>) => Promise<boolean> }) {
  const o = v.app.offer!;
  const [ask, setAsk] = useState<"" | "accepted" | "declined">("");
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const late = !!o.until && o.until < Date.now();
  return (
    <section className="k-next good" aria-label="Your offer"><Icon n="award" /><div>
      <h2>{v.client.name} has made you an offer</h2>
      <dl className="k-key">{o.pay && <div><dt>Pay</dt><dd>{o.pay}</dd></div>}{o.start && <div><dt>Start</dt><dd>{start(o.start)}</dd></div>}{o.until && <div><dt>Answer by</dt><dd>{day(o.until)}</dd></div>}</dl>
      {o.note && <p className="k-pre">{o.note}</p>}
      {late ? <p className="k-note warn">This offer has ended. Send {v.client.name} a message if you're still interested.</p>
        : !ask ? <div className="k-row"><button className="k-btn pri lg" onClick={() => setAsk("accepted")}>Accept the offer</button><button className="k-btn" onClick={() => setAsk("declined")}>Decline</button></div>
        : <div className="k-sure"><p><b>{ask === "accepted" ? `Accept this offer from ${v.client.name}?` : "Decline this offer?"}</b> You can't change this answer here later.</p>
            {ask === "declined" && <label className="k-f">Reason (optional)<input className="k-in" value={why} onChange={(e) => setWhy(e.target.value)} maxLength={300} /></label>}
            <div className="k-row"><button className="k-btn pri" disabled={busy} onClick={async () => { setBusy(true); if (!(await run(() => tell(code, "offer", { answer: ask, why })))) setBusy(false); }}>{ask === "accepted" ? "Yes, accept" : "Yes, decline"}</button><button className="k-btn" onClick={() => setAsk("")}>Go back</button></div></div>}
    </div></section>
  );
}
const HOW = { video: "Video call", phone: "Phone call", "in person": "In person" } as const;
function Meeting({ v, code, run }: { v: View; code: string; run: (f: () => Promise<unknown>) => Promise<boolean> }) {
  const m = v.app.meet!;
  const [at, setAt] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [change, setChange] = useState(false);
  const slots = m.slots.filter((s) => s > Date.now()).sort((a, b) => a - b);
  const facts = <p>{HOW[m.how]}, {m.minutes} minutes{m.place && !/^https?:/.test(m.place) ? `, ${m.place}` : ""}.</p>;
  if (m.picked && !change) return (
    <section className="k-next good" aria-label="Your next step"><Icon n="calendar-check" /><div><h2>Your interview with {v.client.name} is booked</h2><p className="k-when">{when(m.picked)}</p>{facts}
      <div className="k-row">{/^https:\/\//.test(m.place) && <a className="k-btn pri" href={m.place} target="_blank" rel="noopener noreferrer">Join the call</a>}<button className="k-btn" onClick={() => calendar(v, m.picked!, m.minutes, m.place)}><Icon n="calendar-plus" /> Add to calendar</button>{slots.length > 1 && m.picked > Date.now() && <button className="k-link" onClick={() => setChange(true)}>Change the time</button>}</div></div></section>
  );
  return (
    <section className="k-next" aria-label="Your next step"><Icon n="calendar" /><div><h2>Choose a time to meet {v.client.name}</h2>{facts}
      {slots.length ? <><div className="k-slots" role="radiogroup" aria-label="Interview times">{slots.map((s) => <button key={s} role="radio" aria-checked={at === s} className={at === s ? "on" : ""} onClick={() => setAt(s)}>{when(s)}</button>)}</div><p className="k-hint">Times are shown in your own time zone.</p>
        <div className="k-row"><button className="k-btn pri lg" disabled={!at || busy} onClick={async () => { setBusy(true); if (await run(() => tell(code, "meet", { at }))) setChange(false); setBusy(false); }}>Book this time</button>{change && <button className="k-btn" onClick={() => setChange(false)}>Keep my time</button>}</div></>
        : <p>These times have passed. Send a message below to ask for new ones.</p>}
      <p className="k-hint">None of these work? Send a message below and suggest another time.</p></div></section>
  );
}
function calendar(v: View, at: number, minutes: number, place: string) {
  const f = (t: number) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Recorem//Interview//EN", "BEGIN:VEVENT", `UID:${v.job.id}-${at}@recorem.com`, `DTSTAMP:${f(Date.now())}`, `DTSTART:${f(at)}`, `DTEND:${f(at + minutes * 60_000)}`, `SUMMARY:${esc(`Interview with ${v.client.name}: ${v.job.title}`)}`, `LOCATION:${esc(place)}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const u = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  Object.assign(document.createElement("a"), { href: u, download: "interview.ics" }).click();
  setTimeout(() => URL.revokeObjectURL(u), 5000);
}

/* --------------------------------------------------------------------- the rest */

function MyLink({ email, title }: { email: string; title: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => setUrl(`${location.origin}${location.pathname}`), []);
  if (!url) return null;
  return <div className="k-mylink"><span>This link is your way back. Keep it private.</span><CopyLink url={url} label="Copy my link" /><a className="k-btn sm" href={`mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(`My application: ${title}`)}&body=${encodeURIComponent(url)}`}><Icon n="mail" /> Email it to me</a></div>;
}
function Person({ asked, ask }: { asked: boolean; ask: () => Promise<boolean> }) {
  const [busy, setBusy] = useState(false);
  return <section className="k-card"><h2>Rather talk to a person?</h2>{asked ? <p className="k-note ok" role="status"><Icon n="circle-check" /> We've told the Recorem team. Someone will contact you, and it won't count against you.</p> : <><p>Ask at any time, for any reason. Say so here too if you need more time or another format. It won't count against you.</p><button className="k-btn wide" disabled={busy} onClick={async () => { setBusy(true); await ask(); setBusy(false); }}><Icon n="user" /> Ask for a person</button></>}</section>;
}
function Messages({ v, send }: { v: View; send: (t: string) => Promise<boolean> }) {
  const [t, setT] = useState("");
  const [busy, setBusy] = useState(false);
  const l = v.app.messages;
  const can = !v.app.withdrawn && !v.me.sample;
  return (
    <section className="k-msgs" id="messages"><h2>Messages</h2>
      {l.length ? <div className="k-chat" aria-live="polite">{l.map((m) => <div key={m.id} className={m.from === "candidate" ? "me" : ""}><p>{m.text}</p><small>{m.from === "candidate" ? "You" : m.from === "recorem" ? `${m.name}, Recorem` : `${m.name}, ${v.client.name}`} · {when(m.at)}</small></div>)}</div> : <p>Questions about the job or your application? Write to {v.client.name} and Recorem here.</p>}
      {can && <form onSubmit={async (e) => { e.preventDefault(); if (!t.trim() || busy) return; setBusy(true); if (await send(t)) setT(""); setBusy(false); }}><textarea className="k-in" rows={2} value={t} onChange={(e) => setT(e.target.value)} placeholder="Write a message" aria-label="Your message" maxLength={1500} /><button className="k-btn" disabled={busy || !t.trim()}>{busy ? "Sending…" : "Send"}</button></form>}
    </section>
  );
}
function Feedback({ v }: { v: View }) {
  const f = v.app.feedback;
  return <section className="k-card"><h2>Your feedback</h2>{f && <blockquote><p className="k-pre">{f.text}</p><small>{f.by}, {day(f.at)}</small></blockquote>}{!!v.talk.strengths.length && <div className="k-two"><div><h3>What came across well</h3><ul>{v.talk.strengths.map((x) => <li key={x}>{x}</li>)}</ul></div>{!!v.talk.growth.length && <div><h3>What to say more about</h3><ul>{v.talk.growth.map((x) => <li key={x}>{x}</li>)}</ul></div>}</div>}</section>;
}
function Share({ v, set }: { v: View; set: (on: boolean) => Promise<boolean> }) {
  const [busy, setBusy] = useState(false);
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(location.origin), []);
  const flip = async (on: boolean) => { setBusy(true); await set(on); setBusy(false); };
  return v.app.share ? <><p>Anyone with this link can see your name, your levels and how they were checked. Turn it off whenever you like.</p><div className="k-row"><CopyLink url={`${origin}/me/verified/${v.app.share}`} label="Copy the link" /><button className="k-link" disabled={busy} onClick={() => flip(false)}>Turn off</button></div></>
    : <><p>These are yours. You can show them to any employer with a link, and turn it off at any time.</p><button className="k-btn wide" disabled={busy} onClick={() => flip(true)}><Icon n="share" /> Create a link to share</button></>;
}
function Yours({ v, over, withdraw, erase }: { v: View; over: boolean; withdraw: () => Promise<boolean>; erase: () => Promise<void> }) {
  const [ask, setAsk] = useState<"" | "withdraw" | "erase">("");
  const [busy, setBusy] = useState(false);
  if (v.me.sample) return null;
  return (
    <details className="k-card k-fold"><summary>Your details and choices <Icon n="chevron-down" /></summary>
      <dl className="k-key"><div><dt>Name</dt><dd>{v.me.name}</dd></div><div><dt>Email</dt><dd>{v.me.email}</dd></div><div><dt>Help train Recorem AI</dt><dd>{v.me.training ? "Yes" : "No"}</dd></div></dl>
      {!ask ? <div className="k-stack">{!over && <button className="k-btn wide" onClick={() => setAsk("withdraw")}>Withdraw from this job</button>}<button className="k-btn wide bad" onClick={() => setAsk("erase")}>Delete my details</button></div>
        : <div className="k-sure" role="alertdialog" aria-label={ask === "withdraw" ? "Withdraw" : "Delete"}><p>{ask === "withdraw" ? <><b>Withdraw from {v.job.title}?</b> {v.client.name} will see that you withdrew. You can't undo this, but you can apply again.</> : <><b>Delete everything you sent?</b> Your CV, interview, answers and messages go for good, and this page stops working. This can't be undone.</>}</p>
            <div className="k-row"><button className="k-btn bad" disabled={busy} onClick={async () => { setBusy(true); await (ask === "withdraw" ? withdraw() : erase()); setBusy(false); setAsk(""); }}>{ask === "withdraw" ? "Yes, withdraw" : "Yes, delete it all"}</button><button className="k-btn" onClick={() => setAsk("")}>Go back</button></div></div>}
    </details>
  );
}
