"use client";
import { useEffect, useState } from "react";
import { get, post, REGION, type ClientRow } from "../talent/api";
import { Blade, Copy, Crumbs, Head, None, useEnv } from "./kit";

/** Recorem's list of employers: add one, give them a way in, see what they see. */
export function Employers() {
  const { o, st, reload, say, go } = useEnv();
  const [f, setF] = useState<{ id?: string; name: string; region: string; color: string; tagline: string; sector: string } | null>(null);
  const [code, setCode] = useState<{ name: string; code: string } | null>(null);
  const [sectors, setSectors] = useState<string[]>([]);
  useEffect(() => { get<{ sectors: string[] }>("types").then((x) => setSectors(x.sectors), () => {}); }, []);
  const access = async (c: ClientRow) => { try { const r = await post<{ code: string }>("login.code", { clientId: c.id }); setCode({ name: c.name, code: r.code }); await reload(); } catch (e) { say((e as Error).message, true); } };
  const save = async () => { try { const r = await post<{ client: ClientRow }>("client", f); const isNew = !f?.id; setF(null); await reload(); say(isNew ? "Employer added" : "Saved"); if (isNew) await access(r.client); } catch (e) { say((e as Error).message, true); } };
  return (
    <div className="z-page">
      <Crumbs at={[["Home", "home"], ["Employers"]]} />
      <Head title="Employers" sub="Each one signs in with its own code and only ever sees its own jobs and applicants."><button className="z-btn pri lg" onClick={() => setF({ name: "", region: "US", color: "#5B5BF7", tagline: "", sector: "" })}><i className="ti ti-plus" /> Add an employer</button></Head>
      {o.clients.length ? <div className="z-wrap"><table className="z-tab"><thead><tr><th>Employer</th><th>Open jobs</th><th>Applicants</th><th>Sign-in</th><th /></tr></thead><tbody>{o.clients.map((c) => <tr key={c.id}><td><div className="z-who"><span className="z-av" style={{ background: c.color, color: "#fff" }} aria-hidden>{c.name.slice(0, 1)}</span><div><b>{c.name}</b>{c.sample && <> <span className="z-chip">sample</span></>}<div className="sum">{[c.sector, REGION[c.region]].filter(Boolean).join(", ")}</div></div></div></td><td className="num">{c.jobs}</td><td className="num">{c.applications}</td><td>{c.hasLogin ? <span className="z-chip ok">Code ends {c.loginHint}</span> : <span className="dim">No code yet</span>}</td>
        <td><div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>{st.staff && <button className="z-btn" onClick={async () => { await post("view", { clientId: c.id }); location.hash = "/home"; location.reload(); }}>See their portal</button>}<button className="z-btn" onClick={() => access(c)}>{c.hasLogin ? "New code" : "Make a code"}</button><button className="z-btn" onClick={() => setF({ id: c.id, name: c.name, region: c.region, color: c.color, tagline: c.tagline, sector: c.sector ?? "" })}>Edit</button></div></td></tr>)}</tbody></table></div> : <None icon="ti-building" text="No employers yet." />}
      {f && <Blade title={f.id ? `Edit ${f.name}` : "Add an employer"} onClose={() => setF(null)} foot={<><button className="z-btn pri" disabled={!f.name.trim()} onClick={save}>Save</button><button className="z-btn" onClick={() => setF(null)}>Cancel</button></>}><div className="z-form"><label className="z-f">Company name<input autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label><div className="z-cols"><label className="z-f">Hiring in<select value={f.region} onChange={(e) => setF({ ...f, region: e.target.value })}>{Object.entries(REGION).map(([k, n]) => <option key={k} value={k}>{k === "Other" ? "Elsewhere" : n}</option>)}</select></label><label className="z-f">Main industry<select value={f.sector} onChange={(e) => setF({ ...f, sector: e.target.value })}><option value="">Not set</option>{sectors.map((s) => <option key={s}>{s}</option>)}</select></label></div><label className="z-f">One line about them<input value={f.tagline} maxLength={120} onChange={(e) => setF({ ...f, tagline: e.target.value })} /></label><label className="z-f">Brand colour<input type="color" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} /></label>{f.id && <button className="z-lnk" onClick={() => go("site")}>Edit their careers site</button>}</div></Blade>}
      {code && <Blade title={`${code.name} can sign in`} onClose={() => setCode(null)}><p className="ink2">Shown once. Send it to them privately. An older code has stopped working.</p><Copy label="access code" text={code.code} /><p style={{ marginTop: 16 }}>They sign in here:</p><Copy label="sign-in address" text={`${location.origin}/app#signin`} /></Blade>}
    </div>
  );
}
