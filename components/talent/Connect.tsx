"use client";
import { useEffect, useState } from "react";
import { get, post, REGION, type ClientRow, type Overview } from "./api";

function Copy({ text, label }: { text: string; label: string }) {
  const [ok, setOk] = useState(false);
  return <div className="t-copy"><pre>{text}</pre><button className="btn sm" onClick={() => navigator.clipboard.writeText(text).then(() => { setOk(true); setTimeout(() => setOk(false), 1500); })} aria-label={`Copy ${label}`}>{ok ? "Copied" : "Copy"}</button></div>;
}
const useOrigin = () => {
  const [o, set] = useState("");
  useEffect(() => set(location.origin), []);
  return o;
};
export function ClientPick({ o, id, set }: { o: Overview; id: string; set: (s: string) => void }) {
  return <div className="t-row"><label>Employer<select className="in" value={id} onChange={(e) => set(e.target.value)}>{o.clients.map((x) => <option key={x.id} value={x.id}>{x.name}{x.sample ? " (sample)" : ""}</option>)}</select></label></div>;
}

const PLANNED = ["Greenhouse", "Bullhorn", "Zoho Recruit", "Naukri", "LinkedIn", "WhatsApp"];
export function Connectors({ o, c, set, reload }: { o: Overview; c: ClientRow; set: (s: string) => void; reload: () => void }) {
  const origin = useOrigin();
  const [url, setUrl] = useState(c.webhook);
  const [secret, setSecret] = useState("");
  const [key, setKey] = useState("");
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => { setUrl(c.webhook); setSecret(""); setKey(""); setCode(""); setMsg(null); }, [c.id, c.webhook]);
  const go = async (f: () => Promise<{ ok: boolean; text: string }>) => {
    try { setMsg(await f()); } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
  };
  const job = o.jobs.find((j) => j.clientId === c.id);
  return (
    <div className="scroll" style={{ flex: 1 }}>
      <ClientPick o={o} id={c.id} set={set} />
      {msg && <div className={msg.ok ? "banner ok" : "err"} style={{ textAlign: "left", padding: "8px 12px", marginBottom: 12 }} role="status">{msg.text}</div>}
      <div className="t-grid">
        {o.team && <section className="card t-card"><h4>Employer sign-in <span className="chip ok">working</span></h4>
          <p style={{ marginTop: 0 }}>Gives {c.name} its own way in. They see only their jobs, applicants, pipeline and dashboards, never another employer's.</p>
          <div style={{ display: "flex", gap: 8 }}><button className="btn" onClick={() => go(async () => { const r = await post<{ code: string }>("login.code", { clientId: c.id }); setCode(r.code); reload(); return { ok: true, text: "New access code made. Anyone using an older one is signed out." }; })}>{c.hasLogin ? `Replace code ending ${c.loginHint}` : "Make an access code"}</button>
            {c.hasLogin && <button className="btn" onClick={() => go(async () => { await post("login.code", { clientId: c.id, off: true }); setCode(""); reload(); return { ok: true, text: "Sign-in switched off for this employer" }; })}>Switch off</button>}</div>
          {code && <><p className="note">Shown once. They sign in at the address below.</p><Copy label="access code" text={code} /><Copy label="sign-in address" text={`${origin}/app#signin`} /></>}
        </section>}
        <section className="card t-card"><h4>Send events out <span className="chip ok">working</span></h4>
          <p style={{ marginTop: 0 }}>Recorem calls this address when someone applies, moves to another stage or is marked a good fit. Slack, Zapier, Make and n8n webhook addresses all work.</p>
          <input className="in" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://hooks.slack.com/services/…" aria-label="Webhook address" />
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <button className="btn pri" onClick={() => go(async () => { const r = await post<{ secret?: string }>("webhook", { clientId: c.id, url }); reload(); if (r.secret) setTimeout(() => setSecret(r.secret!), 400); return { ok: true, text: url ? "Webhook saved" : "Webhook removed" }; })}>Save</button>
            <button className="btn" disabled={!c.webhook} onClick={() => go(async () => { const r = await post<{ ok: boolean; info: string }>("webhook.test", { clientId: c.id }); return { ok: r.ok, text: `Test event: ${r.info}` }; })}>Send a test</button>
          </div>
          {secret && <><p className="note">Signing secret, shown once. The receiver uses it to check the X-Recorem-Signature header.</p><Copy label="signing secret" text={secret} /></>}
        </section>
        <section className="card t-card"><h4>Bring candidates in <span className="chip ok">working</span></h4>
          <p style={{ marginTop: 0 }}>Any hiring system or form can send people with this employer's key.</p>
          <button className="btn" onClick={() => go(async () => { const r = await post<{ key: string }>("key", { clientId: c.id }); setKey(r.key); return { ok: true, text: "New key made. Any older key has stopped working." }; })}>{c.hasKey ? `Replace key ending ${c.apiKeyHint}` : "Make a key"}</button>
          {key && <><p className="note">Shown once. Keep it secret.</p><Copy label="API key" text={key} /></>}
          <Copy label="API example" text={`POST ${origin}/api/connect/${c.id}/candidates\nAuthorization: Bearer rk_…\n\n{ "jobId": "${job?.id ?? "j-…"}",\n  "name": "…", "email": "…",\n  "cvText": "…",\n  "consentTraining": false }`} />
        </section>
        <section className="card t-card"><h4>Job feed <span className="chip ok">working</span></h4>
          <p style={{ marginTop: 0 }}>Open jobs as XML for job boards, or JSON for a website.</p>
          <Copy label="XML feed" text={`${origin}/api/careers/${c.id}?format=xml`} />
          <Copy label="JSON feed" text={`${origin}/api/careers/${c.id}`} />
        </section>
        <section className="card t-card"><h4>Spreadsheet <span className="chip ok">working</span></h4>
          <p style={{ marginTop: 0 }}>{o.team ? "Every candidate" : "Every applicant"}, with contact details. Store it carefully.</p>
          <a className="btn" href="/api/talent/export/candidates.csv"><i className="ti ti-download" /> Download CSV</a>
        </section>
        <section className="card t-card"><h4>Direct connections <span className="chip warn">not built</span></h4>
          <p style={{ marginTop: 0 }}>These need an account or partner approval with each company first. Until then, use the webhook and key above.</p>
          <div className="t-chips">{PLANNED.map((x) => <span key={x} className="chip">{x}</span>)}</div>
        </section>
      </div>
    </div>
  );
}
