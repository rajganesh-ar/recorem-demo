"use client";
import { ago } from "@/lib/client";
import { Avatar, Crumbs, Head, Loading, None, Sample, useEnv, useGet, type AppRow } from "./kit";

interface Queue { waiting: AppRow[]; people: AppRow[]; going: AppRow[]; done: number; verified: number; recent: AppRow[] }
/** Recorem's own work: read the evidence, say what was checked, pass people on. */
export function Review() {
  const { go } = useEnv();
  const { d, err } = useGet<Queue>("queue", 5000);
  if (!d) return <div className="z-page"><Loading err={err} /></div>;
  const list = (rows: AppRow[], btn: string, extra?: (r: AppRow) => React.ReactNode) => <div>{rows.map((r) => <div className="z-line" key={r.id} style={{ alignItems: "center", padding: "14px 0" }}><Avatar name={r.name} /><div><a className="z-lnk" href={`#/applicant/${r.id}`}>{r.name}</a>{r.sample && <> <Sample /></>} <span className="dim">{r.job}, {r.employer}</span><div className="ink2" style={{ maxWidth: 760 }}>{extra ? extra(r) : r.summary}</div></div>
    <div className="z-hide" style={{ flex: "none", display: "flex", gap: 22 }}>{r.sum?.score !== null && r.sum && <span className="dim">Interview <b style={{ color: "var(--ink)" }}>{r.sum.score}</b></span>}{r.sum && r.sum.right !== null && <span className="dim">Skills <b style={{ color: "var(--ink)" }}>{r.sum.right}/{r.sum.of}</b></span>}{!!r.sum?.signals && <span className="z-chip warn">{r.sum.signals} to ask about</span>}</div>
    <time>{ago(r.stageAt)}</time><button className="z-btn" onClick={() => go(`applicant/${r.id}`)}>{btn}</button></div>)}</div>;
  return (
    <div className="z-page">
      <Crumbs at={[["Home", "home"], ["Review desk"]]} />
      <Head title="Review desk" sub={`${d.done} reviewed this week, ${d.verified} verified. The employer always makes the decision.`} />
      {!!d.people.length && <section className="z-sec"><h2>Asked for a person</h2>{list(d.people, "Contact them")}</section>}
      <section className="z-sec"><h2>Waiting for you {!!d.waiting.length && <span className="dim">longest first</span>}</h2>{d.waiting.length ? list(d.waiting, "Review") : <None icon="ti-shield-check" text="Nobody is waiting. People arrive here when they finish their interview and skills check." />}</section>
      {!!d.going.length && <section className="z-sec"><h2>On their way</h2>{list(d.going, "Open", (r) => (r.sum?.talk === "live" ? "Talking to Ava now." : r.sum?.next || r.summary))}</section>}
      {!!d.recent.length && <section className="z-sec"><h2>Reviewed lately</h2>{list(d.recent, "Open", (r) => <>{r.review?.outcome === "verified" ? `Verified: ${r.review.levels.map((n) => `level ${n}`).join(", ")}` : "Passed on with a question"} by {r.by}</>)}</section>}
    </div>
  );
}
