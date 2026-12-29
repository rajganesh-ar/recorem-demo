"use client";
import { useEffect, useRef, useState } from "react";
import { ago } from "@/lib/client";
import { SKILLS } from "@/lib/talent/skills";
import { STAGE_NAME, STAGES, type Stage } from "@/lib/talent/types";
import { get, REGION, type Row } from "../talent/api";
import { People } from "../talent/Bits";
import { Avatar, Blade, Crumbs, Head, Loading, None, Sample, StagePill, useEnv, useGet, type AppRow } from "./kit";
import type { Full } from "./Applicant";

/** The list of applicants, for one job or all of them. */
export function Applicants({ job, stage = "" }: { job?: string; stage?: string }) {
  const { o, st, go } = useEnv();
  const [f, setF] = useState({ stage: stage || "open", job: job ?? "", q: "", sort: "new" });
  const [pick, setPick] = useState<string[]>([]);
  const [cmp, setCmp] = useState(false);
  const u = new URLSearchParams({ stage: f.stage === "all" ? "" : f.stage, job: job ?? f.job, q: f.q, sort: f.sort });
  const { d, err } = useGet<{ count: Record<Stage, number>; total: number; rows: AppRow[] }>(`applicants?${u}`, 5000);
  const seen = useRef(d);
  if (d) seen.current = d;
  const x = d ?? seen.current;
  const sum = x ? Object.values(x.count).reduce((a, b) => a + b, 0) : 0;
  const open = x ? sum - x.count.hired - x.count.rejected : 0;
  const body = (
    <>
      <div className="z-bar"><div className="z-pill" role="group" aria-label="Step">
        {([["open", "In progress", open], ...STAGES.map((s) => [s, STAGE_NAME[s], x?.count[s] ?? 0]), ["rejected", STAGE_NAME.rejected, x?.count.rejected ?? 0], ["all", "Everyone", sum]] as [string, string, number][]).filter(([k, , n]) => n || ["open", "all", f.stage].includes(k)).map(([k, l, n]) => <button key={k} className={f.stage === k ? "on" : ""} aria-pressed={f.stage === k} onClick={() => setF({ ...f, stage: k })}>{l}<em>{n}</em></button>)}
      </div></div>
      <div className="z-bar">
        <input className="z-in" style={{ width: 230 }} placeholder="Name or skill" aria-label="Find by name or skill" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        {!job && <select className="z-in" style={{ maxWidth: 260 }} aria-label="Job" value={f.job} onChange={(e) => setF({ ...f, job: e.target.value })}><option value="">Every job</option>{o.jobs.filter((j) => j.applications).map((j) => <option key={j.id} value={j.id}>{j.title}{st.team ? `, ${o.clients.find((c) => c.id === j.clientId)?.name}` : ""}</option>)}</select>}
        <select className="z-in" aria-label="Order" value={f.sort} onChange={(e) => setF({ ...f, sort: e.target.value })}><option value="new">Newest first</option><option value="match">Best match first</option><option value="score">Best interview first</option></select>
        <span className="sp" />
        {pick.length > 1 ? <button className="z-btn pri" onClick={() => setCmp(true)}><i className="ti ti-columns" /> Compare {pick.length}</button> : <span className="dim">Tick two to four people to compare them</span>}
      </div>
      {err && <Loading err={err} />}
      {!x ? <Loading /> : x.rows.length ? <div className="z-wrap"><table className="z-tab"><thead><tr><th style={{ width: 20 }} aria-label="Compare" /><th>Candidate</th>{!job && <th>Job</th>}<th>Step</th><th>Match</th><th>Interview</th><th>Skills check</th></tr></thead><tbody>
        {x.rows.map((r) => <tr key={r.id} className="go" onClick={() => go(`applicant/${r.id}`)}>
          <td onClick={(e) => e.stopPropagation()}><input type="checkbox" style={{ width: 16, height: 16, accentColor: "var(--acc)" }} aria-label={`Compare ${r.name}`} checked={pick.includes(r.id)} disabled={!pick.includes(r.id) && pick.length > 3} onChange={(e) => setPick(e.target.checked ? [...pick, r.id] : pick.filter((y) => y !== r.id))} /></td>
          <td><div className="z-who"><Avatar name={r.name} /><div style={{ minWidth: 0 }}><a className="z-lnk" href={`#/applicant/${r.id}`} onClick={(e) => e.stopPropagation()}>{r.name}</a>{r.sample && <> <Sample /></>}{r.unread && <> <span className="z-chip acc"><i className="ti ti-message" />New message</span></>}<div className="sum">{r.summary}</div></div></div></td>
          {!job && <td>{r.job}{st.team && <div className="sum">{r.employer}</div>}</td>}
          <td><StagePill s={r.stage} live={r.sum?.talk === "live"} gone={r.withdrawn} /><div className="sum">{ago(r.stageAt)}</div></td>
          <td className="num"><b>{r.match}</b>{!!r.must && <div className="sum" style={{ whiteSpace: "nowrap" }}>{r.met} of {r.must} skills</div>}</td>
          <td className="num">{r.sum?.score ?? <span className="dim">–</span>}</td>
          <td className="num">{r.sum && r.sum.right !== null ? `${r.sum.right} of ${r.sum.of}` : <span className="dim">–</span>}</td>
        </tr>)}</tbody></table>{x.total > x.rows.length && <p className="dim" style={{ padding: 14 }}>The first {x.rows.length} of {x.total}. Pick a step or a job to see fewer.</p>}</div>
        : <None icon="ti-users" text={sum ? "Nobody matches this filter." : job ? "Nobody has applied yet." : "No applicants yet. They show up here the moment they apply."}>{job && !sum && <button className="z-btn pri" onClick={() => go(`job/${job}/share`)}>Share the job</button>}</None>}
      {cmp && <Compare ids={pick} onClose={() => setCmp(false)} />}
    </>
  );
  if (job) return body;
  return <div className="z-page"><Crumbs at={[["Home", "home"], ["Candidates"]]} /><Head title="Candidates" sub="Everyone who applied, with a summary of their CV and what they've done so far." /><div>{body}</div></div>;
}

function Compare({ ids, onClose }: { ids: string[]; onClose: () => void }) {
  const { go } = useEnv();
  const [d, setD] = useState<Full[] | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { Promise.all(ids.map((i) => get<Full>(`applicant/${i}`))).then(setD, (e) => setErr(e.message)); }, [ids]);
  const row = (n: string, f: (x: Full) => React.ReactNode) => <tr key={n}><th scope="row">{n}</th>{d!.map((x) => <td key={x.app.id}>{f(x)}</td>)}</tr>;
  return (
    <Blade title="Side by side" wide onClose={onClose}>
      {!d ? <Loading err={err} /> : <div className="z-cmp"><table><thead><tr><th />{d.map((x) => <td key={x.app.id}><div className="z-who"><Avatar name={x.person.name} /><div><b>{x.person.name}</b><div className="dim">{x.person.title}</div></div></div></td>)}</tr></thead><tbody>
        {row("Step", (x) => <StagePill s={x.app.stage} live={x.app.sum?.talk === "live"} gone={!!x.app.withdrawn} />)}
        {row("In short", (x) => x.fit.line)}
        {row("Match", (x) => <><b>{x.row.match}</b> of 100</>)}
        {row("Must-have skills", (x) => <div className="z-chips">{x.fit.met.map((s) => <span key={s} className="z-chip ok"><i className="ti ti-check" />{s}</span>)}{x.fit.missing.map((s) => <span key={s} className="z-chip">{s} not found</span>)}</div>)}
        {row("Interview", (x) => (x.record?.c.callScore ? <><b>{x.record.c.callScore.overall}</b> of 100<div className="ink2">{x.record.c.callScore.summary}</div></> : <span className="dim">Not done</span>))}
        {row("Skills check", (x) => (x.app.sum && x.app.sum.right !== null ? `${x.app.sum.right} of ${x.app.sum.of} right` : <span className="dim">Not done</span>))}
        {row("Checked by Recorem", (x) => (x.app.review ? x.app.review.levels.length ? x.app.review.levels.map((l) => `Level ${l.n}`).join(", ") : "Passed on with a question" : <span className="dim">Not yet</span>))}
        {row("Your rating", (x) => (x.row.stars ? `${x.row.stars} of 5` : <span className="dim">None yet</span>))}
        {row("Can start", (x) => x.fit.notice ?? <span className="dim">Not in the CV</span>)}
        {row("", (x) => <button className="z-btn" onClick={() => { onClose(); go(`applicant/${x.app.id}`); }}>Open</button>)}
      </tbody></table></div>}
      <p className="dim" style={{ marginTop: 16 }}>Scores help you choose who to talk to. They don't decide anything.</p>
    </Blade>
  );
}

/** Recorem's own pool: every CV, searchable. */
export function Pool() {
  const { o, person, reload, say } = useEnv();
  const [f, setF] = useState({ text: "", skill: "", min: "", region: "", review: false });
  const [r, setR] = useState<{ total: number; rows: Row[] } | null>(null);
  const [up, setUp] = useState<{ added: number; merged: number; files: { file: string; result: string }[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [optIn, setOptIn] = useState(false);
  const [n, setN] = useState(0);
  const seq = useRef(0);
  const url = (from: number) => {
    const u = new URLSearchParams({ from: String(from) });
    if (f.text.trim()) u.set("text", f.text.trim());
    if (f.skill) u.append("skill", f.skill);
    if (f.min) u.set("min", f.min);
    if (f.region) u.set("region", f.region);
    if (f.review) u.set("review", "1");
    return `people?${u}`;
  };
  useEffect(() => {
    const me = ++seq.current;
    const t = setTimeout(() => get<{ total: number; rows: Row[] }>(url(0)).then((x) => { if (me === seq.current) setR(x); }, (e) => say(e.message, true)), 150);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f, n, o.samplesOn, o.total]);
  const more = async () => {
    const me = seq.current;
    const x = await get<{ total: number; rows: Row[] }>(url(r!.rows.length));
    if (me === seq.current) setR((p) => p && { ...x, rows: [...p.rows, ...x.rows] });
  };
  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    const sum = { added: 0, merged: 0, files: [] as { file: string; result: string }[] };
    try {
      const all = [...files];
      for (let i = 0; i < all.length; i += 10) {
        const d = new FormData();
        all.slice(i, i + 10).forEach((x) => d.append("files", x));
        if (optIn) d.set("training", "yes");
        const q = await fetch("/api/talent/upload", { method: "POST", body: d });
        const j = await q.json();
        if (!q.ok) throw new Error(j.error);
        sum.added += j.added; sum.merged += j.merged; sum.files.push(...j.files);
      }
    } catch (e) { say((e as Error).message, true); }
    setUp(sum.files.length ? sum : null);
    setBusy(false);
    setN((x) => x + 1);
    void reload();
  };
  return (
    <>
      <div className="z-bar">
        <input className="z-in" style={{ flex: 1, minWidth: 220 }} value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} placeholder="Name, company or any word in a CV" aria-label="Search the pool" />
        <select className="z-in" aria-label="Skill" value={f.skill} onChange={(e) => setF({ ...f, skill: e.target.value })}><option value="">Any skill</option>{[...SKILLS].sort().map((s) => <option key={s}>{s}</option>)}</select>
        <select className="z-in" aria-label="Experience" value={f.min} onChange={(e) => setF({ ...f, min: e.target.value })}><option value="">Any experience</option>{[2, 5, 8, 12].map((y) => <option key={y} value={y}>{y}+ years</option>)}</select>
        <select className="z-in" aria-label="Country" value={f.region} onChange={(e) => setF({ ...f, region: e.target.value })}><option value="">Any country</option>{Object.entries(REGION).map(([k, x]) => <option key={k} value={k}>{x}</option>)}</select>
      </div>
      <div className="z-bar"><span role="status">{r ? `${r.total.toLocaleString()} people` : "Loading…"}</span><label className="z-tick"><input type="checkbox" checked={f.review} onChange={(e) => setF({ ...f, review: e.target.checked })} />Only records to check</label><span className="sp" />
        <label className="z-tick"><input type="checkbox" checked={optIn} onChange={(e) => setOptIn(e.target.checked)} />They opted in to AI training</label>
        <label className="z-btn pri"><i className="ti ti-upload" /> {busy ? "Reading…" : "Add CVs"}<input type="file" multiple accept=".pdf,.doc,.docx,.txt" className="t-file" disabled={busy} onChange={(e) => { void upload(e.target.files); e.target.value = ""; }} /></label></div>
      {up && <div className="z-ok">{up.added} added, {up.merged} merged with someone already here.{up.files.filter((x) => x.result !== "Added").map((x, i) => <div key={i}>{x.file}: {x.result}</div>)}</div>}
      {r && (r.rows.length ? <div className="z-wrap"><People rows={r.rows} onOpen={person} />{r.rows.length < r.total && <div style={{ padding: 16, textAlign: "center" }}><button className="z-btn" onClick={more}>Show more</button></div>}</div> : <None icon="ti-address-book" text="Nobody matches. Try fewer filters." />)}
    </>
  );
}
