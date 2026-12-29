"use client";
import type { Event, NextStep, Task } from "@/lib/talent/next";
import { stageLow } from "@/lib/talent/types";
import { Loading, useEnv, useGet, None } from "./kit";
import { Lines, taskLink } from "./Portal";

interface Mine { id: string; title: string; location: string; open: boolean; draft: boolean; employer: string; at: number; steps: Pick<NextStep, "key" | "name" | "state">[]; next: NextStep | null; count: Record<string, number> }
interface HomeData { kpis: { open: number; drafts: number; active: number; week: number; live: number; review: number; ready: number; offers: number; hired: number; days: number | null }; tasks: Task[]; more: number; jobs: Mine[]; activity: Event[] }
const ICON: Record<Task["kind"], string> = { job: "ti-briefcase", review: "ti-shield-check", person: "ti-phone-calling", message: "ti-message", meet: "ti-calendar", offer: "ti-file-certificate", wait: "ti-clock", invite: "ti-users-plus" };

export function Home() {
  const { st, go } = useEnv();
  const { d, err } = useGet<HomeData>("home", 6000);
  if (!d) return <div className="z-page"><Loading err={err} /></div>;
  const h = new Date().getHours();
  const k = d.kpis;
  // An unfinished job is the first thing to do; then whatever is waiting for a person.
  const drafts = st.team ? [] : d.jobs.filter((j) => j.draft && j.next).slice(0, 2);
  const cards = [...drafts.map((j) => ({ id: j.id, icon: "ti-pencil", title: `Finish ${j.title}`, text: `Next: ${j.next!.name.toLowerCase()}. ${j.next!.text}`, button: j.next!.button, to: `job/${j.id}/${j.next!.go === "publish" ? "overview" : j.next!.go}` })), ...d.tasks.map((t) => ({ id: t.id, icon: ICON[t.kind], title: t.title, text: t.text, button: t.button, to: taskLink(t) }))];
  return (
    <div className="z-page">
      <div className="z-head" style={{ marginTop: 8, marginBottom: 28 }}>
        <div><h1>{h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"}{st.employer ? `, ${st.employer}` : ""}</h1><p>{cards.length ? `${cards.length + d.more} thing${cards.length + d.more === 1 ? "" : "s"} waiting for you.` : "Nothing is waiting for you."}</p></div>
        <div style={{ display: "flex", gap: 10 }}><button className="z-btn lg" onClick={() => go("ava")}><i className="ti ti-microphone" /> Ask Ava</button><button className="z-btn lg pri" onClick={() => go("jobs/new")}><i className="ti ti-plus" /> Create a job</button></div>
      </div>
      {cards.length ? <section className="z-sec"><div className="z-next">{cards.slice(0, 3).map((c) => <article key={c.id}><i className={`ti ${c.icon} k`} /><b>{c.title}</b><p>{c.text}</p><button className="z-btn pri" onClick={() => go(c.to)}>{c.button}</button></article>)}</div>
        {cards.length > 3 && <details style={{ marginTop: 14 }}><summary className="z-lnk" style={{ display: "inline" }}>See {cards.length - 3} more</summary><div style={{ marginTop: 8 }}>{cards.slice(3).map((c) => <div className="z-line" key={c.id}><i className={`ti ${c.icon}`} /><div><b>{c.title}</b> <span className="dim">{c.text}</span></div><button className="z-lnk" onClick={() => go(c.to)}>{c.button}</button></div>)}</div></details>}</section>
        : !d.jobs.length && <section className="z-sec"><div className="z-card" style={{ textAlign: "center", padding: "44px 24px" }}><h2>Start with a job</h2><p className="ink2">Tell us the title and a few facts. The description, interview questions and skills check are written for you, and you can change every word.</p><button className="z-btn pri lg" onClick={() => go("jobs/new")}>Create your first job</button></div></section>}
      <section className="z-sec"><div className="z-kpis">
        <button onClick={() => go("jobs")}><b>{k.open}</b><span>Open jobs</span></button>
        <button onClick={() => go("candidates")}><b>{k.active}</b><span>People in progress</span></button>
        <button onClick={() => go("live")}><b>{k.live}</b><span>With Ava right now</span></button>
        <button onClick={() => go(st.team ? "review" : "candidates/interview")}><b>{st.team ? k.review : k.ready}</b><span>{st.team ? "Waiting for review" : "Ready for you to meet"}</span></button>
        <button onClick={() => go("candidates/hired")}><b>{k.hired}</b><span>Hired{k.days !== null ? `, ${k.days} days on average` : ""}</span></button>
      </div></section>
      <section className="z-sec"><header><h2>{st.team ? "Open jobs" : "Your jobs"}</h2><button className="z-lnk" onClick={() => go("jobs")}>All jobs</button></header>
        {d.jobs.length ? <div className="z-wrap"><table className="z-tab"><thead><tr><th>Job</th>{!st.team && <th>Progress</th>}<th>People</th><th>{st.team ? "Waiting for Recorem" : "Next step"}</th></tr></thead><tbody>
          {d.jobs.slice(0, 6).map((j) => {
            const n = Object.entries(j.count).filter(([s]) => s !== "rejected").reduce((x, [, y]) => x + y, 0);
            const top = (["offer", "interview", "review", "assessment", "screening", "applied"] as const).find((s) => j.count[s]);
            return <tr key={j.id} className="go" onClick={() => go(`job/${j.id}`)}><td><a className="z-lnk" href={`#/job/${j.id}`} onClick={(e) => e.stopPropagation()}>{j.title}</a><div className="sum">{st.team ? `${j.employer}, ` : ""}{j.location || "No place yet"}{j.draft ? ", draft" : j.open ? "" : ", closed"}</div></td>
              {!st.team && <td>{!!j.steps.length && <span className="z-dots" role="img" aria-label={`${j.steps.filter((s) => s.state === "done").length} of ${j.steps.length} steps done`}>{j.steps.map((s) => <i key={s.key} className={s.state} title={s.name} />)}</span>}</td>}
              <td>{n ? <>{n}{top && <div className="sum">{j.count[top]} at {stageLow(top)}</div>}</> : <span className="dim">None yet</span>}</td><td>{st.team ? j.count.review ? `${j.count.review} to review` : <span className="dim">Nobody</span> : j.next ? j.next.name : "All done"}</td></tr>;
          })}</tbody></table></div> : <None icon="ti-briefcase" text="No jobs yet." />}
      </section>
      <section className="z-sec"><header><h2>Latest activity</h2><button className="z-lnk" onClick={() => go("activity")}>See everything</button></header>{d.activity.length ? <Lines rows={d.activity.slice(0, 6)} /> : <p className="dim">Applications, interviews and decisions will show up here.</p>}</section>
    </div>
  );
}
