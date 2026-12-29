import type { Candidate, DemoState } from "./types";
import { mockScript, seedJob, STEPS, mkStep } from "./seed";
import { audit, emptyCall, newCandidate } from "./state";
import { FIRST, FIRST_ES, LAST } from "./scenarios";
import { proctor, videoRun } from "./samples";
import { callScript, mintJob, mintSamples } from "./mint";
import type { ProctorKind } from "./types";

const NEVER = Number.MAX_SAFE_INTEGER;

/* ------------------------------------------------------------ scenarios */

/** Turn a fresh state into the starting point for a demo scenario. */
export function applyScenario(s: DemoState, id: string) {
  s.scenario = id;
  const now = Date.now();
  const swap = (slug: "cna", published: boolean) => {
    const i = s.jobs.findIndex((j) => j.slug === slug);
    s.jobs[i] = seedJob(slug, published);
    return s.jobs[i];
  };
  if (id === "compliance") {
    const j = swap("cna", false);
    j.location = "New York City, NY";
    j.steps = STEPS.cna.filter((t) => t !== "background_check").map(mkStep);
    const call = j.steps.find((x) => x.type === "ai_call")!;
    call.config = { passMark: 70, ifBelow: "auto_reject" };
    const hr = j.steps.findIndex((x) => x.type === "human_review");
    j.steps.splice(hr, 0, mkStep("background_check"));
    j.generatedBy = "seed";
    audit(s, "System", "Scenario: compliance guardrails. The CNA workflow (New York City) starts with three problems built in.");
  }
  if (id === "integrity") {
    const job = s.jobs.find((j) => j.slug === "engineer")!;
    const c = newCandidate(job, "Chris Palmer", "+12145550199", "en");
    const t0 = now - 50 * 60_000;
    c.appliedAt = t0;
    c.stage = "assessment";
    c.call = { ...emptyCall(), status: "done", mode: "mock", startedAt: t0 + 30_000, endedAt: t0 + 420_000, durationSecs: 390, transcript: mockScript("engineer", c.name, job.title, job.employer, "en") };
    c.callScore = {
      by: "mock",
      scores: job.blueprint!.competencies.map((k, i) => ({ competencyId: k.id, name: k.name, score: [3, 2, 2, 3, 2, 3][i] ?? 2, evidence: c.call.transcript.filter((l) => l.role === "user")[i + 1]?.text.slice(0, 140) ?? "", note: "" })),
      overall: 63,
      summary: "Solid on systems and code review, thinner on debugging and rate limiting. Short answers in places.",
      strengths: ["Clear about your ownership of the billing pipeline."],
      growth: ["Walk through your debugging steps in more detail."],
      recommendation: "needs_review",
      rationale: "Mixed interview evidence; the skills check and coding task matter here.",
      at: t0 + 480_000,
    };
    c.scoreStatus = "done";
    c.assessment = { startedAt: t0 + 900_000, submittedAt: t0 + 1_300_000, answers: [1, 1, 1], secs: [14, 11, 9], tabSwitches: 4, pastes: 3, correct: 3 };
    const task = job.assessment!.coding!;
    c.coding = { code: "function paginate(items, cursor, limit) {\n  const start = cursor ?? 0;\n  return { page: items.slice(start, start + limit), next: start + limit < items.length ? start + limit : null };\n}", passed: 5, total: 5, runs: 1, submittedAt: t0 + 1_500_000, results: task.tests.map((t) => ({ name: t.name, ok: true, got: JSON.stringify(t.expect) })) };
    s.candidates.unshift(c);
    audit(s, "Integrity", "Chris Palmer: left the test tab 4×, 3 paste events, coding task passed on the first run (signals only, not a penalty)", { candidateId: c.id });
    audit(s, "System", "Scenario: integrity and human judgement.");
  }
  if (id === "volume") {
    swap("cna", true);
    s.autopilot = { jobIds: s.jobs.map((j) => j.id), remaining: 30, every: 7000, nextAt: now + 3000, mockAI: true, n: 0 };
    audit(s, "System", "Scenario: hiring day at scale. Simulated candidates will apply every few seconds.");
  }
  if (id === "solo") {
    swap("cna", true);
    s.autopilot = { jobIds: ["job-cna"], remaining: 1, every: 1000, nextAt: now + 10_000, mockAI: false, n: 0 };
    audit(s, "System", "Scenario: solo presenter. A simulated candidate will apply to the CNA job in about 10 seconds.");
  }
  if (id === "mintparkway") {
    const job = mintJob();
    const samples = mintSamples(job);
    s.jobs = [job];
    s.candidates = samples.candidates;
    s.audit = [{ at: now, actor: "System", text: "Demo prepared for Mint Parkway. The sample candidates are fictional." }, ...samples.audit];
  }
  if (id === "secure-tech") audit(s, "System", "Scenario: tech hire with lockdown, video interview and co-pilot.");
  if (["bilingual", "trades", "tech", "full"].includes(id)) audit(s, "System", `Scenario: ${id === "full" ? "full journey" : id}.`);
}

/* ------------------------------------------------------------ autopilot */

export function autopilotDue(s: DemoState, now: number) {
  return (!!s.autopilot && s.autopilot.remaining > 0 && now >= s.autopilot.nextAt) || s.candidates.some((c) => c.auto && now >= c.auto.nextAt);
}

/** Spawn and advance simulated candidates. Never places real calls; never decides. Returns true if it changed anything. */
export function autopilotStep(s: DemoState, now: number): boolean {
  let changed = false;
  const ap = s.autopilot;
  if (ap && ap.remaining > 0 && now >= ap.nextAt) {
    const open = s.jobs.filter((j) => j.status === "published" && ap.jobIds.includes(j.id));
    if (open.length) {
      const job = open[ap.n % open.length];
      const es = job.slug === "warehouse" && ap.n % 2 === 0;
      const name = es ? `${FIRST_ES[ap.n % FIRST_ES.length]} ${LAST[(ap.n * 7 + 3) % LAST.length]}` : `${FIRST[ap.n % FIRST.length]} ${LAST[(ap.n * 5 + 1) % LAST.length]}`;
      const c = newCandidate(job, name, "+1555010" + String(1000 + ap.n).slice(-4), es ? "es" : "en");
      c.consentTraining = ap.n % 3 === 0;
      c.auto = { nextAt: now + 1500, mockAI: ap.mockAI, n: ap.n };
      s.candidates.unshift(c);
      audit(s, "Candidate", `${c.name} (simulated) applied for ${job.title}. Consent to AI call given.`, { candidateId: c.id, jobId: job.id });
      ap.n++;
      ap.remaining--;
    }
    ap.nextAt = now + ap.every;
    changed = true;
  }
  for (const c of s.candidates) {
    if (!c.auto || now < c.auto.nextAt) continue;
    changed = advance(s, c, now) || changed;
  }
  return changed;
}

function advance(s: DemoState, c: Candidate, now: number): boolean {
  const job = s.jobs.find((j) => j.id === c.jobId)!;
  const n = c.auto!.n;
  const a = job.assessment;
  // 1) call (always simulated, compressed)
  if (c.call.status === "none") {
    const script = callScript(job, c.name, c.language).map((l) => ({ ...l, t: Math.round(l.t * 0.45) }));
    c.call = { ...emptyCall(), status: "in-progress", mode: "mock", startedAt: now + 1500, script };
    c.stage = "calling";
    c.auto!.nextAt = NEVER; // resumes when scoring finishes
    audit(s, "Recorem (auto-dial)", `Simulated call to ${c.name} started`, { candidateId: c.id });
    return true;
  }
  // 2) skills check (and coding task)
  if (c.callScore && a && !c.assessment.submittedAt) {
    const wrong = n % 4 === 3 ? 2 : n % 3 === 0 ? 1 : 0;
    const answers = a.questions.map((q, i) => (i < wrong ? (q.answerIndex + 1) % q.options.length : q.answerIndex));
    c.assessment = { startedAt: now - 300_000, submittedAt: now, answers, secs: a.questions.map((_, i) => 20 + ((n * 13 + i * 7) % 50)), tabSwitches: n % 7 === 6 ? 2 : 0, pastes: 0, correct: answers.filter((x, i) => x === a.questions[i].answerIndex).length };
    if (a.coding) {
      const fail = n % 4 === 1 ? 1 : 0;
      c.coding = { code: "// simulated submission", passed: a.coding.tests.length - fail, total: a.coding.tests.length, runs: 2 + (n % 3), submittedAt: now, results: a.coding.tests.map((t, i) => ({ name: t.name, ok: i >= fail, got: i >= fail ? JSON.stringify(t.expect) : "{}" })) };
    }
    // integrity checks: most simulated candidates are clean; every fifth has a signal (context for the reviewer, never a penalty)
    const sig: Partial<Record<ProctorKind, number>> = n % 5 === 2 ? { tab: 2 } : n % 5 === 4 ? { multi_face: 1 } : {};
    c.proctor = proctor(now - 300_000, a.coding ? ["skills", "coding"] : ["skills"], sig);
    c.proctor.events = c.proctor.events.map((e, i) => ({ ...e, at: now - 60_000 + i * 15_000 }));
    if (Object.keys(sig).length) audit(s, "Integrity", `${c.name} (simulated): ${Object.entries(sig).map(([k, v]) => `${k.replace("_", " ")} ×${v}`).join(", ")}. Signal for the reviewer, not a penalty.`, { candidateId: c.id });
    audit(s, "Recorem", `${c.name} (simulated) finished the skills check: ${c.assessment.correct}/${a.questions.length}`, { candidateId: c.id });
    c.auto!.nextAt = now + 6000;
    return true;
  }
  const hands = job.steps.some((x) => x.type === "practical_centre" || x.type === "expert_interview");
  // 3) booking
  if (c.assessment.submittedAt && hands && !c.booking) {
    const expert = !job.steps.some((x) => x.type === "practical_centre");
    c.booking = { centre: expert ? "AI video interview with Ava (start now)" : job.slug === "custom" ? `Partner test centre${job.location ? `, ${job.location}` : ""}` : job.slug === "electrician" ? "DFW Trades Academy, Dallas" : "Recorem Partner Centre, Dallas (Medical District)", slot: "Today, in 15 minutes", code: `S${String(100000 + n).slice(-5)}`, checkedInAt: null, idPhoto: null };
    c.stage = "booked";
    audit(s, "Candidate", `${c.name} (simulated) booked ${c.booking.slot} at ${c.booking.centre}`, { candidateId: c.id });
    c.auto!.nextAt = now + 8000;
    return true;
  }
  // 4) check-in and practical
  if (c.booking && !c.practical?.submittedAt && a && /AI video/i.test(c.booking.centre) && job.slug === "engineer") {
    c.video = videoRun("engineer", c, "ai", now - 15 * 60_000, 70 + ((n * 7) % 20));
    const sc = c.video.ai!.score!;
    c.practical = { items: [], notes: `AI video interview with Ava: ${sc.overall}/100. ${sc.summary}`, photo: null, assessor: "Ava (AI interviewer) · scored by Recorem AI", passed: null, submittedAt: now };
    c.stage = "practical_done";
    audit(s, "Recorem Video", `Ava finished the video interview with ${c.name} (simulated): ${sc.overall}/100. A person decides.`, { candidateId: c.id });
    c.auto!.nextAt = NEVER;
    return true;
  }
  if (c.booking && !c.practical?.submittedAt && a) {
    c.booking.checkedInAt = now - 600_000;
    const items = a.practical.checklist.map((label, i) => ({ label, ok: !(n % 5 === 2 && i === 3) }));
    c.practical = { items, notes: "Simulated assessor notes.", photo: null, assessor: /video/i.test(c.booking.centre) ? "Expert interviewer (simulated)" : "Angela Moore (certified assessor)", passed: items.every((i) => i.ok), submittedAt: now };
    c.stage = "practical_done";
    audit(s, "Partner centre", `${c.practical.assessor} submitted the practical for ${c.name} (simulated): ${items.filter((i) => i.ok).length}/${items.length} observed`, { candidateId: c.id });
    c.auto!.nextAt = NEVER;
    return true;
  }
  c.auto!.nextAt = NEVER; // waits for a human decision
  return true;
}

/** Spread simulated scores so dashboards look realistic, the same way for every language group. */
export function jitterScore<T extends { scores: { score: number }[]; overall: number; recommendation: string }>(sc: T, n: number): T {
  const drop = n % 5 === 4 ? 2 : n % 3 === 1 ? 1 : 0;
  const scores = sc.scores.map((x, i) => ({ ...x, score: Math.max(1, Math.min(4, x.score - (i < drop * 2 ? 1 : 0) - (n % 5 === 4 && i % 2 ? 1 : 0))) }));
  const overall = Math.round((scores.reduce((a, b) => a + b.score, 0) / (scores.length * 4)) * 100);
  return { ...sc, scores, overall, recommendation: overall >= 75 ? "advance" : "needs_review" };
}
