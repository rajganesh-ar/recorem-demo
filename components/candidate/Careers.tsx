"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Apply } from "./Apply";
import { CopyLink, Drop, Foot, Gone, Icon, Logo, Prose } from "./bits";
import { day, isSample, look } from "./look";
import "./candidate.css";

export interface PubJob { id: string; title: string; location: string; pay: string; kind: string; jd: string; must: string[]; nice: string[]; minYears: number; sector: string; at: number; closes: number | null; short: string; steps: { type: string; name: string; detail: string }[]; employer: { id: string; name: string; color: string; logo: string } }
interface Pub { client: { id: string; name: string; color: string; tagline: string; headline: string; about: string; perks: string[]; site: string; logo: string; faq: { q: string; a: string }[]; sample: boolean } | null; jobs: PubJob[] }
interface FitRow { id: string; match: number; met: string[]; missing: string[]; years: "ok" | "under" | "unknown" }
export interface Fit { me: { name: string; email: string; phone: string }; summary: string; rows: FitRow[] }

const PAGE = 12;
const DAY = 86_400_000;
const need = (n: number) => (n ? `${n}+ years` : "No experience needed");
const fits = (r: FitRow) => (!r.met.length ? null : !r.missing.length ? "Strong match" : r.met.length >= r.missing.length ? "Good match" : "Some match");
const and = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} and ${l.at(-1)}` : (l[0] ?? ""));

/** One employer's careers page, or every open job when the slug is "all". */
export function Careers({ slug }: { slug: string }) {
  const [d, setD] = useState<Pub | null>(null);
  const [err, setErr] = useState<"" | "gone" | "net">("");
  const [at, setAt] = useState<{ job: string; apply: boolean }>({ job: "", apply: false });
  const [embed, setEmbed] = useState(false);
  const [cv, setCv] = useState<File | null>(null);
  const [fit, setFit] = useState<Fit | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const all = slug === "all";

  const load = useCallback(async () => {
    setErr("");
    try {
      const r = await fetch(`/api/careers/${encodeURIComponent(slug)}`);
      if (!r.ok) return setErr(r.status === 404 ? "gone" : "net");
      setD(await r.json());
    } catch {
      setErr("net");
    }
  }, [slug]);
  useEffect(() => {
    void load();
    setEmbed(parent !== window);
    const read = () => { const q = new URLSearchParams(location.search); setAt({ job: q.get("job") ?? "", apply: q.has("apply") }); };
    read();
    addEventListener("popstate", read);
    return () => removeEventListener("popstate", read);
  }, [load]);
  // Tells the employer's own website how tall this page is.
  useEffect(() => {
    if (parent === window || !root.current) return;
    const el = root.current;
    const tell = () => parent.postMessage({ recorem: slug, height: el.getBoundingClientRect().height }, "*");
    const ro = new ResizeObserver(tell);
    ro.observe(el);
    tell();
    return () => ro.disconnect();
  }, [slug]);
  const go = (job: string, apply = false) => {
    const q = new URLSearchParams(location.search);
    q.delete("job"); q.delete("apply");
    if (job) q.set("job", job);
    if (apply) q.set("apply", "1");
    history.pushState(null, "", `${location.pathname}${q.toString() ? `?${q}` : ""}`);
    setAt({ job, apply });
    if (embed) root.current?.scrollIntoView({ block: "start" });
    else scrollTo({ top: 0 });
  };

  const job = d?.jobs.find((j) => j.id === at.job) ?? null;
  const who = job?.employer ?? d?.client ?? null;
  return (
    <div className={`k ${embed ? "embed" : ""}`} style={look(who?.color ?? (all ? "#5B5BF7" : undefined))} ref={root}>
      {err === "gone" ? <Gone title="This careers page doesn't exist"><p>Check the link, or look at every open job instead.</p><a className="k-btn pri" href="/careers">See all open jobs</a></Gone>
        : err ? <Gone title="We couldn't load the jobs"><p>Check your connection and try again.</p><button className="k-btn pri" onClick={load}>Try again</button></Gone>
        : !d ? <Skeleton />
        : job && at.apply ? <Apply job={job} cv={cv} fit={fit} embed={embed} back={() => go(job.id)} />
        : job ? <Detail job={job} slug={slug} all={all} fit={fit?.rows.find((r) => r.id === job.id)} go={go} embed={embed} />
        : <List d={d} slug={slug} all={all} closed={!!at.job} go={go} fit={fit} cv={cv} setCv={setCv} setFit={setFit} />}
      <Foot>{who && isSample(who.id) ? `${who.name} is a made-up employer, shown as an example.` : "Applying is always free. Never pay anyone for a job, an interview or a test."}</Foot>
    </div>
  );
}
const Skeleton = () => <div className="k-wrap" aria-busy="true" aria-label="Loading jobs"><div className="k-sk" style={{ height: 220, marginTop: 24 }} />{[0, 1, 2].map((i) => <div key={i} className="k-sk" style={{ height: 120, marginTop: 16 }} />)}</div>;

/* ------------------------------------------------------------------ all the jobs */

function List({ d, slug, all, closed, go, fit, cv, setCv, setFit }: { d: Pub; slug: string; all: boolean; closed: boolean; go: (id: string, apply?: boolean) => void; fit: Fit | null; cv: File | null; setCv: (f: File | null) => void; setFit: (f: Fit | null) => void }) {
  const c = d.client;
  const [q, setQ] = useState("");
  const [f, setF] = useState({ place: "", sector: "", years: "", who: "" });
  const [n, setN] = useState(PAGE);
  const list = useRef<HTMLElement>(null);
  const opts = useMemo(() => {
    const u = (g: (j: PubJob) => string) => [...new Set(d.jobs.map(g).filter(Boolean))].sort();
    return { place: u((j) => j.location), sector: u((j) => j.sector), who: all ? u((j) => j.employer.name) : [] };
  }, [d, all]);
  const rows = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const max = f.years === "" ? Infinity : Number(f.years);
    const l = d.jobs.filter((j) => {
      const t = [j.title, j.location, j.sector, j.kind, j.employer.name, ...j.must, ...j.nice, j.jd].join(" ").toLowerCase();
      return words.every((w) => t.includes(w)) && (!f.place || j.location === f.place) && (!f.sector || j.sector === f.sector) && (!f.who || j.employer.name === f.who) && j.minYears <= max;
    });
    const m = new Map(fit?.rows.map((r) => [r.id, r.match]));
    return fit ? [...l].sort((a, b) => (m.get(b.id) ?? 0) - (m.get(a.id) ?? 0)) : l;
  }, [d, q, f, fit]);
  useEffect(() => setN(PAGE), [q, f]);
  const on = q || Object.values(f).some(Boolean);
  const clear = () => { setQ(""); setF({ place: "", sector: "", years: "", who: "" }); };
  const Pick = ({ k, label, any, values }: { k: "place" | "sector" | "who"; label: string; any: string; values: string[] }) => (values.length > 1 ? <label className="k-pick"><span>{label}</span><select value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })}><option value="">{any}</option>{values.map((v) => <option key={v}>{v}</option>)}</select></label> : null);
  return (
    <>
      <header className="k-hero">
        <div className="k-wrap">
          <div className="k-brand">{c ? <><Logo name={c.name} logo={c.logo} /><b>{c.name}</b>{c.sample && <span className="k-tag">Example employer</span>}</> : <img src="/brand/recorem-on-dark.svg" alt="Recorem" height={26} />}{c?.site && <a href={c.site} target="_blank" rel="noopener noreferrer">Website <Icon n="external-link" /></a>}</div>
          <h1>{c ? c.headline || `Work at ${c.name}` : "Find work that fits you"}</h1>
          <p>{c ? c.tagline || "See what's open and apply in about a minute." : "Open jobs from every employer who hires with Recorem. Apply in about a minute."}</p>
          <form className="k-search" role="search" onSubmit={(e) => { e.preventDefault(); list.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>
            <Icon n="search" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Job title, skill or city" aria-label="Search jobs" enterKeyHint="search" /><button className="k-btn dark">Search</button>
          </form>
        </div>
      </header>
      <main className="k-wrap">
        {closed && <p className="k-note warn" role="status"><Icon n="info-circle" /> That job is no longer open. Here is what's open now.</p>}
        {!!d.jobs.length && <FitBox slug={slug} fit={fit} cv={cv} setCv={setCv} setFit={setFit} jobs={d.jobs} all={all} go={go} />}
        <section ref={list} className="k-list" aria-label="Open jobs">
          <div className="k-listhead"><h2 aria-live="polite">{on ? `${rows.length} ${rows.length === 1 ? "job matches" : "jobs match"}` : `${d.jobs.length} open ${d.jobs.length === 1 ? "job" : "jobs"}`}</h2>{on && <button className="k-link" onClick={clear}>Clear search</button>}</div>
          {d.jobs.length > 2 && <div className="k-filters">
            {Pick({ k: "place", label: "Location", any: "Any location", values: opts.place })}
            {Pick({ k: "sector", label: "Type of work", any: "Any type of work", values: opts.sector })}
            {Pick({ k: "who", label: "Employer", any: "Any employer", values: opts.who })}
            <label className="k-pick"><span>Your experience</span><select value={f.years} onChange={(e) => setF({ ...f, years: e.target.value })}><option value="">Any experience</option><option value="0">None yet</option><option value="2">Up to 2 years</option><option value="5">Up to 5 years</option></select></label>
          </div>}
          <ul className="k-jobs">
            {rows.slice(0, n).map((j) => {
              const r = fit?.rows.find((x) => x.id === j.id);
              const tag = r && fits(r);
              return (
                <li key={j.id}>
                  <a href={`?job=${j.id}`} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); go(j.id); }} style={all ? look(j.employer.color) : undefined}>
                    {all && <Logo name={j.employer.name} logo={j.employer.logo} />}
                    <div>
                      <h3>{j.title}</h3>
                      {all && <span className="k-emp">{j.employer.name}{isSample(j.employer.id) && " (example)"}</span>}
                      <p className="k-facts">{j.location && <span><Icon n="map-pin" /> {j.location}</span>}{j.pay && <span><Icon n="cash-banknote" /> {j.pay}</span>}<span><Icon n="briefcase" /> {[j.kind, need(j.minYears)].filter(Boolean).join(", ")}</span></p>
                      {(tag || Date.now() - j.at < 7 * DAY) && <p className="k-tags">{tag && <span className="k-tag ok">{tag}</span>}{Date.now() - j.at < 7 * DAY && <span className="k-tag">New</span>}</p>}
                    </div>
                    <Icon n="chevron-right" />
                  </a>
                </li>
              );
            })}
          </ul>
          {rows.length > n && <button className="k-btn wide" onClick={() => setN(n + PAGE)}>Show more jobs</button>}
          {!rows.length && <div className="k-none"><Icon n="briefcase-off" /><p>{d.jobs.length ? "No open job matches that search." : "Nothing is open right now. Please check back soon."}</p>{on && <button className="k-btn" onClick={clear}>Show every job</button>}</div>}
        </section>
        <section className="k-how" aria-label="How it works">
          <h2>What happens when you apply</h2>
          <ol>
            <li><Icon n="send" /><b>Apply in a minute</b><p>Send your CV and get your own private page.</p></li>
            <li><Icon n="microphone" /><b>Talk to Ava</b><p>Our AI interviewer asks a few questions. Speak or type, at any hour.</p></li>
            <li><Icon n="user-check" /><b>A person reads it</b><p>Recorem checks your answers. No software can turn you down.</p></li>
            <li><Icon n="calendar-check" /><b>Meet the employer</b><p>{c ? c.name : "The employer"} decides, and you see every step on your page.</p></li>
          </ol>
        </section>
        {c && (c.about || !!c.perks.length) && <section className="k-about"><h2>About {c.name}</h2>{c.about && <Prose text={c.about} />}{!!c.perks.length && <ul className="k-perks">{c.perks.map((p) => <li key={p}><Icon n="check" /> {p}</li>)}</ul>}</section>}
        {!!c?.faq.length && <section className="k-faq"><h2>Common questions</h2>{c.faq.map((x) => <details key={x.q}><summary>{x.q}<Icon n="chevron-down" /></summary><p>{x.a}</p></details>)}</section>}
      </main>
    </>
  );
}

/** "Which of these jobs fit me?" */
function FitBox({ slug, fit, cv, setCv, setFit, jobs, all, go }: { slug: string; fit: Fit | null; cv: File | null; setCv: (f: File | null) => void; setFit: (f: Fit | null) => void; jobs: PubJob[]; all: boolean; go: (id: string, apply?: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const pick = async (f: File) => {
    setCv(f); setFit(null); setErr(""); setBusy(true);
    const fd = new FormData();
    fd.set("cv", f);
    try {
      const r = await fetch(`/api/careers/${encodeURIComponent(slug)}/fit`, { method: "POST", body: fd });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setFit(j);
    } catch (e) {
      setErr((e as Error).message || "We couldn't read that file. Please try again.");
    }
    setBusy(false);
  };
  const best = (fit?.rows ?? []).filter((r) => r.met.length).slice(0, 3).flatMap((r) => { const j = jobs.find((x) => x.id === r.id); return j ? [{ r, j }] : []; });
  return (
    <section className="k-fit" aria-label="Find jobs that fit your CV">
      <div><h2>Not sure which job fits?</h2><p>Add your CV and see which jobs fit, and why. We read it once and don't keep it.</p></div>
      <Drop file={cv} pick={pick} busy={busy} bad={err} label="Choose your CV" hint="PDF or Word, up to 8 MB. You can also drop it here." />
      {fit && <div className="k-best" aria-live="polite">
        {best.length ? <h3>{best.length === 1 ? "This job fits you best" : `These ${best.length} jobs fit you best`}</h3> : <><h3>No clear match yet</h3><p>Your CV doesn't name the main skills for these jobs. You can still apply to any of them, and a person will read it.</p></>}
        {best.map(({ r, j }) => (
          <article key={j.id}>
            <header><b>{j.title}</b><span className="k-tag ok">{fits(r)}</span></header>
            <p>{[all && j.employer.name, j.location, j.pay].filter(Boolean).join(", ")}</p>
            <ul className="k-why">
              <li><Icon n="check" /> Your CV shows {and(r.met)}.</li>
              {r.years === "ok" && j.minYears > 0 && <li><Icon n="check" /> You have the {j.minYears}+ years they ask for.</li>}
              {r.years === "under" && <li className="q"><Icon n="info-circle" /> They ask for {j.minYears}+ years. Your CV shows fewer.</li>}
              {!!r.missing.length && <li className="q"><Icon n="info-circle" /> Not in your CV: {and(r.missing)}. If you've used {r.missing.length > 1 ? "them" : "it"}, tell Ava.</li>}
            </ul>
            <div className="k-row"><button className="k-btn pri" onClick={() => go(j.id, true)}>Apply with this CV</button><button className="k-btn" onClick={() => go(j.id)}>Read about it</button></div>
          </article>
        ))}
      </div>}
    </section>
  );
}

/* ----------------------------------------------------------------- one job */

const STEP: Record<string, { icon: string; who: string; text: (e: string) => string }> = {
  ai_call: { icon: "microphone", who: "You", text: () => "Speak or type with Ava, our AI interviewer. About 7 minutes, whenever suits you. You can ask for a person instead." },
  assessment: { icon: "checklist", who: "You", text: () => "A few short work situations, on your phone or laptop." },
  registry_check: { icon: "certificate", who: "Recorem", text: () => "We confirm your listing with the registry." },
  license_check: { icon: "certificate", who: "Recorem", text: () => "We confirm it with whoever issued it." },
  practical_centre: { icon: "tool", who: "You", text: () => "A set task at a partner test centre, watched by an assessor." },
  expert_interview: { icon: "video", who: "You", text: () => "A video conversation about your own work." },
  id_check: { icon: "id", who: "You", text: () => "Bring photo ID to the test centre." },
  human_review: { icon: "user-check", who: "Recorem", text: (e) => `A person reads your results and passes them to ${e}.` },
  human_interview: { icon: "users", who: "Employer", text: (e) => `You meet the team at ${e}.` },
  offer: { icon: "award", who: "Employer", text: (e) => `${e} decides, and you see the answer on your page.` },
};
export function StepList({ job }: { job: PubJob }) {
  return <ol className="k-steps">{job.steps.map((s, i) => { const x = STEP[s.type]; return <li key={i}><span className="n"><Icon n={x?.icon ?? "point"} /></span><div><b>{s.name}</b><em>{x?.who ?? "Recorem"}</em><p>{x ? x.text(job.employer.name) : s.detail}</p></div></li>; })}</ol>;
}
function Detail({ job: j, slug, all, fit, go, embed }: { job: PubJob; slug: string; all: boolean; fit?: FitRow; go: (id: string, apply?: boolean) => void; embed: boolean }) {
  const [url, setUrl] = useState("");
  useEffect(() => setUrl(j.short ? `${location.origin}/j/${j.short}` : `${location.origin}/careers/${j.employer.id}?job=${j.id}`), [j]);
  return (
    <main className="k-wrap k-detail">
      <button className="k-link back" onClick={() => go("")}><Icon n="arrow-left" /> All jobs</button>
      <div className="k-cols">
        <article>
          <header className="k-card k-top"><div className="k-brand plain"><Logo name={j.employer.name} logo={j.employer.logo} />{all ? <a href={`/careers/${j.employer.id}`}>{j.employer.name}</a> : <b>{j.employer.name}</b>}{isSample(j.employer.id) && <span className="k-tag">Example employer</span>}</div>
          <h1>{j.title}</h1>
          <dl className="k-key">
            {j.location && <div><dt>Location</dt><dd>{j.location}</dd></div>}
            {j.pay && <div><dt>Pay</dt><dd>{j.pay}</dd></div>}
            {j.kind && <div><dt>Type</dt><dd>{j.kind}</dd></div>}
            <div><dt>Experience</dt><dd>{need(j.minYears)}</dd></div>
            {j.closes && <div><dt>Apply by</dt><dd>{day(j.closes)}</dd></div>}
          </dl></header>
          {fit && !!fit.met.length && <p className="k-note ok"><Icon n="sparkles" /> <span><b>{fits(fit)}.</b> Your CV shows {and(fit.met)}{fit.missing.length ? `. It doesn't mention ${and(fit.missing)}` : ""}.</span></p>}
          {j.jd && <section><h2>About the job</h2><Prose text={j.jd} /></section>}
          {(!!j.must.length || !!j.nice.length) && <section><h2>What you'll need</h2>{!!j.must.length && <ul className="k-skills">{j.must.map((s) => <li key={s} className={fit?.met.includes(s) ? "has" : ""}><Icon n={fit?.met.includes(s) ? "circle-check" : "point"} /> {s}</li>)}</ul>}{!!j.nice.length && <p className="k-nice"><b>Useful, but not required:</b> {and(j.nice)}.</p>}</section>}
          <section><h2>What happens after you apply</h2><StepList job={j} /></section>
          <AskJob job={j} slug={slug} />
        </article>
        <aside className="k-side">
          <div><h2>Ready to apply?</h2><p>Takes about a minute. You only need your CV.</p><button className="k-btn pri wide" onClick={() => go(j.id, true)}>Apply now</button>{url && <CopyLink url={url} label="Copy link to share" />}</div>
        </aside>
      </div>
      {!embed && <div className="k-sticky"><button className="k-btn pri wide" onClick={() => go(j.id, true)}>Apply now</button></div>}
    </main>
  );
}

const ASKS = ["What happens in the interview?", "Can I get extra time?", "Do I have to pay anything?"];
/* Being asked for money is the most common job scam, so this answer is always the same and never left to a lookup. */
const FEE = /\b(do|will|must|have|need|should)\b.{0,25}\bi\b.{0,25}\bpay\b|\bi (have|need) to pay\b|\b(fees?|deposit|is it free|cost me|charge me)\b/i;
const FREE = "No. Applying, the interviews and the tests are always free. If anyone asks you for money for this job, don't pay, and tell Recorem.";
function AskJob({ job, slug }: { job: PubJob; slug: string }) {
  const [q, setQ] = useState("");
  const [log, setLog] = useState<{ q: string; a: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const ask = async (t: string) => {
    if (!t.trim() || busy) return;
    if (FEE.test(t)) { setQ(""); setLog((l) => [...l.slice(-5), { q: t.trim(), a: FREE }]); return; }
    setBusy(true); setQ("");
    let a: string;
    try {
      const r = await fetch(`/api/careers/${encodeURIComponent(slug)}/ask`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId: job.id, q: t.trim() }) });
      const j = await r.json();
      a = r.ok ? j.a : `${j.error}.`;
    } catch {
      a = "We couldn't get an answer. Check your connection and try again.";
    }
    setLog((l) => [...l.slice(-5), { q: t.trim(), a }]);
    setBusy(false);
  };
  return (
    <section className="k-ask">
      <h2>Ask about this job</h2>
      <p>Ava, our AI assistant, answers from the job details.</p>
      <div aria-live="polite">{log.map((x, i) => <div key={i} className="k-qa"><b>{x.q}</b><p>{x.a}</p></div>)}</div>
      {!log.length && <div className="k-chips">{ASKS.map((x) => <button key={x} onClick={() => ask(x)} disabled={busy}>{x}</button>)}</div>}
      <form onSubmit={(e) => { e.preventDefault(); void ask(q); }}><input className="k-in" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type your question" aria-label="Your question about this job" maxLength={500} /><button className="k-btn" disabled={busy || !q.trim()}>{busy ? "Asking…" : "Ask"}</button></form>
    </section>
  );
}
