import { findSkills } from "./skills";
import type { Applicant, Region } from "./types";

/* Reads a CV in a few milliseconds, with no outside service. */
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
const IN_PHONE = /(?:\+?91[\s-]*)?(?<!\d)[6-9]\d{4}[\s-]?\d{5}(?!\d)/;
const US_PHONE = /(?:\+?1[\s.-]*)?(?<!\d)\(?[2-9]\d{2}\)?[\s.-]\d{3}[\s.-]\d{4}(?!\d)/;
const ANY_PHONE = /\+\d[\d\s().-]{8,16}\d/;

const IN_CITY = ["Bengaluru", "Bangalore", "Chennai", "Hyderabad", "Pune", "Mumbai", "Navi Mumbai", "Thane", "Delhi", "New Delhi", "Noida", "Greater Noida", "Gurgaon", "Gurugram", "Kolkata", "Ahmedabad", "Coimbatore", "Kochi", "Trivandrum", "Thiruvananthapuram", "Madurai", "Vijayawada", "Visakhapatnam", "Vizag", "Nagpur", "Indore", "Jaipur", "Bhubaneswar", "Lucknow", "Chandigarh", "Mysore", "Mysuru", "Trichy", "Tiruchirappalli", "Salem", "Nashik", "Vadodara", "Surat", "Bhopal", "Mangalore"];
const US_CITY = ["New York", "Jersey City", "Dallas", "Austin", "Houston", "San Antonio", "Atlanta", "Chicago", "Boston", "Seattle", "San Francisco", "San Jose", "Los Angeles", "San Diego", "Phoenix", "Denver", "Charlotte", "Raleigh", "Tampa", "Miami", "Philadelphia", "Columbus", "Detroit", "Minneapolis", "Washington, DC", "Irving", "Plano", "Frisco"];
const GCC_CITY = ["Dubai", "Abu Dhabi", "Sharjah", "Riyadh", "Jeddah", "Dammam", "Doha", "Muscat", "Kuwait City", "Manama"];
const SEA_CITY = ["Singapore", "Kuala Lumpur", "Manila", "Cebu", "Jakarta", "Ho Chi Minh City", "Hanoi", "Bangkok"];
const NORMAL: Record<string, string> = { Bangalore: "Bengaluru", Gurgaon: "Gurugram", Vizag: "Visakhapatnam", Mysore: "Mysuru", Trivandrum: "Thiruvananthapuram", Trichy: "Tiruchirappalli", "New Delhi": "Delhi" };
export const cityRx = (c: string) => new RegExp(`\\b${c.replace(/[.,]/g, "\\$&")}\\b`, "i");
const CITY: [string, Region, RegExp][] = [...IN_CITY.map((c) => [c, "IN", cityRx(c)] as [string, Region, RegExp]), ...US_CITY.map((c) => [c, "US", cityRx(c)] as [string, Region, RegExp]), ...GCC_CITY.map((c) => [c, "GCC", cityRx(c)] as [string, Region, RegExp]), ...SEA_CITY.map((c) => [c, "SEA", cityRx(c)] as [string, Region, RegExp])];
export const findCity = (t: string) => {
  let best: { city: string; region: Region; i: number } | null = null;
  for (const [c, region, rx] of CITY) {
    const i = t.search(rx);
    if (i >= 0 && (!best || i < best.i || (i === best.i && c.length > best.city.length))) best = { city: NORMAL[c] ?? c, region, i };
  }
  return best;
};

const ROLE = /\b(engineer|developer|consultant|architect|analyst|manager|lead|administrator|admin|tester|designer|scientist|specialist|programmer|recruiter|accountant|coordinator|executive|director|officer|intern|trainee|associate|sde|qa|devops|scrum master|nurse|nursing assistant|medical assistant|technician|electrician|welder|plumber|carpenter|foreman|supervisor|operator|driver|chef|cook|housekeeper|receptionist|cashier|storekeeper|teacher|machinist|steward)\b/i;
const HEAD = /^(curriculum vitae|resume|cv|profile|summary|career|objective|professional|contact|personal|experience|education|skills|technical|about|name|email|e-mail|phone|mobile|address|page|b\.?\s?tech|b\.?\s?e\b|m\.?\s?tech|bachelor|master|diploma|university|college|institute|school)\b/i;
const title = (s: string) => s.toLowerCase().replace(/(^|[\s.'-])([a-z])/g, (_, a, b) => a + b.toUpperCase());

function nameFrom(text: string, file: string): string {
  const n = /^Naukri_([A-Za-z.]+)\[/.exec(file);
  if (n && !ROLE.test(n[1]) && !/architect|solution|developer|consultant|engineer/i.test(n[1])) return title(n[1].replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Z]{3,})([A-Z][a-z])/g, "$1 $2"));
  const flat = (x: string) => x.toLowerCase().replace(/[^a-z]/g, "");
  const known = flat(file) + " " + flat(EMAIL.exec(text)?.[0].split("@")[0] ?? "");
  const lines: string[] = [];
  for (const raw of text.split("\n").slice(0, 14)) {
    const l = raw.replace(/^(name|candidate name)\s*[:\-–]\s*/i, "").replace(EMAIL, "").replace(/[|,].*$/, "").replace(/\(.*?\)/g, "").trim();
    if (l.length < 4 || l.length > 40 || HEAD.test(l) || ROLE.test(l) || /\d|[@:/]/.test(l)) continue;
    const w = l.split(/\s+/);
    if (w.length <= 5 && !/^(?:i|my|to|a|an|the|with|for|and|in|of|on|at|as|is|are|by|who|seeking|combine|adept|expert)$/im.test(w.join("\n")) && w.every((x) => /^[A-Za-z.'’-]+$/.test(x)) && findSkills(l).length === 0 && !findCity(l)) lines.push(l);
  }
  // Best: a line at the top that also appears in the file name or the email address.
  const sure = lines.find((l) => l.split(/[\s.]+/).some((w) => w.length >= 4 && known.includes(flat(w))));
  if (sure) return title(sure);
  const f = file.replace(/\.(pdf|docx?|txt)/gi, "").replace(/SAP|FICO|ABAP|HANA|MM(?![a-z])|SD(?![a-z])|Certified|Consultant|Developer|Engineer|Architect|Resume/g, " ").replace(/\(\d+\)|\[.*?\]/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_\-.+]+/g, " ").replace(/\b(naukri|shine|resume|cv|updated?|final|new|profile|dice|highlighted|nameonly|name only|m|\d+\w*)\b/gi, " ").replace(/\s+/g, " ").trim();
  if (f && !ROLE.test(f) && !findSkills(f).length && /^[A-Za-z ]{4,40}$/.test(f)) return title(f.split(" ").slice(0, 4).join(" "));
  return title(lines[0] ?? f.split(" ").slice(0, 3).join(" ")) || "Name not found";
}

function yearsFrom(text: string, file: string): number | null {
  const n = /\[(\d{1,2})y_(\d{1,2})m\]/.exec(file);
  if (n) return Math.round((+n[1] + +n[2] / 12) * 10) / 10;
  const vals: { v: number; i: number }[] = [];
  const rx = /(\d{1,2}(?:\.\d{1,2})?)\s*\+?\s*(?:years?|yrs?)(?:'s?|’s?)?\s*(?:and\s*\d+\s*months?\s*)?(?:\S+\s+){0,4}?(?:experience|exp\b|expertise|in\b|as\b)|experience\s*(?:of|:|-)?\s*(?:over|about|around)?\s*(\d{1,2}(?:\.\d{1,2})?)\s*\+?\s*(?:years?|yrs?)/gi;
  for (let m = rx.exec(text); m; m = rx.exec(text)) {
    const v = parseFloat(m[1] ?? m[2]);
    if (v > 0 && v <= 45) vals.push({ v, i: m.index });
  }
  const top = vals.filter((x) => x.i < 2500);
  if (top.length) return Math.max(...top.map((x) => x.v));
  // Otherwise count from the earliest year in the work-history section.
  const at = text.search(/\b(work|professional|employment|career)?\s*(experience|history)\b/i);
  const now = new Date().getFullYear();
  const spans = [...(at >= 0 ? text.slice(at) : "").matchAll(/\b(20[0-2]\d|19[89]\d)\b\s*(?:-|–|—|to|till)\s*(?:[A-Za-z]{3,9}\.?\s*'?)?(20[0-2]\d|present|current|now|till|date)/gi)].map((m) => +m[1]).filter((y) => y <= now);
  return spans.length ? Math.min(45, now - Math.min(...spans)) : null;
}

const tidyTitle = (s: string) => s.replace(/\s+/g, " ").replace(/\b(contact|phone|mobile|email)\b.*$/i, "").replace(/[,(–-]*\s*(?:\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b|\d{1,2}\/\d{4}|\b(?:19|20)\d\d\b|\d{6,}).*$/i, "").replace(/^[^A-Za-z.]+|[\s,;:()–-]+$/g, "").trim();
function titleFrom(text: string, file: string): string {
  const t = tidyTitle(rawTitle(text, file));
  return ROLE.test(t) ? t : "";
}
function rawTitle(text: string, file: string): string {
  for (const raw of text.split("\n").slice(0, 30)) {
    for (const part of raw.split(/[|•·–]|\s-\s/)) {
      const l = part.replace(/^(designation|role|title|current role|position)\s*[:\-]\s*/i, "").replace(EMAIL, "").trim();
      if (l.length >= 6 && l.length <= 60 && ROLE.test(l) && !/[.;:]$/.test(l) && l.split(/\s+/).length <= 8 && !/\b(experience|responsib|years?|worked|working|looking|seeking|skills|with|and)\b/i.test(l)) return l === l.toUpperCase() ? title(l) : l;
    }
  }
  const m = /\b((?:[A-Z][\w/+.#]*\s+){0,3}(?:Engineer|Developer|Consultant|Architect|Analyst|Administrator|Manager|Lead|Tester|Designer|Scientist|Technician|Electrician|Welder|Nurse|Chef|Driver|Supervisor|Operator))\b/.exec(text.slice(0, 4000).replace(/\n/g, " . ") + " . " + file);
  return m ? m[1].trim() : "";
}

const DEG: [string, RegExp][] = [["PhD", /\bph\.?\s?d\b/i], ["MBA", /\bmba\b/i], ["Master's", /\bm\.?\s?tech\b|\bm\.?\s?sc\b|\bm\.e\b|\bmca\b|\bmaster(?:'s|s)?\s+(?:of|in|degree)/i], ["Bachelor's", /\bb\.?\s?tech\b|\bb\.?\s?sc\b|\bb\.e\b|\bbca\b|\bb\.?\s?com\b|\bbachelor/i], ["Diploma", /\bdiploma\b/i]];

export function parseCv(text: string, file: string): Omit<Applicant, "id" | "source" | "at" | "versions" | "consentTraining" | "consentNote"> {
  const found = findSkills(text);
  // "SAP" adds nothing when a specific SAP module is present.
  const skills = found.map((x) => x.name).filter((s) => s !== "SAP" || !found.some((x) => x.name.startsWith("SAP "))).slice(0, 40);
  const head = text.slice(0, Math.max(1200, Math.round(text.length * 0.35)));
  const inHead = new Set(findSkills(head).map((x) => x.name));
  const inP = IN_PHONE.exec(text);
  const usP = US_PHONE.exec(text.slice(0, 3000));
  const city = findCity(text.slice(0, 1200)) ?? findCity(text.slice(-900)) ?? findCity(text);
  const phone = (usP && (!inP || usP.index < inP.index) ? usP[0] : (inP?.[0] ?? ANY_PHONE.exec(text)?.[0] ?? "")).trim();
  const abroad: Region | null = /\+\s?(?:971|966|974|968|965|973)[\s\d-]/.test(text.slice(0, 3000)) ? "GCC" : /\+\s?(?:65|60|63|62|84|66)[\s-]?\d/.test(text.slice(0, 3000)) ? "SEA" : null;
  const region: Region = abroad ?? (usP && phone === usP[0].trim() ? "US" : inP ? "IN" : (city?.region ?? "Other"));
  const nm = /notice(?:\s*period)?\s*[:\-–]?\s*(?:is\s*)?(immediate|\d{1,3})\s*(days?|months?)?/i.exec(text);
  const notice = nm ? (/imm/i.test(nm[1]) ? 0 : +nm[1] * (/month/i.test(nm[2] ?? "") ? 30 : 1)) : /immediate(?:ly)?\s+(?:joiner|available)/i.test(text) ? 0 : null;
  const certs = [...new Set([...text.matchAll(/\b(?:AWS Certified[^\n,.;|•]{0,50}|Microsoft Certified[^\n,.;|•]{0,50}|SAP Certified[^\n,.;|•]{0,60}|Certified Scrum ?Master|CSM|PMP|CCNA|CCNP|CISSP|ISTQB|ITIL(?: v?\d)?|AZ-\d{3}|DP-\d{3}|CKA|Salesforce Certified[^\n,.;|•]{0,50}|EPA 608|OSHA (?:10|30)|AWS D1\.1|BLS|CPR|HACCP|ServSafe|NEBOSH|IOSH)\b/gi)].map((m) => m[0].trim()))].slice(0, 8);
  return {
    name: nameFrom(text, file),
    email: (EMAIL.exec(text)?.[0] ?? "").toLowerCase(),
    phone,
    region,
    location: city && (region === "Other" || city.region === region) ? city.city : "",
    title: titleFrom(text, file),
    years: yearsFrom(text, file),
    skills,
    recent: skills.filter((s) => inHead.has(s)),
    degrees: DEG.filter(([, r]) => r.test(text)).map(([d]) => d).slice(0, 3),
    certs,
    noticeDays: notice !== null && notice <= 180 ? notice : null,
    text,
    file,
  };
}

/** Is this a CV, a job description, or something that shouldn't be in the pool at all? */
export function classify(text: string, file: string): "cv" | "jd" | "other" | "scan" {
  if (/(?:^|[^a-z])(biopsy|tender|catalogue|invoice|presentation|process flow|exp\.? ?letter|experience letter|selection letter|logo|patholog)/i.test(file)) return "other";
  if (text.trim().length < 200) return "scan";
  const t = text.slice(0, 6000);
  const contact = EMAIL.test(t) || IN_PHONE.test(t) || US_PHONE.test(t);
  const jd = [/\bjob (?:title|description|summary|location)\b/i, /\b(?:we are|we're) (?:looking|seeking|hiring)\b/i, /\b(?:key |roles? (?:and|&) )?responsibilities\b/i, /\b(?:required|preferred|mandatory) (?:skills|qualifications|experience)\b/i, /\bnice to have\b/i, /\b(?:the ideal candidate|you will)\b/i].filter((r) => r.test(t)).length;
  if (jd >= 3 && !contact) return "jd";
  if (/^(jd[_\s-]|job tit)/i.test(file) && jd >= 1) return "jd";
  const cv = [/\bexperience\b/i, /\beducation|qualification|academic/i, /\bskills?\b/i, /\bprojects?\b/i, /\b(?:summary|objective|profile)\b/i, /\bcertificat/i, /\bresponsibilit/i, /\bemploy/i].filter((r) => r.test(text)).length;
  if (/^naukri_|resume|(?:^|[^a-z])cv(?:[^a-z]|$)/i.test(file) && cv >= 1) return "cv";
  return cv >= 3 || (cv >= 2 && contact) ? "cv" : "other";
}

/** A pasted description without what it calls optional: a "Nice to have" list, or a sentence saying "... is a plus". */
function neededPart(text: string) {
  const out: string[] = [];
  let on = false;
  for (const l of text.split("\n").map((x) => x.trim())) {
    const head = l.replace(/^[#*•\-\s]+/, "");
    if (/^(nice[- ]to[- ]haves?|good to have|preferred|desirable|desired|bonus|optional)\b/i.test(head)) on = true;
    else if (on && l && !/^[-*•·▪o–]\s/.test(l) && (/:$/.test(l) || (l.length < 60 && /^(must|required?|requirements?|responsibilit|what (you|we)|about|who|benefits?|pay|salary|location|skills|qualifications?|duties|how to|we (offer|give)|why|key)\b/i.test(head)))) on = false;
    if (!on) out.push(l.split(/(?<=[.;!])\s+/).filter((x) => !/\b(is|are|would be) (a|an added|an) (plus|bonus|advantage)\b/i.test(x)).join(" "));
  }
  return out.join("\n");
}
const MONEY = /(?:(?:US|A|S)?\$|₹|£|€|\b(?:AED|QAR|SAR|OMR|KWD|BHD|INR|USD|SGD|GBP|EUR|Rs\.?)\s?)\s?\d[\d,.]*\s?(?:k|LPA|lakhs?)?(?:\s*(?:-|–|to)\s*(?:(?:US|A|S)?\$|₹|£|€|AED|QAR|SAR|OMR|KWD|BHD|INR|USD|SGD|GBP|EUR|Rs\.?)?\s?\d[\d,.]*\s?(?:k|LPA|lakhs?)?)?(?:\s*(?:an?|per|\/)\s?(?:hour|hr|month|year|annum|week|day))?/i;

export function parseJd(text: string, file = "") {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const lab = /^\s*(?:job title|position|role)\s*[:\-–|]\s*([^\n|]{4,80})/im.exec(text)?.[1]?.replace(/^job description:\s*/i, "").trim();
  const fromFile = file.replace(/\.\w+$/, "").replace(/\(\d+\)|^(jd[_\s-]*|job titl?e?\s*)/gi, " ").replace(/\(.*?\)|_/g, " ").replace(/\s+/g, " ").trim();
  const h = /\b(?:need|needs|looking for|hiring|seeking|recruiting)\s+(?:an?\s+|\d+\s+)?([A-Za-z][A-Za-z \/-]{2,40}?)(?=\s+(?:in|for|with|who|to|at|on)\b|[.,\n]|$)/i.exec(text)?.[1]?.trim();
  const hiring = h && h[0].toUpperCase() + h.slice(1);
  const t = lab || lines.slice(0, 6).find((l) => ROLE.test(l) && l.length < 80) || hiring || fromFile || "New job";
  const sk = findSkills(text).filter((s, _, all) => s.name !== "SAP" || !all.some((x) => x.name.startsWith("SAP ")));
  const inTitle = findSkills(t).map((s) => s.name);
  const ordered = [...sk.filter((s) => inTitle.includes(s.name)), ...sk.filter((s) => !inTitle.includes(s.name))].map((s) => s.name);
  const y = /(\d{1,2})\s*(?:\+|-|–|to)?\s*(?:\d{1,2})?\s*\+?\s*(?:years?|yrs?)/i.exec(text) ?? /(\d{1,2})\s*(?:-|–|to)\s*\d{1,2}\s*(?:years?|yrs?)/i.exec(file);
  const need = new Set(findSkills(neededPart(text)).map((s) => s.name));
  const must = ordered.filter((s) => need.has(s) || inTitle.includes(s));
  const nice = ordered.filter((s) => !must.includes(s));
  const said = (r: RegExp) => r.exec(text)?.[1]?.replace(/\s*\([^)]*\)?\s*$/, "").trim() ?? "";
  const pay = said(/^[\s*#•-]*(?:pay|pay range|salary|salary range|compensation|ctc|wages?|hourly rate|rate)\s*[:|–-]\s*([^\n|]{2,60})/im);
  const kind = /\bintern(ship)?\b/i.test(t) ? "Internship" : /\bpart[- ]time\b/i.test(text) ? "Part time" : /\b(contract (role|position|job)|contract to hire|(type|employment)\s*:\s*contract)\b/i.test(text) ? "Contract" : /\bfull[- ]time\b/i.test(text) ? "Full time" : "";
  return { title: t.replace(/^[#*_\s]+|[*_\s]+$/g, "").replace(/^job description:\s*/i, "").slice(0, 80), must: must.slice(0, 5), nice: [...must.slice(5), ...nice].slice(0, 7), minYears: y ? Math.min(20, +y[1]) : 0, location: said(/^[\s*#•-]*(?:job location|work location|location|place|city)\s*[:|–-]\s*([^\n|]{2,80})/im).replace(/,?\s+(with|plus|including)\b.*$/i, "") || (findCity(text)?.city ?? ""), pay: /\d/.test(pay) ? pay : (MONEY.exec(text)?.[0].trim() ?? ""), kind };
}

const COMMON = /^(naukri|shine|dice|resume|profile|updated?|latest|final|highlighted|nameonly|name|only|senior|junior|years?|yrs|month|india|software|data|cloud|core|full|stack|test|testing|automation|security|network|support|services?|solutions?|technical|functional|project|business|system|systems|finance|sales|info|mail|email|work|jobs?|consulting|copy|word|with|exp|experience|hana|oracle|server|integration|platform|digital|science|computer|technology|application|applications|development|management|operations|process|quality|product|program|delivery|global|professional|certified|current|the|and|for|competenc(?:y|ies)|key|highlights|overview|synopsis|immediate|joiner|limited|ltd|pvt|private|technologies|consultancy)$/i;
/** Removes identity and protected details before anything is scored, reviewed by AI or exported for training. */
export function redact(a: Pick<Applicant, "text" | "name" | "file" | "email">): string {
  // The name can be read wrongly, so the file name and email address are used as well.
  const plain = (s: string) => s.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Z]{2,})([A-Z][a-z])/g, "$1 $2").split(/[^A-Za-z]+/);
  const extra = [...plain(a.file.replace(/\.\w+$/, "")), ...plain(a.email.split("@")[0])].filter((w) => w.length > 3 && !COMMON.test(w) && !ROLE.test(w) && !findSkills(w).length && !findCity(w));
  // Any short line of plain words at the very top is treated as a name.
  const top = a.text.split("\n").filter((l) => l.trim()).slice(0, 6).map((l) => l.split(/[|,•]/)[0].trim()).filter((l) => l.length >= 4 && l.length <= 40 && /^[A-Za-z.'’ -]+$/.test(l) && l.split(/\s+/).length <= 5 && !HEAD.test(l) && !ROLE.test(l) && !findSkills(l).length && !findCity(l));
  for (const l of top) extra.push(...l.split(/[\s.]+/).filter((w) => w.length > 2 && !COMMON.test(w)));
  const names = [...new Set([...a.name.split(/[\s.]+/).filter((w) => w.length > 2 && !COMMON.test(w) && !ROLE.test(w) && !findSkills(w).length), ...extra].map((w) => w.toLowerCase()))].sort((x, y) => y.length - x.length);
  let t = a.text;
  t = t.split("\n").filter((l) => !/\b(date of birth|d\.?o\.?b\b|birth ?date|age\s*[:\-]|gender|sex\s*[:\-]|marital|father|mother'?s? name|husband|spouse|religion|caste|nationality|passport|aadha?ar|pan (?:no|card|number)|blood group|permanent address|present address|address\s*[:\-]|visa status|languages? known)/i.test(l)).join("\n");
  t = t.replace(new RegExp(EMAIL.source, "g"), "[email]").replace(/https?:\/\/\S+|\b(?:www\.|linkedin\.com|github\.com)\S*/gi, "[link]").replace(/\+?\d[\d\s().-]{8,15}\d/g, (m) => (/^(?:19|20)\d\d\s*[-–.]\s*(?:19|20)\d\d$/.test(m.trim()) ? m : "[phone]"));
  if (names.length) t = t.replace(new RegExp(`(?<![a-z])(?:${names.join("|")})(?![a-z])`, "gi"), "[name]");
  return t.replace(/(?:\[name\]\s*){2,}/g, "[name] ");
}
