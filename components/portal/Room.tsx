"use client";
import { useEffect, useState } from "react";
import { mmss } from "@/lib/client";
import { STAGES, type Stage, type Sum } from "@/lib/talent/types";
import type { Line } from "@/lib/types";
import { post } from "../talent/api";
import { QR } from "../ui";
import type { PJob } from "./Jobs";
import { Avatar, Crumbs, Head, Loading, None, StagePill, useEnv, useGet } from "./kit";
import { useShare } from "./Share";

interface Tile { id: string; name: string; title: string; stage: Stage; at: number; sum: Sum | null; fit: string; met: number; must: number; line: Line | null; from: number | null; by: "voice" | "typing" | null; review: string | null; sample: boolean }
interface Wall { job: PJob; employer: string; rows: Tile[]; lan: string | null; voice: boolean; ai: boolean }

/** Everyone applying right now, on one screen. Made for a meeting room or a hiring event. */
export function Room({ id }: { id?: string }) {
  const { o, st, go, say } = useEnv();
  const open = o.jobs.filter((j) => j.open);
  const jid = id && o.jobs.some((j) => j.id === id) ? id : (open.find((j) => j.applications)?.id ?? open[0]?.id);
  const { d, err, load } = useGet<Wall>(jid ? `wall/${jid}` : null, 1500);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const { link, local } = useShare(d?.job.short, d?.lan ?? null);
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(t); }, []);
  useEffect(() => {
    const root = document.querySelector(".z")!;
    root.classList.toggle("show", show);
    const f = () => !document.fullscreenElement && setShow(false);
    document.addEventListener("fullscreenchange", f);
    return () => { root.classList.remove("show"); document.removeEventListener("fullscreenchange", f); };
  }, [show]);
  const present = async () => { if (show) { if (document.fullscreenElement) await document.exitFullscreen().catch(() => {}); return setShow(false); } setShow(true); await document.documentElement.requestFullscreen?.().catch(() => {}); };
  const sim = async (b: object, t: string) => { setBusy(true); try { await post("sim", { jobId: jid, ...b }); await load(); say(t); } catch (e) { say((e as Error).message, true); } setBusy(false); };
  if (!jid) return <div className="z-page"><Crumbs at={[["Home", "home"], ["Live room"]]} /><None icon="ti-broadcast" text="Publish a job first. Then everyone who applies shows up here as it happens."><button className="z-btn pri" onClick={() => go("jobs")}>See your jobs</button></None></div>;
  if (!d) return <div className="z-page"><Loading err={err} /></div>;
  const live = d.rows.filter((r) => r.sum?.talk === "live").length;
  const ready = d.rows.filter((r) => STAGES.indexOf(r.stage as never) >= STAGES.indexOf("review")).length;
  const sims = d.rows.filter((r) => r.sample).length;
  return (
    <div className="z-page" style={{ maxWidth: 1700 }}>
      <Crumbs at={[["Home", "home"], ["Live room"]]} />
      <Head title={show ? <>{d.job.title} <span className="dim" style={{ fontWeight: 400 }}>{d.employer}</span></> : "Live room"} sub={`${d.rows.length} applied, ${live} with Ava now, ${ready} finished their steps.`}><div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        {!show && <select className="z-in" style={{ maxWidth: 280, minHeight: 44 }} aria-label="Job" value={jid} onChange={(e) => go(`live/${e.target.value}`)}>{[...open, ...o.jobs.filter((j) => j.id === jid && !j.open)].map((j) => <option key={j.id} value={j.id}>{j.title}{st.team ? `, ${o.clients.find((c) => c.id === j.clientId)?.name}` : ""}</option>)}</select>}
        <button className="z-btn lg pri" onClick={present}><i className={`ti ti-${show ? "x" : "presentation"}`} /> {show ? "Stop" : "Show on the big screen"}</button></div></Head>
      <div className="z-room">
        <aside className="z-join"><h2>{d.job.open ? "Scan to apply" : "This job is closed"}</h2>{d.job.open && link && <><div className="qr"><QR text={`${link}?live=1`} size={show ? 232 : 200} /></div><code>{link.replace(/^https?:\/\//, "")}</code><p>Add a CV, then talk to Ava. Any number of people can do it at the same time.</p>{local && <p>Use a phone on this computer's Wi-Fi. Phones type their answers here; speaking works once it's online.</p>}</>}
          {!show && d.job.open && <div style={{ marginTop: 20, paddingTop: 18, borderTop: "1px solid #2A3247", display: "grid", gap: 10 }}><button className="z-btn" disabled={busy} onClick={() => sim({ n: 5 }, "Five simulated people are applying")}><i className="ti ti-users-plus" /> {busy ? "Adding…" : "Add 5 simulated people"}</button>{!!sims && <button className="z-lnk" style={{ color: "#AEB7D0", fontWeight: 400 }} onClick={() => sim({ clear: true }, "Simulated people removed")}>Remove the {sims} simulated</button>}<p style={{ margin: 0, fontSize: 12.5 }}>Made-up people with scripted answers, always marked as simulated.</p></div>}</aside>
        <div>{d.rows.length ? <div className="z-wall">{d.rows.map((r) => <PersonTile key={r.id} r={r} open={() => go(`applicant/${r.id}`)} />)}</div> : <None icon="ti-qrcode" text="Waiting for the first person to apply." />}</div>
      </div>
    </div>
  );
}

function PersonTile({ r, open }: { r: Tile; open: () => void }) {
  const x = r.sum;
  const talk = x?.talk ?? "none";
  const past = STAGES.indexOf(r.stage as never) >= STAGES.indexOf("review");
  const steps: [string, string][] = [["Ava", talk === "done" || talk === "scoring" ? "d" : talk === "live" ? "n" : ""], ["Skills", x?.check === "done" || x?.check === "skip" ? "d" : x?.check === "live" ? "n" : ""], ["Review", STAGES.indexOf(r.stage as never) > STAGES.indexOf("review") || r.review ? "d" : r.stage === "review" ? "n" : ""]];
  return (
    <article className={`z-tile ${talk === "live" ? "on" : past ? "done" : ""}`} role="button" tabIndex={0} onClick={open} onKeyDown={(e) => e.key === "Enter" && open()}>
      <div className="z-who"><Avatar name={r.name} /><div style={{ minWidth: 0, flex: 1 }}><b style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.name}</b><span className="dim">{r.sample ? "simulated" : r.title || "New applicant"}</span></div>{talk === "live" && <span className="z-wave" aria-hidden><i /><i /><i /><i /></span>}</div>
      <div className="cap" aria-live="off">{talk === "live" && r.line ? <><b>{r.line.role === "agent" ? "Ava" : r.name.split(" ")[0]}:</b> {r.line.text}</> : talk === "scoring" ? "Reading the answers…" : r.fit}</div>
      <div className="z-prog">{steps.map(([n, s]) => <span key={n} className={s}>{n}</span>)}</div>
      <footer>{talk === "live" ? <><span className="z-chip live">{r.by === "typing" ? "Typing" : "Talking"}</span>{r.from && <span className="num">{mmss(Math.max(0, (Date.now() - r.from) / 1000))}</span>}</> : x && x.score !== null ? <><span>Interview <b>{x.score}</b></span>{x.right !== null && <span>Skills <b>{x.right}/{x.of}</b></span>}</> : <><StagePill s={r.stage} />{!!r.must && <span><b>{r.met}</b> of {r.must} skills</span>}</>}</footer>
    </article>
  );
}
