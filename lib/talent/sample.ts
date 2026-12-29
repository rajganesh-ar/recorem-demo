import "server-only";
import { dropRecords } from "../store";
import { parseCv } from "./parse";
import { planFor } from "./plan";
import { sampleSum } from "./record";
import { SECTORS } from "./sectors";
import { getDb, remove, saveMany } from "./store";
import { STAGES, type Applicant, type Application, type Client, type Region, type Stage, type TJob } from "./types";

/*
 * Made-up employers, people and hiring activity, so every industry can be shown. Everything here is flagged as a
 * sample, uses example.com addresses, and is removed in one go. It never touches a real person or a real application.
 */
const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const NEW: [string, string, Region, string, string, string][] = [
  ["sample-sunrise", "Sunrise Care", "US", "#0B6E99", "Senior living and home care in Texas", "Healthcare"],
  ["sample-voltline", "Voltline Services", "US", "#A35A00", "Electrical, HVAC and welding contractors", "Skilled trades"],
  ["sample-harbour", "Harbour Hotels", "GCC", "#7A3E9D", "Hotels and restaurants across the Gulf", "Hospitality"],
  ["sample-swiftmile", "SwiftMile Logistics", "IN", "#0B7A4B", "Warehousing and delivery across India", "Logistics"],
  ["sample-corewell", "Corewell Manufacturing", "US", "#8A2D3B", "Precision parts for industry", "Manufacturing"],
];
const JOBS: [string, string, string, string, string][] = [
  ["sample-sunrise", "Healthcare", "Certified Nursing Assistant", "Dallas", "$19–22/h"], ["sample-sunrise", "Healthcare", "Medical Assistant", "Plano", "$20–24/h"],
  ["sample-voltline", "Skilled trades", "Journeyman Electrician", "Houston", "$32–40/h"], ["sample-voltline", "Skilled trades", "HVAC Technician", "Austin", "$26–34/h"],
  ["sample-harbour", "Hospitality", "Front Office Associate", "Dubai", "AED 4,500–5,500 a month"], ["sample-harbour", "Hospitality", "Commis Chef", "Doha", "QAR 3,200–4,000 a month"],
  ["sample-swiftmile", "Logistics", "Warehouse Associate", "Chennai", "₹2.6–3.4 LPA"], ["sample-swiftmile", "Logistics", "Forklift Operator", "Pune", "₹3–4 LPA"],
  ["sample-corewell", "Manufacturing", "CNC Machinist", "Detroit", "$27–34/h"],
];
const FIRST: Record<string, string[]> = { US: ["Avery", "Jordan", "Maya", "Luis", "Dana", "Marcus", "Elena", "Tyler", "Grace", "Andre", "Sofia", "Noah"], IN: ["Arun", "Divya", "Karthik", "Meena", "Rahul", "Sneha", "Vikram", "Lakshmi", "Imran", "Pooja", "Suresh", "Anita"], GCC: ["Omar", "Leila", "Joseph", "Maria", "Bilal", "Grace", "Rosa", "Hassan", "Priya", "Daniel", "Amina", "Paolo"] };
const LAST: Record<string, string[]> = { US: ["Sample-Brooks", "Sample-Reyes", "Sample-Carter", "Sample-Nguyen", "Sample-Hayes"], IN: ["Sample-Nair", "Sample-Iyer", "Sample-Rao", "Sample-Khan", "Sample-Das"], GCC: ["Sample-Haddad", "Sample-Santos", "Sample-Farah", "Sample-Thomas", "Sample-Cruz"] };
const CITY: Record<string, string[]> = { US: ["Dallas", "Houston", "Austin", "Plano", "Detroit", "Atlanta"], IN: ["Chennai", "Pune", "Bengaluru", "Hyderabad", "Coimbatore"], GCC: ["Dubai", "Doha", "Abu Dhabi", "Sharjah"] };
const DAY = 86_400_000;
const REASONS = ["Missing a must-have skill", "Not available", "Withdrew"];

export async function loadSample(): Promise<{ people: number; applications: number }> {
  await removeSample();
  const db = await getDb();
  const r = rng(2026);
  const of = <T,>(l: T[]) => l[Math.floor(r() * l.length)];
  const now = Date.now();
  const clients = NEW.map(([id, name, region, color, tagline, sector]): Client => ({ id, name, region, color, tagline, sector, sample: true, webhook: "", webhookSecret: "", apiKeyHash: "", apiKeyHint: "", at: now }));
  const jobs = JOBS.map(([clientId, sector, title, location, pay], i): TJob => {
    const t = SECTORS[sector].types.find((x) => x.title === title)!;
    return { id: `sample-j${i + 1}`, clientId, title, location, pay, must: t.must, nice: t.nice, minYears: t.minYears, checks: t.checks, jd: `${t.about}\n\nYou bring: ${t.must.join(", ")}.`, sector, open: true, at: now - 80 * DAY, source: "Sample" };
  });
  const people: Applicant[] = [];
  const applications: Application[] = [];
  const all = [...jobs.map((j) => ({ j, n: 16 + Math.floor(r() * 16) })), ...[...db.jobs.values()].filter((j) => j.source === "Sample" && j.id.startsWith("j-sample-")).map((j) => ({ j, n: 12 + Math.floor(r() * 10) }))];
  for (const { j, n } of all) for (let i = 0; i < n; i++) {
    const c = clients.find((x) => x.id === j.clientId) ?? db.clients.get(j.clientId)!;
    const rg = c.region in FIRST ? c.region : "US";
    const k = people.length + 1;
    const name = `${of(FIRST[rg])} ${of(LAST[rg])}`;
    const years = Math.max(0, Math.round(j.minYears + (r() - 0.35) * 6));
    const skills = [...j.must.filter(() => r() < 0.82), ...j.nice.filter(() => r() < 0.5)];
    const city = r() < 0.6 && CITY[rg].includes(j.location) ? j.location : of(CITY[rg]);
    const text = `${name}\n${j.title}\nsample${k}@example.com\n${city}\n\nSUMMARY\n${years} years of experience as a ${j.title.toLowerCase()}.\n\nSKILLS\n${skills.join(", ") || "Teamwork"}\n\nEXPERIENCE\nThis is a made-up CV for demonstrations. Day-to-day work covered ${skills.slice(0, 3).join(", ").toLowerCase() || "general duties"}, working safely with a team, keeping clear records and helping new starters settle in.\n\nEDUCATION\n${r() < 0.4 ? "Bachelor of Science" : "Diploma"}\n\nNotice period: ${of(["Immediate", "15 days", "30 days", "60 days"])}`;
    const at = Math.round(now - Math.pow(r(), 1.35) * 82 * DAY);
    people.push({ ...parseCv(text, ""), name, title: j.title, region: c.region, location: city, years, id: `sample-p${k}`, sample: true, source: "Sample", at, versions: 1, consentTraining: false, consentNote: "Made-up person" });
    // Walk through the stages. Better matches get further; each step takes a few days.
    const log: Application["log"] = [{ stage: "applied", at, by: "Candidate" }];
    let t = at;
    const go = 0.5 + 0.38 * (j.must.length ? j.must.filter((s) => skills.includes(s)).length / j.must.length : 0.5);
    for (let s = 1; s < STAGES.length; s++) {
      t += (1 + r() * 6) * DAY;
      if (t > now) break;
      const ok = r() < go;
      if (!ok && r() < 0.35) break; // still waiting at this step
      log.push(ok ? { stage: STAGES[s], at: Math.round(t), by: "Sample reviewer" } : { stage: "rejected", at: Math.round(t), by: "Sample reviewer", reason: of(REASONS) });
      if (!ok) break;
    }
    const last = log[log.length - 1];
    const app: Application = { id: `sample-a${k}`, jobId: j.id, clientId: j.clientId, candidateId: `sample-p${k}`, at, via: of(["Careers page", "Careers page", "Careers page", "API", "Event", "Referral"]), stage: last.stage as Stage, stageAt: last.at, log };
    const passed = log.find((x) => x.stage === "interview");
    const hands = j.checks.some((x) => /hands-on|practical|expert|portfolio|role-play/i.test(x));
    applications.push({ ...app, sum: sampleSum(app, planFor(j, c.name)), ...(passed ? { review: { by: "Sample reviewer", outcome: k % 7 ? "verified" as const : "unsure" as const, levels: [{ n: 1 as const, how: "Photo ID seen on video (sample)" }, { n: 3 as const, how: "Interview and skills check (sample)" }, ...(hands ? [{ n: 4 as const, how: "Practical watched by an assessor (sample)" }] : [])], note: k % 7 ? "Clear evidence across the interview and the skills check." : "Good interview, but ask again about recent hands-on work.", at: passed.at } } : {}) });
  }
  await saveMany({ clients, jobs, people, applications });
  return { people: people.length, applications: applications.length };
}

export async function removeSample(): Promise<void> {
  const db = await getDb();
  const people = [...db.people.values()].filter((p) => p.sample).map((p) => p.id);
  const gone = new Set(people);
  await dropRecords([...db.applications.values()].filter((a) => gone.has(a.candidateId)).flatMap((a) => a.code ?? []));
  const ids = <T extends { id: string; candidateId: string }>(m: Map<string, T>) => [...m.values()].filter((x) => gone.has(x.candidateId)).map((x) => x.id);
  await remove("applications", ids(db.applications));
  await remove("labels", ids(db.labels));
  await remove("reviews", ids(db.reviews));
  await remove("people", people);
  // An employer or job someone has really applied to, or given a login, stays.
  const used = new Set([...db.applications.values()].flatMap((a) => [a.jobId, a.clientId]));
  const goneJobs = [...db.jobs.values()].filter((j) => j.id.startsWith("sample-") && !used.has(j.id));
  await dropRecords(goneJobs.flatMap((j) => j.plan ?? []));
  await remove("jobs", goneJobs.map((j) => j.id));
  for (const j of db.jobs.values()) used.add(j.clientId);
  await remove("clients", [...db.clients.values()].filter((c) => c.id.startsWith("sample-") && !used.has(c.id) && !c.loginHash).map((c) => c.id));
}
