import type { Candidate, CallInfo, DemoState, Job } from "./types";
import { seedJob, sid } from "./seed";
import { sampleCandidates } from "./samples";

export const emptyCall = (): CallInfo => ({
  status: "none",
  mode: "mock",
  conversationId: null,
  callSid: null,
  startedAt: null,
  endedAt: null,
  durationSecs: null,
  transcript: [],
  script: [],
  summary: "",
  error: null,
  lastPolledAt: 0,
});

export function maskPhone(p: string) {
  const d = p.replace(/[^\d+]/g, "");
  if (d.length < 6) return "•••";
  return d.slice(0, d.startsWith("+1") ? 2 : 3) + " ••• ••• " + d.slice(-4);
}

export function newCandidate(job: Job, name: string, phone: string, language: "en" | "es", sample = false): Candidate {
  const now = Date.now();
  return {
    id: sid("c"),
    jobId: job.id,
    name,
    phone,
    phoneMasked: maskPhone(phone),
    language,
    consentCall: true,
    consentTraining: false,
    auto: null,
    humanRequested: false,
    consentAt: now,
    appliedAt: now,
    sample,
    stage: "applied",
    call: emptyCall(),
    callScore: null,
    scoreStatus: "none",
    assessment: { startedAt: null, submittedAt: null, answers: [], secs: [], tabSwitches: 0, pastes: 0, correct: null },
    booking: null,
    practical: null,
    decision: null,
    offerAt: null,
    coding: null,
    asks: [],
  };
}

export function newState(code: string): DemoState {
  const jobs = [seedJob("cna", false), seedJob("electrician", true), seedJob("engineer", true), seedJob("warehouse", true)];
  // CNA starts as a draft with the JD pasted, ready for live generation. Give it a publishedAt-less shell.
  const samples = sampleCandidates(jobs);
  return {
    code,
    createdAt: Date.now(),
    version: 0,
    jobs,
    candidates: samples.candidates,
    audit: [{ at: Date.now(), actor: "System", text: "Demo session created. All employers and sample candidates are fictional." }, ...samples.audit],
    generating: null,
    scenario: "full",
    autopilot: null,
  };
}

/** Strip server-only data (phone numbers, mock scripts) before sending to devices. */
export function publicState(s: DemoState): DemoState {
  const now = Date.now();
  return {
    ...s,
    candidates: s.candidates.map((c) => {
      const call: CallInfo = { ...c.call, script: [] };
      if (c.call.mode === "mock" && c.call.status === "in-progress" && c.call.startedAt) {
        const el = (now - c.call.startedAt) / 1000;
        call.transcript = c.call.script.filter((l) => l.t <= el);
      }
      return { ...c, phone: "", call, secure: c.secure ? { ...c.secure, token: "" } : c.secure };
    }),
  };
}

export function audit(s: DemoState, actor: string, text: string, extra: { candidateId?: string; jobId?: string } = {}) {
  s.audit.unshift({ at: Date.now(), actor, text, ...extra });
  if (s.audit.length > 300) s.audit.length = 300;
}
