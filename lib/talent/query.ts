import { findCity } from "./parse";
import { skillsIn, withoutSkills } from "./skills";
import type { Applicant, Filters } from "./types";

export const NO_FILTERS: Filters = { skills: [], anySkills: [], minYears: null, maxYears: null, region: null, location: null, noticeMax: null, text: null };

/** Kinds of work people ask for by name. Matched against job titles only, never the whole CV. */
export const ROLES = /\b(electrician|welder|plumber|carpenter|technician|machinist|nurse|nursing assistant|medical assistant|caregiver|pharmacist|chef|cook|waiter|receptionist|housekeeper|front office|warehouse|forklift|driver|picker|cashier|accountant|bookkeeper|recruiter|teacher|tester|architect|designer|supervisor)(?:e?s)?\b/i;
/** Turns a plain question into filters, instantly and without AI. */
export function readQuestion(q: string): Filters {
  const f: Filters = { ...NO_FILTERS };
  const sk = skillsIn(q).filter((s, _, all) => s !== "SAP" || !all.some((x) => x.startsWith("SAP ")));
  if (/\bor\b|\beither\b/i.test(q) && sk.length > 1) f.anySkills = sk;
  else f.skills = sk;
  const range = /(\d{1,2})\s*(?:-|–|to|and)\s*(\d{1,2})\s*(?:years?|yrs?)/i.exec(q);
  // Years are kept to one decimal, so "more than 5" starts at 5.1 and "under 5" ends at 4.9. "At least", "5+" and "up to" include the number itself.
  const over = /(?:more than|over|above|greater than|beyond)\s*(\d{1,2})\s*\+?\s*(?:years?|yrs?)/i.exec(q);
  const under = /(?:less than|fewer than|under|below)\s*(\d{1,2})\s*(?:years?|yrs?)/i.exec(q);
  const less = /(?:up to|at most|maximum(?: of)?|no more than)\s*(\d{1,2})\s*(?:years?|yrs?)/i.exec(q);
  const more = /(\d{1,2})\s*\+?\s*(?:or more\s*)?(?:years?|yrs?)/i.exec(q);
  if (range) [f.minYears, f.maxYears] = [+range[1], +range[2]];
  else if (less) f.maxYears = +less[1];
  else if (under) f.maxYears = Math.max(0, (+under[1] * 10 - 1) / 10);
  else if (over) f.minYears = (+over[1] * 10 + 1) / 10;
  else if (more) f.minYears = +more[1];
  f.role = ROLES.exec(withoutSkills(q))?.[1].toLowerCase() ?? null;
  const c = findCity(q);
  if (c) f.location = c.city;
  else if (/\bindia\b/i.test(q)) f.region = "IN";
  else if (/\b(usa|u\.s\.a?\.?|united states|america)\b|\bUS\b/.test(q) || /\bunited states\b/i.test(q)) f.region = "US";
  else if (/\bgulf\b|\bgcc\b/i.test(q)) f.region = "GCC";
  else if (/\bsouth ?east asia\b/i.test(q)) f.region = "SEA";
  const n = /(?:join|start|notice|available)[^.?]*?(\d{1,3})\s*days?/i.exec(q);
  if (n) f.noticeMax = +n[1];
  else if (/\bimmediate/i.test(q)) f.noticeMax = 0;
  return f;
}
export const isEmpty = (f: Filters) => !f.skills.length && !f.anySkills.length && f.minYears === null && f.maxYears === null && !f.region && !f.location && f.noticeMax === null && !f.text && !f.role;

export function search(people: Applicant[], f: Filters): Applicant[] {
  const words = (f.text ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const role = f.role === "nurse" ? "nurs" : f.role;
  return people
    .filter((a) => !role || a.title.toLowerCase().includes(role))
    .filter((a) => f.skills.every((s) => a.skills.includes(s)))
    .filter((a) => !f.anySkills.length || f.anySkills.some((s) => a.skills.includes(s)))
    .filter((a) => f.minYears === null || (a.years ?? -1) >= f.minYears)
    .filter((a) => f.maxYears === null || (a.years !== null && a.years <= f.maxYears))
    .filter((a) => !f.region || a.region === f.region)
    .filter((a) => !f.location || a.location.toLowerCase() === f.location.toLowerCase())
    .filter((a) => f.noticeMax === null || (a.noticeDays !== null && a.noticeDays <= f.noticeMax))
    .filter((a) => {
      if (!words.length) return true;
      const t = `${a.name} ${a.title} ${a.email} ${a.phone} ${a.text}`.toLowerCase();
      return words.every((w) => t.includes(w));
    })
    .sort((a, b) => {
      const want = [...f.skills, ...f.anySkills];
      const r = (x: Applicant) => want.filter((s) => x.recent.includes(s)).length;
      return r(b) - r(a) || (b.years ?? 0) - (a.years ?? 0);
    });
}

export function describe(f: Filters): string {
  const p: string[] = [];
  if (f.role) p.push(`with ${f.role} in their job title`);
  if (f.skills.length) p.push(`with ${f.skills.join(" and ")}`);
  if (f.anySkills.length) p.push(`with ${f.anySkills.join(" or ")}`);
  if (f.minYears !== null && f.maxYears !== null) p.push(`with ${f.minYears} to ${f.maxYears} years' experience`);
  else if (f.minYears !== null) p.push(f.minYears % 1 ? `with more than ${Math.floor(f.minYears)} years' experience` : `with ${f.minYears} or more years' experience`);
  else if (f.maxYears !== null) p.push(f.maxYears % 1 ? `with under ${Math.ceil(f.maxYears)} years' experience` : `with up to ${f.maxYears} years' experience`);
  if (f.location) p.push(`in ${f.location}`);
  if (f.region) p.push(`in ${f.region === "IN" ? "India" : f.region === "US" ? "the US" : f.region === "GCC" ? "the Gulf" : f.region === "SEA" ? "Southeast Asia" : "other countries"}`);
  if (f.noticeMax !== null) p.push(f.noticeMax === 0 ? "who can start immediately" : `who can start within ${f.noticeMax} days`);
  if (f.text) p.push(`matching “${f.text}”`);
  return p.join(", ");
}

export function counts(people: Applicant[]) {
  const by = (get: (a: Applicant) => string[]) => {
    const m = new Map<string, number>();
    for (const a of people) for (const k of get(a)) if (k) m.set(k, (m.get(k) ?? 0) + 1);
    return [...m.entries()].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n);
  };
  const band = (y: number | null) => (y === null ? "Not stated" : y < 2 ? "0–2" : y < 5 ? "2–5" : y < 8 ? "5–8" : y < 12 ? "8–12" : "12+");
  const b = by((a) => [band(a.years)]);
  return { total: people.length, skills: by((a) => a.skills).slice(0, 15), locations: by((a) => [a.location]).slice(0, 10), regions: by((a) => [a.region]), sources: by((a) => [a.source]), years: ["0–2", "2–5", "5–8", "8–12", "12+", "Not stated"].map((name) => ({ name, n: b.find((x) => x.name === name)?.n ?? 0 })) };
}
