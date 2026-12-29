import { personSector, SECTOR_NAMES } from "./sectors";
import { scorer, total } from "./score";
import { weightsFor } from "./service";
import type { Db } from "./store";
import { DIMS, KINDS, MEASURES, SOURCES, STAGE_NAME, stageLow, STAGES, type Applicant, type Application, type Board, type Cond, type Dim, type Label, type Measure, type Source, type Tile, type TileData, type TJob } from "./types";

/* The dashboard engine. Tiles, answers in chat, voice and the AI all get their figures from runTile, so they agree. */
interface Rec { p?: Applicant; a?: Application; j?: TJob; l?: Label; id: string }
export const COUNTRY: Record<string, string> = { US: "United States", IN: "India", GCC: "Gulf (GCC)", SEA: "Southeast Asia", Other: "Not stated" };
const band = (y: number | null) => (y === null ? "Not stated" : y < 2 ? "0–2 years" : y < 5 ? "2–5 years" : y < 8 ? "5–8 years" : y < 12 ? "8–12 years" : "12+ years");
const BANDS = ["0–2 years", "2–5 years", "5–8 years", "8–12 years", "12+ years", "Not stated"];
const NOTICE = ["Immediate", "Up to 30 days", "31–60 days", "Over 60 days", "Not stated"];
const STAGE_ORDER = [...STAGES.map((s) => STAGE_NAME[s]), STAGE_NAME.rejected];
const DAY = 86_400_000;
export const week = (t: number) => {
  const d = new Date(t);
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};
export const month = (t: number) => new Date(t).toISOString().slice(0, 7);

/** Which fields each kind of record has. */
export const FIELDS: Record<Source, Dim[]> = {
  people: ["skill", "industry", "city", "country", "experience", "education", "notice", "channel", "employer", "job", "stage", "week", "month", "data"],
  applications: ["stage", "employer", "job", "industry", "skill", "city", "country", "experience", "education", "notice", "channel", "week", "month", "data"],
  jobs: ["employer", "industry", "skill", "city", "country", "status", "week", "month", "job"],
  verdicts: ["verdict", "employer", "job", "industry", "week", "month"],
};
export const MEASURE_ON: Record<Source, Measure[]> = { people: ["count", "avgYears"], applications: ["count", "avgMatch", "avgYears", "hireRate", "daysToHire"], jobs: ["count"], verdicts: ["count"] };
export const MEASURE_NAME: Record<Measure, string> = { count: "Count", avgYears: "Average years of experience", avgMatch: "Average match score", hireRate: "Hired, share of applications", daysToHire: "Median days to hire" };
const UNIT: Record<Measure, string> = { count: "", avgYears: "yrs", avgMatch: "%", hireRate: "%", daysToHire: "days" };

function index(db: Db) {
  const byPerson = new Map<string, Application[]>();
  for (const a of db.applications.values()) {
    const l = byPerson.get(a.candidateId);
    if (l) l.push(a);
    else byPerson.set(a.candidateId, [a]);
  }
  return byPerson;
}
type Ix = ReturnType<typeof index>;
const uniq = (l: string[]) => [...new Set(l)];
function values(db: Db, ix: Ix, r: Rec, d: Dim, source: Source): string[] {
  const apps = () => (r.a ? [r.a] : r.p ? (ix.get(r.p.id) ?? []) : []);
  const who = (id: string) => db.clients.get(id)?.name ?? "Removed";
  const at = r.l?.at ?? r.a?.at ?? r.p?.at ?? r.j?.at ?? 0;
  switch (d) {
    case "skill": return r.p ? r.p.skills : r.j ? r.j.must : [];
    case "industry": return [source === "people" ? personSector(r.p!) : (r.j?.sector ?? "Other")];
    case "city": return [(r.p ? r.p.location : r.j?.location) || "Not stated"];
    case "country": return [COUNTRY[r.p ? r.p.region : (db.clients.get(r.j?.clientId ?? "")?.region ?? "Other")]];
    case "experience": return [band(r.p?.years ?? null)];
    case "education": return r.p?.degrees.length ? [r.p.degrees[0]] : ["Not stated"];
    case "notice": {
      const n = r.p?.noticeDays ?? null;
      return [n === null ? "Not stated" : n === 0 ? "Immediate" : n <= 30 ? "Up to 30 days" : n <= 60 ? "31–60 days" : "Over 60 days"];
    }
    case "channel": return [r.a ? r.a.via : (r.p?.source.split(":")[0] ?? "")];
    case "employer": return r.j ? [who(r.j.clientId)] : uniq(apps().map((a) => who(a.clientId)));
    case "job": return r.j ? [r.j.title] : uniq(apps().map((a) => db.jobs.get(a.jobId)?.title ?? "Removed job"));
    case "stage": return uniq(apps().map((a) => STAGE_NAME[a.stage]));
    case "week": return [week(at)];
    case "month": return [month(at)];
    case "status": return [r.j?.open ? "Open" : "Closed"];
    case "verdict": return [r.l?.fit ? "Good fit" : "Not a fit"];
    case "data": return [r.p?.sample ? "Sample" : "Real"];
  }
}
function records(db: Db, s: Source): Rec[] {
  if (s === "people") return [...db.people.values()].map((p) => ({ p, id: p.id }));
  if (s === "jobs") return [...db.jobs.values()].map((j) => ({ j, id: j.id }));
  if (s === "verdicts") return [...db.labels.values()].map((l) => ({ l, j: db.jobs.get(l.jobId), p: db.people.get(l.candidateId), id: l.id }));
  return [...db.applications.values()].flatMap((a) => (db.people.has(a.candidateId) ? [{ a, p: db.people.get(a.candidateId), j: db.jobs.get(a.jobId), id: a.id }] : []));
}
/** Records after filters. Conditions on the same field mean "any of these"; a field the source lacks is reported, not guessed. */
function pick(db: Db, ix: Ix, s: Source, conds: Cond[], days: number | null) {
  const on = conds.filter((c) => FIELDS[s].includes(c.dim));
  const by = new Map<Dim, Set<string>>();
  for (const c of on) by.set(c.dim, (by.get(c.dim) ?? new Set()).add(c.value.toLowerCase()));
  const since = days && (s === "applications" || s === "verdicts") ? Date.now() - days * DAY : 0;
  const recs = records(db, s).filter((r) => (!since || (r.a?.at ?? r.l?.at ?? 0) >= since) && [...by].every(([d, want]) => values(db, ix, r, d, s).some((v) => want.has(v.toLowerCase()))));
  return { recs, ignored: uniq(conds.filter((c) => !FIELDS[s].includes(c.dim)).map((c) => c.dim)) as Dim[] };
}
const r1 = (n: number) => Math.round(n * 10) / 10;
function measurer(db: Db, m: Measure) {
  const sc = new Map<string, ReturnType<typeof scorer>>();
  return (l: Rec[]): number | null => {
    if (m === "count") return l.length;
    if (!l.length) return null;
    if (m === "avgYears") {
      const y = l.flatMap((r) => (r.p?.years != null ? [r.p.years] : []));
      return y.length ? r1(y.reduce((a, b) => a + b, 0) / y.length) : null;
    }
    if (m === "hireRate") return r1((l.filter((r) => r.a?.stage === "hired").length / l.length) * 100);
    if (m === "daysToHire") {
      const d = l.flatMap((r) => (r.a?.stage === "hired" ? [(r.a.stageAt - r.a.at) / DAY] : [])).sort((a, b) => a - b);
      return d.length ? Math.round(d.length % 2 ? d[(d.length - 1) / 2] : (d[d.length / 2 - 1] + d[d.length / 2]) / 2) : null;
    }
    const v = l.flatMap((r) => {
      if (!r.j || !r.p) return [];
      if (!sc.has(r.j.id)) sc.set(r.j.id, scorer(r.j));
      return [total(sc.get(r.j.id)!(r.p), weightsFor(db, r.j.clientId))];
    });
    return v.length ? r1(v.reduce((a, b) => a + b, 0) / v.length) : null;
  };
}
const ORDER: Partial<Record<Dim, string[]>> = { experience: BANDS, notice: NOTICE, stage: STAGE_ORDER };
function groups(db: Db, ix: Ix, recs: Rec[], d: Dim, s: Source, only?: Set<string>) {
  const m = new Map<string, Rec[]>();
  for (const r of recs) for (const v of values(db, ix, r, d, s)) {
    if (!v || (only && !only.has(v.toLowerCase()))) continue;
    const l = m.get(v);
    if (l) l.push(r);
    else m.set(v, [r]);
  }
  return m;
}
const sortKeys = (keys: string[], d: Dim, n: (k: string) => number) => {
  const o = ORDER[d];
  if (o) return keys.sort((a, b) => o.indexOf(a) - o.indexOf(b));
  if (d === "week" || d === "month") return keys.sort();
  return keys.sort((a, b) => Number(a === "Not stated") - Number(b === "Not stated") || n(b) - n(a) || (a < b ? -1 : 1));
};
const nextOf = (d: Dim, k: string) => (d === "week" ? week(Date.parse(k) + 8 * DAY) : month(Date.parse(`${k}-28`) + 5 * DAY));

export function runTile(db: Db, t: Tile, extra: Cond[] = [], days: number | null = null): TileData {
  const ix = index(db);
  const { recs, ignored } = pick(db, ix, t.source, [...t.filters, ...extra], days);
  const val = measurer(db, t.measure);
  const base = { value: val(recs), records: recs.length, more: 0, unit: UNIT[t.measure], ignored };
  if (t.kind === "kpi" || !t.by) {
    if (t.kind !== "funnel") {
      let spark: number[] | undefined;
      if (t.source === "applications" && t.measure === "count") {
        const w = groups(db, ix, recs, "week", t.source);
        spark = Array.from({ length: 12 }, (_, i) => w.get(week(Date.now() - (11 - i) * 7 * DAY))?.length ?? 0);
      }
      return { ...base, rows: [], spark };
    }
  }
  if (t.kind === "funnel") {
    // How many got at least this far, whatever happened to them later.
    const far = (a: Application) => Math.max(...[...a.log.map((x) => x.stage), a.stage].map((s) => STAGES.indexOf(s as (typeof STAGES)[number])), 0);
    const f = recs.flatMap((r) => (r.a ? [far(r.a)] : []));
    const rows = STAGES.map((s, i) => ({ name: STAGE_NAME[s], n: f.filter((x) => x >= i).length }));
    return { ...base, rows: rows.map((x, i) => ({ ...x, k: i ? (rows[i - 1].n ? Math.round((x.n / rows[i - 1].n) * 100) : 0) : 100 })) };
  }
  const same = [...t.filters, ...extra].filter((c) => c.dim === t.by);
  const g = groups(db, ix, recs, t.by!, t.source, same.length ? new Set(same.map((c) => c.value.toLowerCase())) : undefined);
  const size = (k: string) => (t.measure === "count" ? g.get(k)!.length : (val(g.get(k)!) ?? -1));
  let keys = sortKeys([...g.keys()], t.by!, size);
  const time = t.by === "week" || t.by === "month";
  if (time && keys.length) {
    const full: string[] = [];
    const last = t.by === "week" ? week(Date.now()) : month(Date.now());
    for (let k = keys[0]; k <= last && full.length < 200; k = nextOf(t.by!, k)) full.push(k);
    keys = full.slice(-Math.max(t.limit, 12));
  }
  const more = time ? 0 : Math.max(0, keys.length - t.limit);
  if (!time) keys = keys.slice(0, t.limit);
  if (t.kind === "matrix" && t.by2) {
    const cg = groups(db, ix, recs, t.by2, t.source);
    const cols = sortKeys([...cg.keys()], t.by2, (k) => cg.get(k)!.length).slice(0, 8);
    return { ...base, more, cols, rows: keys.map((k) => ({ name: k, n: val(g.get(k) ?? []) })), cells: keys.map((k) => { const c = groups(db, ix, g.get(k) ?? [], t.by2!, t.source); return cols.map((x) => val(c.get(x) ?? [])); }) };
  }
  return { ...base, more, rows: keys.map((k) => ({ name: k, n: val(g.get(k) ?? []) })) };
}
/** The people behind a figure. */
export function drill(db: Db, s: Source, conds: Cond[], days: number | null) {
  const { recs } = pick(db, index(db), s, conds, days);
  return recs.filter((r) => r.p).map((r) => ({ p: r.p!, note: r.a ? `${r.j?.title ?? "Removed job"}, ${stageLow(r.a.stage)}` : "" }));
}
/** Values for the filter menus. */
export const options = (db: Db) => ({
  employer: [...db.clients.values()].map((c) => c.name).sort(),
  industry: SECTOR_NAMES,
  job: uniq([...db.jobs.values()].map((j) => j.title)).sort(),
  country: Object.values(COUNTRY),
  stage: STAGE_ORDER,
  experience: BANDS,
});

const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const has = <T extends string>(l: readonly T[], v: unknown): v is T => l.includes(v as T);
/** Makes a safe tile out of anything a browser or the AI sends. Null when it makes no sense. */
export function cleanTile(v: unknown, i: number): Tile | null {
  const o = (v ?? {}) as Record<string, unknown>;
  if (!has(SOURCES, o.source)) return null;
  const f = FIELDS[o.source];
  let kind = has(KINDS, o.kind) ? o.kind : "bar";
  const source = o.source;
  let by = has(DIMS, o.by) && f.includes(o.by) ? o.by : null;
  const by2 = has(DIMS, o.by2) && f.includes(o.by2) && o.by2 !== by ? o.by2 : null;
  if (kind === "funnel" && source !== "applications") return null;
  if (kind === "funnel" || kind === "kpi") by = null;
  else if (!by) return null;
  if (kind === "matrix" && !by2) kind = "bar";
  if (kind === "line" && by !== "week" && by !== "month") kind = "column";
  const num = (x: unknown, lo: number, hi: number, d: number) => Math.min(hi, Math.max(lo, Number.isFinite(Number(x)) && x !== null && x !== undefined ? Math.round(Number(x)) : d));
  const w = num(o.w, 2, 12, kind === "kpi" ? 3 : 6);
  return {
    id: /^[\w-]{1,40}$/.test(String(o.id ?? "")) ? String(o.id) : `t${i + 1}`,
    title: str(o.title, 80) || autoTitle(source, has(MEASURES, o.measure) ? o.measure : "count", by, kind),
    kind, source, by, by2: kind === "matrix" ? by2 : null,
    measure: has(MEASURES, o.measure) && MEASURE_ON[source].includes(o.measure) && kind !== "funnel" ? o.measure : "count",
    limit: num(o.limit, 3, 52, 8),
    filters: (Array.isArray(o.filters) ? o.filters : []).slice(0, 8).flatMap((c: Record<string, unknown>) => (has(DIMS, c?.dim) && f.includes(c.dim) && str(c?.value, 80) ? [{ dim: c.dim, value: str(c.value, 80) }] : [])),
    x: num(o.x, 0, 12 - w, 0), y: num(o.y, 0, 999, 999), w, h: num(o.h, 2, 12, kind === "kpi" ? 2 : 5),
  };
}
export const NOUN: Record<Source, string> = { people: "People", applications: "Applications", jobs: "Jobs", verdicts: "Verdicts" };
export const autoTitle = (s: Source, m: Measure, by: Dim | null, kind?: string) => (kind === "funnel" ? "Hiring funnel" : `${m === "count" ? NOUN[s] : MEASURE_NAME[m]}${by ? ` by ${by}` : ""}`);

/** Places tiles left to right without gaps, in the order given. */
export function flow(tiles: Tile[]): Tile[] {
  let x = 0;
  let y = 0;
  let h = 0;
  return tiles.map((t) => {
    if (x + t.w > 12) [x, y, h] = [0, y + h, 0];
    const p = { ...t, x, y };
    x += t.w;
    h = Math.max(h, t.h);
    return p;
  });
}
const T = (kind: Tile["kind"], source: Source, title: string, o: Partial<Tile> = {}): Tile => ({ id: "", kind, source, title, measure: "count", by: null, by2: null, limit: 8, filters: [], x: 0, y: 0, w: kind === "kpi" ? 3 : 6, h: kind === "kpi" ? 2 : 5, ...o });
const B = (id: string, name: string, tiles: Tile[]): Board => ({ id, clientId: "", name, builtin: true, at: 0, by: "Recorem", tiles: flow(tiles).map((t, i) => ({ ...t, id: `t${i + 1}` })) });
const OPEN: Cond[] = [{ dim: "status", value: "Open" }];
/** Ready-made dashboards. Changing one saves a copy. */
export const builtins = (employer: boolean): Board[] => [
  B("hiring", "Hiring overview", [
    T("kpi", "applications", "Applications"), T("kpi", "jobs", "Open jobs", { filters: OPEN }), T("kpi", "applications", "Hired", { filters: [{ dim: "stage", value: "Hired" }] }), T("kpi", "applications", "Median days to hire", { measure: "daysToHire" }),
    T("funnel", "applications", "Hiring funnel"), T("line", "applications", "Applications by week", { by: "week", limit: 12 }),
    ...(employer ? [T("matrix", "applications", "Where every job stands", { by: "job", by2: "stage", w: 12, limit: 12, h: 6 })] : [T("matrix", "applications", "Where every employer stands", { by: "employer", by2: "stage", w: 12, limit: 12, h: 5 }), T("bar", "applications", "Applications by job", { by: "job", limit: 10 }), T("bar", "applications", "Average match score by employer", { by: "employer", measure: "avgMatch" })]),
    T("bar", "applications", "Where applicants come from", { by: "channel" }), T("bar", "applications", "Applicants by city", { by: "city" }),
  ]),
  ...(employer ? [] : [B("industries", "Employers and industries", [
    T("bar", "jobs", "Open jobs by industry", { by: "industry", filters: OPEN, limit: 10 }), T("bar", "applications", "Applications by industry", { by: "industry", limit: 10 }),
    T("matrix", "applications", "Industry by stage", { by: "industry", by2: "stage", w: 12, limit: 10 }),
    T("bar", "jobs", "Open jobs by employer", { by: "employer", filters: OPEN }), T("bar", "applications", "Share hired, by industry", { by: "industry", measure: "hireRate" }),
    T("bar", "jobs", "Skills employers ask for", { by: "skill", filters: OPEN, limit: 10 }), T("bar", "verdicts", "Verdicts by employer", { by: "employer" }),
  ])]),
  B("pool", employer ? "Your applicants" : "Talent pool", [
    T("kpi", "people", "People"), T("kpi", "people", "Average years of experience", { measure: "avgYears" }), T("kpi", "people", "Can start immediately", { filters: [{ dim: "notice", value: "Immediate" }] }), T("kpi", "people", "In India", { filters: [{ dim: "country", value: "India" }] }),
    T("bar", "people", "Most common skills", { by: "skill", limit: 14, h: 7 }), T("matrix", "people", "Skills by experience", { by: "skill", by2: "experience", limit: 10, h: 7 }),
    T("column", "people", "Experience", { by: "experience" }), T("bar", "people", "Top cities", { by: "city", limit: 9 }),
    T("bar", "people", "People by industry", { by: "industry", limit: 10 }), T("bar", "people", "Highest education", { by: "education" }),
  ]),
];
