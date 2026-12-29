import { runChecks } from "../rules";
import type { Job } from "../types";
import { ruleFindings } from "../verify";
import type { Db } from "./store";
import { stageLow, type Application, type TJob } from "./types";

/* What to do next: one clear step for every job, and a short list of things waiting for the person who is signed in. */
export interface NextStep { key: string; name: string; state: "done" | "now" | "todo"; text: string; button: string; go: string }
const words = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;
const n = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
export const FINAL = ["hired", "rejected"];

export function fixes(j: TJob, plan: Job) {
  const checks = runChecks(plan, plan.steps);
  const found = (["details", "interview", "assessment"] as const).flatMap((p) => ruleFindings(plan, p).map((f) => ({ ...f, part: p })));
  return { checks, found, must: checks.filter((c) => c.severity === "block").length + found.filter((f) => f.level === "fix").length, open: !j.pay ? 1 : 0 };
}

export function jobSteps(j: TJob, plan: Job, apps: Application[]): NextStep[] {
  const f = fixes(j, plan);
  const live = apps.filter((a) => !a.withdrawn);
  const at = (...s: string[]) => live.filter((a) => s.includes(a.stage)).length;
  const hired = at("hired");
  const want = j.openings ?? 1;
  const out = j.open || !!j.opened; // already published once
  const described = out || (words(j.jd) >= 40 && !!j.title && !!j.location && !!j.pay);
  const going = at("applied", "screening", "assessment");
  const rows: [string, string, boolean, string, string, string][] = [
    ["describe", "Describe the job", described, described ? "Title, place, pay and description are in." : `Still missing: ${[!j.location && "the place", !j.pay && "the pay", words(j.jd) < 40 && "a fuller description"].filter(Boolean).join(", ")}.`, "Finish the description", "description"],
    ["plan", "Look through the hiring plan", !!j.ready || out, `${plan.steps.length} steps, ${n(plan.blueprint?.competencies.length ?? 0, "interview question")} and ${n(plan.assessment?.questions.length ?? 0, "work scenario")} are ready to look through.`, "Review the plan", "plan"],
    ["check", "Check it's fair and complete", !f.must, f.must ? `${n(f.must, "thing")} to fix before you publish.` : "Nothing to fix.", "See what to fix", "plan"],
    ["publish", "Publish", j.open, j.open ? "Open on your careers page." : j.opened ? "Closed. Open it again to take applications." : "Everything is ready.", j.opened ? "Open it again" : "Publish the job", "publish"],
    ["share", "Get applicants", live.length > 0, live.length ? `${n(live.length, "application")} so far${going ? `, ${going} on their way through` : ""}.` : "Share the link or the QR code, or put the job on your website.", "Share the job", "share"],
    ["review", "Recorem checks the evidence", at("interview", "offer", "hired") > 0 && !at("review"), at("review") ? `${n(at("review"), "person", "people")} with Recorem's reviewer.` : going ? `${n(going, "person", "people")} still doing the interview or skills check.` : "Starts by itself when someone finishes their steps.", "See the applicants", "applicants"],
    ["decide", "Meet people and decide", at("offer", "hired") > 0 && !at("interview"), at("interview") ? `${n(at("interview"), "person", "people")} ready for you to meet.` : "Verified people come to you.", "Meet the shortlist", "applicants"],
    ["hire", "Hire", hired >= want, `${hired > want ? `${n(hired, "person", "people")} hired.` : `${hired} of ${n(want, "place")} filled.`}${at("offer") ? ` ${n(at("offer"), "offer")} out.` : ""}`, "See offers", "applicants"],
  ];
  let found = false;
  return rows.map(([key, name, done, text, button, go]) => {
    const state = done ? "done" : found ? "todo" : "now";
    if (!done) found = true;
    return { key, name, state, text, button, go };
  });
}

export interface Task { id: string; kind: "job" | "review" | "person" | "message" | "meet" | "offer" | "wait" | "invite"; title: string; text: string; button: string; app?: string; job?: string; go?: string; at: number; urgent?: boolean }
const DAY = 86_400_000;
export function tasks(db: Db, team: boolean, now = Date.now()): Task[] {
  const out: Task[] = [];
  const pick = [...db.applications.values()].filter((a) => !a.withdrawn && db.people.has(a.candidateId) && db.jobs.has(a.jobId));
  for (const a of pick) {
    const p = db.people.get(a.candidateId)!;
    const j = db.jobs.get(a.jobId)!;
    const who = db.clients.get(a.clientId)?.name ?? "";
    const base = { app: a.id, job: j.id };
    const last = a.messages?.at(-1);
    if (FINAL.includes(a.stage) && last?.from !== "candidate") {
      if (a.stage === "hired" && a.offer?.answer === "accepted" && now - (a.offer.answeredAt ?? 0) < 7 * DAY && !team) out.push({ ...base, id: `o-${a.id}`, kind: "offer", title: `${p.name} accepted your offer`, text: `${j.title}. Agree the first day.`, button: "Send a message", go: "messages", at: a.offer.answeredAt! });
      continue;
    }
    if (last?.from === "candidate" && !FINAL.includes(a.stage)) out.push({ ...base, id: `m-${last.id}`, kind: "message", title: `${p.name} wrote to you`, text: last.text.slice(0, 110), button: "Reply", go: "messages", at: last.at });
    if (team) {
      if (a.sum?.person && !FINAL.includes(a.stage)) out.push({ ...base, id: `p-${a.id}`, kind: "person", title: `${p.name} asked for a person`, text: `${j.title} at ${who}. Contact them; it never counts against them.`, button: "Open", at: a.sum.at, urgent: true });
      if (a.stage === "review") out.push({ ...base, id: `r-${a.id}`, kind: "review", title: `Review ${p.name}${p.sample ? " (simulated)" : ""}`, text: `${j.title} at ${who}. Interview ${a.sum?.score ?? "–"}/100${a.sum?.signals ? `, ${n(a.sum.signals, "integrity signal")}` : ""}.`, button: "Review", at: a.stageAt });
      continue;
    }
    if (a.stage === "interview" && a.review && !a.meet) out.push({ ...base, id: `t-${a.id}`, kind: "meet", title: `Meet ${p.name}`, text: `${j.title}. ${a.review.outcome === "verified" ? "Verified by Recorem" : "Recorem has a question about this one"}. Offer a few times.`, button: "Pick times", go: "interview", at: a.review.at });
    if (a.meet?.picked && a.meet.picked > now - 3600_000 && a.stage === "interview") out.push({ ...base, id: `s-${a.id}`, kind: "meet", title: `Interview with ${p.name}`, text: j.title, button: "Prepare", go: "interview", at: a.meet.picked, urgent: a.meet.picked - now < DAY });
    if (a.meet?.picked && a.meet.picked < now - 3600_000 && a.stage === "interview") out.push({ ...base, id: `d-${a.id}`, kind: "offer", title: `Decide about ${p.name}`, text: `${j.title}. You've met them; make an offer or say no kindly.`, button: "Decide", go: "decide", at: a.meet.picked });
    if (a.offer?.answer === "declined") out.push({ ...base, id: `x-${a.id}`, kind: "offer", title: `${p.name} declined the offer`, text: a.offer.why || j.title, button: "Open", go: "offer", at: a.offer.answeredAt! });
  }
  for (const j of db.jobs.values()) {
    if (team && j.asks?.some((x) => !x.done)) out.push({ id: `i-${j.id}`, kind: "invite", job: j.id, title: `${db.clients.get(j.clientId)?.name} wants more candidates`, text: `${j.title}. Invite good matches from the pool.`, button: "See matches", go: "matches", at: j.asks.find((x) => !x.done)!.at });
    if (j.closes && j.open && j.closes < now + 3 * DAY && !j.id.startsWith("sample-")) out.push({ id: `c-${j.id}`, kind: "job", job: j.id, title: `${j.title} closes ${j.closes < now ? "now" : "soon"}`, text: "Extend the date, or let it close.", button: "Open the job", at: j.closes });
  }
  return out.sort((a, b) => Number(!!b.urgent) - Number(!!a.urgent) || b.at - a.at);
}

export interface Event { id: string; at: number; icon: string; who: string; text: string; app?: string; job?: string; sim: boolean }
/** Everything that happened, newest first, put together from the applications themselves. */
export function activity(db: Db, o: { job?: string; app?: string } = {}, max = 40): Event[] {
  const out: Event[] = [];
  for (const a of db.applications.values()) {
    if ((o.job && a.jobId !== o.job) || (o.app && a.id !== o.app)) continue;
    const p = db.people.get(a.candidateId);
    const j = db.jobs.get(a.jobId);
    if (!p || !j) continue;
    const add = (id: string, at: number, icon: string, who: string, text: string) => out.push({ id: `${a.id}-${id}`, at, icon, who, text, app: a.id, job: j.id, sim: !!p.sample });
    a.log.forEach((l, i) => add(`l${i}`, l.at, l.stage === "applied" ? "user-plus" : l.stage === "rejected" ? "user-x" : l.stage === "hired" ? "confetti" : "arrow-right", l.by === "Candidate" ? p.name : l.by, l.stage === "applied" ? `applied for ${j.title}` : l.stage === "rejected" ? `turned down ${p.name}${l.reason ? `: ${l.reason}` : ""}` : l.by === "Candidate" || l.by === "Simulated applicant" ? `${l.by === "Candidate" ? "" : `(${p.name}) `}reached ${stageLow(l.stage)}` : `moved ${p.name} to ${stageLow(l.stage)}`));
    if (a.review) add("rv", a.review.at, "shield-check", a.review.by, a.review.outcome === "verified" ? `verified ${p.name} for ${j.title}` : `passed ${p.name} on with a question`);
    if (a.meet) add("mt", a.meet.at, "calendar", a.meet.by, `offered ${n(a.meet.slots.length, "interview time")} to ${p.name}`);
    if (a.offer) add("of", a.offer.at, "file-certificate", a.offer.by, `sent ${p.name} an offer`);
    if (a.offer?.answer) add("oa", a.offer.answeredAt!, "file-certificate", p.name, `${a.offer.answer} the offer`);
    for (const m of (a.messages ?? []).slice(-3)) add(m.id, m.at, "message", m.name, `wrote: “${m.text.slice(0, 80)}”`);
    if (a.withdrawn) add("wd", a.withdrawn, "user-minus", p.name, `withdrew from ${j.title}`);
  }
  return out.sort((x, y) => y.at - x.at).slice(0, max);
}
