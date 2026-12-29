"use client";
import { useEffect, useRef, useState } from "react";
import { Drop, Icon, Logo } from "./bits";
import type { Fit, PubJob } from "./Careers";

/** One short form. The CV comes first, so it can fill in the rest. */
export function Apply({ job, cv, fit, embed, back }: { job: PubJob; cv: File | null; fit: Fit | null; embed: boolean; back: () => void }) {
  const [file, setFile] = useState(cv);
  const [v, setV] = useState({ name: fit?.me.name ?? "", email: fit?.me.email ?? "", phone: fit?.me.phone ?? "" });
  const [read, setRead] = useState<"" | "busy" | "done">(fit ? "done" : "");
  const [ok, setOk] = useState(false);
  const [bad, setBad] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const typed = useRef<Set<string>>(new Set());
  const e = job.employer;
  const set = (k: keyof typeof v, x: string) => { typed.current.add(k); setV((o) => ({ ...o, [k]: x })); setBad((b) => ({ ...b, [k]: "" })); };

  // Reads the CV to save typing. If it can't, the person just types.
  const pick = async (f: File) => {
    setFile(f); setBad((b) => ({ ...b, cv: "" })); setMsg(""); setRead("busy");
    try {
      const fd = new FormData();
      fd.set("cv", f);
      const r = await fetch(`/api/careers/${encodeURIComponent(e.id)}/fit`, { method: "POST", body: fd });
      if (!r.ok) return setRead("");
      const me = ((await r.json()) as Fit).me;
      setV((o) => ({ name: typed.current.has("name") && o.name ? o.name : me.name || o.name, email: typed.current.has("email") && o.email ? o.email : me.email || o.email, phone: typed.current.has("phone") && o.phone ? o.phone : me.phone || o.phone }));
      setRead(me.name || me.email ? "done" : "");
    } catch {
      setRead("");
    }
  };
  useEffect(() => { if (page && !embed) location.assign(page); }, [page, embed]);

  const send = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (busy) return;
    const b = {
      cv: file ? "" : "Please add your CV.",
      name: v.name.trim() ? "" : "Please enter your full name.",
      email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim()) ? "" : "Please enter an email address like name@example.com.",
      consent: ok ? "" : "Please tick this box so we can use your details for this job.",
    };
    setBad(b);
    const first = Object.entries(b).find(([, x]) => x)?.[0];
    if (first) return (form.current?.querySelector(`[data-f=${first}] input`) as HTMLElement | null)?.focus();
    const fd = new FormData(form.current!);
    fd.set("jobId", job.id);
    fd.set("cv", file!);
    fd.set("consent", "yes");
    if (new URLSearchParams(location.search).has("live")) fd.set("via", "live");
    setBusy(true); setMsg("");
    try {
      const r = await fetch(`/api/careers/${encodeURIComponent(e.id)}`, { method: "POST", body: fd });
      const j = await r.json().catch(() => ({ error: "Something went wrong. Please try again." }));
      if (!r.ok) throw new Error(j.error);
      return setPage(j.page ?? "/careers");
    } catch (x) {
      setMsg(x instanceof TypeError ? "We couldn't send it. Check your connection and try again." : (x as Error).message);
      setBusy(false);
    }
  };
  if (page && embed) return (
    <main className="k-wrap k-form k-sent" role="status">
      <Icon n="circle-check" /><h1>Application sent</h1>
      <p>Your own page is ready. That's where you talk to Ava and see every step.</p>
      <a className="k-btn pri" href={page} target="_blank" rel="noopener">Open my page <Icon n="external-link" /></a>
    </main>
  );
  const Bad = ({ k }: { k: string }) => (bad[k] ? <span className="k-err" role="alert">{bad[k]}</span> : null);
  return (
    <main className="k-wrap k-form">
      <button className="k-link back" onClick={back}><Icon n="arrow-left" /> Back to the job</button>
      <h1>Apply for {job.title}</h1>
      <div className="k-brand plain"><Logo name={e.name} logo={e.logo} /><span><b>{e.name}</b><br />{[job.location, job.pay].filter(Boolean).join(", ")}</span></div>
      <form ref={form} onSubmit={send} noValidate>
        <div data-f="cv"><h2>Your CV</h2><Drop file={file} pick={pick} label="Choose your CV" hint="PDF or Word, up to 8 MB" bad={bad.cv} />{read === "busy" && <p className="k-hint" role="status">Reading your CV to fill in your details…</p>}</div>
        <h2>Your details</h2>
        {read === "done" && <p className="k-note ok" role="status"><Icon n="circle-check" /> We filled these in from your CV. Please check them.</p>}
        <label className="k-f" data-f="name">Full name<input className="k-in" name="name" value={v.name} onChange={(x) => set("name", x.target.value)} maxLength={80} autoComplete="name" aria-invalid={!!bad.name} />{Bad({ k: "name" })}</label>
        <label className="k-f" data-f="email">Email<input className="k-in" name="email" type="email" value={v.email} onChange={(x) => set("email", x.target.value)} maxLength={120} autoComplete="email" inputMode="email" aria-invalid={!!bad.email} />{Bad({ k: "email" })}</label>
        <label className="k-f">Phone (optional)<input className="k-in" name="phone" type="tel" value={v.phone} onChange={(x) => set("phone", x.target.value)} maxLength={30} autoComplete="tel" /></label>
        <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="k-hp" />
        <div data-f="consent"><label className="k-tick"><input type="checkbox" checked={ok} onChange={(x) => { setOk(x.target.checked); setBad((b) => ({ ...b, consent: "" })); }} /><span>I agree that {e.name} and Recorem can use my details for this application.</span></label>{Bad({ k: "consent" })}</div>
        <details className="k-more"><summary>Two optional choices <Icon n="chevron-down" /></summary>
          <label className="k-tick"><input type="checkbox" name="call" value="yes" /><span>Ava, Recorem's AI interviewer, may phone me about this job.</span></label>
          <label className="k-tick"><input type="checkbox" name="training" value="yes" /><span>My CV, without my name and contact details, may help train Recorem AI.</span></label>
          <p className="k-hint">Neither choice changes how your application is treated.</p>
        </details>
        {msg && <p className="k-note bad" role="alert"><Icon n="alert-circle" /> {msg}</p>}
        <button className="k-btn pri wide lg" disabled={busy}>{busy ? <><Icon n="loader-2 k-spin" /> Sending…</> : "Send my application"}</button>
        <p className="k-hint">Software compares your CV with the job, using job-related details only. A person makes every decision.</p>
      </form>
    </main>
  );
}
