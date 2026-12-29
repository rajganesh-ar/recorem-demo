import type { Job, Location, Step, StepType } from "./types";

export type Severity = "block" | "warn" | "ok";
export interface Check {
  id: string;
  layer: "Platform red line" | "Law for the location" | "Employer policy";
  severity: Severity;
  text: string;
  fix?: { label: string; add?: StepType; remove?: StepType; before?: StepType; routeToHuman?: boolean };
}

/** Which local rules apply, read from the job's location. */
export const isNyc = (l: string) => /new york city|\bnyc\b|manhattan|brooklyn/i.test(l);
const isTexas = (l: string) => /\bTX\b|texas|dallas|houston|austin|plano|irving|frisco|fort worth|san antonio/i.test(l);
const isIndia = (l: string) => /india|chennai|bengaluru|bangalore|hyderabad|pune|mumbai|delhi|noida|gurugram|gurgaon|kolkata|coimbatore|kochi|ahmedabad|jaipur|madurai/i.test(l);
const isGulf = (l: string) => /dubai|abu dhabi|sharjah|\buae\b|emirates|doha|qatar|riyadh|jeddah|dammam|saudi|muscat|oman|kuwait|manama|bahrain/i.test(l);

const idx = (steps: Step[], t: StepType) => steps.findIndex((s) => s.type === t);
const has = (steps: Step[], t: StepType) => idx(steps, t) >= 0;

/** Illustrative rules only, not legal advice. */
export function runChecks(job: Pick<Job, "slug" | "location" | "assessment">, steps: Step[]): Check[] {
  const out: Check[] = [];
  const push = (c: Check) => out.push(c);

  // ---- Platform red lines (Recorem never allows these)
  if (has(steps, "auto_reject"))
    push({ id: "no-auto-reject", layer: "Platform red line", severity: "block", text: "AI never rejects. Remove “Auto-reject below score”; a named human decides every outcome.", fix: { label: "Remove step", remove: "auto_reject" } });
  const autoBelow = steps.filter((s) => s.config?.ifBelow === "auto_reject");
  if (autoBelow.length)
    push({ id: "no-auto-below", layer: "Platform red line", severity: "block", text: `AI never rejects: “${autoBelow.map((s) => s.name).join("”, “")}” is set to reject below the pass mark. Route those candidates to human review instead.`, fix: { label: "Route to human review", routeToHuman: true } });
  if (has(steps, "ai_call") && (!has(steps, "consent") || idx(steps, "consent") > idx(steps, "ai_call")))
    push({ id: "consent-first", layer: "Platform red line", severity: "block", text: "Consent must come before the AI call. Candidates tick an unticked box; the call discloses AI and recording.", fix: { label: "Add consent first", add: "consent", before: "ai_call" } });
  if (!has(steps, "human_review"))
    push({ id: "human-decides", layer: "Platform red line", severity: "block", text: "A human review step is required before any decision.", fix: { label: "Add human review", add: "human_review", before: "offer" } });
  else if (has(steps, "offer") && idx(steps, "human_review") > idx(steps, "offer"))
    push({ id: "review-before-offer", layer: "Platform red line", severity: "block", text: "Human review must come before the offer." });
  if (has(steps, "background_check") && (!has(steps, "offer") || idx(steps, "background_check") < idx(steps, "offer")))
    push({ id: "bg-after-offer", layer: isNyc(job.location) ? "Law for the location" : "Platform red line", severity: "block", text: isNyc(job.location) ? "NYC Fair Chance Act: criminal history only after a conditional offer." : "Background checks run only after a conditional offer. No criminal pass/fail badge.", fix: { label: "Move after offer", remove: "background_check" } });

  if (!out.some((c) => c.layer === "Platform red line")) {
    push({ id: "rl-ok-1", layer: "Platform red line", severity: "ok", text: "AI never rejects: a named human decides every outcome." });
    push({ id: "rl-ok-2", layer: "Platform red line", severity: "ok", text: "Consent before the AI call; AI and recording disclosed." });
    push({ id: "rl-ok-3", layer: "Platform red line", severity: "ok", text: "No trust score and no criminal pass/fail badge." });
  }

  // ---- Law for the location (illustrative)
  if (isNyc(job.location)) {
    if (has(steps, "ai_call") || has(steps, "assessment")) {
      if (!has(steps, "aedt_notice"))
        push({ id: "nyc-ll144", layer: "Law for the location", severity: "block", text: "NYC Local Law 144: automated tools need a bias audit summary and notice to candidates 10 business days before use.", fix: { label: "Add AEDT notice", add: "aedt_notice", before: "ai_call" } });
      else push({ id: "nyc-ll144-ok", layer: "Law for the location", severity: "ok", text: "NYC LL144 notice and bias-audit summary in place." });
    }
    push({ id: "nyc-salary", layer: "Law for the location", severity: "ok", text: "NYC pay transparency: pay range shown on the posting." });
  } else if (/remote/i.test(job.location) && !isIndia(job.location) && !isGulf(job.location)) {
    push({ id: "remote", layer: "Law for the location", severity: "warn", text: "Remote US: rules follow the candidate's state. Recorem applies the strictest pack (NYC, IL, CO, CA) by default." });
  } else if (isIndia(job.location)) {
    push({ id: "in", layer: "Law for the location", severity: "ok", text: "India: the Digital Personal Data Protection Act needs clear consent and a way to withdraw it. Both are built in." });
    push({ id: "in-pay", layer: "Law for the location", severity: "ok", text: "Pay is shown on the posting, and candidates never pay a fee." });
  } else if (isGulf(job.location)) {
    push({ id: "gcc", layer: "Law for the location", severity: "ok", text: "Gulf: recruitment costs may not be passed to the worker, and personal data needs consent. Both are built in." });
  } else if (!isTexas(job.location)) {
    push({ id: "other", layer: "Law for the location", severity: "warn", text: `Check the local hiring and privacy rules${job.location ? ` for ${job.location}` : ""}. Consent, human review and equal questions are always on.` });
  } else {
    push({ id: "tx", layer: "Law for the location", severity: "ok", text: "Texas: no state AI-hiring statute for private employers; federal EEOC, ADA and FCRA apply." });
    push({ id: "tx-consent", layer: "Law for the location", severity: "ok", text: "Call recording: Texas is one-party consent; Recorem asks everyone anyway." });
  }

  // ---- Employer / job policy
  if (job.slug === "cna") {
    if (!has(steps, "registry_check")) push({ id: "cna-registry", layer: "Employer policy", severity: "block", text: "CNA roles need a Texas Nurse Aide Registry check.", fix: { label: "Add registry check", add: "registry_check", before: "human_review" } });
    else push({ id: "cna-registry-ok", layer: "Employer policy", severity: "ok", text: "Nurse Aide Registry check included." });
  }
  if (job.slug === "electrician") {
    if (!has(steps, "license_check")) push({ id: "tdlr", layer: "Employer policy", severity: "block", text: "Journeyman roles need a TDLR licence check.", fix: { label: "Add TDLR check", add: "license_check", before: "human_review" } });
    else push({ id: "tdlr-ok", layer: "Employer policy", severity: "ok", text: "TDLR licence check included." });
  }
  if (job.slug === "engineer" && has(steps, "practical_centre"))
    push({ id: "eng-centre", layer: "Employer policy", severity: "warn", text: "Engineering roles use an expert interview, not a test-centre practical.", fix: { label: "Swap for expert interview", remove: "practical_centre", add: "expert_interview", before: "human_review" } });
  if (job.slug === "warehouse") {
    push({ id: "ada", layer: "Law for the location", severity: "ok", text: "ADA: physical questions limited to essential job functions, with an accommodation option." });
    push({ id: "es", layer: "Employer policy", severity: "ok", text: "Interview and assessment available in Spanish. Same rubric in both languages." });
  }
  const short = steps.filter((s) => ["assessment", "practical_centre", "expert_interview"].includes(s.type) && (s.config?.deadlineHours ?? 72) < 24);
  if (short.length)
    push({ id: "short-deadline", layer: "Employer policy", severity: "warn", text: `Deadline under 24 hours on “${short.map((s) => s.name).join("”, “")}”. Short deadlines disadvantage shift workers and carers; 72 hours is the default.` });
  if (!has(steps, "ai_call")) push({ id: "no-call", layer: "Employer policy", severity: "warn", text: "No AI phone interview: candidates wait for a human screen (slower)." });

  return out;
}

export const blocking = (c: Check[]) => c.filter((x) => x.severity === "block");

/* ---------------- funnel simulation for 200 applicants (illustrative) */
const PASS: Partial<Record<StepType, number>> = { consent: 0.92, ai_call: 0.62, assessment: 0.7, practical_centre: 0.82, expert_interview: 0.55, registry_check: 0.95, license_check: 0.93, id_check: 0.98, human_review: 0.8, human_interview: 0.6, offer: 0.85, auto_reject: 0.5, aedt_notice: 1 };
const COST: Partial<Record<StepType, number>> = { ai_call: 0.9, assessment: 0.4, practical_centre: 38, expert_interview: 85, registry_check: 0.5, license_check: 0.5, id_check: 2, human_review: 4, human_interview: 40, background_check: 35 };
const DAYS: Partial<Record<StepType, number>> = { consent: 0, aedt_notice: 14, ai_call: 0.1, assessment: 1, practical_centre: 3, expert_interview: 3, registry_check: 0.2, license_check: 0.2, id_check: 0, human_review: 1, human_interview: 3, offer: 1, background_check: 4 };

export function funnel(steps: Step[], applicants = 200) {
  let n = applicants;
  let cost = 0;
  let days = 0;
  const rows = steps.map((s) => {
    const inN = Math.round(n);
    cost += (COST[s.type] ?? 0) * inN;
    days += DAYS[s.type] ?? 0;
    const pm = s.config?.passMark;
    const base = PASS[s.type] ?? 1;
    const rate = pm == null ? base : Math.max(0.15, Math.min(0.98, base * (1 + (60 - pm) / 80)));
    if (s.type !== "background_check") n = n * rate;
    return { id: s.id, name: s.name, in: inN, out: Math.round(n) };
  });
  return { rows, hires: Math.max(0, Math.round(n)), cost: Math.round(cost), days: Math.round(days * 10) / 10 };
}

export function applyFix(steps: Step[], fix: NonNullable<Check["fix"]>, make: (t: StepType) => Step): Step[] {
  let out = steps.slice();
  if (fix.routeToHuman) out = out.map((s) => (s.config?.ifBelow === "auto_reject" ? { ...s, config: { ...s.config, ifBelow: "human_review" } } : s));
  if (fix.remove) {
    const removed = out.find((s) => s.type === fix.remove);
    out = out.filter((s) => s.type !== fix.remove);
    if (removed && fix.remove === "background_check") out.push(removed); // move to the end, after offer
  }
  if (fix.add && !out.some((s) => s.type === fix.add)) {
    const i = fix.before ? out.findIndex((s) => s.type === fix.before) : -1;
    if (i >= 0) out.splice(i, 0, make(fix.add));
    else out.push(make(fix.add));
  }
  return out;
}

export const LOCATIONS: Location[] = ["Dallas, TX", "Fort Worth, TX", "New York City, NY", "Remote, US"];
