import type { Candidate, CallInfo, DemoState, Job } from "./types";
import { ASSESSMENTS, BLUEPRINTS, seedJob, sid } from "./seed";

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

// Balanced on purpose: English 5/6 and Spanish 4/5 advised "advance" (ratio about 0.96).
const SAMPLES: [string, string, number, number, "interviewed" | "assessment" | "decided", "en" | "es"][] = [
  ["job-cna", "Maria Gonzalez", 84, 6, "decided", "en"],
  ["job-cna", "Darnell Brooks", 78, 5, "assessment", "en"],
  ["job-electrician", "Luis Ortega", 88, 7, "decided", "en"],
  ["job-electrician", "Kevin Tran", 70, 0, "interviewed", "en"],
  ["job-engineer", "Priya Raman", 90, 3, "assessment", "en"],
  ["job-engineer", "Sam Whitaker", 77, 0, "interviewed", "en"],
  ["job-warehouse", "Rosa Medina", 79, 5, "assessment", "es"],
  ["job-warehouse", "Tomás Reyes", 82, 6, "decided", "es"],
  ["job-warehouse", "Daniela Cruz", 76, 4, "assessment", "es"],
  ["job-warehouse", "Javier Morales", 80, 0, "interviewed", "es"],
  ["job-warehouse", "Ana Delgado", 71, 0, "interviewed", "es"],
];

function sampleCandidates(jobs: Job[]): Candidate[] {
  return SAMPLES.map(([jobId, name, overall, correct, stage, lang], i) => {
    const job = jobs.find((j) => j.id === jobId)!;
    const c = newCandidate(job, name, "+1214555" + String(1000 + i), lang, true);
    const t0 = Date.now() - (SAMPLES.length - i) * 3600_000;
    c.appliedAt = t0;
    c.consentAt = t0;
    c.stage = stage;
    c.call = { ...emptyCall(), status: "done", mode: "mock", startedAt: t0 + 40_000, endedAt: t0 + 460_000, durationSecs: 420, summary: "Sample candidate (fictional)." };
    const bp = BLUEPRINTS[job.slug];
    c.callScore = {
      by: "mock",
      scores: bp.competencies.map((k, j) => ({ competencyId: k.id, name: k.name, score: Math.max(2, Math.min(4, Math.round(overall / 25) - (j % 3 === 2 ? 1 : 0))), evidence: "Sample data.", note: "" })),
      overall,
      summary: "Fictional sample candidate for the demo list.",
      strengths: ["Clear examples"],
      growth: ["More detail on process"],
      recommendation: overall >= 75 ? "advance" : "needs_review",
      rationale: "Sample.",
      at: t0 + 480_000,
    };
    c.scoreStatus = "done";
    if (correct) {
      const n = ASSESSMENTS[job.slug].questions.length;
      c.assessment = { startedAt: t0 + 900_000, submittedAt: t0 + 1_400_000, answers: Array(n).fill(1), secs: Array(n).fill(55), tabSwitches: 0, pastes: 0, correct: Math.min(correct, n) };
    }
    if (stage === "decided") c.decision = { by: "Jordan Lee (Recorem reviewer)", outcome: "advance", reason: "Strong evidence across the rubric.", at: t0 + 2_000_000 };
    return c;
  });
}

export function newState(code: string): DemoState {
  const jobs = [seedJob("cna", false), seedJob("electrician", true), seedJob("engineer", true), seedJob("warehouse", true)];
  // CNA starts as a draft with the JD pasted, ready for live generation. Give it a publishedAt-less shell.
  return {
    code,
    createdAt: Date.now(),
    version: 0,
    jobs,
    candidates: sampleCandidates(jobs),
    audit: [{ at: Date.now(), actor: "System", text: "Demo session created. All employers and sample candidates are fictional." }],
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
      return { ...c, phone: "", call };
    }),
  };
}

export function audit(s: DemoState, actor: string, text: string, extra: { candidateId?: string; jobId?: string } = {}) {
  s.audit.unshift({ at: Date.now(), actor, text, ...extra });
  if (s.audit.length > 300) s.audit.length = 300;
}
