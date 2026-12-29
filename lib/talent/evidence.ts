import type { CallScore, Job, Line } from "../types";
import { BANK, NOTICE, START, TEAM } from "./bank";
import { CONSULTING, SAYS } from "./skill-questions";

/* What can be said about an interview without AI: which questions were answered, and how concretely. It never judges how someone speaks. */
const STOP = new Set("the a an and or of to in on for with at by is are was were be it its this that they them their you your we our as from about what how when who which would could should do does did done have has had not no yes so if then than into out up over just very really own part real gives give explains explain example specific clear".split(" "));
const words = (s: string) => s.toLowerCase().match(/[a-z][a-z0-9+#/.-]{2,}/g) ?? [];
const keys = (s: string) => new Set(words(s).filter((w) => !STOP.has(w)).map((w) => w.replace(/(?:ing|ed|es|s)$/, "")));
const FACT = /\b\d+|\b(?:for example|for instance|last (?:week|month|year)|at my (?:last|current|previous)|one (?:time|day|customer|patient|guest)|because|so that|then i|first i)\b/i;
const DID = /\bi (?:\w+ )?(?:did|made|built|led|used|checked|told|asked|called|helped|fixed|cleaned|tested|wrote|set|kept|stopped|moved|started|worked|found|reported|explained|measured|trained|managed|always|usually|would)\b/i;

export function ruleScore(job: Job, transcript: Line[]): CallScore {
  const comps = job.blueprint?.competencies ?? [];
  const said = (i: number) => transcript.filter((l) => l.role === "user" && l.q === i).map((l) => l.text).join(" ");
  const scores = comps.map((c, i) => {
    const a = said(i);
    const n = words(a).length;
    const want = keys(`${c.lookFor} ${c.name}`);
    const hit = [...keys(a)].filter((w) => want.has(w)).length;
    const pts = (n >= 12 ? 1 : 0) + (n >= 30 ? 0.5 : 0) + (FACT.test(a) ? 0.75 : 0) + (DID.test(a) ? 0.5 : 0) + Math.min(1, hit * 0.4);
    const score = !n ? 1 : Math.max(1, Math.min(4, Math.round(1 + pts * 0.85)));
    const quote = a.split(/(?<=[.!?])\s+/).sort((x, y) => Number(FACT.test(y)) + Number(DID.test(y)) - Number(FACT.test(x)) - Number(DID.test(x)) || y.length - x.length)[0] ?? "";
    return { competencyId: c.id, name: c.name, score, evidence: quote.slice(0, 220), note: !n ? "No answer to this question." : score >= 3 ? "Answered with some detail." : "Short or general answer. Worth asking again." };
  });
  const answered = scores.filter((s) => s.evidence).length;
  const overall = scores.length ? Math.round((scores.reduce((a, b) => a + b.score, 0) / (scores.length * 4)) * 100) : 0;
  const best = [...scores].filter((s) => s.score >= 3).sort((a, b) => b.score - a.score).slice(0, 2);
  const thin = scores.filter((s) => s.score <= 2).slice(0, 2);
  return {
    by: "rules", scores, overall,
    summary: answered ? `Answered ${answered} of ${scores.length} questions. ${best.length ? `Most detail on ${best.map((b) => b.name.toLowerCase()).join(" and ")}.` : "The answers were short."} This is a plain check of how much was covered, not an AI score, so read the answers.` : "No questions were answered.",
    strengths: best.length ? best.map((b) => `You gave a clear, detailed answer about ${b.name.toLowerCase()}.`) : ["You took the time to answer."],
    growth: thin.length ? thin.map((b) => `Add a short real example when you talk about ${b.name.toLowerCase()}.`) : ["Keep using real examples like these."],
    recommendation: "needs_review", rationale: "Checked by rules because Recorem AI isn't connected. A person reads every answer.", at: Date.now(), outcome: answered ? "interviewed" : "ended_early",
  };
}

const said = new Map(Object.values(BANK).flatMap((b) => b.comps).concat(CONSULTING, NOTICE, START, TEAM).map((c) => [c.q, c.say]));
/** Answers for questions the bank doesn't know. Never built from the scoring note, or the applicant would read it out. */
const PLAIN = [
  "I did this most weeks in my last job. Once we were short of people, so I planned the work, did the main part myself and checked it with my manager before we finished. It went well.",
  "A good example is from last month. Something wasn't right, so I stopped, checked what had happened, fixed my part and told my supervisor. After that we changed how we did it.",
  "I start by asking what matters most, then I do it step by step and check it at the end. On my last team I also showed two new people how to do it.",
  "I had to do that under time pressure in my last job. I told everyone what I needed, did the urgent part first, and we finished on the same day.",
];
/** So that two simulated people on one job don't say the same thing. The same name always gives the same words. */
const seed = (name: string, i: number) => { let h = 2166136261; for (const x of `${name}|${i}`) h = Math.imul(h ^ x.codePointAt(0)!, 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; };
const pick = <T,>(l: T[], h: number) => l[h % l.length];
const OPEN = ["", "", "Sure. ", "Yes, of course. ", "Good question. ", "Let me think. "];
const CLOSE = ["", "", " That's how I usually handle it.", " I can say more about that if it helps.", " I'd do it the same way again.", " I learned a lot from it."];
const STARTS = [
  "I can start in two weeks, that is my notice period. Day shifts suit me best, and I can do one weekend a month.",
  "I could start on the first of next month. Any shift works for me, as long as I know a week ahead.",
  "My notice period is one month. I prefer mornings, but I can cover evenings when the team is short.",
  "I'm free now, so I could start next Monday. Full time suits me, and weekends are fine.",
  "In about three weeks. I can work days or evenings, but not nights at the moment.",
];
const SKILLED = [
  (x: string) => `I used ${x} for about three years in my last job. On one project I did the main ${x} part myself, tested it with the team, and we finished a week early.`,
  (x: string) => `Most of my work last year needed ${x}. I took over a piece that kept going wrong, found the cause in two days, and we had far fewer complaints after that.`,
  (x: string) => `I learned ${x} on the job and then trained two new people in it. My part was planning the work and checking the result before it went out.`,
  (x: string) => `In my last role I used ${x} every week. Once we had half the usual time, so I did the most important part first and agreed the rest with my manager. It was ready on the day.`,
  (x: string) => `I worked with ${x} in a team of four. I was responsible for my own area from start to finish, and we cut the time it took by about a third.`,
];
const HOLDS = [
  (x: string) => `Yes, my ${x} is current and I can bring it with me. I've used it in my last two jobs, and my manager checked it when I joined.`,
  (x: string) => `Yes, I renewed my ${x} earlier this year. I needed it every day in my last job, and I can send you a copy.`,
  (x: string) => `I do. My ${x} is valid until next year, and I kept it up to date the whole time I was working.`,
];
/** Words for a simulated applicant, for any job. Never used for a real person. */
export function simScript(job: Job, name: string): Line[] {
  const comps = job.blueprint?.competencies ?? [];
  const out: Line[] = [];
  let t = 0;
  const add = (role: Line["role"], text: string, q: number) => {
    out.push({ role, text, t: Math.round(t), q });
    t += 1.5 + text.length / 16;
  };
  add("agent", greeting(job, name), -1);
  add("user", "Yes, I'm ready.", -1);
  comps.forEach((c, i) => {
    add("agent", c.question, i);
    const skill = /where you used (.+?)[.?] What was your part/.exec(c.question)?.[1] ?? /hardest thing you've had to do with (.+?), and how/.exec(c.question)?.[1];
    const held = /^Do you hold (?:a |an )?current (.+?), and/.exec(c.question)?.[1];
    const h = seed(name, i);
    const own = SAYS.get(c.question);
    const known = own ? pick(own, h >>> 8) : said.get(c.question);
    add("user", c.question === START.q ? pick(STARTS, h) : skill ? pick(SKILLED, h)(skill) : held ? pick(HOLDS, h)(held) : pick(OPEN, h >>> 4) + (known ?? PLAIN[(h >>> 12) % PLAIN.length]) + pick(CLOSE, h >>> 20), i);
  });
  add("agent", closing(name), -2);
  return out;
}
const first = (n: string) => n.trim().split(/\s+/)[0] || "there";
export const greeting = (job: Job, name: string) => `Hi ${first(name)}, I'm Ava, an AI interviewer from Recorem. It's good to meet you. We'll talk about the ${job.title} job at ${job.employer}. I have ${job.blueprint?.competencies.length ?? 0} short questions, and you can take your time. Your answers are written down, and a person reads them before any decision. Ready to start?`;
export const closing = (name: string) => `Thank you, ${first(name)}. That's everything from me. A person at Recorem reads what you said before anyone decides. You can see your next step on this page.`;
