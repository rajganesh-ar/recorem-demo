"use client";
import { useEffect, useState } from "react";
import type { Modes } from "@/lib/types";

export default function Home() {
  const [modes, setModes] = useState<Modes | null>(null);
  const [pass, setPass] = useState("");
  const [join, setJoin] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    fetch("/api/session").then((r) => r.json()).then(setModes);
  }, []);
  const start = async () => {
    setBusy(true);
    setErr("");
    const r = await fetch("/api/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ passcode: pass }) });
    const j = await r.json();
    setBusy(false);
    if (!r.ok) return setErr(j.error);
    location.href = `/s/${j.code}`;
  };
  const Row = ({ k, v, live }: { k: string; v: string; live: boolean }) => (
    <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid var(--line)", fontSize: 13 }}>
      <span>{k}</span>
      <span className={`chip ${live ? "ok" : "warn"}`}>{v}</span>
    </div>
  );
  return (
    <div className="app">
      <div className="hdr">
        <img src="/brand/recorem-on-dark.svg" alt="Recorem" />
        <span className="prod">Live demo</span>
      </div>
      <div style={{ maxWidth: 860, margin: "40px auto", padding: "0 20px", width: "100%" }}>
        <h1 style={{ fontSize: 34, margin: "0 0 6px", letterSpacing: "-.02em" }}>Phone and test centre walkthrough</h1>
        <p style={{ color: "var(--ink2)", marginTop: 0 }}>Four devices, one hiring journey: an employer drafts a job with Recorem AI, a candidate applies on their phone and gets a real AI phone interview, a partner centre runs the practical on an iPad, and a human reviewer decides. All employers and sample candidates are fictional.</p>
        <a href="/app" className="card pad" style={{ display: "block", textDecoration: "none", color: "inherit", marginTop: 20 }}>
          <b><i className="ti ti-arrow-left" /> Back to Recorem</b>
          <div className="note">Jobs, applicants, browser interviews and dashboards. This page is only for the phone call and test centre walkthrough.</div>
        </a>
        <div className="grid2" style={{ marginTop: 16 }}>
          <div className="card pad">
            <h3 style={{ marginTop: 0 }}>Start a new demo</h3>
            {modes?.passcode && <input className="in" type="password" placeholder="Demo passcode" value={pass} onChange={(e) => setPass(e.target.value)} style={{ marginBottom: 10 }} />}
            <button className="btn pri" disabled={busy} onClick={start}>
              <i className="ti ti-player-play" /> {busy ? "Starting…" : "Start demo session"}
            </button>
            {err && <div className="err">{err}</div>}
            <h3>Join a demo</h3>
            <div style={{ display: "flex", gap: 8 }}>
              <input className="in mono-in" placeholder="CODE" maxLength={4} value={join} onChange={(e) => setJoin(e.target.value.toUpperCase())} />
              <button className="btn" disabled={join.length !== 4} onClick={() => (location.href = `/s/${join}`)}>
                Join
              </button>
            </div>
          </div>
          <div className="card pad">
            <h3 style={{ marginTop: 0 }}>What is live right now</h3>
            {modes ? (
              <>
                <Row k="Recorem AI: drafting and scoring" v={modes.ai === "claude" ? "Live" : "Simulated"} live={modes.ai === "claude"} />
                <Row k="Phone interview" v={modes.voice === "real" ? "Real calls" : "Simulated"} live={modes.voice === "real"} />
                <Row k="Saved demo sessions" v={modes.store === "postgres" ? "Postgres" : modes.store === "supabase" ? "Supabase" : "Lost on restart"} live={modes.store !== "memory"} />
              </>
            ) : (
              <div className="note">Checking…</div>
            )}
            <p className="note" style={{ marginTop: 10 }}>Real calls only go to numbers on the call allowlist (people who agreed to take part). Everyone else gets a simulated call.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
