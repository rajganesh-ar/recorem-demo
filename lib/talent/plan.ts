import "server-only";
import { randomBytes } from "node:crypto";
import { aiMode, generateFromJD } from "../ai";
import { blocking, isNyc, runChecks } from "../rules";
import { ASSESSMENTS, mkStep, sid } from "../seed";
import { audit } from "../state";
import { addRecord, getState, mutate } from "../store";
import type { Assessment, Blueprint, DemoState, Job, Step, StepType } from "../types";
import { BANK, GENERAL, NOTICE, skillComp, START, TEAM, type Comp } from "./bank";
import { ADVISES, CONSULTING } from "./skill-questions";
import { getDb, save } from "./store";
import type { Client, TJob } from "./types";

/*
 * The hiring plan of a job: its steps, Ava's interview and the skills check. It is kept as one of the interview engine's
 * own job records, so the plan builder, the checks and the AI suggestions all work on it.
 */
export const secret = (p: "T" | "J") => p + Array.from(randomBytes(20), (b) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"[b % 32]).join("");

const step = (type: StepType, name?: string, detail?: string, config?: Step["config"]): Step => ({ ...mkStep(type), ...(name ? { name } : {}), ...(detail ? { detail } : {}), ...(config ? { config } : {}) });
const SCORED = (h?: number): Step["config"] => ({ passMark: 60, ifBelow: "human_review", ...(h ? { deadlineHours: h } : {}) });

/** What the employer asked to have checked, as steps in a sensible order. */
export function stepsFor(j: Pick<TJob, "checks" | "location">): Step[] {
  const has = (rx: RegExp) => j.checks.find((c) => rx.test(c));
  const reg = has(/registry/i);
  const lic = has(/licen[cs]e|certificate|degree/i);
  const hands = has(/hands-on|practical/i);
  const talk = has(/expert|portfolio|role-play|explain your own/i);
  return [
    step("consent", "Consent", "The candidate agrees to talk with Ava, an AI interviewer, before anything starts."),
    ...(isNyc(j.location) ? [step("aedt_notice")] : []),
    step("ai_call", "Interview with Ava", "A short spoken interview in the browser or by phone. The candidate can type instead, or ask for a person.", SCORED()),
    step("assessment", "Skills check", "Short work scenarios on any phone or computer.", SCORED(72)),
    ...(reg ? [step("registry_check", reg, "Recorem confirms the listing with the registry.")] : []),
    ...(lic ? [step("license_check", lic, "Recorem confirms it with whoever issued it.")] : []),
    ...(hands ? [step("practical_centre", "Hands-on practical", "A set task at a partner test centre, watched by an assessor.", SCORED(120))] : talk ? [step("expert_interview", talk, "A video conversation about the candidate's own work.", SCORED(120))] : []),
    ...(has(/identity/i) && hands ? [step("id_check", "Identity check", "Photo ID is seen at the test centre.")] : []),
    step("human_review", "Recorem review", "A named Recorem reviewer checks the evidence and passes it to the employer."),
    step("human_interview", "Employer interview", "A conversation with the hiring team."),
    step("offer", "Offer", "The employer sends the offer."),
  ];
}
const comps = (l: Comp[]) => l.map((c, i) => ({ id: `c${i + 1}`, name: c.name, question: c.q, lookFor: c.look }));
/** Interview and skills check from the question bank: the job's own must-have skills first, then its industry. */
export function planFor(j: TJob, employer: string): { steps: Step[]; blueprint: Blueprint; assessment: Assessment } {
  const b = BANK[j.sector] ?? BANK.Other;
  const own = j.must.slice(0, 2).map((s, i) => skillComp(s, employer, i > 0));
  const field = j.sector === "Technology" && ADVISES.test(j.title) ? CONSULTING : b.comps;
  const when = /^(Technology|Finance and office)$/.test(j.sector) ? NOTICE : START;
  const code = /javascript|typescript|react|node|angular|front.?end|full.?stack/i.test([j.title, ...j.must].join(" ")) ? ASSESSMENTS.engineer.coding : undefined;
  return {
    steps: stepsFor(j),
    blueprint: { persona: "Ava", languages: ["en"], minutes: 7, competencies: comps([...own, ...field.slice(0, own.length ? 2 : 3), TEAM, when]) },
    assessment: {
      intro: `${b.mcq.length + 1} short work situations${code ? " and one small coding task" : ""}. Pick what you would really do.`,
      minutes: code ? 25 : 8,
      accommodationNote: "Need more time, a reader or another format? Ask, and it won't count against you.",
      questions: spread([...b.mcq, GENERAL].map(([prompt, options, answerIndex, competency, why]) => ({ id: sid("q"), prompt, options: [...options], answerIndex, competency, why }))),
      practical: { title: b.hands.title, where: "Partner test centre", checklist: [...b.hands.list] },
      ...(code ? { coding: structuredClone(code) } : {}),
    },
  };
}
/** Moves the best answers to different places, so nobody can score by always choosing the same one. */
export function spread<T extends { options: string[]; answerIndex: number }>(qs: T[]): T[] {
  return qs.map((q, i) => {
    const n = q.options.length;
    if (n < 2 || q.answerIndex < 0) return q;
    const to = [0, 2, 1, 3, 2, 0, 3, 1][i % 8] % n;
    const r = (q.answerIndex - to + n) % n;
    return { ...q, options: q.options.map((_, k) => q.options[(k + r) % n]), answerIndex: to };
  });
}
const engineJob = (j: TJob, c: Client): Job => ({
  id: j.id, slug: "custom", title: j.title, employer: c.name, location: j.location, pay: j.pay, jd: j.jd, status: "draft", generatedBy: null, generatedAt: null,
  ...planFor(j, c.name), autoCall: false, publishedAt: null, editedAt: null, editedBy: null,
});

const making = new Map<string, Promise<string>>();
/** The code of this job's plan, made the first time it's needed. */
export async function planCode(j: TJob): Promise<string> {
  const db = await getDb();
  const live = db.jobs.get(j.id) ?? j;
  if (live.plan) return live.plan;
  const busy = making.get(j.id);
  if (busy) return busy;
  const p = (async () => {
    const c = db.clients.get(j.clientId)!;
    const s: DemoState = { code: secret("J"), createdAt: Date.now(), version: 0, jobs: [engineJob(j, c)], candidates: [], audit: [], generating: null, scenario: "full", autopilot: null };
    audit(s, "Recorem", `Drafted a hiring plan for ${j.title} from its must-have skills and checks`, { jobId: j.id });
    await addRecord(s);
    await save("jobs", [{ ...(db.jobs.get(j.id) ?? j), plan: s.code }]);
    return s.code;
  })().finally(() => making.delete(j.id));
  making.set(j.id, p);
  return p;
}
/** A standard plan from before the questions were rewritten. It is drawn again only if nobody changed it and no real person has been given an interview, so everyone on a job gets the same questions. */
async function dated(p: Job, j: TJob) {
  if (p.editedAt || p.generatedBy || p.blueprint?.competencies[0]?.question !== START.q) return false;
  const db = await getDb();
  return ![...db.applications.values()].some((a) => a.jobId === j.id && a.code && !db.people.get(a.candidateId)?.sample);
}
export async function planJob(j: TJob): Promise<Job> {
  const code = await planCode(j);
  const s = await getState(code);
  if (!s) throw new Error("This job's plan is missing");
  // Plans made before the answers were spread out had every best answer in the same place.
  const same = (x: Job) => { const q = x.assessment?.questions ?? []; return q.length > 3 && q.every((y) => y.answerIndex === q[0].answerIndex); };
  if (await dated(s.jobs[0], j)) {
    const c = (await getDb()).clients.get(j.clientId);
    if (c) { await mutate(code, (x) => { Object.assign(x.jobs[0], planFor(j, c.name)); }); return (await getState(code))!.jobs[0]; }
  }
  if (!same(s.jobs[0])) return s.jobs[0];
  await mutate(code, (x) => { const a = x.jobs[0].assessment; if (a && same(x.jobs[0])) a.questions = spread(a.questions); });
  return (await getState(code))!.jobs[0];
}
/** Keeps the plan's copy of the job details the same as the job. A change of industry or checks on an untouched plan redraws it. */
export async function syncPlan(j: TJob, c: Client, redraw = false) {
  await mutate(await planCode(j), (s) => {
    const p = s.jobs[0];
    Object.assign(p, { title: j.title, employer: c.name, location: j.location, pay: j.pay, jd: j.jd, status: j.open ? "published" : "draft", publishedAt: j.open ? (p.publishedAt ?? Date.now()) : p.publishedAt });
    if (redraw && !p.editedAt && !p.generatedBy) Object.assign(p, planFor(j, c.name));
  });
}
/** Why the job can't open yet, or null. */
export function planProblem(p: Job): string | null {
  const b = blocking(runChecks(p, p.steps));
  if (b.length) return b[0].text;
  if (p.steps.some((s) => s.type === "ai_call") && !p.blueprint?.competencies.some((c) => c.question.trim())) return "Add at least one interview question first";
  if (p.steps.some((s) => s.type === "assessment") && !p.assessment?.questions.length && !p.assessment?.coding) return "Add at least one skills-check question first";
  return null;
}
/** Recorem AI writes the steps, questions and scenarios from the job description. The employer's own details stay as they are. */
export async function tailorPlan(j: TJob, c: Client): Promise<"ai" | "bank"> {
  const code = await planCode(j);
  if (aiMode !== "claude") {
    await mutate(code, (s) => {
      Object.assign(s.jobs[0], planFor(j, c.name), { editedAt: null, generatedBy: null });
      audit(s, "Recorem", "Drafted the plan again from the question bank", { jobId: j.id });
    });
    return "bank";
  }
  await mutate(code, (s) => { s.generating = { jobId: j.id, startedAt: Date.now() }; });
  try {
    const g = await generateFromJD(`${j.title} at ${c.name}, ${j.location}. ${j.pay}\nMust have: ${j.must.join(", ")}\nNice to have: ${j.nice.join(", ")}\n\n${j.jd}`);
    await mutate(code, (s) => {
      const p = s.jobs[0];
      const base = stepsFor(j);
      Object.assign(p, { steps: base, blueprint: { ...g.blueprint, languages: ["en"] }, assessment: { ...g.assessment, questions: spread(g.assessment.questions), coding: p.assessment?.coding }, generatedBy: "claude", generatedAt: Date.now(), editedAt: null });
      s.generating = null;
      audit(s, "Recorem AI", `Wrote the interview and skills check for ${j.title} from the job description. The employer can change every word.`, { jobId: j.id });
    });
    return "ai";
  } catch (e) {
    await mutate(code, (s) => { s.generating = null; });
    throw e;
  }
}
