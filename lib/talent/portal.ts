import "server-only";
import { networkInterfaces } from "node:os";
import { NextResponse } from "next/server";
import { aiMode } from "../ai";

import { audit, emptyCall, publicState } from "../state";
import { dropRecords, getState, mutate } from "../store";
import { voiceReady } from "./speech";
import { limited } from "./auth";
import { talentAi } from "./ai";
import { send } from "./hooks";
import { activity, FINAL, fixes, jobSteps, tasks } from "./next";
import { planCode, planJob, planProblem, syncPlan, tailorPlan } from "./plan";
import { addSim, clearSim, tickApps, wall } from "./live";
import { changeApp, openRecord, openSample } from "./record";
import { scorer, total } from "./score";
import { rank, weightsFor } from "./service";
import { getDb, remove, save, tid, type Db } from "./store";
import { cvSummary, jobSummary } from "./summary";
import { LEVELS, STAGE_NAME, stageLow, STAGES, type Application, type Client, type Level, type Stage, type TJob } from "./types";
import { briefOne, plainJd, writeJd } from "./write";

/* What the portal shows and does: one place for employers (who hire) and Recorem's reviewers (who check the evidence). */
export interface Ctx { db: Db; team: boolean; staff: boolean; clientId: string | null; by: string; samples: boolean }
const ok = (o: unknown = { ok: true }) => NextResponse.json(o);
const no = (error: string, status = 400) => NextResponse.json({ error }, { status });
const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const list = (v: unknown, n = 15, max = 60) => (Array.isArray(v) ? v.map((x) => str(x, max)).filter(Boolean).slice(0, n) : []);

/** A job as the browser may see it. The plan's record code stays on the server. */
export const jobOut = ({ plan, ...j }: TJob) => ({ ...j, planned: !!plan });
const appsOf = (db: Db, jobId: string) => [...db.applications.values()].filter((a) => a.jobId === jobId && db.people.has(a.candidateId));

function appRow(db: Db, a: Application, sc: Map<string, ReturnType<typeof scorer>>) {
  const p = db.people.get(a.candidateId)!;
  const j = db.jobs.get(a.jobId)!;
  if (!sc.has(j.id)) sc.set(j.id, scorer(j));
  const fit = jobSummary(p, j);
  const ai = db.reviews.get(`${j.id}:${p.id}`);
  return {
    id: a.id, candidateId: p.id, name: p.name, title: p.title, location: p.location, years: p.years, sample: !!p.sample, jobId: j.id, job: j.title, employer: db.clients.get(a.clientId)?.name ?? "",
    stage: a.stage, stageAt: a.stageAt, at: a.at, via: a.via, match: Math.round(total(sc.get(j.id)!(p), weightsFor(db, a.clientId))), summary: ai?.summary || fit.line, summaryBy: ai ? "ai" : "rules", met: fit.met.length, must: j.must.length,
    sum: a.sum ?? null, review: a.review ? { outcome: a.review.outcome, levels: a.review.levels.map((l) => l.n), at: a.review.at } : null, stars: stars(a), notes: a.notes?.length ?? 0, unread: a.messages?.at(-1)?.from === "candidate", meet: a.meet?.picked ?? null, offer: a.offer ? (a.offer.answer ?? "sent") : null, withdrawn: !!a.withdrawn,
  };
}
const stars = (a: Application) => {
  const l = (a.notes ?? []).flatMap((x) => (x.stars ? [x.stars] : []));
  return l.length ? Math.round((l.reduce((x, y) => x + y, 0) / l.length) * 10) / 10 : null;
};
const HOSTED = !!process.env.RAILWAY_ENVIRONMENT || !!process.env.RAILWAY_PROJECT_ID;
/** The address phones on the same Wi-Fi can use when this runs on a PC. */
const lan = () => (HOSTED ? null : (Object.values(networkInterfaces()).flat().find((x) => x && x.family === "IPv4" && !x.internal && /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))/.test(x.address))?.address ?? null));

/** People made before the interview engine was joined, and sample people, get their record the first time someone opens them. */
async function record(a: Application, db: Db): Promise<string | null> {
  if (a.code && (await getState(a.code))) return a.code;
  const p = db.people.get(a.candidateId)!;
  const j = db.jobs.get(a.jobId)!;
  return p.sample ? openSample(a, p, j) : openRecord(a, p, j);
}

export async function portalGet(what: string, id: string | undefined, u: URLSearchParams, c: Ctx): Promise<Response | null> {
  const { db, team } = c;
  if (what === "home") {
    const apps = [...db.applications.values()].filter((a) => db.people.has(a.candidateId) && db.jobs.has(a.jobId));
    await tickApps(apps.filter((a) => a.via === "Simulated"));
    const jobs = [...db.jobs.values()].filter((j) => c.samples || !j.id.startsWith("sample-"));
    // Finishing a draft comes first, then whatever each open job needs.
    const mine = await Promise.all(jobs.filter((j) => (j.open || !j.opened) && j.source !== "Folder import").sort((a, b) => b.at - a.at).slice(0, 12).map(async (j) => {
      const l = appsOf(db, j.id);
      const steps = team && !j.plan ? [] : jobSteps(j, await planJob(j), l);
      return { id: j.id, title: j.title, location: j.location, open: j.open, draft: !j.open && !j.opened, employer: db.clients.get(j.clientId)?.name ?? "", at: j.at, steps: steps.map(({ key, name, state }) => ({ key, name, state })), next: steps.find((s) => s.state === "now") ?? null, count: Object.fromEntries([...STAGES, "rejected" as const].map((s) => [s, l.filter((a) => a.stage === s && !a.withdrawn).length])) };
    }));
    const active = apps.filter((a) => !FINAL.includes(a.stage) && !a.withdrawn);
    const week = Date.now() - 7 * 86_400_000;
    const done = apps.filter((a) => a.stage === "hired");
    const t = tasks(db, team);
    return ok({
      kpis: { open: jobs.filter((j) => j.open).length, drafts: jobs.filter((j) => !j.open && !j.opened && j.source !== "Folder import").length, active: active.length, week: apps.filter((a) => a.at > week).length, live: apps.filter((a) => a.sum?.talk === "live").length, review: apps.filter((a) => a.stage === "review").length, ready: apps.filter((a) => a.stage === "interview").length, offers: apps.filter((a) => a.stage === "offer").length, hired: done.length, days: done.length ? Math.round(done.reduce((s, a) => s + (a.stageAt - a.at), 0) / done.length / 86_400_000) : null },
      tasks: t.slice(0, 30), more: Math.max(0, t.length - 30), jobs: mine, activity: activity(db, {}, 12),
    });
  }
  if (what === "alerts") {
    const t = tasks(db, team);
    return ok({ n: t.length, tasks: t.slice(0, 12), live: [...db.applications.values()].filter((a) => a.sum?.talk === "live").length, activity: activity(db, {}, 10) });
  }
  if (what === "find") {
    const q = str(u.get("q"), 60).toLowerCase();
    if (q.length < 2) return ok({ jobs: [], apps: [], people: [], clients: [] });
    const hit = (s: string) => s.toLowerCase().includes(q);
    const apps = [...db.applications.values()].filter((a) => hit(db.people.get(a.candidateId)?.name ?? "") && db.jobs.has(a.jobId)).slice(0, 6);
    const seen = new Set(apps.map((a) => a.candidateId));
    return ok({
      jobs: [...db.jobs.values()].filter((j) => hit(j.title)).slice(0, 6).map((j) => ({ id: j.id, title: j.title, sub: `${db.clients.get(j.clientId)?.name}, ${j.location}` })),
      apps: apps.map((a) => ({ id: a.id, title: db.people.get(a.candidateId)!.name, sub: `${db.jobs.get(a.jobId)!.title}, ${stageLow(a.stage)}` })),
      people: team ? [...db.people.values()].filter((p) => !seen.has(p.id) && (hit(p.name) || hit(p.title))).slice(0, 6).map((p) => ({ id: p.id, title: p.name, sub: p.title })) : [],
      clients: team ? [...db.clients.values()].filter((x) => hit(x.name)).slice(0, 4).map((x) => ({ id: x.id, title: x.name, sub: x.tagline })) : [],
    });
  }
  if (what === "job" && id) {
    const j = db.jobs.get(id);
    if (!j) return no("Not found", 404);
    const plan = await planJob(j);
    const l = appsOf(db, j.id);
    await tickApps(l.filter((a) => a.via === "Simulated"));
    const f = fixes(j, plan);
    const s = await getState(await planCode(db.jobs.get(id) ?? j));
    const act = l.filter((a) => !a.withdrawn);
    const gone = l.filter((a) => a.stage === "rejected");
    const wait = STAGES.map((st) => {
      const d = l.flatMap((a) => a.log.flatMap((x, i) => (x.stage === st && a.log[i + 1] ? [a.log[i + 1].at - x.at] : [])));
      return { name: STAGE_NAME[st], days: d.length ? Math.round((d.reduce((x, y) => x + y, 0) / d.length / 86_400_000) * 10) / 10 : null };
    });
    const reasons = Object.entries(gone.reduce<Record<string, number>>((m, a) => {
      const r = a.log.at(-1)?.reason || "No reason";
      m[r] = (m[r] ?? 0) + 1;
      return m;
    }, {})).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, n]) => ({ name, n }));
    const strong = team ? rank(db, j) : [];
    const real = await getDb();
    return ok({
      job: jobOut(j), client: { id: j.clientId, name: db.clients.get(j.clientId)?.name ?? "", color: db.clients.get(j.clientId)?.color ?? "#5B5BF7" }, plan: { ...plan, assist: plan.assist }, checks: f.checks, findings: f.found, problem: planProblem(plan), steps: jobSteps(j, plan, l), generating: !!s?.generating,
      count: Object.fromEntries([...STAGES, "rejected" as const].map((x) => [x, act.filter((a) => a.stage === x).length])), total: l.length, withdrawn: l.length - act.length, wait, reasons, activity: activity(db, { job: j.id }, 30), history: (s?.audit ?? []).slice(0, 12).map((a) => ({ at: a.at, who: a.actor, text: a.text })),
      pool: { strong: team ? strong.filter((m) => m.score >= 65 && !m.applied).length : rank({ ...real, people: new Map([...real.people].filter(([, p]) => !p.sample)) }, j).filter((m) => m.score >= 65 && !m.applied).length, asked: j.asks?.at(-1) ?? null },
      lan: lan(), sims: l.filter((a) => a.via === "Simulated").length,
    });
  }
  if (what === "applicants") {
    const sc = new Map<string, ReturnType<typeof scorer>>();
    const jid = u.get("job");
    const cid = u.get("client");
    const st = u.get("stage");
    const q = str(u.get("q"), 60).toLowerCase();
    const l = [...db.applications.values()].filter((a) => (!jid || a.jobId === jid) && (!cid || a.clientId === cid) && db.people.has(a.candidateId) && db.jobs.has(a.jobId));
    await tickApps(l.filter((a) => a.via === "Simulated"));
    const now = (await getDb()).applications;
    const all = l.map((a) => now.get(a.id) ?? a);
    const shown = all.filter((a) => (!st || (st === "open" ? !FINAL.includes(a.stage) && !a.withdrawn : a.stage === st)) && (!q || `${db.people.get(a.candidateId)!.name} ${db.people.get(a.candidateId)!.title} ${db.people.get(a.candidateId)!.skills.join(" ")}`.toLowerCase().includes(q)));
    const rows = shown.map((a) => appRow(db, a, sc));
    const by = u.get("sort") ?? "new";
    rows.sort((a, b) => (by === "match" ? b.match - a.match : by === "score" ? (b.sum?.score ?? -1) - (a.sum?.score ?? -1) : b.at - a.at));
    return ok({ count: Object.fromEntries([...STAGES, "rejected" as const].map((s) => [s, all.filter((a) => a.stage === s).length])), total: shown.length, rows: rows.slice(0, 200) });
  }
  if (what === "applicant" && id) {
    const a0 = db.applications.get(id);
    if (!a0 || !db.people.has(a0.candidateId) || !db.jobs.has(a0.jobId)) return no("Not found", 404);
    await tickApps([a0]);
    const code = await record(a0, db);
    const a = (await getDb()).applications.get(id)!;
    const p = db.people.get(a.candidateId)!;
    const j = db.jobs.get(a.jobId)!;
    const s = code ? await getState(code) : null;
    const v = s ? publicState(s) : null;
    const { code: secretCode, share, ...safe } = a;
    const same = [...db.applications.values()].filter((x) => x.jobId === j.id && !FINAL.includes(x.stage)).sort((x, y) => y.stageAt - x.stageAt);
    const i = same.findIndex((x) => x.id === a.id);
    return ok({
      app: { ...safe, shared: !!share }, row: appRow(db, a, new Map()), job: jobOut(j), client: { id: a.clientId, name: db.clients.get(a.clientId)?.name ?? "" },
      person: { ...p, brief: p.brief ?? null }, cv: cvSummary(p), fit: jobSummary(p, j), ai: db.reviews.get(`${j.id}:${p.id}`) ?? null,
      record: v ? { c: v.candidates[0], job: v.jobs[0], log: v.audit.slice(0, 40) } : null,
      page: team && secretCode ? `/me/${secretCode}` : null, events: activity(db, { app: a.id }, 40), others: [...db.applications.values()].filter((x) => x.candidateId === p.id && x.id !== a.id).map((x) => ({ id: x.id, job: db.jobs.get(x.jobId)?.title ?? "Removed job", stage: x.stage })),
      prev: same[i - 1]?.id ?? null, next: same[i + 1]?.id ?? null,
    });
  }
  if (what === "wall" && id) {
    const j = db.jobs.get(id);
    if (!j) return no("Not found", 404);
    return ok({ job: jobOut(j), employer: db.clients.get(j.clientId)?.name ?? "", rows: await wall(j, appsOf(db, id).filter((a) => !a.id.startsWith("sample-"))), lan: lan(), voice: voiceReady, ai: aiMode === "claude" });
  }
  if (what === "queue") {
    if (!team) return no("Only Recorem's team can do this", 403);
    const sc = new Map<string, ReturnType<typeof scorer>>();
    const l = [...db.applications.values()].filter((a) => db.people.has(a.candidateId) && db.jobs.has(a.jobId) && !a.withdrawn);
    const w = Date.now() - 7 * 86_400_000;
    const rows = (f: (a: Application) => boolean) => l.filter(f).map((a) => appRow(db, a, sc)).sort((a, b) => a.stageAt - b.stageAt).slice(0, 100);
    return ok({ waiting: rows((a) => a.stage === "review"), people: rows((a) => !!a.sum?.person && !FINAL.includes(a.stage)), going: rows((a) => ["screening", "assessment"].includes(a.stage)).slice(0, 30), done: l.filter((a) => (a.review?.at ?? 0) > w).length, verified: l.filter((a) => a.review?.outcome === "verified" && a.review.at > w).length, recent: l.filter((a) => a.review).sort((a, b) => b.review!.at - a.review!.at).slice(0, 12).map((a) => ({ ...appRow(db, a, sc), by: a.review!.by })) });
  }
  if (what === "client" && id) {
    const x = db.clients.get(id);
    if (!x) return no("Not found", 404);
    return ok({ id: x.id, name: x.name, region: x.region, sector: x.sector ?? "", color: x.color, tagline: x.tagline, headline: x.headline ?? "", about: x.about ?? "", perks: x.perks ?? [], site: x.site ?? "", logo: x.logo ?? "", faq: x.faq ?? [] });
  }
  if (what === "activity") return ok({ rows: activity(db, {}, 150) });
  return null;
}

const DEMO_MAX = 30;
export async function portalPost(what: string, b: Record<string, unknown>, c: Ctx): Promise<Response | null> {
  const { db, team, by } = c;
  const job = db.jobs.get(str(b.jobId));
  const app = db.applications.get(str(b.id));
  const person = app && db.people.get(app.candidateId);
  const aj = app && db.jobs.get(app.jobId);
  const hook = (event: string, more: Record<string, unknown> = {}) => {
    if (app && person && !person.sample) void send(db.clients.get(app.clientId)!, event, { id: person.id, name: person.name, job: aj?.title, jobId: app.jobId, ...more });
  };
  const move = (a: Application, to: Stage, reason?: string): Application => ({ ...a, stage: to, stageAt: Date.now(), log: [...a.log, { stage: to, at: Date.now(), by, ...(reason ? { reason } : {}) }].slice(-40) });

  switch (what) {
    case "job.write": {
      const cl = db.clients.get(str(b.clientId));
      if (!cl || !str(b.title)) return no("A job needs an employer and a title");
      if (limited(`write:${cl.id}`, 20, 600_000)) return no("Please wait a few minutes before writing another one", 429);
      return ok(await writeJd({ title: str(b.title, 100), location: str(b.location, 80), pay: str(b.pay, 60), must: list(b.must), nice: list(b.nice), minYears: Number(b.minYears) || 0, sector: str(b.sector), checks: list(b.checks), kind: str(b.kind, 30) }, cl, str(b.about, 600), str(b.notes, 2000)));
    }
    case "job.open": {
      if (!job) return no("Pick a job");
      const open = b.open === true;
      if (open) {
        if (job.jd.trim().length < 40) return no("Add a job description first");
        const why = planProblem(await planJob(job));
        if (why) return no(why);
      }
      const n: TJob = { ...(db.jobs.get(job.id) ?? job), open, ready: open ? true : job.ready, opened: job.opened ?? (open ? Date.now() : undefined), at: Date.now() };
      await save("jobs", [n]);
      await syncPlan(n, db.clients.get(n.clientId)!);
      return ok({ ok: true, job: jobOut(n) });
    }
    case "job.ready":
      if (!job) return no("Pick a job");
      await save("jobs", [{ ...((await getDb()).jobs.get(job.id) ?? job), ready: true }]);
      return ok();
    case "job.tailor":
      if (!job) return no("Pick a job");
      if (limited(`tailor:${job.id}`, 6, 600_000)) return no("Please wait a few minutes", 429);
      try {
        return ok({ by: await tailorPlan(job, db.clients.get(job.clientId)!) });
      } catch (e) {
        console.error("[tailor]", e);
        return no("Recorem AI couldn't write the plan just now. The current plan is unchanged.", 502);
      }
    case "job.copy": {
      if (!job) return no("Pick a job");
      const from = await planJob(job);
      const n: TJob = { ...job, id: tid("j"), title: `${job.title} (copy)`, open: false, opened: undefined, ready: false, plan: undefined, short: undefined, asks: undefined, views: 0, at: Date.now(), source: "Copied" };
      await save("jobs", [n]);
      await mutate(await planCode(n), (s) => void Object.assign(s.jobs[0], { steps: from.steps, blueprint: from.blueprint, assessment: from.assessment, editedAt: from.editedAt, generatedBy: from.generatedBy }));
      return ok({ ok: true, job: jobOut(n) });
    }
    case "job.ask": {
      if (!job) return no("Pick a job");
      const asks = [...(job.asks ?? []).filter((x) => x.done), { at: Date.now(), by, note: str(b.note, 300) }].slice(-10);
      await save("jobs", [{ ...job, asks: team ? (job.asks ?? []).map((x) => ({ ...x, done: x.done ?? Date.now() })) : asks }]);
      return ok();
    }
    case "job.delete": {
      if (!job) return no("Pick a job");
      if (appsOf(db, job.id).some((a) => a.via !== "Simulated")) return no("People have applied to this job, so it can be closed but not deleted");
      await clearSim(job);
      if (job.plan) await dropRecords([job.plan]);
      await remove("jobs", [job.id]);
      return ok();
    }
    case "sim": {
      if (!job) return no("Pick a job");
      if (b.clear === true) return ok({ removed: await clearSim(job) });
      const n = Math.max(1, Math.min(10, Number(b.n) || 5));
      const had = appsOf(db, job.id).filter((a) => a.via === "Simulated").length;
      if (had + n > DEMO_MAX) return no(`At most ${DEMO_MAX} simulated applicants for one job. Remove the old ones first.`);
      const why = planProblem(await planJob(job));
      if (why) return no(why);
      return ok({ added: await addSim(job, n) });
    }
    case "profile": {
      const cl = db.clients.get(str(b.clientId));
      if (!cl) return no("Not found", 404);
      const site = str(b.site, 200);
      if (site && !/^https?:\/\/[^\s"'<>]+$/i.test(site)) return no("The website must start with https://");
      const logo = str(b.logo, 200_000);
      if (logo && !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(logo)) return no("Use a PNG, JPG or WebP picture under 150 KB");
      const n: Client = { ...cl, tagline: str(b.tagline, 120), headline: str(b.headline, 120), about: str(b.about, 1500), perks: list(b.perks, 8, 80), site, logo, color: /^#[0-9a-f]{6}$/i.test(str(b.color)) ? str(b.color) : cl.color, faq: (Array.isArray(b.faq) ? b.faq : []).slice(0, 8).map((x: { q?: string; a?: string }) => ({ q: str(x.q, 160), a: str(x.a, 600) })).filter((x) => x.q && x.a) };
      await save("clients", [n]);
      return ok();
    }
    case "stage": {
      const to = str(b.stage) as Stage;
      if (!app || !aj || !person || !(to in STAGE_NAME)) return no("Not found", 404);
      if (to === app.stage) return ok();
      const reason = str(b.reason, 200);
      if (app.withdrawn) return no("This person has withdrawn");
      if (["offer", "hired", "rejected"].includes(to) && team) return no("The employer makes this decision. Open the portal as the employer to do it for them.", 403);
      if (to === "rejected" && !reason) return no("Give a job-related reason");
      const past = (s: Stage) => STAGES.indexOf(s as never) > STAGES.indexOf("review");
      if (!team && to !== "rejected" && past(to) && !past(app.stage) && !app.review && !app.id.startsWith("sample-")) return no("Recorem hasn't finished checking this person yet", 403);
      const n = await changeApp(app.id, (a) => ({ ...move(a, to, reason), ...(to === "rejected" && b.share === true ? { feedback: { text: str(b.feedback, 1000) || reason, by, at: Date.now() } } : {}) }));
      hook("application.stage", { stage: to });
      return ok({ ok: true, stage: n?.stage });
    }
    case "verdict": {
      // Recorem's part: say what the evidence shows. It never ends someone's application.
      if (!team) return no("Only Recorem's reviewers can do this", 403);
      if (!app || !aj) return no("Not found", 404);
      if (FINAL.includes(app.stage)) return no("The employer has already decided");
      const outcome = b.outcome === "verified" ? "verified" : "unsure";
      const note = str(b.note, 600);
      const levels = (Array.isArray(b.levels) ? b.levels : []).flatMap((x: { n?: number; how?: string }) => ([1, 2, 3, 4].includes(Number(x.n)) && str(x.how, 160) ? [{ n: Number(x.n) as Level, how: str(x.how, 160) }] : []));
      if (outcome === "verified" && !levels.length) return no("Tick at least one level and say how it was checked");
      if (!note) return no("Write a short note for the employer");
      const x = app.sum;
      if (levels.some((l) => l.n === 3) && !(x?.talk === "done" && ["done", "skip"].includes(x.check))) return no(`Level 3 (${LEVELS[3].name}) needs a finished interview and skills check`);
      if (levels.some((l) => l.n === 4) && x?.hands !== "done") return no(`Level 4 (${LEVELS[4].name}) needs a finished practical or video interview`);
      await changeApp(app.id, (a) => ({ ...(STAGES.indexOf(a.stage as never) <= STAGES.indexOf("review") ? move(a, "interview") : a), review: { by: str(b.name, 60) || by, outcome, levels, note, at: Date.now() } }));
      if (app.code) await mutate(app.code, (s) => audit(s, by, outcome === "verified" ? `Checked the evidence and passed ${s.candidates[0].name} to the employer` : `Passed ${s.candidates[0].name} to the employer with a question`, { candidateId: s.candidates[0].id }));
      hook("application.reviewed", { outcome, levels: levels.map((l) => l.n) });
      return ok();
    }
    case "redo": {
      // A second go at a step, for example after a bad line or an integrity signal the person explained.
      if (!app?.code) return no("Not found", 404);
      if (FINAL.includes(app.stage) || app.withdrawn) return no("This application is closed");
      const talk = b.what === "talk";
      await mutate(app.code, (s) => {
        const p = s.candidates[0];
        if (p.auto) throw new Error("This is a simulated applicant");
        if (talk) Object.assign(p, { call: emptyCall(), callScore: null, scoreStatus: "none", stage: "applied" });
        else Object.assign(p, { assessment: { startedAt: null, submittedAt: null, answers: [], secs: [], tabSwitches: 0, pastes: 0, correct: null }, coding: null });
        audit(s, by, `Offered another go at the ${talk ? "interview" : "skills check"}`, { candidateId: p.id });
      });
      await changeApp(app.id, (a) => ({ ...move(a, talk ? "screening" : "assessment"), review: null, messages: [...(a.messages ?? []), { id: tid("m"), from: team ? "recorem" as const : "employer" as const, name: by, text: `You can take the ${talk ? "interview with Ava" : "skills check"} again. ${str(b.note, 400)}`.trim(), at: Date.now() }] }));
      return ok();
    }
    case "person.done":
      if (!app?.code) return no("Not found", 404);
      await mutate(app.code, (s) => {
        s.candidates[0].humanRequested = false;
        audit(s, by, "Contacted the candidate, who had asked for a person", { candidateId: s.candidates[0].id });
      });
      return ok();
    case "note": {
      const text = str(b.text, 1000);
      const s = Number(b.stars);
      if (!app || (!text && !s)) return no("Write a note or give a rating");
      await changeApp(app.id, (a) => ({ ...a, notes: [...(a.notes ?? []), { id: tid("n"), by, text, stars: s >= 1 && s <= 5 ? Math.round(s) : null, at: Date.now() }].slice(-60) }));
      return ok();
    }
    case "message": {
      const text = str(b.text, 1500);
      if (!app || !text) return no("Write a message");
      if (app.withdrawn) return no("This person has withdrawn");
      await changeApp(app.id, (a) => ({ ...a, messages: [...(a.messages ?? []), { id: tid("m"), from: team ? "recorem" as const : "employer" as const, name: by, text, at: Date.now() }].slice(-200) }));
      return ok();
    }
    case "meet": {
      if (!app) return no("Not found", 404);
      if (team) return no("The employer sets its own interview times", 403);
      if (FINAL.includes(app.stage) || app.withdrawn) return no("This application is closed");
      if (!app.review && !app.id.startsWith("sample-") && STAGES.indexOf(app.stage as never) <= STAGES.indexOf("review")) return no("Recorem hasn't finished checking this person yet", 403);
      const slots = [...new Set((Array.isArray(b.slots) ? b.slots : []).map(Number).filter((t) => t > Date.now() && t < Date.now() + 90 * 86_400_000))].sort((x, y) => x - y).slice(0, 6);
      if (!slots.length) return no("Offer at least one time in the future");
      const how = (["video", "phone", "in person"] as const).find((x) => x === b.how) ?? "video";
      const place = str(b.place, 300);
      if (how === "in person" && !place) return no("Add the address");
      await changeApp(app.id, (a) => ({ ...(a.stage === "interview" ? a : move(a, "interview")), meet: { slots, picked: null, minutes: Math.max(10, Math.min(180, Number(b.minutes) || 30)), how, place, by, at: Date.now() } }));
      return ok();
    }
    case "offer": {
      if (!app || !aj) return no("Not found", 404);
      if (team) return no("Only the employer can send an offer", 403);
      if (b.cancel === true) {
        if (app.offer?.answer) return no("The candidate has already answered");
        await changeApp(app.id, (a) => ({ ...move(a, "interview"), offer: null }));
        return ok();
      }
      if (["hired", "rejected"].includes(app.stage) || app.withdrawn) return no("This application is closed");
      if (!app.review && !app.id.startsWith("sample-") && STAGES.indexOf(app.stage as never) <= STAGES.indexOf("review")) return no("Recorem hasn't finished checking this person yet", 403);
      const pay = str(b.pay, 80);
      const start = str(b.start, 40);
      if (!pay || !start) return no("An offer needs the pay and a start date");
      const days = Number(b.days);
      await changeApp(app.id, (a) => ({ ...(a.stage === "offer" ? a : move(a, "offer")), offer: { pay, start, note: str(b.note, 2000), by, at: Date.now(), until: days > 0 ? Date.now() + Math.min(60, days) * 86_400_000 : null, answer: null, answeredAt: null, why: "" } }));
      hook("application.offer");
      return ok();
    }
    case "brief": {
      if (!talentAi) return no("Recorem AI isn't connected on this server. The instant summary still works.", 503);
      const p = db.people.get(str(b.candidateId));
      if (!p) return no("Not found", 404);
      if (limited(`brief:${c.clientId ?? "team"}`, 60, 600_000)) return no("Please wait a few minutes", 429);
      try {
        const brief = await briefOne(p);
        await save("people", [{ ...((await getDb()).people.get(p.id) ?? p), brief }]);
        return ok({ brief });
      } catch (e) {
        console.error("[brief]", e);
        return no("Recorem AI couldn't summarise this CV", 502);
      }
    }
    case "plan.draft": {
      // What a new job's plan would look like, before the job is saved.
      const cl = db.clients.get(str(b.clientId));
      return ok({ jd: cl ? plainJd({ title: str(b.title, 100), location: str(b.location, 80), pay: str(b.pay, 60), must: list(b.must), nice: list(b.nice), minYears: Number(b.minYears) || 0, sector: str(b.sector), checks: list(b.checks), kind: str(b.kind, 30) }, cl, "") : "" });
    }
  }
  return null;
}
