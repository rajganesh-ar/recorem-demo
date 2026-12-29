"use client";
import { useCallback, useEffect, useState } from "react";
import { ago } from "@/lib/client";
import { STAGE_NAME, stageLow, STAGES, type Stage } from "@/lib/talent/types";
import { get, post, type Overview } from "./api";

interface Card { id: string; candidateId: string; name: string; sample: boolean; job: string; employer: string; stage: Stage; stageAt: number; via: string; checks: string[]; score: number; last?: { by: string; reason?: string } }
const ALL: Stage[] = [...STAGES, "rejected"];
const REASONS = ["Missing a must-have skill", "Not enough experience", "Not available", "Withdrew", "Job filled"];

/** Every application by stage. People move cards; nothing moves or rejects anyone by itself. */
export function Pipeline({ o, clientId, setClientId, onOpen, reload }: { o: Overview; clientId: string; setClientId: (s: string) => void; onOpen: (id: string) => void; reload: () => void }) {
  const [jobId, setJobId] = useState("");
  const [d, setD] = useState<{ count: Record<Stage, number>; total: number; rows: Card[] } | null>(null);
  const [err, setErr] = useState("");
  const [over, setOver] = useState<Stage | "">("");
  const [no, setNo] = useState<Card | null>(null);
  const jobs = o.jobs.filter((j) => !clientId || j.clientId === clientId);
  const jid = jobs.some((j) => j.id === jobId) ? jobId : "";
  const load = useCallback(() => get<NonNullable<typeof d>>(`pipeline?client=${encodeURIComponent(clientId)}&job=${encodeURIComponent(jid)}`).then((x) => { setD(x); setErr(""); }, (e) => setErr(e.message)), [clientId, jid]);
  useEffect(() => {
    void load();
    const t = setInterval(() => !document.hidden && load(), 10000);
    return () => clearInterval(t);
  }, [load, o.samplesOn, o.samples]);
  const move = async (c: Card, stage: Stage, reason = "") => {
    if (c.stage === stage) return;
    if (stage === "rejected" && !reason) return setNo(c);
    setNo(null);
    setD((x) => x && { ...x, count: { ...x.count, [c.stage]: x.count[c.stage] - 1, [stage]: x.count[stage] + 1 }, rows: x.rows.map((r) => (r.id === c.id ? { ...r, stage, stageAt: Date.now() } : r)).sort((a, b) => b.stageAt - a.stageAt) });
    try {
      await post("stage", { id: c.id, stage, reason });
      reload();
    } catch (e) {
      setErr((e as Error).message);
    }
    void load();
  };
  return (
    <>
      <div className="b-bar">
        {o.team && <select className="in" aria-label="Employer" value={clientId} onChange={(e) => setClientId(e.target.value)}><option value="">All employers</option>{o.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
        <select className="in" aria-label="Job" value={jid} onChange={(e) => setJobId(e.target.value)}><option value="">All jobs</option>{jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}</select>
        <span className="note" style={{ marginLeft: "auto" }}>Drag a card, or use its menu. A person makes every move.</span>
      </div>
      {err && <div className="err">{err}</div>}
      {no && <div className="banner p-why" role="dialog" aria-label="Reason"><span>Why isn't <b>{no.name}</b> going further? Give a job-related reason.</span>{REASONS.map((r) => <button key={r} className="btn sm" onClick={() => move(no, "rejected", r)}>{r}</button>)}<button className="btn sm" onClick={() => setNo(null)}>Cancel</button></div>}
      {d && !d.total && <div className="card empty">No applications yet. They arrive from careers pages, the connector and events.</div>}
      <div className="p-board">
        {ALL.map((s) => (
          <section key={s} aria-label={STAGE_NAME[s]} className={`p-col ${over === s ? "over" : ""} ${s}`} onDragOver={(e) => { e.preventDefault(); setOver(s); }} onDragLeave={() => setOver("")} onDrop={(e) => { e.preventDefault(); setOver(""); const c = d?.rows.find((r) => r.id === e.dataTransfer.getData("text/plain")); if (c) void move(c, s); }}>
            <h4>{STAGE_NAME[s]} <span>{d?.count[s] ?? 0}</span></h4>
            <div className="p-list">
              {d?.rows.filter((r) => r.stage === s).map((r) => (
                <article key={r.id} className="p-card" draggable onDragStart={(e) => { e.dataTransfer.setData("text/plain", r.id); e.dataTransfer.effectAllowed = "move"; }}>
                  <div className="p-top"><button className="t-link" onClick={() => onOpen(r.id)}>{r.name}</button><b title="Match with the job">{r.score}</b></div>
                  <div className="note">{r.job}{o.team && !clientId && <><br />{r.employer}</>}</div>
                  <div className="note">{r.last?.reason ? `${r.last.reason}, ` : ""}{ago(r.stageAt)}{r.sample && <> <span className="chip">sample</span></>}</div>
                  <select aria-label={`Move ${r.name}`} value={r.stage} onChange={(e) => move(r, e.target.value as Stage)}>{ALL.map((x) => <option key={x} value={x}>{x === r.stage ? STAGE_NAME[x] : `Move to ${stageLow(x)}`}</option>)}</select>
                </article>
              ))}
              {(d?.count[s] ?? 0) > 40 && <div className="note" style={{ padding: 8 }}>Newest 40 shown. Pick a job to see the rest.</div>}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
