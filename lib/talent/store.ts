import "server-only";
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { Pool } from "pg";
import { pgJson } from "../pgjson";
import { checksFor, jobSector } from "./sectors";
import type { Applicant, Application, Board, Client, Label, Review, TJob, Tuning } from "./types";

/*
 * Talent data. Postgres when DATABASE_URL is set, otherwise files in .data/talent (never committed).
 * Everything is also held in memory, so searches over thousands of CVs take milliseconds.
 * One server process only (as on Railway today); several would need a shared cache.
 */
interface Kinds { people: Applicant; clients: Client; jobs: TJob; applications: Application; labels: Label; tunings: Tuning; reviews: Review; boards: Board; shorts: { id: string; code: string; at: number } }
type Kind = keyof Kinds;
const KINDS: Kind[] = ["people", "clients", "jobs", "applications", "labels", "tunings", "reviews", "boards", "shorts"];
export type Db = { [K in Kind]: Map<string, Kinds[K]> };

const PG = process.env.DATABASE_URL;
/** Always the same for one job, so it survives a restart without being saved. */
const shortFor = (id: string) => Array.from(createHash("sha256").update(id).digest().subarray(0, 5), (b) => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[b % 31]).join("");
const DIR = process.env.TALENT_DATA_DIR || path.join(process.cwd(), ".data", "talent");
const g = globalThis as unknown as { __tDb?: Promise<Db>; __tPool?: Pool; __tWrite?: Promise<void> };
const pool = () => (g.__tPool ??= new Pool({ connectionString: PG, max: 4 }));
export const tid = (p: string) => `${p}-${randomBytes(6).toString("hex")}`;
export const sha = (s: string) => createHash("sha256").update(s).digest("hex");

const client = (id: string, name: string, region: Client["region"], color: string, tagline: string): Client => ({ id, name, region, color, tagline, sample: true, webhook: "", webhookSecret: "", apiKeyHash: "", apiKeyHint: "", at: Date.now() });

const sampleJob = (id: string, clientId: string, title: string, location: string, pay: string, minYears: number, must: string[], nice: string[], jd: string): TJob => ({ id, clientId, title, location, pay, minYears, must, nice, jd, open: true, at: Date.now(), source: "Sample", sector: jobSector({ title, must, nice }), checks: checksFor({ title, must, nice }) });
const SAMPLE_JOBS = [
  sampleJob("j-sample-java", "brightpath", "Senior Java Developer", "Dallas", "$115,000–140,000", 6, ["Java", "Spring Boot", "Microservices", "AWS"], ["Kafka", "Docker", "Kubernetes"], "Build and run the services behind our scheduling product. You will design Java and Spring Boot microservices, run them on AWS and improve their speed and reliability.\n\nYou bring 6 or more years with Java, Spring Boot and microservices. Kafka, Docker and Kubernetes are a plus."),
  sampleJob("j-sample-genai", "brightpath", "Generative AI Engineer", "Remote, US", "$130,000–165,000", 3, ["Python", "Generative AI", "RAG", "LangChain"], ["AWS", "AI Agents", "Machine Learning"], "Build AI features our customers use every day. You will design retrieval and agent systems in Python, and measure how well they work.\n\nYou bring 3 or more years with Python and hands-on work with LLMs, RAG and LangChain."),
  sampleJob("j-sample-fico", "kaveri", "SAP FICO Consultant", "Chennai", "₹18–26 LPA", 6, ["SAP FICO", "SAP HANA"], ["Accounting", "SAP MM", "SAP SD"], "Lead finance workstreams on S/4HANA projects. You will run workshops, configure SAP FICO and support go-live.\n\nYou bring 6 or more years of SAP FICO with S/4HANA experience and a good grasp of accounting."),
  sampleJob("j-sample-snow", "kaveri", "ServiceNow Developer", "Bengaluru", "₹12–18 LPA", 3, ["ServiceNow", "JavaScript"], ["REST APIs", "Agile/Scrum"], "Build and support ServiceNow applications for global customers, including workflows, integrations and portals.\n\nYou bring 3 or more years of ServiceNow development and solid JavaScript."),
];

async function load(): Promise<Db> {
  const db = Object.fromEntries(KINDS.map((k) => [k, new Map()])) as unknown as Db;
  if (PG) {
    await pool().query("create table if not exists talent_docs (kind text not null, id text not null, data jsonb not null, updated_at timestamptz not null default now(), primary key (kind, id))");
    const r = await pool().query<{ kind: Kind; id: string; data: never }>("select kind, id, data from talent_docs");
    for (const x of r.rows) db[x.kind]?.set(x.id, x.data);
  } else {
    await fs.mkdir(DIR, { recursive: true });
    await Promise.all(KINDS.map(async (k) => {
      let raw: string;
      try {
        raw = await fs.readFile(path.join(DIR, `${k}.json`), "utf8");
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === "ENOENT") return;
        throw e;
      }
      for (const x of JSON.parse(raw) as { id: string }[]) (db[k] as Map<string, unknown>).set(x.id, x);
    }));
  }
  if (!db.clients.size) {
    for (const c of [client("brightpath", "Brightpath Software", "US", "#5B5BF7", "Software teams across the US"), client("kaveri", "Kaveri Digital", "IN", "#0B7A4B", "SAP and cloud delivery from India")]) {
      db.clients.set(c.id, c);
      if (PG) await write("clients", [c]);
    }
    for (const j of SAMPLE_JOBS) db.jobs.set(j.id, j);
    if (PG) await write("jobs", SAMPLE_JOBS);
  }
  // Records saved before stages, industries and checks existed.
  for (const j of db.jobs.values()) {
    if (!j.sector) Object.assign(j, { sector: jobSector(j), checks: checksFor(j) });
    j.short ??= shortFor(j.id);
    if (j.open) j.opened ??= j.at;
  }
  for (const a of db.applications.values()) if (!a.stage) Object.assign(a, { stage: "applied", stageAt: a.at, log: [{ stage: "applied", at: a.at, by: "Candidate" }] });
  return db;
}
export const getDb = () => (g.__tDb ??= load().catch((e) => {
  g.__tDb = undefined;
  throw e;
}));

async function write<K extends Kind>(kind: K, rows: Kinds[K][]) {
  if (!rows.length) return;
  await pool().query("insert into talent_docs (kind, id, data) select $1, x->>'id', x from jsonb_array_elements($2::jsonb) x on conflict (kind, id) do update set data = excluded.data, updated_at = now()", [kind, pgJson(rows)]);
}
/** A write that hasn't started yet will include this change too, so there is no need for another one. */
const queued = new Map<Kind, Promise<void>>();
async function flush(kind: Kind, db: Db) {
  const q = queued.get(kind);
  if (q) return q;
  const run = async () => {
    queued.delete(kind);
    const f = path.join(DIR, `${kind}.json`);
    await fs.writeFile(`${f}.tmp`, JSON.stringify([...db[kind].values()]));
    await fs.rename(`${f}.tmp`, f);
  };
  // One write at a time, so two saves can't interleave.
  const p = (g.__tWrite ?? Promise.resolve()).catch(() => {}).then(run);
  g.__tWrite = p;
  queued.set(kind, p);
  await p;
}
export async function save<K extends Kind>(kind: K, rows: Kinds[K][]) {
  const db = await getDb();
  if (kind === "jobs") for (const j of rows as TJob[]) j.short ??= shortFor(j.id);
  if (PG) await write(kind, rows);
  for (const r of rows) (db[kind] as Map<string, Kinds[K]>).set(r.id, r);
  if (!PG) await flush(kind, db);
}
/** Saves several kinds together. */
export async function saveMany(all: { [K in Kind]?: Kinds[K][] }) {
  for (const k of KINDS) if (all[k]?.length) await save(k, all[k] as never);
}
export async function remove(kind: Kind, ids: string[]) {
  if (!ids.length) return;
  const db = await getDb();
  if (PG) await pool().query("delete from talent_docs where kind = $1 and id = any($2)", [kind, ids]);
  for (const i of ids) db[kind].delete(i);
  if (!PG) await flush(kind, db);
}

/**
 * Adds people, merging a repeat of the same email or phone into one record.
 * Applications from public pages are not trusted: anyone can type someone else's email, so they never change an existing record.
 */
export async function addPeople(rows: Omit<Applicant, "id" | "versions">[], trusted = true): Promise<{ added: number; merged: number; ids: string[] }> {
  const db = await getDb();
  const ph = (p: string) => (p.replace(/\D/g, "").length >= 10 ? p.replace(/\D/g, "").slice(-10) : "");
  const byKey = new Map<string, Applicant>();
  for (const a of db.people.values()) {
    if (a.email) byKey.set(a.email, a);
    if (ph(a.phone)) byKey.set(ph(a.phone), a);
  }
  const touched = new Map<string, Applicant>();
  const ids: string[] = [];
  let added = 0;
  let merged = 0;
  for (const r of rows) {
    const old = (r.email && byKey.get(r.email)) || (ph(r.phone) && byKey.get(ph(r.phone))) || null;
    let a: Applicant;
    if (old && !trusted) {
      added++;
      a = { ...r, id: tid("p"), versions: 1, needsReview: `Same contact details as ${old.name}, who is already in the pool. Check before merging.` };
      touched.set(a.id, a);
      ids.push(a.id);
      continue;
    }
    if (old) {
      merged++;
      // Keep the fuller CV; a consent given earlier is never widened by a later file.
      const fuller = r.text.length > old.text.length * 1.05;
      a = { ...(fuller ? { ...old, ...r } : old), id: old.id, versions: old.versions + 1, at: Math.max(old.at, r.at), source: old.source, years: r.years ?? old.years, location: r.location || old.location, title: (fuller ? r.title : old.title) || old.title || r.title, consentTraining: old.consentTraining && r.consentTraining, consentNote: r.consentTraining ? old.consentNote : r.consentNote };
    } else {
      added++;
      a = { ...r, id: tid("p"), versions: 1 };
    }
    if (a.email) byKey.set(a.email, a);
    if (ph(a.phone)) byKey.set(ph(a.phone), a);
    touched.set(a.id, a);
    ids.push(a.id);
  }
  await save("people", [...touched.values()]);
  return { added, merged, ids };
}
export const talentStore = PG ? "Postgres" : "Files on this PC";
