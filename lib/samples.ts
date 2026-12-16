/**
 * Fictional sample candidates that make every dashboard look like a real hiring week.
 * Everything here is invented and labelled "sample" in the UI. Integrity data are signals for a reviewer,
 * never verdicts: most samples are clean, a few have signals, and nobody is rejected because of one.
 */
import type { AuditEvent, CallScore, Candidate, CopilotNote, Job, Line, ProctorKind, ProctorPhase, ProctorRun, SecureRun, VideoRun } from "./types";
import { ASSESSMENTS, BLUEPRINTS, mockScript } from "./seed";
import { emptyCall, newCandidate } from "./state";

const H = 3600_000;
const M = 60_000;
const REVIEWER = "Jordan Lee (Recorem reviewer)";
const ASSESSOR = "Angela Moore (certified assessor)";
const TRADES_ASSESSOR = "Ray Castillo (certified assessor)";
const EXPERT = "Priya Nair (expert interviewer)";

type Slug = "cna" | "electrician" | "engineer" | "warehouse";
type Video = "human" | "ai" | null;

interface Spec {
  job: Slug;
  name: string;
  lang: "en" | "es";
  overall: number; // interview score 0-100
  correct: number | null; // skills check answers right (null = not done)
  hoursAgo: number; // when they applied
  stage: Candidate["stage"];
  practical?: "pass" | "partly" | null;
  video?: Video;
  videoScore?: number;
  signals?: Partial<Record<ProctorKind, number>>; // integrity signals (mostly empty)
  secure?: { host: string; closed: string[] } | null;
  decision?: "advance" | "human_interview" | null;
  offer?: boolean;
  codeRuns?: number;
  codeFail?: number;
  ask?: [string, string];
}

/* Fairness balance (scored interviews, "advance" = 75+): English 13/16 = 0.81, Spanish 6/7 = 0.86. Ratio 0.95. */
const SPECS: Spec[] = [
  // care
  { job: "cna", name: "Maria Gonzalez", lang: "en", overall: 86, correct: 6, hoursAgo: 52, stage: "offered", practical: "pass", decision: "advance", offer: true },
  { job: "cna", name: "Aisha Bello", lang: "en", overall: 81, correct: 5, hoursAgo: 9, stage: "practical_done", practical: "pass" },
  { job: "cna", name: "Darnell Brooks", lang: "en", overall: 78, correct: 5, hoursAgo: 5, stage: "booked" },
  { job: "cna", name: "Hannah Price", lang: "en", overall: 72, correct: null, hoursAgo: 2, stage: "assessment" },
  // trades
  { job: "electrician", name: "Luis Ortega", lang: "en", overall: 88, correct: 7, hoursAgo: 48, stage: "decided", practical: "pass", decision: "advance" },
  { job: "electrician", name: "Marcus Hill", lang: "en", overall: 83, correct: 8, hoursAgo: 7, stage: "practical_done", practical: "partly" },
  { job: "electrician", name: "Ray Dawson", lang: "en", overall: 74, correct: 6, hoursAgo: 30, stage: "decided", practical: "pass", decision: "human_interview" },
  { job: "electrician", name: "Kevin Tran", lang: "en", overall: 70, correct: null, hoursAgo: 3, stage: "interviewed" },
  // tech
  { job: "engineer", name: "Anjali Raman", lang: "en", overall: 91, correct: 3, hoursAgo: 40, stage: "offered", video: "human", secure: { host: "ANJALI-XPS", closed: ["WhatsApp.Root.exe", "Discord.exe"] }, decision: "advance", offer: true, codeRuns: 3 },
  { job: "engineer", name: "Mei Chen", lang: "en", overall: 84, correct: 3, hoursAgo: 6, stage: "practical_done", video: "ai", videoScore: 82, secure: { host: "MEI-THINKPAD", closed: ["Zoom.exe"] }, codeRuns: 2 },
  { job: "engineer", name: "Ethan Walsh", lang: "en", overall: 76, correct: 3, hoursAgo: 4, stage: "practical_done", video: "human", signals: { tab: 3, paste: 2, large_insert: 1, look_away: 2 }, codeRuns: 1, ask: ["Do the integrity signals change anything?", "The coding task passed on the first run, with 2 pastes and 1 large block of text during the task. In the video interview Ethan explained the fix clearly (\"the slice started one past the cursor\") but was less sure when asked to change the page size. These are signals, not proof. A short live follow-up on the code would settle it."] },
  { job: "engineer", name: "Kofi Mensah", lang: "en", overall: 82, correct: 2, hoursAgo: 1.5, stage: "booked", video: "ai", secure: { host: "KOFI-LAPTOP", closed: ["FinalRoundAI.exe", "WhatsApp.Root.exe"] }, signals: { blocked_key: 2 }, codeRuns: 4, codeFail: 1 },
  { job: "engineer", name: "Sam Whitaker", lang: "en", overall: 77, correct: null, hoursAgo: 1, stage: "interviewed" },
  { job: "engineer", name: "Nadia Karim", lang: "en", overall: 80, correct: 3, hoursAgo: 26, stage: "decided", video: "human", signals: { multi_face: 1 }, decision: "advance", codeRuns: 2 },
  // logistics, English
  { job: "warehouse", name: "Brian Foster", lang: "en", overall: 80, correct: 6, hoursAgo: 28, stage: "decided", practical: "pass", decision: "advance" },
  { job: "warehouse", name: "Keisha Johnson", lang: "en", overall: 77, correct: 5, hoursAgo: 3, stage: "booked" },
  // logistics, Spanish
  { job: "warehouse", name: "Tomás Reyes", lang: "es", overall: 82, correct: 6, hoursAgo: 50, stage: "offered", practical: "pass", decision: "advance", offer: true },
  { job: "warehouse", name: "Lucía Herrera", lang: "es", overall: 85, correct: 6, hoursAgo: 27, stage: "decided", practical: "pass", decision: "advance" },
  { job: "warehouse", name: "Daniela Cruz", lang: "es", overall: 76, correct: 5, hoursAgo: 8, stage: "practical_done", practical: "pass" },
  { job: "warehouse", name: "Rosa Medina", lang: "es", overall: 79, correct: 5, hoursAgo: 4, stage: "booked" },
  { job: "warehouse", name: "Mateo Salinas", lang: "es", overall: 77, correct: null, hoursAgo: 2.5, stage: "assessment" },
  { job: "warehouse", name: "Javier Morales", lang: "es", overall: 80, correct: null, hoursAgo: 1.2, stage: "interviewed" },
  { job: "warehouse", name: "Ana Delgado", lang: "es", overall: 71, correct: null, hoursAgo: 0.8, stage: "interviewed" },
];

const CENTRE: Record<Slug, string> = {
  cna: "Recorem Partner Centre, Dallas (Medical District)",
  electrician: "DFW Trades Academy, Dallas",
  engineer: "Video call with a senior engineer",
  warehouse: "Recorem Partner Centre, Fort Worth (Alliance)",
};

const clamp = (n: number) => Math.max(1, Math.min(4, n));

function callScore(slug: Slug, overall: number, lines: Line[], at: number, lang: "en" | "es"): CallScore {
  const comps = BLUEPRINTS[slug].competencies;
  const base = overall / 25;
  // Match each competency to the question Ava actually asked (most shared words), then quote the answer after it.
  const words = (t: string) => new Set(t.toLowerCase().match(/[a-záéíóúñ]{4,}/g) ?? []);
  const answerFor = (question: string) => {
    const qw = words(question);
    let best = -1;
    let bestN = 0;
    lines.forEach((l, i) => {
      if (l.role !== "agent") return;
      const n = [...words(l.text)].filter((w) => qw.has(w)).length;
      if (n > bestN) [best, bestN] = [i, n];
    });
    return bestN >= 2 ? lines.slice(best + 1).find((l) => l.role === "user")?.text : undefined;
  };
  const scores = comps.map((k, i) => {
    const said = answerFor(k.question);
    return {
      competencyId: k.id,
      name: k.name,
      score: said ? clamp(Math.round(base + (i % 3 === 0 ? 0.4 : i % 3 === 1 ? -0.3 : 0))) : clamp(Math.round(base) - 1),
      evidence: said ? said.slice(0, 160) : "",
      note: said ? "" : "Not covered in this call; ask in the next step.",
    };
  });
  const adv = overall >= 75;
  return {
    by: "mock",
    scores,
    overall,
    summary: adv
      ? lang === "es"
        ? "Respuestas claras y concretas sobre seguridad y precisión. Disponible pronto."
        : "Specific, first-hand examples across the rubric. Clear on safety and process."
      : "Good basics, but several answers were short. Worth a closer look by a person.",
    strengths: adv ? ["Concrete examples in their own words", "Safe, step-by-step process"] : ["Honest about experience"],
    growth: adv ? ["Could say more about working with the team"] : ["Walk through each step in more detail"],
    recommendation: adv ? "advance" : "needs_review",
    rationale: adv ? "Scores of 3 or more on most competencies with quoted evidence." : "Mixed evidence; a person should review before the next step.",
    at,
  };
}

export function proctor(t0: number, phases: ProctorPhase[], signals: Partial<Record<ProctorKind, number>> = {}, secure?: boolean): ProctorRun {
  const events: ProctorRun["events"] = [];
  const counts: ProctorRun["counts"] = {};
  const byPhase: ProctorRun["byPhase"] = {};
  const DETAIL: Partial<Record<ProctorKind, string>> = {
    tab: "Switched away from the test",
    paste: "Paste blocked",
    large_insert: "142 characters appeared at once",
    look_away: "Head turned away for about 4 seconds",
    multi_face: "A second face was in view for 3 seconds",
    blocked_key: "Alt+Tab",
    app_closed: "",
  };
  let k = 0;
  for (const [kind, n] of Object.entries(signals) as [ProctorKind, number][]) {
    const phase: ProctorPhase = kind === "multi_face" || kind === "look_away" ? (phases.includes("video") ? "video" : phases[0]) : phases.includes("coding") && kind !== "tab" ? "coding" : phases[0];
    counts[kind] = n;
    (byPhase[phase] ??= {})[kind] = n;
    for (let i = 0; i < n; i++) events.push({ kind, phase, at: t0 + (6 + k++ * 3) * M, detail: DETAIL[kind], snap: null });
  }
  return {
    consentAt: t0,
    declined: false,
    camera: true,
    env: { camera: secure ? "Integrated Webcam (Recorem Secure)" : "Integrated Webcam", virtualCam: false, screens: "one", faceModel: true, mic: true, fullscreen: true },
    counts,
    byPhase,
    events: events.sort((a, b) => a.at - b.at),
    snaps: [],
  };
}

export function videoRun(slug: Slug, c: Candidate, mode: "human" | "ai", t: number, aiScore?: number): VideoRun {
  const q = (s: string, why: string) => ({ q: s, why });
  const followups = [
    q("Walk me through the bug you fixed in paginate(). What was wrong?", "Checks they understand their own submitted code."),
    q("Change it so the cursor is an item ID instead of an index. What breaks?", "Requirement change: watch them adapt live."),
    q("How would you test this against a 200-million-row table?", "Links the task to their interview answer on slow queries."),
    q("You said you'd use Redis for rate limiting. What happens if Redis is down?", "Follow-up on an earlier interview answer."),
    q("What would you check before merging AI-written code like this?", "Ties back to their AI code-review answer."),
  ];
  const first = c.name.split(" ")[0];
  const host = mode === "ai" ? "Ava" : "Priya";
  const transcript: Line[] = [
    ["agent", mode === "ai" ? `Hi ${first}, I'm Ava, Recorem's AI interviewer. This video interview is recorded and a person reviews it. You can ask for a human interviewer at any time. Ready?` : `Hi ${first}, I'm Priya, a senior engineer. Thanks for doing the coding task. Shall we start with your fix?`],
    ["user", "Yes, ready."],
    ["agent", followups[0].q],
    ["user", "The slice started at start plus one, so the first item of every page was skipped. I changed it to slice from start to start plus limit, and the next cursor is start plus limit if there are more items."],
    ["agent", followups[1].q],
    ["user", "Then I can't slice by position. I'd find the index of the item with that ID, or better, query items with ID greater than the cursor, ordered by ID, with a limit. The next cursor becomes the last ID on the page."],
    ["agent", followups[2].q],
    ["user", "I'd make sure there's an index on the ID column, use keyset pagination like that instead of OFFSET, and check EXPLAIN to see it's an index range scan."],
    ["agent", followups[3].q],
    ["user", "I'd fail open for a short time with a local in-memory limit per server, alert on it, and accept that limits are approximate until Redis is back."],
  ].map(([role, text], i) => ({ role: role as Line["role"], text, t: 4 + i * 22 }));
  const run: VideoRun = {
    room: `recorem-sample-${c.id}`,
    consentAt: t,
    selfie: null,
    selfieTurn: null,
    candidateJoinedAt: t + M,
    interviewerJoinedAt: mode === "human" ? t + 2 * M : null,
    identity: mode === "human" ? { result: "same", by: EXPERT, at: t + 3 * M, snapshot: null } : null,
    followups,
    followupsBy: "mock",
    followupsStatus: "done",
    mode,
    startedAt: t + M,
    transcript,
  };
  if (mode === "ai") {
    const sc = callScore(slug, aiScore ?? 80, transcript, t + 16 * M, "en");
    sc.scores = followups.map((f, i) => ({ competencyId: `f${i + 1}`, name: ["Explains own fix", "Adapts to a change", "Testing at scale", "Failure handling", "Reviewing AI code"][i], score: clamp(Math.round((aiScore ?? 80) / 25 + (i === 4 ? -1 : 0))), evidence: transcript.filter((l) => l.role === "user")[i + 1]?.text.slice(0, 160) ?? "Not covered before the interview ended.", note: "" }));
    sc.summary = "Explained their own fix clearly and adapted it to keyset pagination without prompting. Less detail on reviewing AI-written code.";
    run.ai = { conversationId: null, mode: "mock", status: "done", endedAt: t + 15 * M, score: sc, scoreStatus: "done" };
  } else {
    const note: CopilotNote = {
      at: t + 12 * M,
      by: "mock",
      lines: transcript.length,
      coverage: [
        { topic: "Explains own code", status: "covered", note: "Named the off-by-one and the fix." },
        { topic: "Adapts to a change", status: "covered", note: "Moved to keyset pagination." },
        { topic: "Testing at scale", status: "partial", note: "Index and EXPLAIN; no load test yet." },
        { topic: "Failure handling", status: "covered", note: "Fail open with a local limit." },
        { topic: "Reviewing AI-written code", status: "not_yet", note: "" },
      ],
      next: [
        { q: followups[4].q, why: "The last topic in the interview plan isn't covered yet." },
        { q: "How would you load-test the new pagination before release?", why: "Testing at scale is only partly covered." },
      ],
      checks: c.name === "Ethan Walsh" ? [{ said: "I usually write tests first.", earlier: "Coding task: the code was submitted after one test run.", ask: "Ask how they tested this fix before submitting." }] : [],
      summary: "Strong on the code they wrote and on adapting it. Two topics left: AI code review and load testing.",
    };
    run.copilot = note;
    run.copilotStatus = "done";
  }
  return run;
}

function secureRun(c: Candidate, t: number, host: string, closed: string[]): SecureRun {
  return {
    pairCode: `SMPL-${c.id.slice(-6).toUpperCase()}`,
    token: "",
    createdAt: t,
    pairedAt: t + M,
    lastSeenAt: t + 40 * M,
    exitedAt: t + 41 * M,
    device: { os: "Windows 11 Pro", host, monitors: 1, vm: null, remote: false, appVersion: "0.1.0" },
    open: [],
    closed,
  };
}

/** Build the sample candidates and their back-dated audit events. */
export function sampleCandidates(jobs: Job[], now = Date.now()): { candidates: Candidate[]; audit: AuditEvent[] } {
  const audit: AuditEvent[] = [];
  const log = (at: number, actor: string, text: string, c: Candidate) => audit.push({ at, actor, text, candidateId: c.id, jobId: c.jobId });
  const candidates = SPECS.map((sp, i) => {
    const job = jobs.find((j) => j.slug === sp.job)!;
    const c = newCandidate(job, sp.name, "+1214555" + String(1000 + i), sp.lang, true);
    const t0 = now - sp.hoursAgo * H;
    const tag = `${c.name} (sample)`;
    c.appliedAt = t0;
    c.consentAt = t0;
    c.consentTraining = i % 3 === 0;
    c.stage = sp.stage;
    log(t0, "Candidate", `${tag} applied for ${job.title}. Consent to AI call given.`, c);

    // AI phone interview
    const lines = mockScript(sp.job, c.name, job.title, job.employer, sp.lang);
    const dur = lines[lines.length - 1].t + 8;
    c.call = { ...emptyCall(), status: "done", mode: "mock", startedAt: t0 + 35_000, endedAt: t0 + 35_000 + dur * 1000, durationSecs: dur, transcript: lines, summary: "Sample interview (fictional)." };
    c.callScore = callScore(sp.job, sp.overall, lines, t0 + 35_000 + dur * 1000 + 20_000, sp.lang);
    c.scoreStatus = "done";
    log(t0 + 35_000, "Recorem (auto-dial)", `Ava called ${tag} ${sp.lang === "es" ? "in Spanish " : ""}35 seconds after they applied`, c);
    log(c.callScore.at, "Recorem AI", `${tag}: interview scored ${sp.overall}/100, advice "${c.callScore.recommendation === "advance" ? "advance" : "needs review"}". A person decides.`, c);

    // skills check, coding task and integrity signals
    const a = ASSESSMENTS[sp.job];
    let t = t0 + 40 * M;
    if (sp.correct != null) {
      const n = a.questions.length;
      const wrong = n - sp.correct;
      const answers = a.questions.map((q, k) => (k < wrong ? (q.answerIndex + 1) % q.options.length : q.answerIndex));
      c.assessment = { startedAt: t, submittedAt: t + a.minutes * M, answers, secs: a.questions.map((_, k) => 25 + ((i * 11 + k * 7) % 45)), tabSwitches: sp.signals?.tab ?? 0, pastes: sp.signals?.paste ?? 0, correct: sp.correct };
      const phases: ProctorPhase[] = ["skills"];
      if (a.coding) {
        const total = a.coding.tests.length;
        const fail = sp.codeFail ?? 0;
        c.coding = {
          code: "function paginate(items, cursor, limit) {\n  const start = cursor ?? 0;\n  const page = items.slice(start, start + limit);\n  const next = start + limit < items.length ? start + limit : null;\n  return { page, next };\n}",
          passed: total - fail,
          total,
          runs: sp.codeRuns ?? 2,
          submittedAt: t + (a.minutes + 4) * M,
          results: a.coding.tests.map((x, k) => ({ name: x.name, ok: k >= fail, got: k >= fail ? JSON.stringify(x.expect) : '{"page":[],"next":null}' })),
        };
        phases.push("coding");
      }
      if (sp.video) phases.push("video");
      c.proctor = proctor(t - M, phases, { ...(sp.signals ?? {}), ...(sp.secure ? { app_closed: 1 } : {}) }, !!sp.secure);
      if (sp.secure) {
        c.secure = secureRun(c, t - 3 * M, sp.secure.host, sp.secure.closed);
        log(t - 2 * M, "Recorem Secure", `${tag} opened the Recorem Secure app on Windows 11 Pro and paired it. Closed first: ${sp.secure.closed.join(", ")}.`, c);
      }
      log(c.assessment.submittedAt!, "Recorem", `${tag} finished the skills check: ${sp.correct}/${n}${c.coding ? ` · code ${c.coding.passed}/${c.coding.total} tests` : ""}`, c);
      const sigs = Object.entries(sp.signals ?? {}).filter(([k]) => k !== "app_closed");
      if (sigs.length) log(c.assessment.submittedAt! - 2 * M, "Integrity", `${tag}: ${sigs.map(([k, v]) => `${k.replace("_", " ")} ×${v}`).join(", ")}. Signals for the reviewer, not a penalty.`, c);
      t = c.coding?.submittedAt ?? c.assessment.submittedAt!;
    }

    // booking, practical or video interview
    if (["booked", "practical_done", "decided", "offered"].includes(sp.stage)) {
      const centre = sp.video === "ai" ? "AI video interview with Ava (start now)" : CENTRE[sp.job];
      const slotAt = t + 30 * M;
      c.booking = { centre, slot: sp.stage === "booked" ? `Today, ${new Date(now + (1 + (i % 3)) * H).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}` : new Date(slotAt).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" }), code: `S${String(310000 + i * 1371).slice(-6)}`, checkedInAt: sp.stage === "booked" ? null : slotAt, idPhoto: null };
      log(t + 2 * M, "Candidate", `${tag} booked ${centre}`, c);
      if (sp.stage !== "booked") {
        if (sp.video) {
          c.video = videoRun(sp.job, c, sp.video, slotAt, sp.videoScore);
          const items = a.practical.checklist.map((label) => ({ label, ok: true }));
          c.practical = sp.video === "ai"
            ? { items: [], notes: `AI video interview with Ava: ${c.video.ai!.score!.overall}/100. ${c.video.ai!.score!.summary}`, photo: null, assessor: "Ava (AI interviewer) · scored by Recorem AI", passed: null, submittedAt: slotAt + 16 * M }
            : { items, notes: "Explained the fix and adapted it to keyset pagination. Recommend for the hiring manager interview.", photo: null, assessor: EXPERT, passed: true, submittedAt: slotAt + 22 * M };
          log(slotAt + M, "Recorem Video", sp.video === "ai" ? `${tag} started the AI video interview with Ava` : `${tag} and ${EXPERT} joined the video interview. Same-person check: same person.`, c);
        } else {
          const items = a.practical.checklist.map((label, k) => ({ label, ok: !(sp.practical === "partly" && k === 2) }));
          c.practical = { items, notes: sp.practical === "partly" ? "Missed one step, then corrected it when prompted. Safe throughout." : "Every step observed, calm and safe.", photo: null, assessor: sp.job === "electrician" ? TRADES_ASSESSOR : ASSESSOR, passed: items.every((x) => x.ok), submittedAt: slotAt + 25 * M };
          log(slotAt, "Partner centre", `${tag} checked in at ${centre} (ID matched)`, c);
        }
        log(c.practical.submittedAt!, c.video ? "Recorem Video" : "Partner centre", `${c.practical.assessor} submitted ${c.video ? "the video interview" : "the practical"} for ${tag}`, c);
        t = c.practical.submittedAt!;
      }
    }

    // human decision and offer
    if (sp.decision) {
      const reason = sp.decision === "advance" ? "Strong evidence across the interview, skills check and hands-on step." : "Good practical, but some interview answers were short. Hiring manager to talk to them first.";
      c.decision = { by: REVIEWER, outcome: sp.decision, reason, at: t + 50 * M };
      log(c.decision.at, "Reviewer", `${REVIEWER} decided on ${tag}: ${sp.decision === "advance" ? "advance to employer" : "human interview first"}`, c);
    }
    if (sp.offer) {
      c.offerAt = t + 3 * H;
      log(c.offerAt, "Employer", `${job.employer} sent a conditional offer to ${tag}`, c);
    }
    if (sp.ask) c.asks = [{ q: sp.ask[0], a: sp.ask[1], by: "mock", at: t + 10 * M }];
    return c;
  });
  audit.sort((x, y) => y.at - x.at);
  return { candidates, audit };
}
