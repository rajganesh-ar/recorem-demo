"use client";
import { useCallback, useEffect, useState } from "react";
import type { Match, Tuning, Weights } from "@/lib/talent/types";
import { get, post, yrs, type Overview } from "./api";

const NAMES: [keyof Weights, string][] = [["must", "Must-have skills"], ["title", "Same kind of role"], ["years", "Enough experience"], ["recent", "Skills used recently"], ["nice", "Nice-to-have skills"], ["keywords", "Words from the job text"]];
interface T { base: Weights; weights: Weights; labels: number; fits: number; exportable: number; versions: Tuning[]; recent: { id: string; name: string; job: string; fit: boolean; reason: string }[] }
type Card = Omit<Match, "name"> & { skills: string[]; degrees: string[]; certs: string[] };
interface P { before: { id: string; name: string; score: number }[]; after: { id: string; name: string; score: number }[]; agreeBefore: number | null; agreeAfter: number | null }
const pct = (x: number | null) => (x === null ? "Not tested" : `${Math.round(x * 100)}%`);

export function Tune({ o, clientId, setClientId, reload, onOpen }: { o: Overview; clientId: string; setClientId: (c: string) => void; reload: () => void; onOpen: (id: string) => void }) {
  const jobs = o.jobs.filter((j) => j.clientId === clientId);
  const [t, setT] = useState<T | null>(null);
  const [jobId, setJobId] = useState("");
  const [cards, setCards] = useState<Card[] | null>(null);
  const [why, setWhy] = useState("");
  const [p, setP] = useState<P | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const jid = jobs.some((j) => j.id === jobId) ? jobId : (jobs[0]?.id ?? "");
  const load = useCallback(() => get<T>(`tuning/${clientId}`).then(setT, (e) => setMsg({ ok: false, text: e.message })), [clientId]);
  const deal = useCallback(() => (jid ? get<{ rows: Card[] }>(`teach/${jid}`).then((r) => setCards(r.rows)) : setCards([])), [jid]);
  const look = useCallback(() => (jid ? post<P>("preview", { jobId: jid }).then(setP) : setP(null)), [jid]);
  useEffect(() => { setT(null); setMsg(null); load(); }, [load]);
  useEffect(() => { setCards(null); deal(); look(); }, [deal, look]);

  const vote = async (c: Card, fit: boolean) => {
    try {
      await post("label", { jobId: jid, candidateId: c.id, fit, reason: why });
      setWhy("");
      const left = (cards ?? []).filter((x) => x.id !== c.id);
      setCards(left);
      load();
      if (!left.length) deal();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  };
  const run = async () => {
    try {
      const r = await post<{ tuning: Tuning }>("tune", { clientId });
      setMsg({ ok: r.tuning.active, text: `Version ${r.tuning.version} is ready. ${r.tuning.note}` });
      load(); look(); reload();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  };
  const use = async (version: number) => {
    await post("tuning.use", { clientId, version });
    load(); look(); reload();
  };
  const c = cards?.[0];
  const on = t?.versions.find((v) => v.active);
  return (
    <div className="scroll" style={{ flex: 1 }}>
      <div className="t-row">
        <label>Client<select className="in" value={clientId} onChange={(e) => setClientId(e.target.value)}>{o.clients.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <label>Job<select className="in" value={jid} onChange={(e) => setJobId(e.target.value)}>{jobs.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}{!jobs.length && <option value="">No jobs yet</option>}</select></label>
      </div>
      {msg && <div className={msg.ok ? "banner ok" : "err"} style={{ textAlign: "left", padding: "8px 12px", marginBottom: 12 }} role="status">{msg.text}</div>}
      <div className="t-grid">
        <section className="card t-card">
          <h4>1. Teach: is this person a good fit?</h4>
          {!jobs.length ? <div className="empty">Add a job for this employer first.</div> : !c ? <div className="empty">{cards ? "Everyone is reviewed" : "Finding people…"}</div> : (
            <>
              <p style={{ margin: "0 0 4px" }}><b>{c.title || "Role not stated"}</b>, {yrs(c.years)}</p>
              <p className="note" style={{ marginTop: 0 }}>Names are hidden here on purpose. <button className="t-link" onClick={() => onOpen(c.id)}>Open the full CV</button></p>
              <div className="t-chips">{c.has.map((s) => <span key={s} className="chip ok"><i className="ti ti-check" />{s}</span>)}{c.missing.map((s) => <span key={s} className="chip"><i className="ti ti-minus" />{s}</span>)}</div>
              <p style={{ fontSize: 13 }}>Also: {c.skills.filter((s) => !c.has.includes(s)).join(", ") || "nothing else listed"}{!!c.degrees.length && `. ${c.degrees.join(", ")}`}{!!c.certs.length && `. ${c.certs.join(", ")}`}</p>
              <input className="in" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Why? (optional, about the job only)" aria-label="Reason" />
              <div className="tog" style={{ marginTop: 10 }}><button className="y" onClick={() => vote(c, true)}><i className="ti ti-thumb-up" /> Good fit</button><button className="n" onClick={() => vote(c, false)}><i className="ti ti-thumb-down" /> Not a fit</button></div>
            </>
          )}
        </section>
        <section className="card t-card">
          <h4>2. Tune the ranking</h4>
          <p style={{ marginTop: 0 }}><b style={{ fontSize: 22 }}>{t?.labels ?? 0}</b> verdicts: {t?.fits ?? 0} good fits, {(t?.labels ?? 0) - (t?.fits ?? 0)} not a fit</p>
          <p className="note">Needs 10 to run and 16 to be tested fairly. A quarter are held back, and the new ranking switches on only if it does at least as well on those.</p>
          <button className="btn pri" onClick={run}><i className="ti ti-adjustments" /> Tune now</button>
          <h4 style={{ marginTop: 18 }}>What counts, and how much</h4>
          {t && NAMES.map(([k, n]) => (
            <div key={k} className="t-part" title={`${n}: standard ${Math.round(t.base[k] * 100)}%, now ${Math.round(t.weights[k] * 100)}%`}>
              <span>{n}</span>
              <span className="t-dual"><b style={{ width: `${t.weights[k] * 100}%` }} /><i style={{ left: `${t.base[k] * 100}%` }} /></span>
              <span>{Math.round(t.weights[k] * 100)}%</span>
            </div>
          ))}
          <p className="note">Bar: {on ? `version ${on.version}, in use now` : "standard weights, in use now"}. Line: standard weights.</p>
        </section>
        <section className="card t-card">
          <h4>3. See the difference</h4>
          {p && jid ? (
            <>
              {p.agreeBefore !== null && <p className="note" style={{ marginTop: 0 }}>Agreement with your verdicts on this job: {pct(p.agreeBefore)} standard, {pct(p.agreeAfter)} now. This includes verdicts used for tuning; the fair test is in the version list.</p>}
              <table className="t"><thead><tr><th>#</th><th>Standard</th><th>Now</th></tr></thead><tbody>
                {p.after.map((x, i) => {
                  const was = p.before.findIndex((b) => b.id === x.id);
                  return <tr key={x.id}><td>{i + 1}</td><td>{p.before[i]?.name}</td><td>{x.name} {was < 0 ? <span className="chip acc">new</span> : was > i ? <span className="chip ok">up {was - i}</span> : was < i ? <span className="chip">down {i - was}</span> : null}</td></tr>;
                })}
              </tbody></table>
            </>
          ) : <div className="empty">Pick a job</div>}
        </section>
        <section className="card t-card">
          <h4>Versions</h4>
          <div className="t-scrollx"><table className="t"><thead><tr><th>Version</th><th>Verdicts</th><th>Standard, unseen</th><th>Tuned, unseen</th><th /></tr></thead><tbody>
            {t?.versions.map((v) => <tr key={v.id}><td>{v.version}</td><td>{v.labels}</td><td>{pct(v.before)}</td><td>{pct(v.after)}</td><td>{v.active ? <span className="chip ok">in use</span> : <button className="btn sm" onClick={() => use(v.version)}>Use</button>}</td></tr>)}
            <tr><td>Standard</td><td>None</td><td /><td /><td>{on ? <button className="btn sm" onClick={() => use(0)}>Use</button> : <span className="chip ok">in use</span>}</td></tr>
          </tbody></table></div>
          <h4 style={{ marginTop: 18 }}>For Recorem's own model, later</h4>
          <p className="note" style={{ marginTop: 0 }}>Your verdicts also build a training file. It has only people who opted in, with names, contact and personal details removed. Check it before use: automatic removal can miss things.</p>
          <a className="btn sm" href={`/api/talent/export/training.jsonl?client=${clientId}`}><i className="ti ti-download" /> Training file ({t?.exportable ?? 0} examples)</a>
        </section>
      </div>
    </div>
  );
}
