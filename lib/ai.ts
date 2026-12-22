import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { AiSuggestion, Assessment, AssistPart, Blueprint, CallScore, Candidate, CopilotNote, Job, Line, StepType } from "./types";
import { ASSESSMENTS, BLUEPRINTS, STEPS, guessSlug, metaFor, sid } from "./seed";

export const aiMode: "claude" | "mock" = process.env.ANTHROPIC_API_KEY ? "claude" : "mock";
export const MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";
const EFFORT = (process.env.CLAUDE_EFFORT || "medium") as "low" | "medium" | "high";

let _client: Anthropic | null = null;
const client = () => (_client ??= new Anthropic());

/* ------------------------------------------------------------ generation */

const STEP_TYPES = ["consent", "aedt_notice", "ai_call", "assessment", "practical_centre", "expert_interview", "id_check", "registry_check", "license_check", "human_review", "human_interview", "background_check", "offer"] as const;

const GenSchema = z.object({
  title: z.string().describe("Job title, short"),
  employer: z.string(),
  location: z.enum(["Dallas, TX", "Fort Worth, TX", "New York City, NY", "Remote, US"]),
  pay: z.string().describe("Pay range, compact, e.g. $19–22/h"),
  steps: z.array(z.object({ type: z.enum(STEP_TYPES), name: z.string(), detail: z.string().describe("One sentence") })),
  blueprint: z.object({
    languages: z.array(z.enum(["en", "es"])),
    competencies: z.array(z.object({ name: z.string(), question: z.string().describe("What Ava asks, spoken, one sentence"), lookFor: z.string().describe("What a strong answer shows") })).describe("Exactly 6"),
  }),
  assessment: z.object({
    intro: z.string(),
    minutes: z.number().int(),
    accommodationNote: z.string(),
    questions: z.array(z.object({ prompt: z.string(), options: z.array(z.string()).describe("Exactly 4"), answerIndex: z.number().int(), competency: z.string().describe("Name of one of the competencies"), why: z.string() })),
    practical: z.object({ title: z.string(), where: z.string(), checklist: z.array(z.string()).describe("6 observable items") }),
  }),
});

const GEN_SYSTEM = `You design hiring workflows for Recorem, a US hiring platform whose USP is fair, verified assessment.
Given a job description, produce: the job metadata, an ordered workflow of steps, a 7-minute phone interview blueprint (exactly 6 competencies) for the AI interviewer "Ava", and a short skills assessment with a hands-on practical.

Hard rules (never break):
- AI never rejects anyone. Never include automatic rejection. A "human_review" step always comes before "offer".
- "consent" comes first, before "ai_call".
- "background_check" only after "offer" (conditional offer), and never a pass/fail criminal badge.
- Physical questions only about essential job functions, "with or without reasonable accommodation". Never ask about medical conditions, disability, age, family, religion, national origin or immigration status beyond work authorisation.
- Licensed or registered roles get the matching check (Texas Nurse Aide Registry => registry_check; TDLR electrician => license_check).
- Software roles use expert_interview instead of practical_centre.
- If the role welcomes Spanish speakers, languages = ["en","es"].
- Questions are scenario-based, plain English at about an 8th-grade reading level, 4 options each, one clearly best answer. 6 questions for hourly roles (8 for skilled trades), 3 for software roles.
- Location must be one of the allowed values; choose the closest.`;

export type Generated = { title: string; employer: string; location: Job["location"]; pay: string; slug: Job["slug"]; steps: { type: StepType; name: string; detail: string }[]; blueprint: Blueprint; assessment: Assessment; by: "claude" | "mock" };

export async function generateFromJD(jd: string): Promise<Generated> {
  const slug = guessSlug(jd);
  if (aiMode === "mock") return mockGenerate(jd, slug);
  const res = await client().messages.parse({
    model: MODEL,
    max_tokens: 16000,
    thinking: { type: "adaptive" },
    output_config: { effort: EFFORT, format: zodOutputFormat(GenSchema) },
    system: GEN_SYSTEM,
    messages: [{ role: "user", content: `Job description:\n\n${jd}` }],
  });
  const g = res.parsed_output;
  if (!g) throw new Error(`Recorem AI returned no structured output (stop_reason: ${res.stop_reason})`);
  const comps = g.blueprint.competencies.slice(0, 6).map((c, i) => ({ id: `c${i + 1}`, ...c }));
  return {
    title: g.title,
    employer: g.employer,
    location: g.location,
    pay: g.pay,
    slug,
    steps: g.steps.filter((s) => (STEP_TYPES as readonly string[]).includes(s.type)),
    blueprint: { persona: "Ava", languages: g.blueprint.languages.length ? g.blueprint.languages : ["en"], minutes: 7, competencies: comps },
    assessment: {
      intro: g.assessment.intro,
      minutes: g.assessment.minutes,
      accommodationNote: g.assessment.accommodationNote,
      questions: g.assessment.questions.map((q) => ({ id: sid("q"), ...q, options: q.options.slice(0, 4), answerIndex: Math.max(0, Math.min(3, q.answerIndex)) })),
      practical: g.assessment.practical,
    },
    by: "claude",
  };
}

async function mockGenerate(jd: string, slug: Job["slug"]): Promise<Generated> {
  await new Promise((r) => setTimeout(r, 2500));
  const k = slug === "custom" ? "cna" : slug;
  const meta = metaFor(k);
  const { STEP_LIBRARY } = await import("./seed");
  return {
    ...meta,
    slug,
    steps: STEPS[k].map((t) => ({ type: t, name: STEP_LIBRARY[t].name, detail: STEP_LIBRARY[t].detail })),
    blueprint: structuredClone(BLUEPRINTS[k]),
    assessment: structuredClone(ASSESSMENTS[k]),
    by: "mock",
  };
}

/* --------------------------------------------------------------- scoring */

const ScoreSchema = z.object({
  scores: z.array(z.object({ competencyId: z.string(), score: z.number().int().describe("1 (no evidence) to 4 (strong)"), evidence: z.string().describe("Short verbatim quote from the CANDIDATE's own words, or empty if none"), note: z.string().describe("One short sentence") })),
  summary: z.string().describe("2-3 sentences, neutral"),
  strengths: z.array(z.string()).describe("2-3 items, written to the candidate"),
  growth: z.array(z.string()).describe("1-2 items, kind and specific, written to the candidate"),
  recommendation: z.enum(["advance", "human_interview", "needs_review"]),
  rationale: z.string().describe("One sentence"),
  outcome: z
    .enum(["interviewed", "declined", "wrong_role", "ended_early"])
    .describe(
      "'wrong_role' if AVA asked which role or company they were calling about, they named a different one, and they never agreed it was this job, even if questions followed. 'declined' if they said no to an AI interview or to being recorded. 'ended_early' if they answered no interview question. Otherwise 'interviewed'",
    ),
});

const SCORE_SYSTEM = `You score a phone screening interview against a rubric for Recorem. You only RECOMMEND; a named human reviewer decides. You never recommend rejection.
- Score each competency 1-4 using only what the candidate actually said. No evidence = 1.
- Evidence must be a verbatim quote of the candidate (role "user"), not the interviewer.
- Ignore accent, grammar, language (English or Spanish), and anything about protected characteristics. Do not infer age, health, disability, ethnicity or similar.
- "needs_review" when the transcript is short, unclear, or the call was cut off.
- Strengths and growth notes are feedback the candidate will read: plain, respectful, specific.`;

export async function scoreCall(job: Job, transcript: Line[], language: string, forceMock = false): Promise<CallScore> {
  const bp = job.blueprint ?? BLUEPRINTS[job.slug === "custom" ? "cna" : job.slug];
  if (aiMode === "mock" || forceMock || transcript.length === 0) return mockScore(bp, transcript);
  const tx = transcript.map((l) => `${l.role === "agent" ? "AVA" : "CANDIDATE"} [${l.t}s]: ${l.text}`).join("\n");
  const rubric = bp.competencies.map((c) => `${c.id} · ${c.name}\n  Asked: ${c.question}\n  Strong answer: ${c.lookFor}`).join("\n");
  const res = await client().messages.parse({
    model: MODEL,
    max_tokens: 16000,
    thinking: { type: "adaptive" },
    output_config: { effort: EFFORT, format: zodOutputFormat(ScoreSchema) },
    system: SCORE_SYSTEM,
    messages: [{ role: "user", content: `Job: ${job.title} at ${job.employer} (${job.location}). Call language: ${language}.\n\nRubric:\n${rubric}\n\nTranscript:\n${tx}\n\nWrite strengths and growth in ${language === "es" ? "Spanish" : "English"}.` }],
  });
  const g = res.parsed_output;
  if (!g) throw new Error(`Recorem AI returned no structured output (stop_reason: ${res.stop_reason})`);
  const scores = bp.competencies.map((c) => {
    const s = g.scores.find((x) => x.competencyId === c.id);
    return { competencyId: c.id, name: c.name, score: Math.max(1, Math.min(4, s?.score ?? 1)), evidence: s?.evidence ?? "", note: s?.note ?? "" };
  });
  const overall = Math.round((scores.reduce((a, b) => a + b.score, 0) / (scores.length * 4)) * 100);
  return { by: "claude", scores, overall, summary: g.summary, strengths: g.strengths, growth: g.growth, recommendation: g.recommendation, rationale: g.rationale, at: Date.now(), outcome: g.outcome };
}

function mockScore(bp: Blueprint, transcript: Line[]): CallScore {
  const said = transcript.filter((l) => l.role === "user").map((l) => l.text);
  const scores = bp.competencies.map((c, i) => {
    const ev = said[i + 1] ?? said[i] ?? "";
    const sc = ev.length > 80 ? 4 : ev.length > 30 ? 3 : ev ? 2 : 1;
    return { competencyId: c.id, name: c.name, score: sc, evidence: ev.slice(0, 160), note: ev ? "Answer covers the main points." : "Not covered in the call." };
  });
  const overall = Math.round((scores.reduce((a, b) => a + b.score, 0) / (scores.length * 4)) * 100);
  return {
    by: "mock",
    scores,
    overall,
    summary: said.length ? "The candidate gave clear, practical answers with concrete examples on safety and process." : "The call was too short to score.",
    strengths: ["You gave specific, step-by-step answers.", "You put safety first."],
    growth: ["Add a short real example to each answer."],
    recommendation: said.length >= 4 && overall >= 70 ? "advance" : "needs_review",
    rationale: "Simulated scoring (Recorem AI not connected).",
    at: Date.now(),
    outcome: said.some((x) => /want to be recorded/i.test(x)) ? "declined" : said.some((x) => /different (role|job|company)/i.test(x)) ? "wrong_role" : said.length < 2 ? "ended_early" : "interviewed",
  };
}

/* --------------------------------------------------- ask about a candidate */

const ASK_SYSTEM = `You help a Recorem reviewer understand the evidence about one candidate. Answer ONLY from the evidence JSON provided.
- Be brief: 2-5 sentences or a short list. Quote the candidate's own words where useful, in quotation marks.
- If the evidence does not answer the question, say so and suggest what the reviewer could check.
- You never decide and never recommend rejection; the reviewer decides.
- Refuse, politely, to speculate about protected characteristics (age, health, disability, ethnicity, religion, family, accent as a proxy for origin) or anything outside the evidence.`;

/* ------------------------------------------- "explain your own work" follow-ups */

const FollowSchema = z.object({
  questions: z.array(z.object({ q: z.string().describe("What the interviewer asks, spoken, one or two sentences"), why: z.string().describe("What a genuine answer shows, one short sentence, for the interviewer only") })).describe("Exactly 5"),
});

const FOLLOW_SYSTEM = `You prepare follow-up questions for a live video interview at Recorem. The goal is to check that the candidate genuinely did their own earlier work and understands it, in a fair way.
- Build every question on the candidate's OWN earlier evidence: their code (if any), their phone-interview answers, and the skills-check areas they got right or wrong.
- Include: at least one "walk me through" question about a specific part of their own code or answer; one "change one requirement and tell me how you'd adapt it" question; one question about an edge case or a trade-off they made.
- Questions must be answerable in 2-3 minutes each, spoken, without a computer if needed.
- Never ask about protected characteristics, health, family, age, nationality or immigration status. Never accuse or imply cheating.
- "why" is a short note for the interviewer: what a genuine answer would show.`;

export async function followUps(job: Job, c: Candidate): Promise<{ questions: { q: string; why: string }[]; by: "claude" | "mock" }> {
  if (aiMode === "mock") {
    await new Promise((r) => setTimeout(r, 1200));
    const fn = job.assessment?.coding?.fnName;
    const first = c.call.transcript.find((l) => l.role === "user" && l.text.length > 30)?.text;
    return {
      by: "mock",
      questions: [
        fn && c.coding ? { q: `Walk me through your ${fn} function, line by line. Why did you structure it that way?`, why: "Someone who wrote it explains choices fluently." } : { q: "Walk me through how you approached the hardest question in your skills check.", why: "Genuine reasoning, not a recalled answer." },
        { q: "If the requirements changed so the input could be ten times larger, what would you change first?", why: "Shows they understand the work well enough to adapt it." },
        { q: "What edge case worried you most, and how did you handle it?", why: "Specific edge cases come from doing the work." },
        first ? { q: `On the phone you said: “${first.slice(0, 90)}…”. Can you give a concrete example of that?`, why: "Consistency with the earlier interview." } : { q: "Tell me about a recent piece of work you are proud of, and your own part in it.", why: "Concrete personal detail." },
        { q: "If you had another hour on the task, what would you improve and why?", why: "Ownership and judgement." },
      ],
    };
  }
  const res = await client().messages.parse({
    model: MODEL,
    max_tokens: 8000,
    thinking: { type: "adaptive" },
    output_config: { effort: "low", format: zodOutputFormat(FollowSchema) },
    system: FOLLOW_SYSTEM,
    messages: [{ role: "user", content: `Evidence for one candidate:\n${JSON.stringify(evidence(job, c))}\n\nWrite exactly 5 follow-up questions in English.` }],
  });
  const g = res.parsed_output;
  if (!g) throw new Error(`Recorem AI returned no structured output (stop_reason: ${res.stop_reason})`);
  return { by: "claude", questions: g.questions.slice(0, 5) };
}

/* ------------------------------------------- live assistant for human interviewers */

const CopilotSchema = z.object({
  coverage: z.array(z.object({ topic: z.string().describe("Short name of a planned question or rubric area"), status: z.enum(["not_yet", "partial", "covered"]), note: z.string().describe("One short sentence on what the candidate has shown so far") })),
  next: z.array(z.object({ q: z.string().describe("A question the interviewer could ask next, spoken, one sentence"), why: z.string().describe("Why, in a few words") })).describe("2 or 3 items"),
  checks: z.array(z.object({ said: z.string().describe("What the candidate said in this interview, short quote"), earlier: z.string().describe("The earlier evidence it doesn't match, or that needs more detail"), ask: z.string().describe("A neutral question to clear it up") })).describe("0-3 items; only real mismatches or vague claims"),
  summary: z.string().describe("Two sentences: how the interview is going against the plan, neutral"),
});

const COPILOT_SYSTEM = `You are the Recorem AI interview assistant. A human expert is interviewing a candidate on video right now. You read the live transcript and the candidate's earlier evidence, and help the interviewer run a fair, thorough interview.
- Track which planned questions and rubric areas are covered, partly covered or not yet asked.
- Suggest the next 2-3 questions: deeper probes into the candidate's OWN earlier work (their code, their phone answers), or areas not yet covered.
- "checks": only where something said now doesn't match the earlier evidence, or a claim is vague enough that a concrete follow-up would help. Phrase the ask neutrally. Never accuse anyone of cheating or lying.
- Never judge personality, emotions, confidence, accent, appearance or protected characteristics. Never recommend hiring or rejecting; the interviewer and a reviewer decide.
- The transcript comes from live speech recognition and may contain errors. Be brief.`;

export async function copilotAssist(job: Job, c: Candidate): Promise<CopilotNote> {
  const lines = c.video?.transcript ?? [];
  const plan = (c.video?.followups ?? []).map((f) => f.q);
  if (aiMode === "mock") {
    await new Promise((r) => setTimeout(r, 900));
    const said = lines.filter((l) => l.role === "user").map((l) => l.text.toLowerCase()).join(" ");
    const asked = lines.filter((l) => l.role === "agent").map((l) => l.text.toLowerCase()).join(" ");
    const topics = plan.length ? plan : (job.blueprint?.competencies ?? []).map((k) => k.name);
    const coverage = topics.slice(0, 6).map((t) => {
      const key = t.toLowerCase().split(/\W+/).filter((w) => w.length > 5).slice(0, 3);
      const hit = key.some((k) => asked.includes(k) || said.includes(k));
      return { topic: t.length > 70 ? t.slice(0, 67) + "…" : t, status: (hit ? (said.length > 400 ? "covered" : "partial") : "not_yet") as "covered" | "partial" | "not_yet", note: hit ? "Discussed; ask for one concrete detail." : "Not asked yet." };
    });
    const open = topics.slice(0, 6).filter((_, i) => coverage[i].status === "not_yet");
    return {
      at: Date.now(),
      by: "mock",
      lines: lines.length,
      coverage,
      next: [
        { q: open[0] ? open[0] : "What would you change if the input were ten times larger?", why: open[0] ? "Not covered yet" : "Tests real understanding" },
        { q: c.coding ? "Which line in your solution were you least sure about, and why?" : "Can you give me one specific example from your own work?", why: "Ownership of their own work" },
      ],
      checks: c.coding && c.coding.runs === 0 && said.includes("test") ? [{ said: "Talks about testing as they went", earlier: "The coding task shows no test runs before submitting", ask: "How did you check your solution before you submitted it?" }] : [],
      summary: lines.length ? `Simulated assistant (Recorem AI not connected). ${coverage.filter((x) => x.status === "covered").length} of ${coverage.length} planned areas covered so far.` : "No transcript yet. Turn on live captions on both sides.",
    };
  }
  const tx = lines.slice(-120).map((l) => `${l.role === "agent" ? "INTERVIEWER" : "CANDIDATE"}: ${l.text}`).join("\n");
  const res = await client().messages.parse({
    model: MODEL,
    max_tokens: 6000,
    thinking: { type: "adaptive" },
    output_config: { effort: "low", format: zodOutputFormat(CopilotSchema) },
    system: COPILOT_SYSTEM,
    messages: [{ role: "user", content: `Earlier evidence:\n${JSON.stringify(evidence(job, c))}\n\nPlanned questions:\n${plan.map((q, i) => `${i + 1}. ${q}`).join("\n") || "(none prepared; use the rubric)"}\n\nLive transcript so far:\n${tx || "(nothing yet)"}` }],
  });
  const g = res.parsed_output;
  if (!g) throw new Error(`Recorem AI returned no structured output (stop_reason: ${res.stop_reason})`);
  return { at: Date.now(), by: "claude", lines: lines.length, coverage: g.coverage.slice(0, 8), next: g.next.slice(0, 3), checks: g.checks.slice(0, 3), summary: g.summary };
}

/** Score Ava's video interview against the "explain your own work" questions (reuses the call scorer). */
export async function scoreVideoInterview(job: Job, c: Candidate): Promise<CallScore> {
  const qs = c.video?.followups ?? [];
  const bp: Blueprint = {
    persona: "Ava",
    languages: ["en"],
    minutes: 12,
    competencies: qs.map((f, i) => ({ id: `v${i + 1}`, name: f.q.length > 60 ? f.q.slice(0, 57) + "…" : f.q, question: f.q, lookFor: f.why })),
  };
  return scoreCall({ ...job, blueprint: bp.competencies.length ? bp : job.blueprint }, c.video?.transcript ?? [], c.language);
}

export function evidence(job: Job, c: Candidate) {
  const qs = job.assessment?.questions ?? [];
  return {
    job: { title: job.title, employer: job.employer, location: job.location },
    rubric: job.blueprint?.competencies.map((k) => ({ id: k.id, name: k.name, lookFor: k.lookFor })),
    interview: { language: c.language, transcript: c.call.transcript.map((l) => `${l.role === "agent" ? "AVA" : "CANDIDATE"}: ${l.text}`), score: c.callScore },
    skillsCheck: c.assessment.submittedAt ? { correct: c.assessment.correct, of: qs.length, tabSwitches: c.assessment.tabSwitches, pastes: c.assessment.pastes, perQuestion: qs.map((q, i) => ({ area: q.competency, right: c.assessment.answers[i] === q.answerIndex, secs: c.assessment.secs[i] })) } : "not done",
    codingTask: c.coding ? { passed: c.coding.passed, of: c.coding.total, testRuns: c.coding.runs, submitted: !!c.coding.submittedAt, code: c.coding.code } : undefined,
    practical: c.practical?.submittedAt ? { assessor: c.practical.assessor, items: c.practical.items, notes: c.practical.notes } : c.booking ? `booked: ${c.booking.slot}` : "not booked",
    integritySignals: c.proctor
      ? { note: "Signals only, never proof; ask the candidate before drawing conclusions", noCameraRoute: c.proctor.declined, environment: c.proctor.env, byStep: c.proctor.byPhase }
      : undefined,
    videoInterview: c.video
      ? {
          identityPhotos: c.video.selfie ? "taken with consent" : "not taken",
          interviewerIdentityCheck: c.video.identity ? `${c.video.identity.result} (by ${c.video.identity.by})` : "not done",
          followUpQuestionsPrepared: c.video.followups.map((f) => f.q),
          conductedBy: c.video.mode === "ai" ? "Ava (AI interviewer)" : "human expert interviewer",
          transcript: (c.video.transcript ?? []).slice(-80).map((l) => `${l.role === "agent" ? "INTERVIEWER" : "CANDIDATE"}: ${l.text}`),
          aiScore: c.video.ai?.score ? { overall: c.video.ai.score.overall, summary: c.video.ai.score.summary } : undefined,
        }
      : undefined,
  };
}

export async function askAboutCandidate(job: Job, c: Candidate, question: string): Promise<{ a: string; by: "claude" | "mock" }> {
  if (aiMode === "mock") {
    await new Promise((r) => setTimeout(r, 1200));
    const { protectedTopic } = await import("./verify");
    if (protectedTopic(question))
      return { by: "mock", a: "(Simulated answer.) I can't help with that. It's about a protected characteristic, which must play no part in the decision. I can only answer from the job-related evidence: the interview, skills check, practical and integrity signals." };
    const s = c.callScore;
    const best = s ? [...s.scores].sort((a, b) => b.score - a.score)[0] : null;
    const low = s ? [...s.scores].sort((a, b) => a.score - b.score)[0] : null;
    return {
      by: "mock",
      a: s
        ? `(Simulated answer: Recorem AI is not connected.) Strongest area: ${best!.name}${best!.evidence ? ` — “${best!.evidence.slice(0, 120)}”` : ""}. Weakest: ${low!.name} (${low!.score}/4). Skills check ${c.assessment.correct ?? "not done"}${c.assessment.correct != null ? `/${job.assessment?.questions.length}` : ""}; ${c.assessment.tabSwitches + c.assessment.pastes} integrity signals.`
        : "(Simulated answer.) There is no scored interview yet, so there is little evidence to go on.",
    };
  }
  const res = await client().messages.create({
    model: MODEL,
    max_tokens: 4000,
    thinking: { type: "adaptive" },
    output_config: { effort: "low" },
    system: ASK_SYSTEM,
    messages: [{ role: "user", content: `Evidence:
${JSON.stringify(evidence(job, c))}

Reviewer's question: ${question}` }],
  });
  const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join(" ").trim();
  return { a: text || "No answer.", by: "claude" };
}

/* ------------------------------------------- suggest and verify, part by part */

const PART_NAME: Record<AssistPart, string> = { details: "job details", workflow: "hiring workflow", interview: "phone interview questions", assessment: "skills check" };

const SuggestSchema = z.object({
  summary: z.string().describe("One or two sentences for the employer: what you suggest and why"),
  details: z.object({ title: z.string(), employer: z.string(), location: z.enum(["Dallas, TX", "Fort Worth, TX", "New York City, NY", "Remote, US"]), pay: z.string(), jd: z.string().describe("A clear job description, 120-220 words, plain English, with duties, schedule, requirements and pay") }).nullable(),
  steps: z.array(z.object({ type: z.enum(STEP_TYPES), name: z.string(), detail: z.string() })).describe("Only steps missing from the current workflow; empty if none"),
  competencies: z.array(z.object({ name: z.string(), question: z.string().describe("Spoken, one sentence"), lookFor: z.string() })).describe("New interview areas, up to 3, not repeating existing ones"),
  questions: z.array(z.object({ prompt: z.string(), options: z.array(z.string()).describe("Exactly 4"), answerIndex: z.number().int(), competency: z.string(), why: z.string() })).describe("New scenario questions, up to 3"),
  checklist: z.array(z.string()).describe("New observable practical checklist items, up to 3"),
});

const VerifySchema = z.object({
  summary: z.string().describe("Two sentences, neutral: overall quality and the most important fix"),
  findings: z.array(z.object({ level: z.enum(["fix", "improve"]), where: z.string().describe("e.g. “Question 3” or “Job description”"), issue: z.string(), fix: z.string().describe("A concrete rewrite or action") })).describe("At most 8, most important first; empty if all good"),
});

const ASSIST_SYSTEM = `${GEN_SYSTEM}

You are helping an employer who is building this job BY HAND. They stay in charge: you only suggest or check, and they choose what to accept.
- When suggesting, fill gaps; never repeat what they already have. Fill only the field for the part requested; leave the others empty (or null).
- When verifying, check: Recorem's hard rules above, US equal-opportunity risks (protected topics, biased wording), whether questions are job-related and scoreable from evidence, clear plain English, one question at a time, multiple-choice quality (one clearly best answer, plausible distractors, no giveaways), and observable checklist items. Be specific and brief. Never invent problems; if it's good, say so.`;

function jobContext(job: Job) {
  return JSON.stringify({ title: job.title, employer: job.employer, location: job.location, pay: job.pay, jd: job.jd.slice(0, 4000), steps: job.steps.map((s) => ({ type: s.type, name: s.name })), interview: job.blueprint?.competencies.map(({ name, question, lookFor }) => ({ name, question, lookFor })), skillsCheck: job.assessment?.questions.map(({ prompt, options, answerIndex, competency }) => ({ prompt, options, answerIndex, competency })), practical: job.assessment?.practical.checklist });
}

const GENERIC_COMPS: [string, string, string][] = [
  ["Reliability", "Tell me about a time you had to be on time or finish something even though it was hard.", "A concrete example; plans ahead; tells someone early if there's a problem."],
  ["Safety", "What would you do if you saw something unsafe at work?", "Stops, makes it safe if they can, reports it, doesn't ignore it."],
  ["Learning on the job", "Tell me about something new you had to learn quickly for work.", "How they learned, asked for help, and used it."],
  ["Customer care", "Tell me about a time you helped an upset customer or client.", "Listens, stays calm, solves or escalates, follows up."],
];
const EXTRA_Q: Record<string, { prompt: string; options: string[]; answerIndex: number; competency: string; why: string }[]> = {
  cna: [{ prompt: "A resident refuses their shower today. What do you do?", options: ["Insist, because it's on the schedule", "Respect the choice, offer another time and tell the nurse", "Skip it and say nothing", "Ask a family member to make them"], answerIndex: 1, competency: "Dignity and privacy", why: "Residents have the right to refuse; the nurse needs to know." }],
  electrician: [{ prompt: "Your meter shows no voltage on a circuit you locked out. What next?", options: ["Start work", "Test the meter on a known live source, then re-test", "Ask the foreman", "Remove the lock to check"], answerIndex: 1, competency: "Lockout/tagout", why: "Live-dead-live testing proves the meter works." }],
  engineer: [{ prompt: "An endpoint is slow only for large customers. What do you check first?", options: ["Rewrite it in another language", "Query plans and N+1 queries for large data sets", "Add more servers", "Increase the timeout"], answerIndex: 1, competency: "Slow query", why: "Data-size problems usually come from queries." }],
  warehouse: [{ prompt: "A pallet on a high rack is leaning. What do you do?", options: ["Push it back by hand", "Keep picking around it", "Stop, block the aisle and tell the supervisor", "Lower it fast with the forklift"], answerIndex: 2, competency: "Safety habits", why: "Make it safe for others, then report." }],
  custom: [
    { prompt: "You notice a mistake you made yesterday that nobody caught. What do you do?", options: ["Say nothing", "Tell your supervisor and help fix it", "Blame the system", "Wait to see if anyone notices"], answerIndex: 1, competency: "Reliability", why: "Owning mistakes keeps customers and coworkers safe." },
    { prompt: "You'll be 20 minutes late because of a traffic accident. What do you do?", options: ["Arrive late and explain then", "Call or message your supervisor right away", "Skip the shift", "Ask a coworker to cover without telling anyone"], answerIndex: 1, competency: "Reliability", why: "Early notice lets the team plan." },
    { prompt: "A coworker lifts a heavy box with a bent back. What do you do?", options: ["Ignore it, it's their choice", "Offer to help and suggest a safer lift", "Report them for discipline", "Film it"], answerIndex: 1, competency: "Safety", why: "Help first; safety is everyone's job." },
  ],
};

async function mockSuggest(job: Job, part: AssistPart): Promise<{ summary: string; suggestion: AiSuggestion }> {
  await new Promise((r) => setTimeout(r, 1800));
  const text = `${job.title}\n${job.jd}`;
  const g = job.slug !== "custom" ? job.slug : guessSlug(text);
  const slug = g !== "custom" ? g : /\b(aide|caregiver|home care|patient|health)\b/i.test(text) ? "cna" : /\b(forklift|picker|packer|driver|delivery)\b/i.test(text) ? "warehouse" : "custom";
  const k = slug === "custom" ? null : slug;
  if (part === "details") {
    const m = k ? metaFor(k) : null;
    const title = job.title && job.title !== "New job" ? job.title : m?.title ?? "Customer Service Associate";
    const employer = job.employer || m?.employer || "Your company";
    const pay = /\$/.test(job.pay) ? job.pay : m?.pay ?? "$17–20/h";
    const jd = `${title} at ${employer} (${job.location}). Pay: ${pay}.\n\nWhat you'll do:\n- The day-to-day work of a ${title.toLowerCase()}, following safety and quality standards\n- Work with your team and supervisor to hit daily goals\n- Keep clear records and report problems early\n\nWhat you need:\n- The skills and any licence the role requires, or willingness to learn\n- Reliable attendance for the agreed schedule\n- Able to do the essential tasks, with or without reasonable accommodation\n\nHow hiring works: apply in a minute with no CV, take a short phone interview with Recorem AI, then a skills check. A person from ${employer} reviews every application.`;
    return { summary: "Filled the gaps with a clear title, pay range and plain-English description. Edit anything before saving.", suggestion: { details: { title, employer, location: job.location, pay, jd: job.jd.trim().length > 200 ? job.jd : jd } } };
  }
  if (part === "workflow") {
    const want = STEPS[k ?? "warehouse"].filter((t) => !job.steps.some((s) => s.type === t));
    const { STEP_LIBRARY } = await import("./seed");
    const steps = want.map((t) => ({ type: t, name: STEP_LIBRARY[t].name, detail: STEP_LIBRARY[t].detail }));
    return { summary: steps.length ? `Suggest adding ${steps.length} step${steps.length > 1 ? "s" : ""} that similar jobs use.` : "Your workflow already has the steps similar jobs use.", suggestion: { steps } };
  }
  if (part === "interview") {
    const have = new Set((job.blueprint?.competencies ?? []).map((c) => c.name.toLowerCase()));
    const pool: [string, string, string][] = [...(k ? BLUEPRINTS[k].competencies.map((c) => [c.name, c.question, c.lookFor] as [string, string, string]) : []), ...GENERIC_COMPS];
    const competencies = pool.filter(([n]) => !have.has(n.toLowerCase())).slice(0, 3).map(([name, question, lookFor]) => ({ name, question, lookFor }));
    return { summary: competencies.length ? `Suggest ${competencies.length} more interview areas, each with what a strong answer shows.` : "Your interview already covers the usual areas.", suggestion: { competencies } };
  }
  const haveQ = new Set((job.assessment?.questions ?? []).map((q) => q.prompt.toLowerCase()));
  const pool = [...(k ? ASSESSMENTS[k].questions : []), ...(k ? EXTRA_Q[k] : []), ...EXTRA_Q.custom];
  const questions = pool.filter((q) => !haveQ.has(q.prompt.toLowerCase())).slice(0, 3).map(({ prompt, options, answerIndex, competency, why }) => ({ prompt, options, answerIndex, competency, why }));
  const haveC = new Set((job.assessment?.practical.checklist ?? []).map((c) => c.toLowerCase()));
  const checklist = (k ? ASSESSMENTS[k].practical.checklist : ["Follows the safety steps without prompting", "Explains what they are doing and why", "Finishes the task to standard in the time given"]).filter((c) => !haveC.has(c.toLowerCase())).slice(0, 3);
  return { summary: `Suggest ${questions.length} scenario question${questions.length === 1 ? "" : "s"}${checklist.length ? ` and ${checklist.length} practical checklist items` : ""}.`, suggestion: { questions, checklist } };
}

export async function suggestFor(job: Job, part: AssistPart): Promise<{ summary: string; suggestion: AiSuggestion; by: "claude" | "mock" }> {
  if (aiMode === "mock") return { ...(await mockSuggest(job, part)), by: "mock" };
  const res = await client().messages.parse({
    model: MODEL,
    max_tokens: 8000,
    thinking: { type: "adaptive" },
    output_config: { effort: "low", format: zodOutputFormat(SuggestSchema) },
    system: ASSIST_SYSTEM,
    messages: [{ role: "user", content: `The job so far:\n${jobContext(job)}\n\nSuggest improvements to the ${PART_NAME[part]} only.` }],
  });
  const g = res.parsed_output;
  if (!g) throw new Error(`Recorem AI returned no structured output (stop_reason: ${res.stop_reason})`);
  const sug: AiSuggestion = {};
  if (part === "details" && g.details) sug.details = g.details;
  if (part === "workflow") sug.steps = g.steps.filter((s) => (STEP_TYPES as readonly string[]).includes(s.type) && !job.steps.some((x) => x.type === s.type));
  if (part === "interview") sug.competencies = g.competencies.slice(0, 3);
  if (part === "assessment") {
    sug.questions = g.questions.slice(0, 3).map((q) => ({ ...q, options: q.options.slice(0, 4), answerIndex: Math.max(0, Math.min(3, q.answerIndex)) }));
    sug.checklist = g.checklist.slice(0, 3);
  }
  return { summary: g.summary, suggestion: sug, by: "claude" };
}

export async function verifyWithAi(job: Job, part: AssistPart): Promise<{ summary: string; findings: { level: "fix" | "improve"; where: string; issue: string; fix: string }[]; by: "claude" | "mock" }> {
  if (aiMode === "mock") {
    await new Promise((r) => setTimeout(r, 1500));
    return { summary: "", findings: [], by: "mock" };
  }
  const res = await client().messages.parse({
    model: MODEL,
    max_tokens: 8000,
    thinking: { type: "adaptive" },
    output_config: { effort: "low", format: zodOutputFormat(VerifySchema) },
    system: ASSIST_SYSTEM,
    messages: [{ role: "user", content: `The job so far:\n${jobContext(job)}\n\nCheck the ${PART_NAME[part]} only.` }],
  });
  const g = res.parsed_output;
  if (!g) throw new Error(`Recorem AI returned no structured output (stop_reason: ${res.stop_reason})`);
  return { summary: g.summary, findings: g.findings.slice(0, 8), by: "claude" };
}
