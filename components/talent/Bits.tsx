"use client";
import { useEffect, useRef, useState } from "react";
import { get, REGION, yrs, type Row } from "./api";

interface Full extends Row { email: string; phone: string; degrees: string[]; certs: string[]; text: string; file: string; consentTraining: boolean; consentNote: string; consentCall?: boolean; versions: number; applications: { job: string; at: number; via: string }[] }
export function Person({ id, onClose, onForget }: { id: string; onClose: () => void; onForget?: () => void }) {
  const [p, setP] = useState<Full | null>(null);
  const [err, setErr] = useState("");
  const [sure, setSure] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setP(null);
    setSure(false);
    get<Full>(`people/${id}`).then(setP, (e) => setErr(e.message));
    box.current?.focus();
  }, [id]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="t-drawer" role="dialog" aria-label="Candidate" tabIndex={-1} ref={box}>
      <div className="pane-h">
        <span>{p?.name ?? "Candidate"}{p?.sample && <> <span className="chip">sample, not a real person</span></>}</span>
        <button className="btn sm" onClick={onClose} aria-label="Close"><i className="ti ti-x" /></button>
      </div>
      <div className="scroll pad" style={{ flex: 1 }}>
        {err && <div className="err">{err}</div>}
        {p && (
          <>
            <p style={{ marginTop: 0 }}><b>{p.title || "Title not found"}</b></p>
            {p.needsReview && <div className="banner" style={{ textAlign: "left", marginBottom: 10 }}>{p.needsReview}</div>}
            <dl className="kv">
              <dt>Experience</dt><dd>{yrs(p.years)}</dd>
              <dt>Location</dt><dd>{p.location || "Not stated"}{p.region !== "Other" && `, ${REGION[p.region]}`}</dd>
              <dt>Email</dt><dd>{p.email || "Not in CV"}</dd>
              <dt>Phone</dt><dd>{p.phone || "Not in CV"}</dd>
              <dt>Education</dt><dd>{p.degrees.join(", ") || "Not found"}</dd>
              {!!p.certs.length && <><dt>Certificates</dt><dd>{p.certs.join("; ")}</dd></>}
              <dt>AI training</dt><dd>{p.consentTraining ? "Opted in" : "Not opted in"}<div className="note">{p.consentNote}</div></dd>
              <dt>Came from</dt><dd>{p.source}{p.versions > 1 && `, ${p.versions} files merged`}</dd>
              {p.applications.map((a) => <span key={a.at} style={{ display: "contents" }}><dt>Applied</dt><dd>{a.job} ({a.via})</dd></span>)}
            </dl>
            <div className="t-chips" style={{ margin: "12px 0" }}>{p.skills.map((s) => <span className="chip acc" key={s}>{s}</span>)}</div>
            <h4 style={{ margin: "14px 0 6px" }}>CV text</h4>
            <pre className="t-cv">{p.text}</pre>
            {onForget && (sure ? (
              <div className="err">Delete this person, their CV, applications and verdicts? This can't be undone.{" "}
                <button className="btn sm bad" onClick={onForget}>Delete</button> <button className="btn sm" onClick={() => setSure(false)}>Keep</button>
              </div>
            ) : <button className="btn sm bad" onClick={() => setSure(true)}><i className="ti ti-trash" /> Delete this person's data</button>)}
          </>
        )}
      </div>
    </div>
  );
}

export function People({ rows, onOpen }: { rows: Row[]; onOpen: (id: string) => void }) {
  return (
    <table className="t">
      <thead><tr><th>Name</th><th>Role</th><th>Experience</th><th>Location</th><th>Skills</th></tr></thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id} className="click" onClick={() => onOpen(r.id)}>
            <td><button className="t-link" onClick={(e) => { e.stopPropagation(); onOpen(r.id); }}>{r.name}</button>{r.sample && <> <span className="chip">sample</span></>}{r.needsReview && <> <span className="chip warn" title={r.needsReview}>check</span></>}</td>
            <td>{r.title || <span className="note">Not found</span>}{r.note && <div className="note">{r.note}</div>}</td>
            <td style={{ whiteSpace: "nowrap" }}>{yrs(r.years)}</td>
            <td>{r.location || <span className="note">Not stated</span>}</td>
            <td><div className="t-chips">{r.skills.slice(0, 5).map((s) => <span className="chip" key={s}>{s}</span>)}{r.skills.length + r.more > 5 && <span className="note">+{r.skills.length + r.more - 5}</span>}</div></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
