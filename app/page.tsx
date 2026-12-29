import type { Metadata } from "next";
import { Icon } from "@/components/candidate/bits";
import { OpenJobs } from "@/components/home/OpenJobs";
import { LEVELS, type Level } from "@/lib/talent/types";
import "@/components/home/home.css";

export const metadata: Metadata = { title: "Recorem", description: "Hire people whose skills are checked. Every applicant gets a real interview, and a person checks the evidence." };

const STEPS = [
  ["Describe the job", "Paste a job description. Recorem AI suggests the steps, the questions and the skills check. You can change any of it."],
  ["Ava interviews everyone", "Every applicant can talk to Ava, our AI interviewer, on their phone or computer. They can type instead."],
  ["Recorem checks the evidence", "A named reviewer reads the answers and the results before anyone reaches you."],
  ["You decide", "Compare people side by side, meet the ones you like and send the offer."],
];
const RESULT = [
  ["Interview with Ava", "“I clean as I go, put a sign on any spill and wipe it at once, and I log fridge temperatures at the start and end of the shift.”"],
  ["Skills check", "Short situations from the job, answered on their phone."],
  ["Hands-on practical", "Prepared a station and three dishes, watched by an assessor."],
  ["Recorem review", "A person read all of it and wrote down why it passed."],
];
const FIELDS = [
  ["kitchens", "Hospitality", "Chefs, front office, housekeeping"],
  ["care", "Healthcare", "Nurses, medical and nursing assistants"],
  ["workshops", "Manufacturing", "Machinists, mechanics, quality"],
  ["construction", "Construction and trades", "Welders, electricians, HVAC"],
];

/** The front door: what Recorem does, one way in for employers and one for people looking for work. */
export default function Page() {
  return (
    <div className="hm">
      <div className="hm-top"><header className="hm-w hm-bar">
        <a href="/" aria-label="Recorem"><img src="/brand/recorem-on-dark.svg" alt="" /></a>
        <nav aria-label="Main"><a href="#how">How it works</a><a href="#verified">What we check</a><a href="/careers">Open jobs</a><a className="in" href="/app">Sign in</a></nav>
      </header></div>
      <div className="hm-hero">
        <img src="/home/kitchen.webp" alt="" width={1400} height={934} fetchPriority="high" />
        <div className="hm-w">
          <div className="hm-lead">
            <h1>Hire people whose skills are checked</h1>
            <p>Describe the job. Ava interviews everyone who applies, a person at Recorem checks the evidence, and you decide.</p>
            <div className="hm-go"><a className="hm-btn pri" href="/app"><Icon n="briefcase" /> I&apos;m hiring</a><a className="hm-btn sec" href="/careers"><Icon n="search" /> I&apos;m looking for work</a></div>
            <p className="free">Always free for people looking for work.</p>
          </div>
        </div>
      </div>
      <main>
        <section className="hm-s" id="how"><div className="hm-w">
          <h2>From a job description to people worth meeting</h2>
          <ol className="hm-steps">{STEPS.map(([t, s], i) => <li key={t}><b>{i + 1}</b><div><h3>{t}</h3><p>{s}</p></div></li>)}</ol>
        </div></section>
        <section className="hm-s tint" id="verified"><div className="hm-w hm-two">
          <div className="hm-card">
            <header><span className="hm-av" aria-hidden>SP</span><div><h3>Sample person</h3><p>Commis Chef</p></div><span className="hm-tag">Example</span></header>
            <dl>{RESULT.map(([t, s]) => <div key={t}><Icon n="circle-check" /><dt>{t}</dt><dd>{s}</dd></div>)}</dl>
            <footer><img src="/brand/verified-by-recorem-stacked-colour.svg" alt="Verified by Recorem" /><span>Level 4: {LEVELS[4].name}<small>Commis Chef</small></span></footer>
          </div>
          <div>
            <h2>You see the evidence, not just a score</h2>
            <p>Every “Verified by Recorem” badge names its level, so you know exactly what was checked.</p>
            <ol className="hm-lv">{([1, 2, 3, 4] as Level[]).map((n) => <li key={n}><b>Level {n}</b><div><h3>{LEVELS[n].name}</h3><p>{LEVELS[n].what}</p></div></li>)}</ol>
          </div>
        </div></section>
        <section className="hm-s"><div className="hm-w">
          <h2>For office work and hands-on work</h2>
          <p>Software and finance teams use the same steps as kitchens, wards and workshops. The questions change with the job.</p>
          <div className="hm-fields">{FIELDS.map(([f, t, s]) => <figure key={f}><img src={`/home/${f}.webp`} alt="" width={640} height={420} loading="lazy" /><figcaption><b>{t}</b>{s}</figcaption></figure>)}</div>
        </div></section>
        <section className="hm-s tint"><div className="hm-w"><OpenJobs /></div></section>
      </main>
      <footer className="hm-end"><div className="hm-w">
        <img src="/brand/recorem-on-dark.svg" alt="Recorem" /><a href="/app">I&apos;m hiring</a><a href="/careers">Open jobs</a><a href="/s">Phone and test centre walkthrough</a>
        <p>Ava is an AI interviewer and says so before she starts. A person makes every hiring decision.</p>
      </div></footer>
    </div>
  );
}
