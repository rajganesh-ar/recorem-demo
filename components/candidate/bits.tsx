"use client";
import { useId, useRef, useState, type ReactNode } from "react";
import { ICONS } from "./icons";
import { initials, size } from "./look";

/* Small parts shared by the careers page and the candidate's own page. */
export function Icon({ n }: { n: string }) {
  const [name, ...cls] = n.split(" ");
  return <svg className={["ti", ...cls].join(" ")} viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false"><path d={ICONS[name] ?? ICONS.point} /></svg>;
}
export function Logo({ name, logo, big }: { name: string; logo?: string; big?: boolean }) {
  return logo ? <img className={`k-logo pic ${big ? "big" : ""}`} src={logo} alt="" /> : <span className={`k-logo ${big ? "big" : ""}`} aria-hidden>{initials(name)}</span>;
}
/** Kept at 26 px high: the brand rules ask for 24 or more. */
export function Foot({ children }: { children?: ReactNode }) {
  return (
    <footer className="k-foot">
      {children && <p>{children}</p>}
      <a href="https://www.recorem.com" target="_blank" rel="noopener"><img src="/brand/powered-by-recorem-line-colour.svg" alt="Powered by Recorem" height={26} /></a>
    </footer>
  );
}
/** Plain text from an employer, with its paragraphs, short headings and lists kept. */
export function Prose({ text }: { text: string }) {
  const out: ReactNode[] = [];
  let list: string[] = [];
  const flush = () => { if (list.length) out.push(<ul key={out.length}>{list.map((x, i) => <li key={i}>{x}</li>)}</ul>); list = []; };
  for (const raw of text.split("\n")) {
    const l = raw.trim();
    const b = /^[-•*–]\s+(.*)/.exec(l);
    if (b) { list.push(b[1]); continue; }
    flush();
    if (!l) continue;
    out.push(/^[^.!?]{3,60}:$/.test(l) || /^[A-Z][^.!?,]{2,40}$/.test(l) ? <h3 key={out.length}>{l.replace(/:$/, "")}</h3> : <p key={out.length}>{l}</p>);
  }
  flush();
  return <div className="k-prose">{out}</div>;
}
const OK_FILE = /\.(pdf|docx?|txt)$/i;
export const MAX = 8 * 1024 * 1024;
export const fileProblem = (f: File) => (!OK_FILE.test(f.name) ? "Please choose a PDF, Word or text file." : f.size > MAX ? "That file is over 8 MB. Please choose a smaller one." : !f.size ? "That file is empty. Please choose another one." : "");
/** Choose or drop a CV. */
export function Drop({ file, pick, busy, label, hint, bad }: { file: File | null; pick: (f: File) => void; busy?: boolean; label: string; hint: string; bad?: string }) {
  const [over, setOver] = useState(false);
  const [err, setErr] = useState("");
  const box = useRef<HTMLInputElement>(null);
  const id = useId();
  const take = (f?: File | null) => {
    if (!f) return;
    const why = fileProblem(f);
    setErr(why);
    if (!why) pick(f);
    if (box.current) box.current.value = "";
  };
  const e = err || bad;
  return (
    <div>
      <label htmlFor={id} className={`k-drop ${over ? "over" : ""} ${file ? "has" : ""} ${e ? "bad" : ""}`} onDragOver={(x) => { x.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(x) => { x.preventDefault(); setOver(false); take(x.dataTransfer.files[0]); }}>
        <Icon n={busy ? "loader-2 k-spin" : file ? "file-check" : "file-upload"} />
        <span><b>{busy ? "Reading your CV…" : file ? file.name : label}</b><small>{file ? `${size(file.size)}. Tap to choose another file.` : hint}</small></span>
        <input id={id} ref={box} type="file" accept=".pdf,.doc,.docx,.txt" disabled={busy} onChange={(x) => take(x.target.files?.[0])} aria-describedby={e ? `${id}e` : undefined} />
      </label>
      {e && <p className="k-err" id={`${id}e`} role="alert">{e}</p>}
    </div>
  );
}
export function CopyLink({ url, label }: { url: string; label: string }) {
  const [ok, setOk] = useState(false);
  return <button type="button" className="k-btn sm" onClick={() => navigator.clipboard?.writeText(url).then(() => { setOk(true); setTimeout(() => setOk(false), 2000); }, () => prompt("Copy this link", url))}><Icon n={ok ? "check" : "link"} /> {ok ? "Copied" : label}</button>;
}
export function Gone({ title, children }: { title: string; children: ReactNode }) {
  return <main className="k-gone"><Icon n="link-off" /><h1>{title}</h1>{children}</main>;
}
