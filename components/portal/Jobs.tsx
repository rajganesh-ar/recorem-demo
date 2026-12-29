"use client";
import { useEffect, useMemo, useState } from "react";
import { ago } from "@/lib/client";
import { get, post, type JobRow } from "../talent/api";
import { Crumbs, Head, None, Tags, useEnv } from "./kit";

export type PJob = JobRow & { short?: string; kind?: string; openings?: number; closes?: number | null; opened?: number; views?: number; ready?: boolean; planned?: boolean };
interface Type { sector: string; title: string; about: string; must: string[]; nice: string[]; minYears: number; checks: string[] }
export const KINDS = ["Full time", "Part time", "Contract", "Temporary", "Internship"];
const state = (j: PJob) => (j.open ? "open" : j.opened || j.source === "Folder import" ? "closed" : "draft");

export function Jobs() {
  const { o, st, go } = useEnv();
  const [show, setShow] = useState<"" | "open" | "draft" | "closed">("");
  const [q, setQ] = useState("");
  const [client, setClient] = useState("");
  const all = (o.jobs as PJob[]).filter((j) => !client || j.clientId === client);
  const rows = all.filter((j) => (!show || state(j) === show) && `${j.title} ${j.location} ${j.sector} ${o.clients.find((c) => c.id === j.clientId)?.name}`.toLowerCase().includes(q.trim().toLowerCase()));
  const n = (s: string) => all.filter((j) => state(j) === s).length;
  return (
    <div className="z-page">
      <Crumbs at={[["Home", "home"], ["Jobs"]]} />
      <Head title="Jobs" sub={st.team ? "Every employer's jobs." : "Everything you're hiring for."}><button className="z-btn pri lg" onClick={() => go("jobs/new")}><i className="ti ti-plus" /> Create a job</button></Head>
      <div className="z-bar">
        <div className="z-pill" role="group" aria-label="Show">{([["", "All", all.length], ["open", "Open", n("open")], ["draft", "Drafts", n("draft")], ["closed", "Closed", n("closed")]] as const).map(([k, l, c]) => <button key={k} className={show === k ? "on" : ""} aria-pressed={show === k} onClick={() => setShow(k)}>{l}<em>{c}</em></button>)}</div>
        <span className="sp" />
        {st.team && <select className="z-in" aria-label="Employer" value={client} onChange={(e) => setClient(e.target.value)}><option value="">Every employer</option>{o.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
        <input className="z-in" placeholder="Filter jobs" aria-label="Filter jobs" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {rows.length ? <div className="z-wrap"><table className="z-tab"><thead><tr><th>Job</th><th>Status</th><th>Applicants</th><th>Pay</th><th>Changed</th></tr></thead><tbody>
        {rows.map((j) => { const s = state(j); return <tr key={j.id} className="go" onClick={() => go(`job/${j.id}`)}><td><a className="z-lnk" href={`#/job/${j.id}`} onClick={(e) => e.stopPropagation()}>{j.title}</a><div className="sum">{st.team ? `${o.clients.find((c) => c.id === j.clientId)?.name}, ` : ""}{j.location || "No place yet"}{j.kind ? `, ${j.kind.toLowerCase()}` : ""}</div></td><td><span className={`z-chip ${s === "open" ? "ok" : s === "draft" ? "warn" : ""}`}>{s === "open" ? "Open" : s === "draft" ? "Draft" : "Closed"}</span></td><td className="num">{j.applications}</td><td>{j.pay || <span className="dim">Not set</span>}</td><td className="dim">{ago(j.at)}</td></tr>; })}
      </tbody></table></div> : <None icon="ti-briefcase" text={o.jobs.length ? "No job matches this filter." : "No jobs yet."} />}
    </div>
  );
}

const blank = { title: "", clientId: "", sector: "", location: "", pay: "", kind: "Full time", openings: 1, minYears: 0, must: [] as string[], nice: [] as string[], checks: [] as string[], jd: "" };
/** Three short steps: what's the job, the facts, the description. The interview and skills check come with it. */
export function NewJob() {
  const { o, st, go, reload, say } = useEnv();
  const [at, setAt] = useState(0);
  const [f, setF] = useState(blank);
  const [lib, setLib] = useState<{ sectors: string[]; types: Type[] } | null>(null);
  const [q, setQ] = useState("");
  const [paste, setPaste] = useState<string | null>(null);
  const [about, setAbout] = useState("");
  const [by, setBy] = useState<"" | "ai" | "template">("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => { get<NonNullable<typeof lib>>("types").then(setLib, () => {}); }, []);
  const cid = f.clientId || o.clients[0]?.id || "";
  const mine = o.clients.find((c) => c.id === cid);
  const types = useMemo(() => (lib?.types ?? []).filter((t) => `${t.title} ${t.sector}`.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => Number(b.sector === mine?.sector) - Number(a.sector === mine?.sector)), [lib, q, mine?.sector]);
  const set = (k: keyof typeof blank) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const next = (n: number) => { setErr(""); setAt(n); };
  const run = async (what: string, fn: () => Promise<void>) => { setBusy(what); setErr(""); try { await fn(); } catch (e) { setErr((e as Error).message); } setBusy(""); };
  const write = () => run("write", async () => { const r = await post<{ jd: string; by: "ai" | "template" }>("job.write", { ...f, clientId: cid, about }); setF((x) => ({ ...x, jd: r.jd })); setBy(r.by); });
  const toText = async () => { next(2); if (!f.jd) await write(); };
  const make = () => run("save", async () => { const r = await post<{ job: PJob }>("job", { ...f, clientId: cid, open: false, checks: f.checks.length ? f.checks : undefined }); await reload(); say("Draft saved. The interview and skills check are ready to look at."); go(`job/${r.job.id}`); });
  const words = f.jd.trim() ? f.jd.trim().split(/\s+/).length : 0;
  return (
    <div className="z-page" style={{ maxWidth: 980 }}>
      <Crumbs at={[["Home", "home"], ["Jobs", "jobs"], ["New job"]]} />
      <Head title="Create a job" sub="About three minutes. Nothing is public until you publish it." />
      <div className="z-wiz" aria-label="Steps">{["The role", "The facts", "The description"].map((n, i) => <span key={n} className={i === at ? "on" : ""} aria-current={i === at ? "step" : undefined}><b>{i < at ? <i className="ti ti-check" style={{ color: "var(--acc)" }} /> : i + 1}</b>{n}{i < 2 && <i className="ti ti-chevron-right" />}</span>)}</div>
      {err && <div className="z-err" role="alert">{err}</div>}
      {!o.clients.length ? <None icon="ti-building" text="Add an employer first."><button className="z-btn pri" onClick={() => go("employers")}>Add an employer</button></None>
        : at === 0 ? (
          paste !== null ? <div className="z-form">
            <label className="z-f">Paste the description you have<small>We'll pick out the title, skills and years. You check them next.</small><textarea style={{ minHeight: 260 }} value={paste} autoFocus onChange={(e) => setPaste(e.target.value)} /></label>
            <div style={{ display: "flex", gap: 10 }}><button className="z-btn pri" disabled={paste.trim().length < 40 || !!busy} onClick={() => run("read", async () => { const r = await post<{ title: string; must: string[]; nice: string[]; minYears: number; location: string; pay: string; kind: string }>("jd", { jd: paste }); setF((x) => ({ ...x, jd: paste.trim(), title: r.title || x.title, location: r.location || x.location, pay: r.pay || x.pay, kind: r.kind || x.kind, must: r.must, nice: r.nice, minYears: r.minYears })); setAt(1); })}>{busy ? "Reading…" : "Read it"}</button><button className="z-btn" onClick={() => setPaste(null)}>Back</button></div>
          </div> : <>
            <div className="z-bar"><input className="z-in" style={{ flex: 1, minHeight: 44, fontSize: 15 }} autoFocus placeholder="What's the job? Try electrician, nurse or accountant" aria-label="Job title" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && q.trim()) { setF((x) => ({ ...x, title: q.trim() })); next(1); } }} />{!!q.trim() && <button className="z-btn pri lg" onClick={() => { setF((x) => ({ ...x, title: q.trim() })); next(1); }}>Use “{q.trim().slice(0, 28)}”</button>}</div>
            <p className="dim" style={{ margin: "4px 0 14px" }}>Ready-made roles come with skills, interview questions and work scenarios. <button className="z-lnk" onClick={() => setPaste("")}>I already have a description</button></p>
            <div className="z-pick">{types.slice(0, q ? 18 : 12).map((t) => <button key={t.title} onClick={() => { setF((x) => ({ ...x, title: t.title, sector: t.sector, must: t.must, nice: t.nice, minYears: t.minYears, checks: t.checks, jd: "" })); setAbout(t.about); next(1); }}><b>{t.title}</b><span>{t.sector}</span></button>)}</div>
            {lib && !types.length && <p className="dim">No ready-made role with that name. Press Enter to use it anyway.</p>}
          </>
        ) : at === 1 ? <form className="z-form" onSubmit={(e) => { e.preventDefault(); void toText(); }}>
          <div className="z-cols">
            <label className="z-f" style={{ gridColumn: "span 2" }}>Job title<input required value={f.title} maxLength={100} onChange={set("title")} /></label>
            {st.team && <label className="z-f">Employer<select value={cid} onChange={set("clientId")}>{o.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
          </div>
          <div className="z-cols">
            <label className="z-f">Place<input required value={f.location} placeholder="City, state or country" onChange={set("location")} /></label>
            <label className="z-f">Pay<input required value={f.pay} placeholder="A range, for example $28 to $34 an hour" onChange={set("pay")} /></label>
            <label className="z-f">Type<select value={f.kind} onChange={set("kind")}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select></label>
            <label className="z-f">People to hire<input type="number" min={1} max={999} value={f.openings} onChange={(e) => setF({ ...f, openings: Number(e.target.value) })} /></label>
          </div>
          <Tags label="Must-have skills" hint="Used to rank applicants and to choose the interview questions. Keep it to what the job really needs." value={f.must} set={(must) => setF({ ...f, must })} />
          <Tags label="Nice to have" value={f.nice} set={(nice) => setF({ ...f, nice })} />
          <div className="z-cols"><label className="z-f">Least experience, in years<input type="number" min={0} max={30} value={f.minYears} onChange={(e) => setF({ ...f, minYears: Number(e.target.value) })} /></label></div>
          <Tags label="What must be checked before hiring" hint="A licence, references, a hands-on test. Recorem's reviewers see this list." value={f.checks} set={(checks) => setF({ ...f, checks })} />
          <div style={{ display: "flex", gap: 10 }}><button className="z-btn pri lg">{f.jd ? "Next" : "Write the description"}</button><button type="button" className="z-btn lg" onClick={() => next(0)}>Back</button></div>
        </form> : <div className="z-form">
          <label className="z-f">Anything to mention?<small>Shifts, the team, training, benefits. Then write it again.</small><div style={{ display: "flex", gap: 10, alignItems: "flex-end" }}><input value={about} maxLength={600} onChange={(e) => setAbout(e.target.value)} /><button type="button" className="z-btn" disabled={!!busy} onClick={write} style={{ whiteSpace: "nowrap" }}><i className="ti ti-sparkles" /> {busy === "write" ? "Writing…" : "Write it again"}</button></div></label>
          <label className="z-f">Description<small>{busy === "write" ? "Writing…" : `${words} words.${by === "ai" ? " Written by Recorem AI." : by === "template" ? " Written from a template." : ""} Change anything you like.`}</small><textarea style={{ minHeight: 380 }} value={f.jd} onChange={set("jd")} /></label>
          <div style={{ display: "flex", gap: 10 }}><button className="z-btn pri lg" disabled={!!busy || words < 10} onClick={make}>{busy === "save" ? "Saving…" : "Save and see the hiring plan"}</button><button className="z-btn lg" onClick={() => next(1)}>Back</button></div>
        </div>}
    </div>
  );
}
