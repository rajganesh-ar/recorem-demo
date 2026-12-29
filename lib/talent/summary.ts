import type { Applicant, TJob } from "./types";

/* A short plain summary of any CV, made at once and without AI. It only repeats job-related facts found in the CV. */
const list = (l: string[], n = 4) => (l.length > n ? `${l.slice(0, n).join(", ")} and ${l.length - n} more` : l.length > 1 ? `${l.slice(0, -1).join(", ")} and ${l.at(-1)}` : (l[0] ?? ""));
const notice = (d: number | null) => (d === null ? null : d === 0 ? "Can start at once" : `Notice period ${d} days`);
const yrs = (n: number) => `${n} year${n === 1 ? "" : "s"}`;

export function cvSummary(a: Applicant): { line: string; points: string[] } {
  const best = [...new Set([...a.recent, ...a.skills])];
  const who = `${a.title || "Candidate"}${a.years !== null ? ` with ${a.years === 0 ? "under a year" : yrs(a.years)} of experience` : ""}${a.location ? `, based in ${a.location}` : ""}.`;
  return {
    line: `${who}${best.length ? ` Main skills: ${list(best)}.` : ""}`,
    points: [
      a.degrees.length ? `Education: ${list(a.degrees, 2)}` : "",
      a.certs.length ? `Certificates: ${list(a.certs.map((c) => c.slice(0, 80)), 3)}` : "",
      notice(a.noticeDays) ?? "",
      a.needsReview ?? "",
    ].filter(Boolean),
  };
}

export interface JobFit { line: string; met: string[]; missing: string[]; extra: string[]; years: "ok" | "under" | "unknown"; ask: string[]; notice: string | null }
/** The same CV read against one job: what it shows, what it doesn't, and what to ask about. */
export function jobSummary(a: Applicant, j: TJob): JobFit {
  const met = j.must.filter((s) => a.skills.includes(s));
  const missing = j.must.filter((s) => !a.skills.includes(s));
  const extra = j.nice.filter((s) => a.skills.includes(s));
  const years = a.years === null ? "unknown" : a.years >= j.minYears ? "ok" : "under";
  const ask = [
    ...missing.slice(0, 2).map((s) => `${s} isn't in the CV. Ask if they have used it.`),
    ...(years === "under" ? [`The CV shows ${yrs(a.years!)}; the job asks for ${j.minYears}. Ask about the depth of that work.`] : years === "unknown" && j.minYears ? ["The CV doesn't say how many years. Ask."] : []),
    ...(a.noticeDays === null ? ["No notice period in the CV. Ask when they can start."] : []),
  ].slice(0, 3);
  const line = `${j.must.length ? `Shows ${met.length} of ${j.must.length} must-haves${missing.length ? `; ${list(missing, 2)} ${missing.length === 1 ? "isn't" : "aren't"} mentioned` : ""}` : "No must-have skills are set for this job"}. ${years === "ok" ? (a.years ? `${yrs(a.years)} of experience.` : "No minimum experience needed.") : years === "under" ? `${yrs(a.years!)} of experience, ${j.minYears} asked for.` : "Years of experience not stated."}`;
  return { line, met, missing, extra, years, ask, notice: notice(a.noticeDays) };
}
