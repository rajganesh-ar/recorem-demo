"use client";
import { useEffect, useState } from "react";
import { QR } from "../ui";
import type { Part } from "./Job";
import { Blade, Copy, useEnv } from "./kit";

/** The address other devices can open: this PC's own network address when it runs here. */
export function useShare(short: string | undefined, lan: string | null) {
  const [at, setAt] = useState("");
  useEffect(() => { const l = location; setAt(/^(localhost|127\.)/.test(l.hostname) && lan ? `http://${lan}:${l.port}` : l.origin); }, [lan]);
  return { base: at, link: at && `${at}/j/${short ?? ""}`, local: !!lan && at.includes(lan) };
}
export function Share({ d }: Part) {
  const { go } = useEnv();
  const { base, link, local } = useShare(d.job.short, d.lan);
  const [poster, setPoster] = useState(false);
  const j = d.job;
  const post = `${d.client.name} is hiring: ${j.title}${j.location ? ` in ${j.location}` : ""}.${j.pay ? ` ${j.pay}.` : ""} Apply in a minute with your CV, then talk to Ava whenever suits you. ${link}`;
  if (!j.open) return <div className="z-card" style={{ maxWidth: 560 }}><h2>Publish the job first</h2><p className="ink2">The link, QR code and website code are ready as soon as it's open.</p><button className="z-btn pri" onClick={() => go(`job/${j.id}`)}>See what's left to do</button></div>;
  return (
    <>
      {local && <div className="z-info" style={{ marginBottom: 20 }}>This is running on your computer. Phones on the same Wi-Fi can open these links and type their answers. Speaking to Ava from a phone, and links for the public, work once it's online.</div>}
      <div className="z-half">
        <section className="z-card" style={{ textAlign: "center" }}>
          <h2>Scan to apply</h2><div style={{ margin: "10px 0" }}>{link && <QR text={link} size={196} />}</div><p style={{ fontWeight: 600, overflowWrap: "anywhere" }}>{link.replace(/^https?:\/\//, "")}</p>
          <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}><button className="z-btn pri" onClick={() => setPoster(true)}><i className="ti ti-printer" /> Print a poster</button><button className="z-btn" onClick={() => go(`live/${j.id}`)}><i className="ti ti-broadcast" /> Use it at an event</button></div>
        </section>
        <div className="z-grid">
          <section className="z-card"><h2>Post it</h2><p className="ink2">Ready for LinkedIn, WhatsApp or email.</p><Copy label="post" text={post} /></section>
          <section className="z-card"><h2>On your website</h2><p className="ink2">Paste this where your jobs should appear. New jobs show up by themselves.</p><Copy label="website code" text={`<div data-recorem="${d.client.id}"></div>\n<script src="${base}/embed.js" async></script>`} /></section>
          <section className="z-card"><h2>For job boards</h2><p className="ink2">A feed of all your open jobs.</p><Copy label="job feed" text={`${base}/api/careers/${d.client.id}?format=xml`} /></section>
        </div>
      </div>
      {poster && <Blade title="Poster" onClose={() => setPoster(false)} foot={<button className="z-btn pri" onClick={() => print()}><i className="ti ti-printer" /> Print</button>}>
        <div className="z-poster" style={{ ["--c" as string]: d.client.color }}><div className="top"><b>{d.client.name}</b><span>We're hiring</span></div><h1>{j.title}</h1><p>{[j.location, j.pay, j.kind].filter(Boolean).join(" · ")}</p><div className="qr"><QR text={link} size={260} /></div><h2>Scan, add your CV, talk to Ava</h2><p>Takes about ten minutes. No CV to hand? Type a few lines.</p><small>{link.replace(/^https?:\/\//, "")}</small><img src="/brand/powered-by-recorem-line-colour.svg" alt="Powered by Recorem" /></div>
      </Blade>}
    </>
  );
}
