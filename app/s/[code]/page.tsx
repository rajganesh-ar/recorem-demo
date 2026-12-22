"use client";
import { use, useEffect, useState } from "react";
import { QR, ModeBanner } from "@/components/ui";
import { useDemo } from "@/lib/client";
import { LiveStrip } from "@/components/Live";
import { SCENARIOS, scenarioById } from "@/lib/scenarios";
import { CALL_IN_HOURS, fmtUs } from "@/lib/callin";

const DEVICES = [
  { path: "employer", icon: "ti-device-laptop", name: "Laptop 1 · Employer", text: "Draft jobs with Recorem AI, design the workflow, watch live calls, send offers." },
  { path: "review", icon: "ti-device-desktop", name: "Laptop 2 · Reviewer", text: "Recorem reviewer reads the evidence and decides. In the tech demo, Laptop 2 is the candidate's laptop and the reviewer moves to Laptop 1." },
  { path: "centre", icon: "ti-device-ipad", name: "iPad · Test centre and interviews", text: "Kiosk check-in, the assessor's checklist, and the Interviews tab where the expert joins video interviews with the co-pilot." },
  { path: "candidate", icon: "ti-device-mobile", name: "Mobile · Candidate", text: "Pick a job, apply, take the AI call, skills check, verified record." },
];

export default function Hub({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const { state, modes, error, act, presence } = useDemo(code, 2000, "hub");
  const [showScript, setShowScript] = useState(true);
  const [apCount, setApCount] = useState(10);
  const [apEvery, setApEvery] = useState(8);
  const [origin, setOrigin] = useState("");
  const [msg, setMsg] = useState("");
  const [inPath, setInPath] = useState("");
  useEffect(() => setOrigin(location.origin), []);
  const reset = async (scenario = state?.scenario ?? "full") => {
    const sc = scenarioById(scenario);
    if (!confirm(`Start “${sc.title}”? Candidates and changes in this session are cleared.`)) return;
    const passcode = modes?.passcode ? prompt("Demo passcode") ?? "" : "";
    const r = await fetch(`/api/s/${code}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ passcode, scenario }) });
    const j = await r.json().catch(() => ({}));
    setMsg(r.ok ? `Ready: ${sc.title}` : j.error ?? "Reset failed.");
    setInPath(r.ok && j.path ? j.path : "");
    setShowScript(true);
  };
  const realOn = !!state?.realCallsUntil && state.realCallsUntil > Date.now();
  const setReal = async (on: boolean) => {
    const passcode = prompt(on ? "Demo passcode to turn on real calls" : "Demo passcode to turn off real calls") ?? "";
    if (!passcode) return;
    const r = await fetch(`/api/s/${code}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ passcode, realCalls: on }) });
    const j = await r.json().catch(() => ({}));
    setMsg(r.ok ? (on ? "Real calls on for 2 hours." : "Real calls off.") : j.error ?? "Failed.");
  };
  const inb = state?.inbound && state.inbound.until > Date.now() ? state.inbound : null;
  const setInbound = async (on: boolean) => {
    const passcode = prompt(on ? "Demo passcode to turn on incoming calls" : "Demo passcode to turn off incoming calls") ?? "";
    if (!passcode) return;
    const r = await fetch(`/api/s/${code}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ passcode, inbound: { on } }) });
    const j = await r.json().catch(() => ({}));
    setMsg(r.ok ? (on ? `Incoming calls on for ${CALL_IN_HOURS} hours.` : "Incoming calls off.") : j.error ?? "Failed.");
    setInPath(r.ok && on ? j.path : "");
  };
  const cur = scenarioById(state?.scenario ?? "full");
  const ap = state?.autopilot;
  return (
    <div className="app">
      <div className="hdr">
        <img src="/logo-white.svg" alt="Recorem" />
        <span className="prod">Live demo · session</span>
        <span style={{ flex: 1 }} />
        <span className="chip mono" style={{ background: "#1B2335", color: "#fff", fontSize: 14 }}>
          {code}
        </span>
      </div>
      <ModeBanner modes={modes} error={error} />
      {state && <LiveStrip s={state} presence={presence} />}
      <div style={{ maxWidth: 1180, margin: "24px auto", padding: "0 20px", width: "100%" }}>
        <div style={{ display: "flex", alignItems: "end", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 28 }}>Join each device</h1>
            <p style={{ color: "var(--ink2)", margin: "4px 0 0" }}>Scan the code with each device's camera, or open the link. Session {code}{state ? ` · ${state.candidates.filter((c) => !c.sample).length} live candidates` : ""}.</p>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            {msg && <span className="note">{msg}</span>}
            <a className="btn" href={`/s/${code}/present`}>
              <i className="ti ti-presentation" /> Presenter screen
            </a>
            <button className="btn bad" onClick={() => reset()}>
              <i className="ti ti-restore" /> Reset demo
            </button>
          </div>
        </div>
        <div className="card" style={{ marginTop: 18, padding: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <i className={`ti ${cur.icon}`} style={{ fontSize: 24, color: "var(--acc)" }} />
            <div style={{ flex: 1, minWidth: 240 }}>
              <div className="note">Current demo · about {cur.minutes} min · {cur.devices}</div>
              <b style={{ fontSize: 16 }}>{cur.title}</b>
            </div>
            <button className="btn" onClick={() => setShowScript(!showScript)}>
              <i className="ti ti-script" /> {showScript ? "Hide" : "Show"} script
            </button>
          </div>
          {showScript && (
            <ol style={{ margin: "10px 0 0", paddingLeft: 22, fontSize: 13.5, lineHeight: 1.5 }}>
              {cur.script.map((x, i) => (
                <li key={i} style={{ marginBottom: 6 }}>
                  <span className="chip">{x.device}</span> {x.do}
                  <div className="note" style={{ fontStyle: "italic" }}>Say: “{x.say}”</div>
                </li>
              ))}
            </ol>
          )}
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 12, paddingTop: 12, borderTop: "1px solid var(--line)" }}>
            <i className="ti ti-robot" style={{ color: "var(--acc)" }} />
            <b style={{ fontSize: 13.5 }}>Simulated applicants</b>
            {ap && ap.remaining > 0 ? (
              <>
                <span className="chip ok">Running · {ap.remaining} to go</span>
                <button className="btn sm" onClick={() => act({ type: "autopilot.stop" })}>
                  <i className="ti ti-player-stop" /> Stop
                </button>
              </>
            ) : (
              <>
                <input className="in" type="number" min={1} max={50} value={apCount} onChange={(e) => setApCount(Number(e.target.value))} style={{ width: 70, height: 30 }} />
                <span className="note">candidates, one every</span>
                <input className="in" type="number" min={2} max={60} value={apEvery} onChange={(e) => setApEvery(Number(e.target.value))} style={{ width: 70, height: 30 }} />
                <span className="note">seconds, to published jobs</span>
                <button className="btn sm pri" onClick={() => act({ type: "autopilot.start", count: apCount, every: apEvery * 1000 })}>
                  <i className="ti ti-player-play" style={{ color: "#fff" }} /> Start
                </button>
              </>
            )}
            <span className="note" style={{ flexBasis: "100%" }}>Simulated candidates never get real calls and stop at every human decision.</span>
          </div>
        </div>
        <div className={`card realcalls ${realOn ? "on" : ""}`} style={{ marginTop: 14, padding: 14, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <i className="ti ti-phone-call" style={{ fontSize: 24, color: realOn ? "var(--ok)" : "var(--acc)" }} />
          <div style={{ flex: 1, minWidth: 260 }}>
            <b style={{ fontSize: 14.5 }}>Real calls for this session</b>{" "}
            {realOn ? <span className="chip ok">On until {new Date(state!.realCallsUntil!).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span> : <span className="chip">Off: applicants get the simulated call</span>}
            <div className="note" style={{ marginTop: 3 }}>
              {modes?.voice !== "real"
                ? "Needs the ElevenLabs keys on the server first (see NEEDS-FROM-YOU.md)."
                : "When on, anyone who applies in this session, enters their number and ticks consent gets a real call from Ava. Turns off by itself after 2 hours. Simulated applicants never get real calls. On a Twilio trial, verify the number in Twilio first."}
            </div>
          </div>
          {realOn ? (
            <button className="btn" onClick={() => setReal(false)}><i className="ti ti-phone-off" /> Turn off</button>
          ) : (
            <button className="btn pri" disabled={modes?.voice !== "real"} onClick={() => setReal(true)}><i className="ti ti-phone" style={{ color: "#fff" }} /> Turn on</button>
          )}
        </div>
        <div className={`card realcalls ${inb ? "on" : ""}`} style={{ marginTop: 14, padding: 14, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <i className="ti ti-phone-incoming" style={{ fontSize: 24, color: inb ? "var(--ok)" : "var(--acc)" }} />
          <div style={{ flex: 1, minWidth: 260 }}>
            <b style={{ fontSize: 14.5 }}>Incoming calls: people phone Ava</b>{" "}
            {inb ? <span className="chip ok">On until {new Date(inb.until).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span> : <span className="chip">Off: callers hear there's no interview open</span>}
            <div className="note" style={{ marginTop: 3 }}>
              {modes?.voice !== "real" ? (
                "Needs the ElevenLabs keys on the server first (see NEEDS-FROM-YOU.md)."
              ) : inb ? (
                <>
                  Candidates open the Mobile page, choose a role, confirm the role and company, then phone <b className="mono" style={{ color: "var(--ink)", fontSize: 15 }}>{fmtUs(inb.number) ?? "your ElevenLabs number"}</b>. Watch it in the Employer console under Live calls.
                </>
              ) : (
                `Candidates confirm the role and company on the Mobile page before they see the number. Ava checks both on the call before she starts. Anyone who hasn't confirmed is asked to do that first. Turns off by itself after ${CALL_IN_HOURS} hours.`
              )}
            </div>
            {inPath && (
              <div className="note" style={{ marginTop: 6 }}>
                First time only: paste this address into ElevenLabs (steps in SETUP.md). Keep it private.{" "}
                <button className="btn sm" onClick={() => navigator.clipboard.writeText(origin + inPath).then(() => setMsg("Address copied."), () => setMsg("Couldn't copy."))}>
                  <i className="ti ti-copy" /> Copy address
                </button>
              </div>
            )}
          </div>
          {inb ? (
            <button className="btn" onClick={() => setInbound(false)}><i className="ti ti-phone-off" /> Turn off</button>
          ) : (
            <button className="btn pri" disabled={modes?.voice !== "real"} onClick={() => setInbound(true)}><i className="ti ti-phone-incoming" style={{ color: "#fff" }} /> Turn on</button>
          )}
        </div>
        <div className="devs" style={{ marginTop: 20 }}>
          {DEVICES.map((d) => {
            const url = `${origin}/s/${code}/${d.path}`;
            return (
              <div className="dev" key={d.path}>
                <i className={`ti ${d.icon} big2`} />
                <h3>{d.name}</h3>
                <p className="note" style={{ minHeight: 48 }}>{d.text}</p>
                {origin && <QR text={url} size={150} />}
                <div style={{ marginTop: 10 }}>
                  <a className="btn pri" href={`/s/${code}/${d.path}`}>
                    Open here
                  </a>
                </div>
                <div className="mono note" style={{ marginTop: 8, wordBreak: "break-all" }}>{url}</div>
              </div>
            );
          })}
        </div>
        <h2 style={{ margin: "28px 0 0", fontSize: 20 }}>Demo library</h2>
        <p className="note" style={{ margin: "2px 0 0" }}>Each demo sets up the starting state and gives you a script. Starting one resets this session.</p>
        <div className="scen">
          {SCENARIOS.map((sc) => (
            <div key={sc.id} className={`scard ${sc.id === cur.id ? "cur" : ""}`}>
              <h4><i className={`ti ${sc.icon}`} /> {sc.title}</h4>
              <div className="note">{sc.minutes} min · {sc.audience}</div>
              <div style={{ fontSize: 13, color: "var(--ink2)", flex: 1 }}>{sc.summary}</div>
              <div className="note"><i className="ti ti-devices" /> {sc.devices}</div>
              <button className={`btn sm ${sc.id === cur.id ? "" : "pri"}`} onClick={() => reset(sc.id)}>
                {sc.id === cur.id ? <><i className="ti ti-restore" /> Restart</> : <><i className="ti ti-player-play" style={{ color: "#fff" }} /> Start this demo</>}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
