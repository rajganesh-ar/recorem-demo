"use client";
import { useEffect, useState } from "react";
import { Icon } from "@/components/candidate/bits";
import { isSample } from "@/components/candidate/look";

interface Row { id: string; title: string; location: string; pay: string; at: number; employer: { id: string; name: string } }
const SHOW = 6;
/** The newest open jobs, read when the page opens, so a job published a moment ago is already here. */
export function OpenJobs() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let on = true;
    const load = () => fetch("/api/careers/all").then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).then((d: { jobs: Row[] }) => { if (on) { setRows([...d.jobs].sort((a, b) => b.at - a.at)); setFailed(false); } }).catch(() => on && setFailed(true));
    void load();
    const back = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", back);
    return () => { on = false; document.removeEventListener("visibilitychange", back); };
  }, []);
  const n = rows?.length ?? 0;
  return (
    <>
      <div className="hm-jh"><div><h2>Open now</h2><p>Apply in about a minute, with or without a CV.</p></div><a className="hm-btn line" href="/careers">{n > SHOW ? `See all ${n} open jobs` : "See open jobs"}</a></div>
      <ul className="hm-jobs">
        {rows?.slice(0, SHOW).map((j) => (
          <li key={j.id}><a href={`/careers?job=${encodeURIComponent(j.id)}`}>
            <div><h3>{j.title}</h3><p>{[`${j.employer.name}${isSample(j.employer.id) ? " (example)" : ""}`, j.location, j.pay].filter(Boolean).join(", ")}</p></div>
            {Date.now() - j.at < 36e5 && <span className="hm-tag">Just posted</span>}<Icon n="chevron-right" />
          </a></li>
        ))}
        {!n && <li className="wait">{rows ? "No jobs are open right now. New ones appear here as soon as they're published." : failed ? "The list didn't load. Open the careers page to see every job." : "Loading open jobs…"}</li>}
      </ul>
    </>
  );
}
