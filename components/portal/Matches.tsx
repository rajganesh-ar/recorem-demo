"use client";
import { useState } from "react";
import type { Match, Review } from "@/lib/talent/types";
import { lines, post, yrs } from "../talent/api";
import type { Part } from "./Job";
import { Loading, None, useEnv, useGet } from "./kit";

const PARTS = [["must", "Must-have skills"], ["title", "Same kind of role"], ["years", "Enough experience"], ["recent", "Skills used recently"], ["nice", "Nice-to-have skills"], ["keywords", "Words from the job text"]] as const;
/** People Recorem already knows who fit this job. Employers see how many and can ask Recorem to invite them; names stay with Recorem until someone applies. */
export function Matches({ d, run, busy }: Part) {
  const { st, person, say } = useEnv();
  const [note, setNote] = useState("");
  const [open, setOpen] = useState("");
  const [prog, setProg] = useState<{ n: number; of: number } | null>(null);
  const { d: m, err, load } = useGet<{ rows: Match[]; ms: number; total: number; tuning: number | null }>(st.team ? `matches/${d.job.id}` : null);
  const asked = d.pool.asked && !d.pool.asked.done ? d.pool.asked : null;
  if (!st.team)
    return (
      <div className="z-card" style={{ maxWidth: 640, padding: "32px 34px" }}>
        <div style={{ fontSize: 44, fontWeight: 650, lineHeight: 1, letterSpacing: "-.02em" }}>{d.pool.strong}</div>
        <h2 style={{ margin: "8px 0" }}>{d.pool.strong === 1 ? "person" : "people"} in Recorem's talent pool look like a strong fit</h2>
        <p className="ink2">Recorem can invite them to apply. You see who they are once they've said yes.</p>
        {asked ? <div className="z-ok" style={{ margin: 0 }}>You asked Recorem to invite people. We'll let you know as they apply.</div> : <div className="z-form"><label className="z-f">Anything Recorem should know?<input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="Start date, shifts, how many people" /></label><div><button className="z-btn pri lg" disabled={!!busy || !d.job.open} onClick={() => run("ask", () => post("job.ask", { jobId: d.job.id, note }), "Recorem has your request")}>Ask Recorem to invite them</button>{!d.job.open && <p className="dim" style={{ margin: "8px 0 0" }}>Publish the job first.</p>}</div></div>}
      </div>
    );
  const review = async () => {
    setProg({ n: 0, of: 0 });
    let bad = 0;
    try {
      await lines("review", { jobId: d.job.id, count: 10 }, (e) => {
        if (e.type === "start") setProg({ n: 0, of: e.total as number });
        if (e.type === "failed") bad++;
        if (e.type === "review" || e.type === "failed") setProg((p) => p && { ...p, n: p.n + 1 });
        void (e.review as Review);
      });
      if (bad) say(`${bad} couldn't be read. Run it again to retry those.`, true);
    } catch (e) { say((e as Error).message, true); }
    setProg(null);
    await load();
  };
  const verdict = async (x: Match, fit: boolean) => { try { await post("label", { jobId: d.job.id, candidateId: x.id, fit: x.label === fit ? null : fit }); await load(); } catch (e) { say((e as Error).message, true); } };
  return (
    <>
      {asked && <div className="z-info" style={{ marginBottom: 18, display: "flex", gap: 12, alignItems: "center" }}><div style={{ flex: 1 }}><b>{d.client.name} asked you to invite people from the pool.</b> {asked.note}</div><button className="z-btn" onClick={() => run("ask", () => post("job.ask", { jobId: d.job.id }), "Marked as done")}>Mark as done</button></div>}
      <div className="z-bar"><span className="dim">{m ? `${m.total.toLocaleString()} people ranked${m.tuning ? ` with ${d.client.name}'s own matching` : ""}. Names, age, gender and address never count.` : "Ranking…"}</span><span className="sp" /><button className="z-btn" disabled={!!prog || !st.ai} title={st.ai ? undefined : "Recorem AI isn't connected on this computer"} onClick={review}><i className="ti ti-sparkles" /> {prog ? `Reading ${prog.n} of ${prog.of}` : "Read the top ten closely"}</button></div>
      {!m ? <Loading err={err} /> : !m.rows.length ? <None icon="ti-users" text="Nobody in the pool fits this job yet." /> : <div className="z-wrap"><table className="z-tab"><thead><tr><th>Match</th><th>Name</th><th>Experience</th><th>Must-have skills</th><th>Good fit?</th></tr></thead><tbody>
        {m.rows.map((x) => [
          <tr key={x.id}><td className="num"><button className="z-lnk" aria-expanded={open === x.id} title="See why" onClick={() => setOpen(open === x.id ? "" : x.id)}>{Math.round(x.score)} <i className={`ti ti-chevron-${open === x.id ? "up" : "down"}`} /></button></td>
            <td><button className="z-lnk" onClick={() => person(x.id)}>{x.name}</button>{x.applied && <> <span className="z-chip acc">applied</span></>}{x.id.startsWith("sample-") && <> <span className="z-chip">sample</span></>}<div className="sum">{x.review?.summary || x.title}</div></td>
            <td style={{ whiteSpace: "nowrap" }}>{yrs(x.years)}</td><td><div className="z-chips">{x.has.map((s) => <span className="z-chip ok" key={s}><i className="ti ti-check" />{s}</span>)}{x.missing.map((s) => <span className="z-chip" key={s} title="Not found in the CV">{s}</span>)}</div></td>
            <td><div className="z-pill" style={{ flexWrap: "nowrap" }}><button className={x.label === true ? "on" : ""} aria-pressed={x.label === true} onClick={() => verdict(x, true)}>Yes</button><button className={x.label === false ? "on" : ""} aria-pressed={x.label === false} onClick={() => verdict(x, false)}>No</button></div></td></tr>,
          open === x.id && <tr key={`${x.id}x`}><td colSpan={5} style={{ background: "#FAFAFC" }}><div className="z-half"><div className="z-fun">{PARTS.map(([k, n]) => <button key={k} style={{ cursor: "default", gridTemplateColumns: "170px 1fr 40px" }} tabIndex={-1}><span>{n}</span><span className="bar"><b style={{ width: `${x.parts[k] * 100}%` }} /></span><em>{Math.round(x.parts[k] * 100)}</em></button>)}</div>{x.review ? <div>{x.review.strengths.map((s) => <p key={s.point}><b>{s.point}</b> <span className="dim">“{s.quote}”{s.found ? "" : " (not found in the CV, check it)"}</span></p>)}{!!x.review.gaps.length && <p><b>Unclear:</b> {x.review.gaps.join("; ")}</p>}<p><b>Ask first:</b> {x.review.ask}</p></div> : <p className="dim">Not read closely yet.</p>}</div></td></tr>,
        ])}</tbody></table></div>}
    </>
  );
}
