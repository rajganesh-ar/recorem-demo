import "server-only";
import { after } from "next/server";
import type { AssistPart, Candidate, DemoState, Job, Location, StepType, ProctorEnv, ProctorKind, ProctorPhase, ProctorRun, Step, VideoRun } from "./types";
import { roomName } from "./video";
import { KINDS, PHASE_LABEL, PK } from "./integrity";
import { getState, mutate } from "./store";
import { audit, newCandidate } from "./state";
import { canCallReal, fetchConversation, normalisePhone, placeCall, voiceMode } from "./voice";
import { mockScript, mkStep, sid } from "./seed";
import { scoreCall, scoreVideoInterview } from "./ai";
import { blocking, runChecks } from "./rules";
import { autopilotDue, autopilotStep, jitterScore } from "./autopilot";

const findC = (s: DemoState, id: string) => {
  const c = s.candidates.find((x) => x.id === id);
  if (!c) throw new Error("Candidate not found");
  return c;
};
const findJ = (s: DemoState, id: string) => {
  const j = s.jobs.find((x) => x.id === id);
  if (!j) throw new Error("Job not found");
  return j;
};

/* ---------------------------------------------------------------- calls */

async function startCall(code: string, candidateId: string, actor: string) {
  // 1) mark dialling
  let job!: Job;
  let cand!: Candidate;
  let sessionOn = false;
  await mutate(code, (s) => {
    const c = findC(s, candidateId);
    if (["dialling", "in-progress", "processing"].includes(c.call.status)) return false;
    job = findJ(s, c.jobId);
    c.call = { ...c.call, status: "dialling", mode: "mock", startedAt: Date.now(), endedAt: null, transcript: [], script: [], error: null, summary: "", conversationId: null, callSid: null, lastPolledAt: 0 };
    c.callScore = null;
    c.scoreStatus = "none";
    c.stage = "calling";
    cand = structuredClone(c);
    sessionOn = !!s.realCallsUntil && s.realCallsUntil > Date.now() && !c.auto;
    audit(s, actor, `Call to ${c.name} started`, { candidateId });
  });
  if (!cand) return;

  // 2) real call or simulated call
  if (canCallReal(cand.phone, sessionOn)) {
    try {
      const r = await placeCall(job, cand);
      await mutate(code, (s) => {
        const c = findC(s, candidateId);
        c.call = { ...c.call, ...r, mode: "real", lastPolledAt: Date.now() };
        audit(s, "Recorem", `Ava is dialling ${c.phoneMasked}`, { candidateId });
      });
    } catch (e) {
      // Keep provider details in the server log only. Fall back to a simulated call so the journey continues.
      console.error("[call] real call failed:", (e as Error).message);
      const notAllowed = /not allowed|unverified|permission/i.test((e as Error).message);
      await mutate(code, (s) => {
        const c = findC(s, candidateId);
        const j = findJ(s, c.jobId);
        c.call = { ...c.call, status: "in-progress", mode: "mock", error: null, startedAt: Date.now() + 3000, script: mockScript(j.slug === "custom" ? "cna" : j.slug, c.name, j.title, j.employer, c.language) };
        audit(s, "Recorem", `The real call to ${c.phoneMasked} couldn't be placed (${notAllowed ? "this number isn't approved for calls" : "the phone service didn't accept it"}). Running a simulated call instead.`, { candidateId });
      });
    }
  } else {
    await mutate(code, (s) => {
      const c = findC(s, candidateId);
      const j = findJ(s, c.jobId);
      c.call = { ...c.call, status: "in-progress", mode: "mock", startedAt: Date.now() + 3000, script: mockScript(j.slug === "custom" ? "cna" : j.slug, c.name, j.title, j.employer, c.language) };
      audit(s, "Recorem", `Simulated call (${voiceMode === "real" ? "real calls are off for this session and the number is not on the allowlist" : "voice keys not configured"})`, { candidateId });
    });
  }
}

/** Advance calls (poll ElevenLabs / finish simulated calls) and kick off scoring. Called on every state read. */
export async function tick(code: string): Promise<DemoState | null> {
  let s = await getState(code);
  if (!s) return null;
  const now = Date.now();
  const needs = s.candidates.some(
    (c) =>
      (c.call.mode === "mock" && c.call.status === "in-progress" && c.call.startedAt && (now - c.call.startedAt) / 1000 > (c.call.script.at(-1)?.t ?? 0) + 5) ||
      (c.call.mode === "real" && ["dialling", "in-progress", "processing"].includes(c.call.status) && now - c.call.lastPolledAt > 2500) ||
      c.scoreStatus === "pending" ||
      (c.scoreStatus === "running" && now - (c.call.endedAt ?? now) > 180_000),
  ) || autopilotDue(s, now);
  if (!needs) return s;

  // Poll real conversations outside the write lock.
  const polled: Record<string, Awaited<ReturnType<typeof fetchConversation>> | Error> = {};
  await Promise.all(
    s.candidates
      .filter((c) => c.call.mode === "real" && c.call.conversationId && ["dialling", "in-progress", "processing"].includes(c.call.status) && now - c.call.lastPolledAt > 2500)
      .map(async (c) => {
        try {
          polled[c.id] = await fetchConversation(c.call.conversationId!);
        } catch (e) {
          polled[c.id] = e as Error;
        }
      }),
  );

  const toScore: string[] = [];
  s = await mutate(code, (st) => {
    let changed = autopilotStep(st, Date.now());
    for (const c of st.candidates) {
      if (c.call.mode === "mock" && c.call.status === "in-progress" && c.call.startedAt) {
        const end = (c.call.script.at(-1)?.t ?? 0) + 5;
        if ((Date.now() - c.call.startedAt) / 1000 > end) {
          c.call = { ...c.call, status: "done", transcript: c.call.script, endedAt: Date.now(), durationSecs: Math.round(end) };
          c.stage = "interviewed";
          c.scoreStatus = "pending";
          audit(st, "Recorem", `Call with ${c.name} ended (${Math.round(end)}s). Transcript saved.`, { candidateId: c.id });
          changed = true;
        }
      }
      const p = polled[c.id];
      if (p && c.call.mode === "real") {
        changed = true;
        c.call.lastPolledAt = Date.now();
        if (!(p instanceof Error)) {
          const was = c.call.status;
          c.call = { ...c.call, ...p, transcript: p.transcript?.length ? p.transcript : c.call.transcript };
          if (p.status === "in-progress" && was === "dialling") audit(st, "Recorem", `${c.name} answered. Ava disclosed AI and recording.`, { candidateId: c.id });
          if (p.status === "done") {
            c.call.endedAt = Date.now();
            c.stage = "interviewed";
            c.scoreStatus = "pending";
            audit(st, "Recorem", `Call with ${c.name} ended (${p.durationSecs ?? "?"}s). Transcript saved.`, { candidateId: c.id });
          }
          if (p.status === "failed") {
            c.stage = "applied";
            audit(st, "Recorem", `Call to ${c.name} failed: ${p.error}`, { candidateId: c.id });
          }
        }
      }
      if (c.scoreStatus === "pending" || (c.scoreStatus === "running" && Date.now() - (c.call.endedAt ?? Date.now()) > 180_000)) {
        c.scoreStatus = "running";
        c.call.endedAt ??= Date.now();
        toScore.push(c.id);
        changed = true;
      }
    }
    return changed;
  });

  for (const id of toScore) after(() => runScoring(code, id));
  return s;
}

async function runScoring(code: string, candidateId: string) {
  const s = await getState(code);
  if (!s) return;
  const c = findC(s, candidateId);
  const j = findJ(s, c.jobId);
  try {
    let score = await scoreCall(j, c.call.transcript, c.language, !!c.auto?.mockAI);
    if (c.auto && score.by === "mock") score = jitterScore(score, c.auto.n);
    await mutate(code, (st) => {
      const cc = findC(st, candidateId);
      cc.callScore = score;
      cc.scoreStatus = "done";
      if (cc.stage === "interviewed") cc.stage = "assessment";
      if (cc.auto) cc.auto.nextAt = Date.now() + 6000;
      audit(st, score.by === "claude" ? "Recorem AI" : "Recorem AI (simulated)", `Scored ${cc.name}'s interview: ${score.overall}/100, recommends “${score.recommendation.replace("_", " ")}”. A human decides.`, { candidateId });
      audit(st, "Recorem", `Skills check link sent to ${cc.name}'s phone`, { candidateId });
    });
  } catch (e) {
    await mutate(code, (st) => {
      const cc = findC(st, candidateId);
      cc.scoreStatus = "failed";
      console.error("[score]", e);
      audit(st, "Recorem", "Scoring failed. Use Retry scoring.", { candidateId });
    });
  }
}

/* ----------------------------------------------- AI video interview scoring */

async function finishAiVideo(code: string, candidateId: string) {
  try {
    // Prefer the full transcript from the voice service once it has processed the conversation.
    const s0 = await getState(code);
    const conv = s0?.candidates.find((x) => x.id === candidateId)?.video?.ai?.conversationId;
    if (conv && voiceMode === "real") {
      for (let i = 0; i < 12; i++) {
        const r = await fetchConversation(conv).catch(() => null);
        if (r && (r.status === "done" || r.status === "failed")) {
          if (r.transcript?.length) {
            await mutate(code, (s) => {
              const v = findC(s, candidateId).video!;
              v.transcript = r.transcript;
            });
          }
          break;
        }
        await new Promise((ok) => setTimeout(ok, 5000));
      }
    }
    const s1 = (await getState(code))!;
    const c = s1.candidates.find((x) => x.id === candidateId)!;
    const job = s1.jobs.find((j) => j.id === c.jobId)!;
    const score = await scoreVideoInterview(job, c);
    await mutate(code, (s) => {
      const cc = findC(s, candidateId);
      const v = cc.video!;
      v.ai = { ...v.ai!, score, scoreStatus: "done" };
      if (!cc.practical?.submittedAt) {
        cc.practical = { items: [], notes: `AI video interview with Ava: ${score.overall}/100. ${score.summary}`, photo: null, assessor: "Ava (AI interviewer) · scored by Recorem AI", passed: null, submittedAt: Date.now() };
        cc.stage = "practical_done";
      }
      audit(s, score.by === "claude" ? "Recorem AI" : "Recorem AI (simulated)", `Scored ${cc.name}'s AI video interview: ${score.overall}/100. A human reviewer decides.`, { candidateId });
    });
  } catch (e) {
    console.error("[aivideo]", e);
    await mutate(code, (s) => {
      const v = findC(s, candidateId).video;
      if (v?.ai) v.ai.scoreStatus = "failed";
      audit(s, "Recorem", "Scoring the AI video interview failed.", { candidateId });
    });
  }
}

/* -------------------------------------------------------------- actions */

export type Action =
  | { type: "job.update"; jobId: string; patch: Partial<Pick<Job, "steps" | "location" | "autoCall" | "title" | "pay" | "employer" | "jd" | "blueprint" | "assessment">>; edit?: string }
  | { type: "job.assistClear"; jobId: string; part: AssistPart }
  | { type: "job.append"; jobId: string; competencies?: { name: string; question: string; lookFor: string }[]; questions?: { prompt: string; options: string[]; answerIndex: number; competency: string; why: string }[]; checklist?: string[] }
  | { type: "job.addStep"; jobId: string; stepType: Step["type"] }
  | { type: "job.publish"; jobId: string; actor?: string }
  | { type: "job.unpublish"; jobId: string }
  | { type: "job.new"; jd: string; manual?: { title: string; employer: string; location: Location; pay: string } }
  | { type: "apply"; jobId: string; name: string; phone: string; language: "en" | "es"; consent: boolean; training?: boolean }
  | { type: "call.start"; candidateId: string; actor?: string }
  | { type: "call.end"; candidateId: string }
  | { type: "score.retry"; candidateId: string }
  | { type: "assess.start"; candidateId: string }
  | { type: "assess.answer"; candidateId: string; index: number; answer: number; secs: number }
  | { type: "assess.signal"; candidateId: string; signal: "tab" | "paste" }
  | { type: "assess.submit"; candidateId: string }
  | { type: "book"; candidateId: string; centre: string; slot: string }
  | { type: "centre.checkin"; code: string; idPhoto: string | null }
  | { type: "practical.save"; candidateId: string; items: { label: string; ok: boolean | null }[]; notes: string; photo: string | null; assessor: string; submit: boolean }
  | { type: "decide"; candidateId: string; outcome: "advance" | "human_interview" | "not_now"; reason: string; by: string }
  | { type: "offer"; candidateId: string }
  | { type: "autopilot.start"; count: number; every: number; jobIds?: string[] }
  | { type: "autopilot.stop" }
  | { type: "human.request"; candidateId: string }
  | { type: "coding.save"; candidateId: string; code: string; results: { name: string; ok: boolean; got: string }[]; submit: boolean }
  | { type: "video.photos"; candidateId: string; selfie: string; selfieTurn: string }
  | { type: "video.join"; candidateId: string; role: "candidate" | "interviewer" }
  | { type: "video.identity"; candidateId: string; result: "same" | "unsure" | "different"; snapshot: string | null; by: string }
  | { type: "proctor.consent"; candidateId: string; declined: boolean; camera: boolean; env: ProctorEnv | null }
  | { type: "proctor.event"; candidateId: string; phase: ProctorPhase; kind: ProctorKind; detail?: string; snap?: string | null }
  | { type: "proctor.snap"; candidateId: string; phase: ProctorPhase; img: string }
  | { type: "video.line"; candidateId: string; role: "agent" | "user"; text: string }
  | { type: "secure.code"; candidateId: string }
  | { type: "aivideo.end"; candidateId: string; conversationId: string | null; reason?: string };

export function ensureProctor(c: Candidate): ProctorRun {
  c.proctor ??= { consentAt: null, declined: false, camera: false, env: null, counts: {}, byPhase: {}, events: [], snaps: [] };
  return c.proctor;
}
const SNAP_MAX = 30_000; // small monitoring photos only
const okSnap = (s: string | null | undefined) => !s || (s.startsWith("data:image/") && s.length <= SNAP_MAX);

/** Video interview record, created on first use (older saved sessions have none). */
export function ensureVideo(code: string, c: Candidate): VideoRun {
  c.video ??= { room: roomName(code, c.id), consentAt: null, selfie: null, selfieTurn: null, candidateJoinedAt: null, interviewerJoinedAt: null, identity: null, followups: [], followupsBy: null, followupsStatus: "none" };
  return c.video;
}

const PHOTO_MAX = 120_000; // data-URL characters; keeps shared state small

export async function act(code: string, a: Action): Promise<{ ok: true; candidateId?: string; jobId?: string } > {
  switch (a.type) {
    case "job.update":
      await mutate(code, (s) => {
        const j = findJ(s, a.jobId);
        Object.assign(j, a.patch);
        if (a.patch.location) audit(s, "Employer", `Location set to ${a.patch.location}; rules pack updated`, { jobId: j.id });
        if (a.edit) {
          j.editedAt = Date.now();
          j.editedBy = "Dana Ruiz";
          audit(s, "Employer", `Dana Ruiz ${a.edit} for ${j.title}${j.status === "published" ? " (applies to new applicants)" : ""}`, { jobId: j.id });
        }
      });
      return { ok: true };
    case "job.append":
      await mutate(code, (s) => {
        const j = findJ(s, a.jobId);
        const what: string[] = [];
        if (a.competencies?.length && j.blueprint) {
          j.blueprint.competencies.push(...a.competencies.map((x) => ({ id: sid("c"), ...x })));
          what.push(`${a.competencies.length} interview question${a.competencies.length > 1 ? "s" : ""}`);
        }
        if (a.questions?.length && j.assessment) {
          j.assessment.questions.push(...a.questions.map((x) => ({ id: sid("q"), ...x })));
          what.push(`${a.questions.length} skills question${a.questions.length > 1 ? "s" : ""}`);
        }
        if (a.checklist?.length && j.assessment) {
          j.assessment.practical.checklist.push(...a.checklist);
          what.push(`${a.checklist.length} practical checklist item${a.checklist.length > 1 ? "s" : ""}`);
        }
        if (!what.length) return;
        j.editedAt = Date.now();
        j.editedBy = "Dana Ruiz";
        audit(s, "Employer", `Dana Ruiz added ${what.join(" and ")} suggested by Recorem AI to ${j.title}`, { jobId: j.id });
      });
      return { ok: true };
    case "job.assistClear":
      await mutate(code, (s) => {
        const j = findJ(s, a.jobId);
        if (j.assist) delete j.assist[a.part];
      });
      return { ok: true };
    case "job.addStep":
      await mutate(code, (s) => {
        const j = findJ(s, a.jobId);
        const i = j.steps.findIndex((x) => x.type === "human_review");
        const st = mkStep(a.stepType);
        if (a.stepType === "background_check" || i < 0) j.steps.push(st);
        else j.steps.splice(i, 0, st);
        if (a.stepType === "auto_reject") audit(s, "Employer", "Tried to add “Auto-reject below score”: blocked by platform red line", { jobId: j.id });
      });
      return { ok: true };
    case "job.publish":
      await mutate(code, (s) => {
        const j = findJ(s, a.jobId);
        const b = blocking(runChecks(j, j.steps));
        if (b.length) throw new Error(`Fix ${b.length} blocking issue(s) first`);
        if (!j.assessment || !j.blueprint) throw new Error("Add the interview and skills check first (by hand or with Recorem AI)");
        if (j.steps.some((x) => x.type === "ai_call") && !j.blueprint.competencies.some((c) => c.question.trim())) throw new Error("Add at least one phone interview question first");
        if (j.steps.some((x) => x.type === "assessment") && !j.assessment.questions.length && !j.assessment.coding) throw new Error("Add at least one skills-check question first");
        if (!j.title.trim() || j.title === "New job") throw new Error("Give the job a title first");
        j.status = "published";
        j.publishedAt = Date.now();
        audit(s, a.actor ?? "Employer", `Published ${j.title} at ${j.employer}. Candidates can apply on the jobs page.`, { jobId: j.id });
      });
      return { ok: true };
    case "job.unpublish":
      await mutate(code, (s) => {
        findJ(s, a.jobId).status = "draft";
      });
      return { ok: true };
    case "job.new": {
      const id = sid("job");
      await mutate(code, (s) => {
        const m = a.manual;
        s.jobs.unshift({
          id, slug: "custom", title: m?.title.trim() || "New job", employer: m?.employer.trim() ?? "", location: m?.location ?? "Dallas, TX", pay: m?.pay.trim() ?? "", jd: a.jd, status: "draft", generatedBy: null, generatedAt: null,
          steps: m ? (["consent", "ai_call", "assessment", "human_review", "offer"] as StepType[]).map(mkStep) : [],
          blueprint: m ? { persona: "Ava", languages: ["en"], minutes: 7, competencies: [] } : null,
          assessment: m ? { intro: "A few short work scenarios. There's no time pressure; pick the best answer.", minutes: 8, questions: [], practical: { title: "Hands-on check", where: "Partner test centre", checklist: [] }, accommodationNote: "Need more time, a reader or another format? Ask, and it won't count against you." } : null,
          autoCall: true, publishedAt: null, editedAt: m ? Date.now() : null, editedBy: m ? "Dana Ruiz" : null,
        });
        if (m) audit(s, "Employer", `Dana Ruiz created “${m.title || "New job"}” by hand, with a starter workflow`, { jobId: id });
      });
      return { ok: true, jobId: id };
    }
    case "apply": {
      if (!a.consent) throw new Error("Consent is required for the AI call");
      if (!a.name.trim() || normalisePhone(a.phone).length < 8) throw new Error("Name and phone are required");
      let cid = "";
      let auto = false;
      await mutate(code, (s) => {
        const j = findJ(s, a.jobId);
        if (j.status !== "published") throw new Error("This job is not open");
        const c = newCandidate(j, a.name.trim(), normalisePhone(a.phone), a.language);
        c.consentTraining = !!a.training;
        cid = c.id;
        s.candidates.unshift(c);
        auto = j.autoCall && j.steps.some((x) => x.type === "ai_call");
        audit(s, "Candidate", `${c.name} applied for ${j.title}. Consent to AI call given (box ticked by candidate). Recorem AI training: ${c.consentTraining ? "opted in" : "not opted in"}.`, { candidateId: c.id, jobId: j.id });
      });
      if (auto) after(() => startCall(code, cid, "Recorem (auto-dial)"));
      return { ok: true, candidateId: cid };
    }
    case "call.start":
      await startCall(code, a.candidateId, a.actor ?? "Employer");
      return { ok: true };
    case "call.end":
      await mutate(code, (s) => {
        const c = findC(s, a.candidateId);
        if (c.call.mode === "mock" && c.call.status === "in-progress" && c.call.startedAt) {
          const el = (Date.now() - c.call.startedAt) / 1000;
          c.call.script = c.call.script.filter((l) => l.t <= el);
          c.call.startedAt = Date.now() - ((c.call.script.at(-1)?.t ?? 0) + 6) * 1000;
          audit(s, "Employer", `Ended the simulated call with ${c.name}`, { candidateId: c.id });
        }
      });
      return { ok: true };
    case "score.retry":
      await mutate(code, (s) => {
        const c = findC(s, a.candidateId);
        if (c.call.status === "done") c.scoreStatus = "pending";
      });
      return { ok: true };
    case "assess.start":
      await mutate(code, (s) => {
        const c = findC(s, a.candidateId);
        const n = findJ(s, c.jobId).assessment?.questions.length ?? 0;
        if (!c.assessment.startedAt) {
          c.assessment = { startedAt: Date.now(), submittedAt: null, answers: Array(n).fill(null), secs: Array(n).fill(0), tabSwitches: c.assessment.tabSwitches ?? 0, pastes: c.assessment.pastes ?? 0, correct: null };
          audit(s, "Candidate", `${c.name} started the skills check`, { candidateId: c.id });
        }
      });
      return { ok: true };
    case "assess.answer":
      await mutate(code, (s) => {
        const c = findC(s, a.candidateId);
        c.assessment.answers[a.index] = a.answer;
        c.assessment.secs[a.index] = (c.assessment.secs[a.index] ?? 0) + Math.max(0, Math.min(3600, a.secs));
      });
      return { ok: true };
    case "assess.signal":
      await mutate(code, (s) => {
        const c = findC(s, a.candidateId);
        if (a.signal === "tab") c.assessment.tabSwitches++;
        else c.assessment.pastes++;
        audit(s, "Integrity", `${c.name}: ${a.signal === "tab" ? "left the test tab" : "paste detected"} (signal only, not a penalty)`, { candidateId: c.id });
      });
      return { ok: true };
    case "assess.submit":
      await mutate(code, (s) => {
        const c = findC(s, a.candidateId);
        const qs = findJ(s, c.jobId).assessment?.questions ?? [];
        c.assessment.submittedAt = Date.now();
        c.assessment.correct = qs.filter((q, i) => c.assessment.answers[i] === q.answerIndex).length;
        audit(s, "Recorem", `${c.name} finished the skills check: ${c.assessment.correct}/${qs.length}`, { candidateId: c.id });
      });
      return { ok: true };
    case "book":
      await mutate(code, (s) => {
        const c = findC(s, a.candidateId);
        const codeStr = Math.random().toString(36).slice(2, 8).toUpperCase().replace(/[O0I1]/g, "7");
        c.booking = { centre: a.centre, slot: a.slot, code: codeStr, checkedInAt: null, idPhoto: null };
        c.stage = "booked";
        audit(s, "Candidate", `${c.name} booked ${a.slot} at ${a.centre} (booking ${codeStr})`, { candidateId: c.id });
      });
      return { ok: true };
    case "centre.checkin": {
      let cid = "";
      await mutate(code, (s) => {
        const c = s.candidates.find((x) => x.booking?.code === a.code.trim().toUpperCase());
        if (!c || !c.booking) throw new Error("Booking code not found");
        cid = c.id;
        c.booking.checkedInAt = Date.now();
        c.booking.idPhoto = a.idPhoto;
        const pr = findJ(s, c.jobId).assessment?.practical;
        c.practical ??= { items: (pr?.checklist ?? []).map((label) => ({ label, ok: null })), notes: "", photo: null, assessor: "Angela Moore (certified assessor)", passed: null, submittedAt: null };
        audit(s, "Partner centre", `${c.name} checked in at ${c.booking.centre}. Photo ID ${a.idPhoto ? "captured" : "seen"}.`, { candidateId: c.id });
      });
      return { ok: true, candidateId: cid };
    }
    case "practical.save":
      await mutate(code, (s) => {
        const c = findC(s, a.candidateId);
        const passed = a.items.every((i) => i.ok === true);
        c.practical = { items: a.items, notes: a.notes, photo: a.photo, assessor: a.assessor, passed: a.submit ? passed : null, submittedAt: a.submit ? Date.now() : null };
        if (a.submit) {
          c.stage = "practical_done";
          audit(s, "Partner centre", `${a.assessor} submitted the practical for ${c.name}: ${a.items.filter((i) => i.ok).length}/${a.items.length} items observed`, { candidateId: c.id });
        }
      });
      return { ok: true };
    case "decide":
      if (a.outcome === "not_now" && a.reason.trim().length < 5) throw new Error("A reason is required");
      await mutate(code, (s) => {
        const c = findC(s, a.candidateId);
        c.decision = { by: a.by, outcome: a.outcome, reason: a.reason.trim(), at: Date.now() };
        c.stage = "decided";
        audit(s, a.by, `Decision for ${c.name}: ${a.outcome.replace("_", " ")}${a.reason ? ` (“${a.reason.trim()}”)` : ""}`, { candidateId: c.id });
      });
      return { ok: true };
    case "coding.save":
      await mutate(code, (s) => {
        const c = findC(s, a.candidateId);
        const passed = a.results.filter((r) => r.ok).length;
        const prev = c.coding;
        c.coding = { code: a.code.slice(0, 20000), results: a.results, passed, total: a.results.length, runs: (prev?.runs ?? 0) + (a.submit ? 0 : 1), submittedAt: a.submit ? Date.now() : null };
        if (a.submit) audit(s, "Recorem", `${c.name} submitted the coding task: ${passed}/${a.results.length} tests pass after ${c.coding.runs} test runs`, { candidateId: c.id });
        else if (!prev || prev.passed !== passed) audit(s, "Candidate", `${c.name} ran the tests: ${passed}/${a.results.length} pass`, { candidateId: c.id });
      });
      return { ok: true };
    case "offer":
      await mutate(code, (s) => {
        const c = findC(s, a.candidateId);
        c.offerAt = Date.now();
        c.stage = "offered";
        audit(s, "Employer", `Conditional offer sent to ${c.name}`, { candidateId: c.id });
      });
      return { ok: true };
    case "autopilot.start":
      await mutate(code, (s) => {
        const ids = (a.jobIds?.length ? a.jobIds : s.jobs.filter((j) => j.status === "published").map((j) => j.id));
        const count = Math.max(1, Math.min(50, Math.round(a.count)));
        const every = Math.max(2000, Math.min(60_000, Math.round(a.every)));
        s.autopilot = { jobIds: ids, remaining: count, every, nextAt: Date.now() + 1000, mockAI: true, n: s.autopilot?.n ?? 0 };
        audit(s, "Presenter", `Autopilot on: ${count} simulated candidates, one every ${Math.round(every / 1000)}s. They never get real calls and never get decisions without a person.`);
      });
      return { ok: true };
    case "autopilot.stop":
      await mutate(code, (s) => {
        if (s.autopilot) s.autopilot.remaining = 0;
        audit(s, "Presenter", "Autopilot stopped");
      });
      return { ok: true };
    case "video.photos":
      if (!a.selfie.startsWith("data:image/") || !a.selfieTurn.startsWith("data:image/") || a.selfie.length > PHOTO_MAX || a.selfieTurn.length > PHOTO_MAX) throw new Error("Photo missing or too large");
      await mutate(code, (s) => {
        const c = findC(s, a.candidateId);
        const v = ensureVideo(code, c);
        v.consentAt = Date.now();
        v.selfie = a.selfie;
        v.selfieTurn = a.selfieTurn;
        audit(s, "Candidate", `${c.name} agreed to the identity photos and took them (front and head turned). Used only to confirm the same person joins the video interview.`, { candidateId: c.id });
      });
      return { ok: true };
    case "video.join":
      await mutate(code, (s) => {
        const c = findC(s, a.candidateId);
        const v = ensureVideo(code, c);
        if (a.role === "candidate") {
          if (!v.consentAt) throw new Error("Take the identity photos first");
          if (v.candidateJoinedAt) return false;
          v.candidateJoinedAt = Date.now();
          audit(s, "Candidate", `${c.name} joined the video interview`, { candidateId: c.id });
        } else {
          if (v.interviewerJoinedAt) return false;
          v.interviewerJoinedAt = Date.now();
          audit(s, "Expert interviewer", `Joined the video interview with ${c.name}`, { candidateId: c.id });
        }
      });
      return { ok: true };
    case "video.identity":
      if (a.snapshot && (!a.snapshot.startsWith("data:image/") || a.snapshot.length > PHOTO_MAX)) throw new Error("Snapshot too large");
      await mutate(code, (s) => {
        const c = findC(s, a.candidateId);
        const v = ensureVideo(code, c);
        v.identity = { result: a.result, by: a.by, at: Date.now(), snapshot: a.snapshot };
        const txt = a.result === "same" ? "same person as the identity photos" : a.result === "unsure" ? "not sure it is the same person" : "a different person from the identity photos";
        audit(s, "Integrity", `${a.by.split(" (")[0]} compared the live video with ${c.name}'s identity photos: ${txt}. Signal for the reviewer, not a decision.`, { candidateId: c.id });
      });
      return { ok: true };
    case "proctor.consent":
      await mutate(code, (s) => {
        const c = findC(s, a.candidateId);
        const p = ensureProctor(c);
        p.consentAt = Date.now();
        p.declined = a.declined;
        p.camera = a.camera && !a.declined;
        p.env = a.env;
        const env = a.env;
        audit(
          s,
          "Candidate",
          a.declined
            ? `${c.name} chose the no-camera route for the tests. Offered a supervised session at a partner centre; this never counts against them.`
            : `${c.name} agreed to integrity monitoring (camera ${p.camera ? "on" : "off"}${env ? `, ${env.screens === "several" ? "several screens" : env.screens === "one" ? "one screen" : "screens unknown"}${env.virtualCam ? ", virtual camera software" : ""}` : ""}). No video is recorded.`,
          { candidateId: c.id },
        );
      });
      return { ok: true };
    case "proctor.event":
      if (!KINDS.includes(a.kind) || !PHASE_LABEL[a.phase]) throw new Error("Unknown signal");
      if (!okSnap(a.snap)) throw new Error("Snapshot too large");
      await mutate(code, (s) => {
        const c = findC(s, a.candidateId);
        const p = ensureProctor(c);
        const n = (p.counts[a.kind] ?? 0) + 1;
        p.counts[a.kind] = n;
        const ph = (p.byPhase[a.phase] ??= {});
        ph[a.kind] = (ph[a.kind] ?? 0) + 1;
        p.events = [...p.events, { kind: a.kind, phase: a.phase, at: Date.now(), detail: a.detail?.slice(0, 120), snap: a.snap ?? null }].slice(-60);
        // keep photos only on the latest 15 events, so the shared state stays small
        let kept = 0;
        for (let i = p.events.length - 1; i >= 0; i--) if (p.events[i].snap && ++kept > 15) p.events[i].snap = null;
        if (a.phase !== "video" && a.kind === "tab") c.assessment.tabSwitches++;
        if (a.phase !== "video" && a.kind === "paste") c.assessment.pastes++;
        if (n === 1 || n === 3 || n === 10) audit(s, "Integrity", `${c.name} · ${PHASE_LABEL[a.phase]}: ${PK[a.kind].label.toLowerCase()}${n > 1 ? ` (${n} times so far)` : ""}. Signal for the reviewer, not a penalty.`, { candidateId: c.id });
      });
      return { ok: true };
    case "proctor.snap":
      if (!okSnap(a.img) || !a.img) throw new Error("Snapshot too large");
      await mutate(code, (s) => {
        const p = ensureProctor(findC(s, a.candidateId));
        p.snaps = [...p.snaps, { at: Date.now(), phase: a.phase, img: a.img }].slice(-8);
      });
      return { ok: true };
    case "secure.code":
      await mutate(code, (s) => {
        const c = findC(s, a.candidateId);
        if (c.secure) return false;
        const pick = (n: number) => Array.from({ length: n }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 32)]).join("");
        c.secure = { pairCode: `${code}-${pick(6)}`, token: crypto.randomUUID(), createdAt: Date.now(), pairedAt: null, lastSeenAt: null, exitedAt: null, device: null, open: [], closed: [] };
        audit(s, "Candidate", `${c.name} chose to take the tests in the Recorem Secure desktop app`, { candidateId: c.id });
      });
      return { ok: true };
    case "video.line":
      if (!a.text.trim()) return { ok: true };
      await mutate(code, (s) => {
        const v = ensureVideo(code, findC(s, a.candidateId));
        v.startedAt ??= Date.now();
        const t = Math.round((Date.now() - v.startedAt) / 1000);
        v.transcript = [...(v.transcript ?? []), { role: a.role, text: a.text.trim().slice(0, 600), t }].slice(-300);
      });
      return { ok: true };
    case "aivideo.end": {
      let go = false;
      await mutate(code, (s) => {
        const c = findC(s, a.candidateId);
        const v = ensureVideo(code, c);
        if (!v.ai || v.ai.status !== "live") return false;
        go = true;
        v.ai.status = "done";
        v.ai.endedAt = Date.now();
        v.ai.conversationId = a.conversationId ?? v.ai.conversationId;
        v.ai.scoreStatus = "running";
        audit(s, "Recorem", `${c.name}'s AI video interview with Ava ended${a.reason ? ` (${a.reason})` : ""}. Recorem AI is scoring it; a person decides.`, { candidateId: c.id });
      });
      if (go) after(() => finishAiVideo(code, a.candidateId));
      return { ok: true };
    }
    case "human.request":
      await mutate(code, (s) => {
        const c = findC(s, a.candidateId);
        if (c.humanRequested) return false;
        c.humanRequested = true;
        audit(s, "Candidate", `${c.name} asked to speak with a person. Routed to the Recorem review team; nothing about this counts against them.`, { candidateId: c.id });
      });
      return { ok: true };
  }
}

