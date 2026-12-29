import "server-only";
import type { Db } from "./store";

/**
 * What the signed-in person may see. An employer gets only its own jobs, its own applicants and its own dashboards;
 * everything downstream (lists, search, AI answers, exports, dashboards) reads from this and so can't leak anyone else's.
 */
export function scoped(db: Db, clientId: string | null, samples: boolean): Db {
  if (!clientId && samples) return db;
  const keep = <T>(m: Map<string, T>, ok: (x: T) => boolean) => new Map([...m].filter(([, v]) => ok(v)));
  const mine = (x: { clientId: string }) => !clientId || x.clientId === clientId;
  const real = (id: string) => samples || !db.people.get(id)?.sample;
  const applications = keep(db.applications, (a) => mine(a) && real(a.candidateId));
  const applied = new Set([...applications.values()].map((a) => a.candidateId));
  const made = (id: string) => !samples && id.startsWith("sample-"); // employers and jobs that came with the sample activity
  const jobs = keep(db.jobs, (j) => mine(j) && !made(j.id));
  let people = keep(db.people, (p) => (samples || !p.sample) && (!clientId || applied.has(p.id)));
  // The note on a repeated email names another person, who may belong to a different employer.
  if (clientId) people = new Map([...people].map(([k, p]) => [k, p.needsReview?.startsWith("Same contact") ? { ...p, needsReview: "These contact details may already be in use. Check who this is." } : p]));
  return {
    people, applications, jobs,
    clients: keep(db.clients, (c) => (!clientId || c.id === clientId) && !made(c.id)),
    labels: keep(db.labels, (l) => mine(l) && people.has(l.candidateId)),
    tunings: keep(db.tunings, mine),
    reviews: keep(db.reviews, (r) => jobs.has(r.jobId) && people.has(r.candidateId)),
    shorts: new Map(),
    boards: keep(db.boards, (b) => (clientId ? b.clientId === clientId : true)),
  };
}
