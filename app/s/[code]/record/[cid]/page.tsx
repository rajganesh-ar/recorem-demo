"use client";
import { use } from "react";
import { useDemo, clock } from "@/lib/client";
import { Loading, ScoreList } from "@/components/ui";

export default function RecordPage({ params }: { params: Promise<{ code: string; cid: string }> }) {
  const { code, cid } = use(params);
  const { state, error } = useDemo(code, 4000);
  if (!state) return <Loading error={error} />;
  const c = state.candidates.find((x) => x.id === cid);
  if (!c) return <div className="empty">Record not found.</div>;
  const j = state.jobs.find((x) => x.id === c.jobId)!;
  const ev = state.audit.filter((e) => e.candidateId === c.id).slice().reverse();
  return (
    <div className="app">
      <div className="hdr">
        <img src="/logo-white.svg" alt="Recorem" />
        <span className="prod">Verified record</span>
      </div>
      <div className="scroll" style={{ flex: 1 }}>
        <div style={{ maxWidth: 820, margin: "24px auto", padding: "0 20px" }}>
          <div className="cred" style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 12, opacity: 0.85 }}>RECOREM VERIFIED {c.sample ? "· SAMPLE" : ""}</div>
            <b style={{ fontSize: 24 }}>{c.name}</b>
            <div>{j.title} · {j.employer}</div>
          </div>
          <div className="grid2">
            <div className="card pad">
              <b>Phone interview</b>
              {c.callScore ? <><p style={{ fontSize: 13 }}>{c.callScore.summary}</p><ScoreList s={c.callScore} /></> : <p className="note">—</p>}
            </div>
            <div className="card pad">
              <b>Checks</b>
              <div className="kv" style={{ marginTop: 8 }}>
                <dt>Skills check</dt>
                <dd>{c.assessment.correct != null ? `${c.assessment.correct}/${j.assessment?.questions.length}` : "—"}</dd>
                <dt>Practical</dt>
                <dd>{c.practical?.submittedAt ? `${c.practical.items.filter((i) => i.ok).length}/${c.practical.items.length} observed by ${c.practical.assessor}` : "—"}</dd>
                <dt>ID</dt>
                <dd>{c.booking?.checkedInAt ? "Seen at centre (simulated check)" : "—"}</dd>
                <dt>Decision</dt>
                <dd>{c.decision ? `${c.decision.outcome.replace("_", " ")} · ${c.decision.by}` : "Pending"}</dd>
              </div>
              <p className="note">No trust score. No criminal pass/fail badge.</p>
            </div>
          </div>
          <h3>Audit log</h3>
          <div className="feed card pad">
            {ev.map((e, i) => (
              <div key={i}>
                <time>{clock(e.at)}</time>
                <b>{e.actor}</b> · {e.text}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
