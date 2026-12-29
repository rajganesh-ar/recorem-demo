import "server-only";
import { randomBytes } from "node:crypto";
import { modes } from "../modes";
import { audit } from "../state";
import { getState, isRecord, mutate } from "../store";
import { tick } from "../engine";
import { forget } from "./forget";
import { send } from "./hooks";
import { candidateState, changeApp, talkEnd, talkSay, talkStart } from "./record";
import { voiceReady } from "./speech";
import { getDb, tid } from "./store";
import { LEVELS, STAGES, type Application, type Client, type TJob, type Verdict } from "./types";

/* What a candidate sees and does on their own page. Their address holds a long secret code, so no login is needed. */
export interface Hop { key: string; name: string; who: "you" | "Recorem" | "employer"; state: "done" | "now" | "todo"; text: string }

export async function findMe(code: string) {
  if (!isRecord(code) || code[0] !== "T") return null;
  const db = await getDb();
  const app = [...db.applications.values()].find((a) => a.code === code);
  if (!app) return null;
  const job = db.jobs.get(app.jobId);
  const client = db.clients.get(app.clientId);
  const person = db.people.get(app.candidateId);
  return job && client && person ? { app, job, client, person } : null;
}
const publicVerdict = (v: Verdict | null | undefined) => (v?.outcome === "verified" ? { levels: v.levels.map((l) => ({ ...l, name: LEVELS[l.n].name })), at: v.at } : null);
export const lookOf = (c: Client) => ({ id: c.id, name: c.name, color: c.color, logo: c.logo ?? "", site: c.site ?? "", tagline: c.tagline });

function path(a: Application, j: TJob, c: Client): Hop[] {
  const x = a.sum;
  const i = STAGES.indexOf(a.stage as never);
  const over = a.stage === "rejected";
  const rows: (Omit<Hop, "state"> & { done: boolean; on: boolean })[] = [
    { key: "apply", name: "Applied", who: "you", text: "We have your CV.", done: true, on: true },
    { key: "talk", name: "Interview with Ava", who: "you", text: "About 7 minutes. Speak or type, whenever suits you.", done: x?.talk === "done" || x?.talk === "scoring", on: true },
    { key: "check", name: "Skills check", who: "you", text: "Short work situations. No trick questions.", done: x?.check === "done", on: x?.check !== "skip" },
    { key: "hands", name: j.checks.some((k) => /hands-on|practical/i.test(k)) ? "Hands-on practical" : "Video interview", who: "you", text: "Pick a time that suits you.", done: x?.hands === "done", on: !!x && x.hands !== "skip" },
    { key: "review", name: "Recorem checks your results", who: "Recorem", text: "A person reads your answers. Usually within one working day.", done: i > STAGES.indexOf("review") || !!a.review, on: true },
    { key: "meet", name: `Interview with ${c.name}`, who: "employer", text: a.meet ? (a.meet.picked ? "Your time is booked." : "Pick a time below.") : `${c.name} will offer you a few times here.`, done: i > STAGES.indexOf("interview"), on: true },
    { key: "offer", name: "Decision", who: "employer", text: a.offer && !a.offer.answer ? "You have an offer. Read it below." : a.stage === "hired" ? "You got the job." : `${c.name} decides, and you'll see the answer here.`, done: a.stage === "hired", on: true },
  ];
  let found = over || !!a.withdrawn;
  return rows.filter((r) => r.on).map(({ done, on, ...r }) => {
    const state = done ? "done" : found ? "todo" : "now";
    if (!done) found = true;
    return { ...r, state };
  });
}

export async function meView(code: string) {
  const m = await findMe(code);
  if (!m) return null;
  await tick(code);
  const { app, job, client, person } = (await findMe(code))!;
  const s = await getState(code);
  if (!s) return null;
  const c = s.candidates[0];
  return {
    me: { name: person.name, email: person.email, first: person.name.split(/\s+/)[0], sample: !!person.sample, training: person.consentTraining },
    job: { id: job.id, title: job.title, location: job.location, pay: job.pay, kind: job.kind ?? "", jd: job.jd, open: job.open },
    client: lookOf(client), path: path(app, job, client), state: { ...candidateState(s), code },
    talk: { status: app.sum?.talk ?? "none", i: c.call.web?.i ?? -1, of: s.jobs[0].blueprint?.competencies.length ?? 0, minutes: s.jobs[0].blueprint?.minutes ?? 7, lines: c.call.mode === "web" || c.auto ? candidateState(s).candidates[0].call.transcript : [], strengths: c.callScore?.strengths ?? [], growth: c.callScore?.growth ?? [], topics: s.jobs[0].blueprint?.competencies.map((k) => k.name) ?? [] },
    app: { stage: app.stage, at: app.at, stageAt: app.stageAt, sum: app.sum ? { talk: app.sum.talk, check: app.sum.check, hands: app.sum.hands, person: app.sum.person } : null, messages: app.messages ?? [], meet: app.meet ?? null, offer: app.offer ?? null, feedback: app.feedback ?? null, withdrawn: app.withdrawn ?? null, verified: publicVerdict(app.review), share: app.share ?? null },
    voice: voiceReady, modes: modes(),
  };
}
export type MeView = NonNullable<Awaited<ReturnType<typeof meView>>>;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
export async function meDo(code: string, b: Record<string, unknown>): Promise<unknown> {
  const m = await findMe(code);
  if (!m) throw new Error("This page is no longer available");
  const { app, job, client, person } = m;
  const op = String(b.op);
  const closed = app.withdrawn || app.stage === "rejected" || app.stage === "hired";
  const tell = (event: string, more: Record<string, unknown> = {}) => {
    if (!person.sample) void send(client, event, { id: person.id, name: person.name, job: job.title, jobId: job.id, ...more });
  };
  if (["talk.start", "talk.say", "meet", "offer"].includes(op) && (app.withdrawn || app.stage === "rejected")) throw new Error("This application is closed");
  switch (op) {
    case "talk.start": return talkStart(code, b.by === "voice" ? "voice" : "typing");
    case "talk.say": return talkSay(code, str(b.text, 4000));
    case "talk.end": return talkEnd(code);
    case "message": {
      const text = str(b.text, 1500);
      if (!text) throw new Error("Write a message");
      if (app.withdrawn) throw new Error("You've withdrawn from this job");
      if ((app.messages ?? []).filter((x) => x.from === "candidate" && Date.now() - x.at < 3600_000).length >= 20) throw new Error("Please wait a little before sending more messages");
      await changeApp(app.id, (a) => ({ ...a, messages: [...(a.messages ?? []), { id: tid("m"), from: "candidate" as const, name: person.name, text, at: Date.now() }].slice(-200) }));
      return tell("candidate.message");
    }
    case "meet": {
      const at = Number(b.at);
      if (!app.meet || !app.meet.slots.includes(at)) throw new Error("That time is no longer offered");
      if (at < Date.now()) throw new Error("That time has passed. Send a message to ask for another one.");
      await changeApp(app.id, (a) => ({ ...a, meet: a.meet ? { ...a.meet, picked: at } : a.meet }));
      return tell("interview.booked", { at: new Date(at).toISOString() });
    }
    case "offer": {
      const o = app.offer;
      if (!o || o.answer) throw new Error("There's no open offer");
      if (o.until && o.until < Date.now()) throw new Error("This offer has ended. Send the employer a message.");
      const yes = b.answer === "accepted";
      await changeApp(app.id, (a) => {
        const at = Date.now();
        const n: Application = { ...a, offer: { ...a.offer!, answer: yes ? "accepted" : "declined", answeredAt: at, why: str(b.why, 300) } };
        return yes ? { ...n, stage: "hired", stageAt: at, log: [...a.log, { stage: "hired" as const, at, by: "Candidate" }] } : n;
      });
      return tell(yes ? "offer.accepted" : "offer.declined");
    }
    case "share": {
      const on = b.on === true;
      if (on && app.review?.outcome !== "verified") throw new Error("There's nothing to share yet");
      const share = on ? (app.share ?? randomBytes(16).toString("hex")) : null;
      await changeApp(app.id, (a) => ({ ...a, share }));
      return { share };
    }
    case "withdraw": {
      if (closed) throw new Error("This application is already closed");
      await changeApp(app.id, (a) => ({ ...a, withdrawn: Date.now() }));
      await mutate(code, (s) => audit(s, "Candidate", "Withdrew the application", { candidateId: s.candidates[0].id }));
      return tell("application.withdrawn");
    }
    case "erase": {
      if (b.sure !== true) throw new Error("Please confirm first");
      const id = person.id;
      tell("candidate.erased");
      return forget(id);
    }
  }
  throw new Error("Not found");
}

/** The public Verified by Recorem page. Only there while the candidate keeps it switched on. */
export async function verifiedPage(token: string) {
  if (!/^[0-9a-f]{32}$/.test(token)) return null;
  const db = await getDb();
  const a = [...db.applications.values()].find((x) => x.share === token);
  const p = a && db.people.get(a.candidateId);
  const v = publicVerdict(a?.review);
  if (!a || !p || !v) return null;
  const s = a.code ? await getState(a.code) : null;
  const sc = s?.candidates[0].callScore;
  return {
    name: p.name, role: db.jobs.get(a.jobId)?.title ?? "", sample: !!p.sample, ...v, reviewer: a.review!.by,
    interview: a.sum?.talk === "done" ? { topics: (sc?.scores ?? []).filter((x) => x.score >= 3).map((x) => x.name), at: sc?.at ?? a.stageAt, by: a.sum.scoreBy } : null,
    check: a.sum?.check === "done" ? { right: a.sum.right, of: a.sum.of, code: a.sum.code } : null,
    hands: s?.candidates[0].practical?.submittedAt ? { items: s.candidates[0].practical.items.filter((x) => x.ok).map((x) => x.label), by: s.candidates[0].practical.assessor, at: s.candidates[0].practical.submittedAt } : null,
  };
}
