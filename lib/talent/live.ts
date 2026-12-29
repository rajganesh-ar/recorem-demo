import "server-only";
import { FIRST, LAST } from "../scenarios";
import { tick } from "../engine";
import { mutate, dropRecords, getState } from "../store";
import { publicState } from "../state";
import { parseCv } from "./parse";
import { openRecord } from "./record";
import { jobSummary } from "./summary";
import { getDb, remove, saveMany, tid } from "./store";
import type { Applicant, Application, TJob } from "./types";

/* The live room: many people applying and being interviewed at the same time, and simulated applicants for a demo. */

const last = ((globalThis as { __liveTick?: Map<string, number> }).__liveTick ??= new Map<string, number>());
/** Moves unfinished records along (scoring, simulated applicants). At most once a second each, whoever is watching. */
export async function tickApps(apps: Application[]) {
  const now = Date.now();
  const due = apps.filter((a) => a.code && a.sum && (a.sum.sim ? a.sum.next !== "Recorem review" || a.sum.talk !== "done" : ["live", "scoring"].includes(a.sum.talk)) && now - (last.get(a.code) ?? 0) > 1000).slice(0, 60);
  for (const a of due) last.set(a.code!, now);
  if (last.size > 5000) last.clear();
  await Promise.all(due.map((a) => tick(a.code!).catch((e) => console.error("[live tick]", (e as Error).message))));
}

/** Adds made-up applicants who go through the job's own interview and skills check by themselves. Always marked as simulated. */
export async function addSim(j: TJob, count: number): Promise<number> {
  const db = await getDb();
  const c = db.clients.get(j.clientId)!;
  const had = [...db.applications.values()].filter((a) => a.jobId === j.id && a.via === "Simulated").length;
  const now = Date.now();
  const people: Applicant[] = [];
  const applications: Application[] = [];
  for (let i = 0; i < count; i++) {
    const n = had + i;
    const name = `${FIRST[(n * 3 + j.title.length) % FIRST.length]} ${LAST[(n * 5 + j.id.charCodeAt(j.id.length - 1)) % LAST.length]}`;
    const years = Math.max(0, j.minYears + ((n * 7) % 6) - 1);
    const skills = [...j.must.filter((_, k) => (n + k) % 4 !== 3), ...j.nice.filter((_, k) => (n + k) % 2 === 0)];
    const text = `${name}\n${j.title}\nsimulated-${j.id}-${n}@example.com\n${j.location}\n\nSUMMARY\n${years} years of experience as a ${j.title.toLowerCase()}.\n\nSKILLS\n${skills.join(", ") || "Teamwork"}\n\nEXPERIENCE\nThis is a made-up CV for a live demonstration. Day-to-day work covered ${skills.slice(0, 3).join(", ").toLowerCase() || "general duties"}, working safely with a team, keeping clear records and helping new starters settle in.\n\nEDUCATION\n${n % 3 ? "Diploma" : "Bachelor of Science"}\n\nNotice period: ${["Immediate", "15 days", "30 days"][n % 3]}`;
    const p: Applicant = { ...parseCv(text, ""), id: tid("p"), skills, name, title: j.title, region: c.region, location: j.location, years, sample: true, source: "Simulated", at: now, versions: 1, consentTraining: false, consentNote: "Made-up person", consentCall: true };
    const a: Application = { id: tid("a"), jobId: j.id, clientId: c.id, candidateId: p.id, at: now, via: "Simulated", stage: "applied", stageAt: now, log: [{ stage: "applied", at: now, by: "Simulated applicant" }] };
    people.push(p);
    applications.push(a);
  }
  await saveMany({ people, applications });
  // A short gap between them, so the room fills up the way it would at an event.
  await Promise.all(applications.map(async (a, i) => mutate(await openRecord(a, people[i], j, had + i), (s) => void (s.candidates[0].auto!.nextAt = now + 800 + i * 1800))));
  return count;
}
/** Removes a job's simulated applicants for good. */
export async function clearSim(j: TJob): Promise<number> {
  const db = await getDb();
  const apps = [...db.applications.values()].filter((a) => a.jobId === j.id && a.via === "Simulated");
  await dropRecords(apps.flatMap((a) => a.code ?? []));
  await remove("applications", apps.map((a) => a.id));
  const ids = new Set(apps.map((a) => a.candidateId));
  await remove("labels", [...db.labels.values()].filter((l) => ids.has(l.candidateId)).map((l) => l.id));
  await remove("reviews", [...db.reviews.values()].filter((l) => ids.has(l.candidateId)).map((l) => l.id));
  await remove("people", [...ids].filter((id) => db.people.get(id)?.sample));
  return apps.length;
}

export async function wall(j: TJob, apps: Application[]) {
  await tickApps(apps);
  const db = await getDb();
  const rows = apps.map((a) => db.applications.get(a.id) ?? a).sort((a, b) => b.at - a.at).slice(0, 60);
  return Promise.all(rows.map(async (a) => {
    const p = db.people.get(a.candidateId)!;
    const live = a.sum?.talk === "live" && a.code ? await getState(a.code) : null;
    const v = live ? publicState(live).candidates[0].call : null;
    return { id: a.id, name: p.name, title: p.title, stage: a.stage, at: a.at, sum: a.sum ?? null, fit: jobSummary(p, j).line, met: jobSummary(p, j).met.length, must: j.must.length, line: v?.transcript.at(-1) ?? null, from: v?.startedAt ?? null, by: v?.web?.by ?? null, review: a.review?.outcome ?? null, sample: !!p.sample };
  }));
}
