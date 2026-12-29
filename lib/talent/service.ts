import "server-only";
import { after } from "next/server";
import { reviewOne, talentAi } from "./ai";
import { parseCv } from "./parse";
import { openRecord } from "./record";
import { BASE, scorer, total } from "./score";
import { addPeople, getDb, save, tid, type Db } from "./store";
import { send } from "./hooks";
import type { Applicant, Application, Client, Match, TJob, Weights } from "./types";

export const activeTuning = (db: Db, clientId: string) => [...db.tunings.values()].find((t) => t.clientId === clientId && t.active) ?? null;
export const weightsFor = (db: Db, clientId: string): Weights => activeTuning(db, clientId)?.weights ?? BASE;

export function rank(db: Db, j: TJob, weights = weightsFor(db, j.clientId)): Match[] {
  const sc = scorer(j);
  const applied = new Set([...db.applications.values()].filter((x) => x.jobId === j.id).map((x) => x.candidateId));
  return [...db.people.values()]
    .filter((a) => a.text.length >= 200)
    .map((a) => {
      const parts = sc(a);
      const id = `${j.id}:${a.id}`;
      return { id: a.id, name: a.name, title: a.title, years: a.years, location: a.location, region: a.region, score: total(parts, weights), parts, has: j.must.filter((s) => a.skills.includes(s)), missing: j.must.filter((s) => !a.skills.includes(s)), applied: applied.has(a.id), label: db.labels.get(id)?.fit ?? null, review: db.reviews.get(id) ?? null };
    })
    .sort((x, y) => y.score - x.score || (x.id < y.id ? -1 : 1));
}

export interface NewApplication { name: string; email: string; phone: string; text: string; file: string; consentTraining: boolean; consentCall: boolean }
/** One application, from the careers page or the partner API. */
export async function receive(c: Client, j: TJob, n: NewApplication, via: string) {
  const p = parseCv(n.text, n.file);
  const row: Omit<Applicant, "id" | "versions"> = {
    ...p, name: n.name || p.name, email: n.email.toLowerCase() || p.email, phone: n.phone || p.phone, source: `${via}: ${c.name}`, at: Date.now(),
    consentTraining: n.consentTraining, consentNote: `${n.consentTraining ? "Opted in" : "Not opted in"} on ${via.toLowerCase()}, ${new Date().toISOString().slice(0, 10)}`, consentCall: n.consentCall,
    ...(n.text.length < 200 ? { needsReview: "Very little readable text in this CV. It may be a scan." } : {}),
  };
  const { ids } = await addPeople([row], false);
  const app: Application = { id: tid("a"), jobId: j.id, clientId: c.id, candidateId: ids[0], at: row.at, via, stage: "applied", stageAt: row.at, log: [{ stage: "applied", at: row.at, by: "Candidate" }] };
  await save("applications", [app]);
  const db = await getDb();
  const person = db.people.get(ids[0])!;
  // Their own page, where Ava's interview and the skills check are waiting.
  const code = await openRecord(app, person, j);
  void send(c, "application.created", { id: ids[0], name: row.name, email: row.email, job: j.title, jobId: j.id });
  if (talentAi && person.text.length >= 200) after(() => reviewOne(j, person, []).then((r) => save("reviews", [r])).catch((e) => console.error("[cv summary]", (e as Error).message)));
  return { id: ids[0], app: app.id, code, score: total(scorer(j)(person), weightsFor(db, c.id)) };
}
