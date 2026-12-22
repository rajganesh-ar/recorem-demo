import type { AiFinding, AssistPart, Job } from "./types";
import { runChecks } from "./rules";

/** Topics an interview or test must never ask about (US equal-opportunity rules and Recorem's own red lines). Illustrative, not legal advice. */
const PROTECTED: [RegExp, string][] = [
  [/\b(how old|your age|date of birth|year you graduated|retire)/i, "age"],
  [/\b(pregnan|children|kids|childcare|married|marital|spouse|family plans)/i, "family or pregnancy"],
  [/\b(disab|medical condition|health condition|medication|illness|injur(y|ies) in the past|workers'? comp)/i, "health or disability"],
  [/\b(religio|church|mosque|temple|pray|sabbath)/i, "religion"],
  [/\b(where were you born|nationality|citizen(ship)?|immigra|native (language|speaker)|your accent|ethnic|race\b|origin)/i, "national origin or ethnicity"],
  [/\b(arrest|criminal record|convicted|felony)/i, "criminal history (only after a conditional offer)"],
  [/\b(gender|sexual|boyfriend|girlfriend)/i, "sex or gender"],
];
/** True when a question asks about a protected characteristic (used to refuse it, never to score). */
export const protectedTopic = (text: string) => PROTECTED.some(([re]) => re.test(text)) || /\b(how old|age|religion|pregnant|disabled|health|ethnicity|nationality|married|accent)\b/i.test(text);
const SUBJECTIVE = /\b(attitude|personality|seems|confident|friendly face|culture fit|energy|vibe|attractive|well[- ]groomed)\b/i;

const words = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;

function scan(where: string, text: string, out: AiFinding[]) {
  for (const [re, topic] of PROTECTED)
    if (re.test(text)) out.push({ level: "fix", where, issue: `Touches a protected topic (${topic}).`, fix: "Ask only about the job's essential tasks, “with or without reasonable accommodation”.", source: "rules" });
}

/** Instant rule-based checks. Recorem AI adds its own review on top when it is connected. */
export function ruleFindings(job: Job, part: AssistPart): AiFinding[] {
  const out: AiFinding[] = [];
  if (part === "details") {
    if (!job.title.trim() || job.title === "New job") out.push({ level: "fix", where: "Title", issue: "The job has no real title yet.", fix: "Use the title candidates search for, e.g. “Certified Nursing Assistant”.", source: "rules" });
    if (!job.employer.trim()) out.push({ level: "fix", where: "Employer", issue: "No employer name.", fix: "Add the hiring company's name.", source: "rules" });
    if (!/\$\s?\d/.test(job.pay)) out.push({ level: job.location === "New York City, NY" ? "fix" : "improve", where: "Pay", issue: job.location === "New York City, NY" ? "NYC requires a pay range on job ads." : "No pay range. Ads with pay get more applicants.", fix: "Add a range, e.g. “$19–22/h”.", source: "rules" });
    if (words(job.jd) < 40) out.push({ level: "improve", where: "Job description", issue: "The description is very short.", fix: "Add the main duties, the schedule and must-have requirements.", source: "rules" });
    scan("Job description", job.jd, out);
    if (/\b(young|energetic|digital native|recent graduate|native english)\b/i.test(job.jd)) out.push({ level: "fix", where: "Job description", issue: "Wording can put off older or non-native applicants.", fix: "Describe the work, not the person (e.g. “comfortable with new software”).", source: "rules" });
    if (/\b(rockstar|ninja|guru|he will|his duties)\b/i.test(job.jd)) out.push({ level: "improve", where: "Job description", issue: "Gendered or jargon wording.", fix: "Use plain, neutral wording (“you will…”).", source: "rules" });
  }
  if (part === "workflow") {
    for (const c of runChecks(job, job.steps)) if (c.severity === "block" || c.severity === "warn") out.push({ level: c.severity === "block" ? "fix" : "improve", where: c.layer, issue: c.text, fix: c.fix?.label ?? "See the checks panel.", source: "rules" });
    if (!job.steps.some((s) => s.type === "ai_call") && !job.steps.some((s) => s.type === "human_interview")) out.push({ level: "improve", where: "Workflow", issue: "No interview step.", fix: "Add the Recorem AI phone interview or a human interview.", source: "rules" });
  }
  if (part === "interview") {
    const comps = job.blueprint?.competencies ?? [];
    if (comps.length < 4) out.push({ level: "improve", where: "Phone interview", issue: `Only ${comps.length} interview area${comps.length === 1 ? "" : "s"}.`, fix: "Use 5–6 areas so the score rests on enough evidence.", source: "rules" });
    const mins = job.blueprint?.minutes ?? 7, fits = Math.max(8, Math.round(mins * 1.25));
    if (comps.length > fits) out.push({ level: "improve", where: "Phone interview", issue: `More than ${fits} questions will not fit in a ${mins}-minute call.`, fix: "Keep the ones that matter most.", source: "rules" });
    const seen = new Set<string>();
    comps.forEach((c, i) => {
      const w = `Question ${i + 1}`;
      if (!c.question.trim()) out.push({ level: "fix", where: w, issue: "The question is empty.", fix: "Write what Ava should ask.", source: "rules" });
      if (!c.lookFor.trim()) out.push({ level: "fix", where: w, issue: "No “strong answer” guide, so it can't be scored fairly.", fix: "Describe what a strong answer shows.", source: "rules" });
      if (words(c.question) > 35) out.push({ level: "improve", where: w, issue: "Long for a spoken question.", fix: "Keep it to one sentence Ava can say in about 10 seconds.", source: "rules" });
      if ((c.question.match(/\?/g) ?? []).length > 1) out.push({ level: "improve", where: w, issue: "Asks two questions at once.", fix: "Split it, or keep the more important one.", source: "rules" });
      if (/^(do|did|are|have|can|is|would) you\b/i.test(c.question.trim())) out.push({ level: "improve", where: w, issue: "A yes/no question gives little evidence.", fix: "Ask for an example: “Tell me about a time…”.", source: "rules" });
      if (SUBJECTIVE.test(c.lookFor)) out.push({ level: "fix", where: w, issue: "The guide scores personality, not job skills.", fix: "Describe observable things the candidate says or does.", source: "rules" });
      const k = c.name.trim().toLowerCase();
      if (k && seen.has(k)) out.push({ level: "improve", where: w, issue: `“${c.name}” appears twice.`, fix: "Merge or rename one.", source: "rules" });
      seen.add(k);
      scan(w, `${c.question} ${c.lookFor}`, out);
    });
  }
  if (part === "assessment") {
    const a = job.assessment;
    const qs = a?.questions ?? [];
    const comps = new Set((job.blueprint?.competencies ?? []).map((c) => c.name.toLowerCase()));
    if (!qs.length && !a?.practical.checklist.length && !a?.coding) out.push({ level: "fix", where: "Skills check", issue: "There are no questions and no hands-on checklist.", fix: "Add at least 3 scenario questions or a practical checklist.", source: "rules" });
    qs.forEach((q, i) => {
      const w = `Skills question ${i + 1}`;
      if (!q.prompt.trim()) out.push({ level: "fix", where: w, issue: "The question is empty.", fix: "Write a short work scenario.", source: "rules" });
      const opts = q.options.map((o) => o.trim()).filter(Boolean);
      if (opts.length !== 4) out.push({ level: "fix", where: w, issue: `${opts.length} answer options.`, fix: "Use exactly 4 options.", source: "rules" });
      if (new Set(opts.map((o) => o.toLowerCase())).size !== opts.length) out.push({ level: "fix", where: w, issue: "Two options are the same.", fix: "Make each option different.", source: "rules" });
      if (q.answerIndex < 0 || q.answerIndex >= q.options.length || !q.options[q.answerIndex]?.trim()) out.push({ level: "fix", where: w, issue: "No correct answer is marked.", fix: "Mark the best option.", source: "rules" });
      if (/\b(all|none) of the above\b/i.test(opts.join(" "))) out.push({ level: "improve", where: w, issue: "“All/None of the above” tests test-taking, not the job.", fix: "Replace it with a realistic wrong choice.", source: "rules" });
      const right = q.options[q.answerIndex] ?? "";
      const others = q.options.filter((_, k) => k !== q.answerIndex);
      if (others.length && right.length > 1.8 * Math.max(...others.map((o) => o.length))) out.push({ level: "improve", where: w, issue: "The right answer is much longer than the others, which gives it away.", fix: "Make the options a similar length.", source: "rules" });
      if (!q.why.trim()) out.push({ level: "improve", where: w, issue: "No explanation of why the answer is right.", fix: "Add one line; candidates see it in their feedback.", source: "rules" });
      if (comps.size && q.competency && !comps.has(q.competency.toLowerCase())) out.push({ level: "improve", where: w, issue: `Tagged “${q.competency}”, which isn't an interview area.`, fix: "Tag it with one of the interview areas so the evidence lines up.", source: "rules" });
      if (words(q.prompt) > 60) out.push({ level: "improve", where: w, issue: "Long to read on a phone.", fix: "Aim for an 8th-grade reading level, under 40 words.", source: "rules" });
      scan(w, `${q.prompt} ${q.options.join(" ")}`, out);
    });
    a?.practical.checklist.forEach((c, i) => {
      if (SUBJECTIVE.test(c)) out.push({ level: "fix", where: `Practical item ${i + 1}`, issue: "Not something an assessor can observe.", fix: "Describe an action: “Checks the ID band before giving care”.", source: "rules" });
      scan(`Practical item ${i + 1}`, c, out);
    });
  }
  return out;
}
