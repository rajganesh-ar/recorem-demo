import { simScript } from "./talent/evidence";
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

/** Scripted answers for simulated calls and samples, one per interview question, in order. */
const STRONG = [
  "I finished a diploma in electronics last year. Since then I've been building small ESP32 projects at home and fixing audio gear for a local shop.",
  "I want to work on real boards, not just kits. Mint Parkway builds LED and IoT products and installs them, so I'd see a design all the way through.",
  "I'm patient with faults. On my last board I found a cold solder joint by checking one section at a time instead of guessing.",
  "Voltage is the push between two points, in volts. Current is how much charge flows, in amps. Resistance is how hard it is for current to flow, in ohms.",
  "Voltage equals current times resistance. So 3.3 volts across 330 ohms gives about 10 milliamps.",
  "An LED won't limit its own current. The resistor keeps it at a safe level, so you don't burn out the LED or overload the pin.",
  "In series there's one path, so the current is the same and the voltage is shared. In parallel each branch gets the full voltage and the current splits.",
  "A small current into the base lets a bigger current flow through the load. I use one for a buzzer, with a resistor on the base.",
  "For voltage I pick DC volts and measure across the part with the power on. For continuity I turn the power off and listen for the beep.",
  "It's a general-purpose pin. In code I set it as an input for a button or an output for an LED, and on the ESP32 it's 3.3 volts.",
  "The button goes from the pin to ground. With INPUT_PULLUP it reads high normally and low when pressed, and I debounce it for about 30 milliseconds.",
  "It lets ESP32 boards send short messages straight to each other without a router. You add the other board by its MAC address.",
  "SDA to GPIO 21, SCL to 22, then 3.3 volts and ground. I use the SSD1306 library, and the address is usually 0x3C.",
  "It's serial over two wires, TX to RX each way, with a common ground. Both sides need the same baud rate, like 115200.",
  "I built a greenhouse monitor with two ESP32 boards. My friend did the case; I did the wiring and firmware. It kept resetting, and I traced that to a weak power supply.",
];
const PARTIAL = [
  "I'm studying electronics and I like making things. I've done a few projects from online courses.",
  "I want to learn more about the ESP32 and get some real work experience.",
  "I learn quickly and I work hard.",
  "Voltage is the power supply, current is what flows in the wire, and resistance slows it down.",
  "It's V equals I times R.",
  "So the LED doesn't burn.",
  "Series is one after another. Parallel is side by side.",
  "It turns on when you give it a signal. I've used one but I followed the diagram.",
  "You put the two probes on it and read the voltage. For continuity it makes a beep.",
  "It's a pin you can use for input or output in the code.",
  "I set the pin to INPUT_PULLUP and use digitalRead. I think it gives a one when you press it.",
  "I've heard of it. I think it's a type of Wi-Fi for the ESP32.",
  "You connect SDA and SCL and the power. I used a library from the course.",
  "It's how the board talks to the computer over USB, like the serial monitor.",
  "I followed a course and made a weather station with an ESP32. I changed the code so it showed the temperature on a small screen.",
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
export const callScript = (j: Job, name: string, lang: "en" | "es") => (j.id === MINT_JOB_ID ? mintScript(name) : j.slug === "custom" ? (j.blueprint?.competencies.length ? simScript(j, name) : mockScript("cna", name, j.title, j.employer, lang)) : mockScript(j.slug, name, j.title, j.employer, lang));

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
  const a = make("Alex Moreno", "+12125550181", 26, STRONG, [4, 4, 3, 4, 4, 3, 4, 3, 3, 4, 4, 3, 3, 3, 4], {
    summary: "Explains the basics correctly, with practical examples for the multimeter, the push button and their own ESP32 project.",
    strengths: ["You explained which part of the project was yours.", "You used real values, such as 3.3 volts across 330 ohms."],
    growth: ["Say more about how you'd check that an ESP-NOW message arrived."],
    rationale: "Clear evidence in all 15 areas, with a real project to back it up.",
  }, right);
  a.c.booking = { centre: "Mint Parkway office, Woodside", slot: new Date(a.t0 + 20 * H).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" }), code: "SMINT1", checkedInAt: a.t0 + 20 * H, idPhoto: null };
  a.c.practical = { items: job.assessment!.practical.checklist.map((label) => ({ label, ok: true })), notes: "Built it in one sitting and explained each step. Tested by unplugging a board.", photo: null, assessor: "Sample engineer (fictional)", passed: true, submittedAt: a.t0 + 21 * H };
  a.c.stage = "practical_done";
  a.log(a.t0 + 21 * H, "Interviewer", "Alex Moreno (sample): the hands-on build was scored against the checklist");

  const b = make("Jamie Ford", "+12125550182", 3, PARTIAL, [3, 3, 2, 2, 3, 2, 2, 2, 3, 3, 2, 1, 2, 3, 2], {
    summary: "Has used an ESP32 by following a course. Knows some basics; answers on transistors and ESP-NOW stayed general, and the push button reading was the wrong way round.",
    strengths: ["You were honest about what came from a course."],
    growth: ["Check what INPUT_PULLUP reads when the button is pressed.", "Read up on what ESP-NOW does without a router."],
    rationale: "Partial evidence in most areas; a person should look before the next step.",
  }, right.map((x, i) => (i === 1 ? (x + 1) % 4 : x)));

  audit.sort((x, y) => y.at - x.at);
  return { candidates: [b.c, a.c], audit };
}
