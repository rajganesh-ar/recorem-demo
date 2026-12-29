"use client";
import { useEffect, useState } from "react";
import { get, post } from "../talent/api";
import { Copy, Crumbs, Head, Loading, None, Tags, useEnv } from "./kit";

interface Prof { id: string; name: string; color: string; tagline: string; headline: string; about: string; perks: string[]; site: string; logo: string; faq: { q: string; a: string }[] }
/** The logo, made small enough to keep with the employer's details. */
async function small(f: File): Promise<string> {
  const img = await createImageBitmap(f);
  const k = Math.min(1, 480 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.width * k));
  c.height = Math.max(1, Math.round(img.height * k));
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/webp", 0.9).startsWith("data:image/webp") ? c.toDataURL("image/webp", 0.9) : c.toDataURL("image/png");
}
/** An employer's careers site: words, colour and logo on the left, the real page on the right. */
export function Site() {
  const { o, st, say, go, reload } = useEnv();
  const [id, setId] = useState(o.clients[0]?.id ?? "");
  const [f, setF] = useState<Prof | null>(null);
  const [was, setWas] = useState("");
  const [n, setN] = useState(0);
  const [phone, setPhone] = useState(false);
  const [at, setAt] = useState("");
  useEffect(() => setAt(location.origin), []);
  useEffect(() => { if (id) get<Prof>(`client/${id}`).then((x) => { setF(x); setWas(JSON.stringify(x)); }, (e) => say(e.message, true)); }, [id, say]);
  if (!id) return <div className="z-page"><None icon="ti-building" text="Add an employer first."><button className="z-btn pri" onClick={() => go("employers")}>Add an employer</button></None></div>;
  if (!f) return <div className="z-page"><Loading /></div>;
  const set = (k: keyof Prof) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const same = JSON.stringify(f) === was;
  const save = async () => { try { await post("profile", { ...f, clientId: id }); setWas(JSON.stringify(f)); setN(n + 1); void reload(); say("Your careers site is up to date"); } catch (e) { say((e as Error).message, true); } };
  return (
    <div className="z-page">
      <Crumbs at={[["Home", "home"], ["Careers site"]]} />
      <Head title="Careers site" sub="What candidates see. Open jobs show up here by themselves."><div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>{st.team && <select className="z-in" style={{ minHeight: 44, maxWidth: 260 }} aria-label="Employer" value={id} onChange={(e) => { setF(null); setId(e.target.value); }}>{o.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}<a className="z-btn lg" href={`/careers/${id}`} target="_blank" rel="noreferrer"><i className="ti ti-external-link" /> Open it</a><button className="z-btn pri lg" disabled={same} onClick={save}>{same ? "Saved" : "Save"}</button></div></Head>
      <div className="z-site">
        <div className="z-form">
          <div className="z-f">Logo<div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 6 }}>{f.logo ? <img src={f.logo} alt={`${f.name} logo`} style={{ maxHeight: 48, maxWidth: 170 }} /> : <span className="z-av lg" style={{ background: f.color, color: "#fff", borderRadius: 10 }}>{f.name.slice(0, 1)}</span>}<label className="z-btn" style={{ width: "auto" }}>{f.logo ? "Change" : "Add your logo"}<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="t-file" onChange={async (e) => { const x = e.target.files?.[0]; e.target.value = ""; if (x) try { const logo = await small(x); if (logo.length > 200_000) throw 0; setF({ ...f, logo }); } catch { say("That picture couldn't be used. Try a PNG or JPG.", true); } }} /></label>{f.logo && <button className="z-lnk" onClick={() => setF({ ...f, logo: "" })}>Remove</button>}</div></div>
          <label className="z-f">Colour<input type="color" value={f.color} onChange={set("color")} /></label>
          <label className="z-f">Headline<input value={f.headline} maxLength={120} placeholder={`Work at ${f.name}`} onChange={set("headline")} /></label>
          <label className="z-f">One line under it<input value={f.tagline} maxLength={120} onChange={set("tagline")} /></label>
          <label className="z-f">About you<small>What you do, where, and what it's like to work there.</small><textarea style={{ minHeight: 130 }} maxLength={1500} value={f.about} onChange={set("about")} /></label>
          <Tags label="Why people like working here" hint="Paid training, health cover, no night shifts. Up to eight." value={f.perks} set={(perks) => setF({ ...f, perks: perks.slice(0, 8) })} />
          <label className="z-f">Your website<input value={f.site} placeholder="https://" onChange={set("site")} /></label>
          <div className="z-f">Questions people ask<small>Ava also answers from these.</small>{f.faq.map((x, i) => <div key={i} className="z-card" style={{ padding: 12, marginTop: 8 }}><div style={{ display: "flex", gap: 6 }}><input style={{ marginTop: 0 }} aria-label="Question" value={x.q} placeholder="Do you sponsor visas?" onChange={(e) => setF({ ...f, faq: f.faq.map((y, k) => (k === i ? { ...y, q: e.target.value } : y)) })} /><button className="z-ic" aria-label="Remove this question" onClick={() => setF({ ...f, faq: f.faq.filter((_, k) => k !== i) })}><i className="ti ti-x" /></button></div><textarea style={{ minHeight: 60 }} aria-label="Answer" value={x.a} placeholder="Your answer" onChange={(e) => setF({ ...f, faq: f.faq.map((y, k) => (k === i ? { ...y, a: e.target.value } : y)) })} /></div>)}{f.faq.length < 8 && <button className="z-lnk" style={{ marginTop: 8 }} onClick={() => setF({ ...f, faq: [...f.faq, { q: "", a: "" }] })}>Add a question</button>}</div>
          <div className="z-f">Put it on your website<Copy label="website code" text={`<div data-recorem="${id}"></div>\n<script src="${at}/embed.js" async></script>`} /></div>
        </div>
        <div className={`z-view ${phone ? "phone" : ""}`}><header><span style={{ flex: 1 }}>{same ? "What candidates see" : "Save to see your changes"}</span><button className="z-ic" aria-label="Computer" aria-pressed={!phone} onClick={() => setPhone(false)} style={{ color: phone ? undefined : "var(--acc)" }}><i className="ti ti-device-desktop" /></button><button className="z-ic" aria-label="Phone" aria-pressed={phone} onClick={() => setPhone(true)} style={{ color: phone ? "var(--acc)" : undefined }}><i className="ti ti-device-mobile" /></button></header><iframe key={`${id}-${n}`} src={`/careers/${id}`} title={`${f.name} careers site`} /></div>
      </div>
    </div>
  );
}
