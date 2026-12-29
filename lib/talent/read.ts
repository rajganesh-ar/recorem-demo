import { autoTitle, builtins, cleanTile, COUNTRY, flow, month, week } from "./board";
import { cityRx, findCity } from "./parse";
import { describe, isEmpty, readQuestion, ROLES } from "./query";
import { SECTOR_NAMES } from "./sectors";
import { ALIASES } from "./skills";
import type { Db } from "./store";
import type { Board, Cond, Dim, Measure, Source, Tile } from "./types";

/* Understands everyday requests about charts, dashboards and pages in under a millisecond, without AI. */
export type Action = { do: "open"; page: string } | { do: "filter"; filters: Cond[] } | { do: "clear" } | { do: "add" } | { do: "range"; days: number | null } | { do: "save" } | { do: "stop" };

const DIM_RX: [Dim, string][] = [["stage", "stages?|steps?|status(?:es)?|pipeline"], ["employer", "employers?|clients?|compan(?:y|ies)|customers?"], ["industry", "industr(?:y|ies)|sectors?|job types?"], ["job", "jobs?|roles?|positions?|openings?"], ["country", "countr(?:y|ies)|regions?"], ["city", "cit(?:y|ies)|locations?|places?"], ["skill", "skills?|technolog(?:y|ies)"], ["experience", "(?:years? of )?experience|seniority|years"], ["education", "education|degrees?|qualifications?"], ["notice", "notice(?: periods?)?|availability"], ["channel", "channels?|sources?|where (?:they|applicants|people) (?:come|came) from"], ["week", "weeks?|weekly|over time|trends?"], ["month", "months?|monthly"], ["verdict", "verdicts?|feedback"]];
const ANY = DIM_RX.map(([, r]) => r).join("|");
const dimOf = (s: string): Dim | null => DIM_RX.find(([, r]) => new RegExp(`^(?:${r})$`, "i").test(s.trim()))?.[0] ?? null;

/** Employers, industries, countries, cities, skills and years named in a sentence. */
export function readFilters(q: string, db: Db, s: Source): Cond[] {
  const out: Cond[] = [];
  const low = ` ${q.toLowerCase()} `;
  for (const c of db.clients.values()) {
    const first = c.name.toLowerCase().split(" ")[0];
    if (low.includes(c.name.toLowerCase()) || (first.length > 4 && new RegExp(`\\b${first.replace(/[^a-z0-9]/g, ".")}\\b`).test(low))) out.push({ dim: "employer", value: c.name });
  }
  for (const n of SECTOR_NAMES) if (n !== "Other" && new RegExp(`\\b${n.replace(/ and .*/, "").replace(/s$/, "")}s?\\b`, "i").test(q)) out.push({ dim: "industry", value: n });
  if (/\bhospital(?:s)?\b|\bnurs/i.test(q) && !out.some((c) => c.dim === "industry")) out.push({ dim: "industry", value: "Healthcare" });
  const f = readQuestion(q);
  if (f.location) out.push({ dim: "city", value: f.location });
  else if (f.region) out.push({ dim: "country", value: COUNTRY[f.region] });
  for (const k of [...f.skills, ...f.anySkills]) out.push({ dim: "skill", value: k });
  if (s === "applications" || s === "people") for (const [rx, v] of [[/\bhired\b/i, "Hired"], [/\boffers?\b/i, "Offer"], [/\bat interview\b|\binterviewing\b/i, "Interview"], [/\brejected\b|\bnot selected\b/i, "Not selected"]] as const) if (rx.test(q) && !/hire rate|share hired/i.test(q)) out.push({ dim: "stage", value: v });
  const when = /\b(this|last) (month|week)\b/i.exec(q);
  if (when) {
    const back = when[1].toLowerCase() === "last" ? 1 : 0;
    const d = new Date();
    out.push(when[2].toLowerCase() === "month" ? { dim: "month", value: month(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - back, 15)) } : { dim: "week", value: week(Date.now() - back * 7 * 86_400_000) });
  }
  if (/\bopen (?:jobs?|roles?|positions?)\b/i.test(q) && s === "jobs") out.push({ dim: "status", value: "Open" });
  return out;
}
const sourceOf = (q: string): Source => (/\bverdicts?\b|\bfeedback\b/i.test(q) ? "verdicts" : /\bappli(?:cation|cant|ed)|\bhired?\b|\bhires\b|\bfunnel\b|\bpipeline\b|\bstages?\b|\bmatch scores?\b|\bmatches\b/i.test(q) ? "applications" : /\b(?:open |live )?(?:jobs|openings|vacanc(?:y|ies)|positions)\b/i.test(q.replace(new RegExp(`\\b(?:by|per)\\s+(?:${ANY})`, "gi"), "")) ? "jobs" : "people");
const measureOf = (q: string): Measure => (/\b(?:average|avg|mean)\b.*\b(?:experience|years)\b/i.test(q) ? "avgYears" : /\bmatch(?:es)?\b.*\bscores?\b|\baverage match\b/i.test(q) ? "avgMatch" : /\bhire rate\b|\bshare hired\b|\bconversion\b/i.test(q) ? "hireRate" : /\b(?:days|time) to hire\b/i.test(q) ? "daysToHire" : "count");

/** "Applications by stage for Sunrise Care" becomes a tile. Null when it isn't about a chart. */
export function readTile(q: string, db: Db, loose = false): Tile | null {
  const measure = measureOf(q);
  let source = measure === "avgMatch" || measure === "hireRate" || measure === "daysToHire" ? "applications" : sourceOf(q);
  const both = new RegExp(`\\b(?:by|per|across|for each|for every)\\s+(?:the\\s+)?(${ANY})(?:\\s+(?:and|by|versus|vs|against)\\s+(?:by\\s+)?(${ANY}))?\\b`, "i").exec(q);
  let by = both ? dimOf(both[1]) : null;
  let by2 = both?.[2] ? dimOf(both[2]) : null;
  const each = both && !by2 ? new RegExp(`\\b(?:for each|for every|for all|per|across)\\s+(?:the\\s+)?(${ANY})\\b`, "i").exec(q.replace(both[0], " ")) : null;
  if (each) by2 = dimOf(each[1]);
  if (by === "stage" && by2) [by, by2] = [by2, by]; // stages read best left to right
  const funnel = /\bfunnel\b|\bpipeline\b/i.test(q) && !by;
  if (!by && /\bover time\b|\btrends?\b|\bweekly\b/i.test(q)) by = "week";
  if (!by && /\bmonthly\b/i.test(q)) by = "month";
  if (!by && !funnel && /\b(?:chart|graph|breakdown|top|most common|which)\b/i.test(q)) {
    const m = new RegExp(`\\b(?:of|top|common|popular|which)\\s+(?:the\\s+)?(${ANY})\\b`, "i").exec(q);
    by = m ? dimOf(m[1]) : null;
  }
  if (funnel || by === "stage") source = "applications";
  const total = /\b(?:how many|number of|count of)\s+(?:[\w ]{0,20})?(?:applications?|applicants?|jobs|openings|vacancies|hires|hired|verdicts)\b/i.test(q) || /\bhow many\b.*\bhired\b/i.test(q);
  if (!by && !funnel) {
    if (!loose && measure === "count" && !total) return null;
    if (!loose && !/\b(?:what|show|average|how)\b/i.test(q)) return null;
  }
  // The words after "by" name the split, not a filter.
  const rest = both ? q.replace(both[0], " ") : q;
  const role = readQuestion(rest).role;
  if (role && !/nurs/.test(role)) return null; // charts can't split by a word in the job title, so list the people instead
  const filters = readFilters(each ? rest.replace(each[0], " ") : rest, db, source).filter((c) => c.dim !== by || c.dim === "employer" || c.dim === "industry");
  const kind = funnel ? "funnel" : !by ? "kpi" : by2 ? "matrix" : by === "week" || by === "month" ? "line" : by === "experience" ? "column" : "bar";
  const t = cleanTile({ id: "ask", title: "", kind, source, measure, by, by2, limit: by === "week" ? 12 : 10, filters }, 0);
  if (!t) return null;
  const about = t.filters.map((c) => (c.dim === "month" ? `received in ${new Date(`${c.value}-15`).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}` : c.dim === "week" ? `received in the week of ${c.value}` : c.value)).join(", ");
  return { ...t, title: `${autoTitle(t.source, t.measure, t.by, t.kind)}${t.by2 ? ` and ${t.by2}` : ""}${about ? `: ${about}` : ""}`.slice(0, 80) };
}

const BUILD = /\b(?:build|create|make|design|draft|set ?up|give me|prepare)\b.*\b(?:dash ?board|board|report)\b/i;
/** "Build a dashboard for Sunrise Care with the funnel, applicants by city and applications by week." */
export function readBoard(q: string, db: Db, employer: boolean): Omit<Board, "at" | "by"> | null {
  if (!BUILD.test(q)) return null;
  const at = /\b(?:dash ?board|board|report)\b/i.exec(q)!;
  const head = q.slice(0, at.index);
  const tail = q.slice(at.index + at[0].length);
  const cut = /\b(?:with|showing|that shows?|including|containing|of)\b/i.exec(tail);
  const scope = `${head} ${cut ? tail.slice(0, cut.index) : tail}`;
  const parts = cut ? tail.slice(cut.index + cut[0].length).split(/,|;|\band\b(?!\s+(?:sales|office)\b)/i).map((x) => x.trim()).filter((x) => x.length > 2) : [];
  const only = readFilters(scope, db, "applications");
  let last: Source = "applications";
  let tiles = parts.slice(0, 12).flatMap((p) => {
    // "by city" on its own carries on from the part before it.
    const t = readTile(/^by\b/i.test(p) ? `${last} ${p}` : p, db, true);
    if (!t) return [];
    last = t.source;
    return [{ ...t, w: t.kind === "kpi" ? 3 : 6, h: t.kind === "kpi" ? 2 : 5 }];
  });
  if (!tiles.length) {
    const b = builtins(employer);
    tiles = (/\bpool\b|\bskills?\b|\bcandidates?\b|\bpeople\b|\btalent\b/i.test(q) ? b[b.length - 1] : /\bindustr|\bemployers\b/i.test(q) && !employer ? b[1] : b[0]).tiles.filter((t) => !(only.some((c) => c.dim === "employer") && t.by === "employer"));
  }
  const all = tiles.map((t, i) => cleanTile({ ...t, id: `t${i + 1}`, filters: [...t.filters, ...only.filter((c) => !t.filters.some((f) => f.dim === c.dim && f.value === c.value))] }, i)).filter((t): t is Tile => !!t);
  const topic = only.map((c) => c.value).join(", ");
  return { id: "", clientId: "", name: topic ? `${topic} dashboard` : "New dashboard", tiles: flow(all) };
}

const PAGES: [RegExp, string][] = [[/dash ?boards?|overview|home/i, "boards"], [/pipeline|kanban|stages/i, "pipeline"], [/tuning/i, "tuning"], [/connectors?|integrations?/i, "connect"], [/careers?/i, "careers"], [/candidates|people|talent pool/i, "people"], [/jobs|matches/i, "jobs"]];
export function readAction(q: string, db: Db): Action | null {
  const s = q.trim().replace(/^(?:please|can you|could you|ava|hey ava|ok ava)[,\s]+/i, "").replace(/[.?!]+$/, "");
  if (/^(?:stop|stop listening|goodbye|bye|that's all|thank you,? that's all)$/i.test(s)) return { do: "stop" };
  if (/^(?:clear|reset|remove)\b.*\bfilters?\b|^show everything$/i.test(s)) return { do: "clear" };
  if (/^(?:add|pin|put|save)\b.*\b(?:it|that|this|chart)\b.*\bdash ?board\b/i.test(s)) return { do: "add" };
  if (/^save\b.*\bdash ?board\b/i.test(s)) return { do: "save" };
  const last = /^(?:show|only|just|filter|limit|use)?\b.*?\b(?:last|past)\s+(\d{1,3})\s*(day|week|month)s?$/i.exec(s);
  if (last && /^(?:show|only|just|filter|limit|use|last|past)\b/i.test(s) && !/\bby\b/i.test(s)) return { do: "range", days: Math.min(365, +last[1] * (/day/i.test(last[2]) ? 1 : /week/i.test(last[2]) ? 7 : 30)) };
  if (/^(?:all time|show all time|any time)$/i.test(s)) return { do: "range", days: null };
  if (/^(?:filter|only show|show only|focus on|narrow|just show)\b/i.test(s)) {
    const f = readFilters(s, db, "applications");
    if (f.length) return { do: "filter", filters: f };
  }
  const o = /^(?:open|go to|take me to|switch to|show(?: me)?(?: the)?)\s+(?:the |my )?([\w ]{3,24}?)(?: page| tab| screen)?$/i.exec(s);
  if (o) {
    const p = PAGES.find(([rx]) => new RegExp(`^(?:${rx.source})(?: page)?$`, "i").test(o[1].trim()));
    if (p) return { do: "open", page: p[1] };
  }
  return null;
}

const FILLER = new Set("a an and any are as at be been by can chart could count currently do does each every for find from get give graph have has having how i in is it know knows list many me more my number of on or our over people per please pool candidates candidate applicants applicant applications application applied show tell than that the their them there these they those to total us want we what what's whats which who whose with within work worked would you your years year yrs least minimum old experience experienced experts expert developers developer consultants consultant engineers engineer person anyone someone based living located best top rank shortlist match matches suitable fit job jobs role roles position positions open hired currently breakdown compare across against versus vs trend trends time average mean score scores funnel hire ago now right today only just up less under below between start join immediately immediate notice period days day available ready next this last month week did were was received".split(" "));
/** True when every word of the question was understood, so the instant answer is the whole answer. */
export function understood(q: string, db: Db): boolean {
  let s = ` ${q.toLowerCase()} `;
  for (const n of [...[...db.clients.values()].map((c) => c.name), ...SECTOR_NAMES, ...[...db.jobs.values()].map((j) => j.title), "india", "united states", "america", "usa", "gulf", "gcc", "singapore"]) s = s.split(n.toLowerCase()).join(" ");
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  s = s.replace(new RegExp(`(?<![a-z0-9+#.])(?:${ALIASES.map(esc).join("|")})(?![a-z0-9+#])`, "g"), " ");
  for (let c = findCity(s); c; c = findCity(s)) {
    const before = s;
    s = s.replace(cityRx(c.city), " ").replace(/\b(?:bangalore|gurgaon|vizag|mysore|trivandrum|trichy|new delhi)\b/i, " ");
    if (s === before) break;
  }
  s = s.replace(new RegExp(ROLES.source, "gi"), " ").replace(new RegExp(`\\b(?:${ANY})\\b`, "gi"), " ");
  return (s.match(/[a-z][a-z'’]+/g) ?? []).every((w) => FILLER.has(w));
}
export { describe, isEmpty };
