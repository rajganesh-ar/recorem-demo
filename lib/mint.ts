import type { AuditEvent, CallScore, Candidate, Job, Line } from "./types";
import { L, mkStep, mockScript } from "./seed";
import { emptyCall, newCandidate } from "./state";
import raw from "./mint-job.json";

/** Ready-made demo for Mint Parkway: their ESP32 role, with questions and skills check, already published. */

export const MINT_JOB_ID = "job-mint-esp32";
const content = raw as unknown as Pick<Job, "title" | "employer" | "location" | "pay" | "jd" | "blueprint" | "assessment"> & { steps: Pick<Job["steps"][number], "type" | "name" | "detail">[] };

export function mintJob(): Job {
  const { steps, ...rest } = structuredClone(content);
  return {
    id: MINT_JOB_ID,
    slug: "custom",
    ...rest,
    steps: steps.map((s) => ({ ...mkStep(s.type), ...s })),
    status: "published",
    generatedBy: "claude",
    generatedAt: Date.now(),
    autoCall: true,
    publishedAt: Date.now(),
  };
}

/** Scripted answers for simulated calls and samples, so they talk about ESP32 boards. [answer to question 1..6] */
const STRONG = [
  "I built a greenhouse monitor with two ESP32 boards. My friend did the case; I did the wiring and all the firmware. It kept resetting, and I traced that to the Wi-Fi drawing more current than my supply could give.",
  "The contacts bounce, so one press looks like several. I'd use INPUT_PULLUP and only accept a change once the pin has been steady for about thirty milliseconds, using millis so nothing blocks.",
  "The alarm should stay on after they let go. Only a deliberate reset clears it, and the master confirms the reset so every board agrees.",
  "The receive callback gives the sender's MAC address, so I match it to a list of boards. I'd number each message, wait for an acknowledgement and send again if it doesn't come.",
  "It should say offline, not normal. Each board sends a heartbeat every couple of seconds, and if the master misses a few it marks that board offline with the time it was last seen.",
  "One line of JSON per message over USB serial. Python reads it with PySerial in a background thread, skips a broken line, and updates the window.",
];
const PARTIAL = [
  "I followed a course and made a weather station with an ESP32. I changed the code so it showed the temperature on a small screen.",
  "I think it's noise on the button. I'd add a delay after reading it.",
  "The alarm keeps going until someone presses reset.",
  "Each board could put its name in the message. If one gets lost, maybe send it twice.",
  "The dashboard would stop updating for that board, so you'd notice.",
  "I'd print the values over USB and read them in Python with PySerial.",
];

export function mintScript(name: string, answers = STRONG): Line[] {
  const first = name.split(" ")[0] || "there";
  return L([
    ["agent", `Hi ${first}, this is Ava, an AI interviewer from Recorem, about the ${content.title} role at ${content.employer}. This call is recorded and transcribed, and a person reviews every decision. Is now a good time?`],
    ["user", "Yes, now is fine."],
    ...content.blueprint!.competencies.flatMap((k, i): [string, string][] => [["agent", k.question], ["user", answers[i]]]),
    ["agent", "Thank you. A short skills check is next, and a person reviews everything before any decision. Goodbye!"],
  ]);
}

/** The simulated call for any job: this role has its own script. */
export const callScript = (j: Job, name: string, lang: "en" | "es") => (j.id === MINT_JOB_ID ? mintScript(name) : mockScript(j.slug === "custom" ? "cna" : j.slug, name, j.title, j.employer, lang));

const H = 3600_000;
const M = 60_000;

/** Two invented candidates, labelled "sample" on screen: one ready for review, one that needs a closer look. */
export function mintSamples(job: Job, now = Date.now()): { candidates: Candidate[]; audit: AuditEvent[] } {
  const audit: AuditEvent[] = [];
  const make = (name: string, phone: string, hoursAgo: number, answers: string[], marks: number[], words: Pick<CallScore, "summary" | "strengths" | "growth" | "rationale">, picks: number[]) => {
    const c = newCandidate(job, name, phone, "en", true);
    const t0 = now - hoursAgo * H;
    const log = (at: number, actor: string, text: string) => audit.push({ at, actor, text, candidateId: c.id, jobId: job.id });
    const lines = mintScript(name, answers);
    const dur = lines[lines.length - 1].t + 8;
    const overall = Math.round((marks.reduce((a, b) => a + b, 0) / (marks.length * 4)) * 100);
    const qs = job.assessment!.questions;
    const correct = qs.filter((q, i) => q.answerIndex === picks[i]).length;
    c.appliedAt = c.consentAt = t0;
    c.call = { ...emptyCall(), status: "done", startedAt: t0 + M, endedAt: t0 + M + dur * 1000, durationSecs: dur, transcript: lines, summary: "Sample interview (fictional)." };
    c.callScore = {
      by: "mock",
      scores: job.blueprint!.competencies.map((k, i) => ({ competencyId: k.id, name: k.name, score: marks[i], evidence: answers[i], note: "" })),
      overall,
      recommendation: overall >= 75 ? "advance" : "needs_review",
      at: t0 + 10 * M,
      ...words,
    };
    c.scoreStatus = "done";
    c.assessment = { startedAt: t0 + 30 * M, submittedAt: t0 + 35 * M, answers: picks, secs: qs.map((_, i) => 28 + i * 9), tabSwitches: 0, pastes: 0, correct };
    c.stage = "assessment";
    log(t0, "Candidate", `${name} (sample) applied for ${job.title}. Consent to AI call given.`);
    log(t0 + 10 * M, "Recorem AI", `${name} (sample): interview scored ${overall}/100. A person decides.`);
    log(t0 + 35 * M, "Recorem", `${name} (sample) finished the skills check: ${correct}/${qs.length}`);
    return { c, t0, log };
  };

  const right = job.assessment!.questions.map((q) => q.answerIndex);
  const a = make("Alex Moreno", "+12125550181", 26, STRONG, [4, 3, 4, 3, 4, 3], {
    summary: "Explains their own ESP32 project clearly and gives practical answers on debouncing, latched alarms and heartbeats.",
    strengths: ["You explained which part of the project was yours.", "You treat a silent board as offline, not as safe."],
    growth: ["Say more about how you'd test lost and duplicate messages."],
    rationale: "Clear evidence in all six areas, with a real example for the first.",
  }, right);
  a.c.booking = { centre: "Mint Parkway office, Woodside", slot: new Date(a.t0 + 20 * H).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" }), code: "SMINT1", checkedInAt: a.t0 + 20 * H, idPhoto: null };
  a.c.practical = { items: job.assessment!.practical.checklist.map((label) => ({ label, ok: true })), notes: "Built it in one sitting and explained each step. Tested by unplugging a board.", photo: null, assessor: "Sample engineer (fictional)", passed: true, submittedAt: a.t0 + 21 * H };
  a.c.stage = "practical_done";
  a.log(a.t0 + 21 * H, "Interviewer", "Alex Moreno (sample): the hands-on build was scored against the checklist");

  const b = make("Jamie Ford", "+12125550182", 3, PARTIAL, [2, 2, 3, 2, 2, 3], {
    summary: "Has used an ESP32 by following a course. Knows the basics; answers on debouncing and lost messages stayed general.",
    strengths: ["You were honest about what came from a course."],
    growth: ["Explain why a button counts twice before giving the fix.", "Describe how the system would notice a missing board by itself."],
    rationale: "Partial evidence in four of six areas; a person should look before the next step.",
  }, right.map((x, i) => (i === 1 ? (x + 1) % 4 : x)));

  audit.sort((x, y) => y.at - x.at);
  return { candidates: [b.c, a.c], audit };
}
