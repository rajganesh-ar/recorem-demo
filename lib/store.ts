import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { Pool } from "pg";
import { pgJson } from "./pgjson";
import type { DemoState } from "./types";
import { newState } from "./state";
import { applyScenario } from "./autopilot";

/*
 * One JSON document per demo session. Three backends, picked by environment:
 * 1. Postgres (DATABASE_URL, e.g. Railway Postgres): table created automatically on first use.
 * 2. Supabase REST (SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY).
 * 3. In-process memory: fine for one server process (local dev, or a single Railway instance),
 *    but sessions are lost on every restart or redeploy.
 * Writes use optimistic concurrency on `version`, so two devices writing at once never lose an update.
 */

const PG_URL = process.env.DATABASE_URL;
const SB_URL = process.env.SUPABASE_URL?.replace(/\/$/, "");
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
export const storeMode: "postgres" | "supabase" | "memory" = PG_URL ? "postgres" : SB_URL && SB_KEY ? "supabase" : "memory";

const g = globalThis as unknown as { __demoMem?: Map<string, DemoState>; __demoPool?: Pool; __demoPgReady?: Promise<void> };
const mem = (g.__demoMem ??= new Map());

/* ---------------------------------------------------------------- postgres */
function pool() {
  g.__demoPool ??= new Pool({ connectionString: PG_URL, max: 5 });
  g.__demoPgReady ??= g.__demoPool
    .query(
      `create table if not exists demo_sessions (
         code text primary key,
         state jsonb not null,
         version int not null default 0,
         updated_at timestamptz not null default now()
       )`,
    )
    .then(() => undefined);
  return g.__demoPool;
}
async function pg() {
  const p = pool();
  await g.__demoPgReady;
  return p;
}
async function pgGet(code: string): Promise<DemoState | null> {
  const r = await (await pg()).query<{ state: DemoState; version: number }>("select state, version from demo_sessions where code = $1", [code]);
  return r.rows[0] ? { ...r.rows[0].state, version: r.rows[0].version } : null;
}
async function pgInsert(s: DemoState) {
  await (await pg()).query("insert into demo_sessions (code, state, version) values ($1, $2, $3) on conflict (code) do nothing", [s.code, pgJson(s), s.version]);
}
async function pgUpdate(s: DemoState, prev: number): Promise<boolean> {
  const r = await (await pg()).query("update demo_sessions set state = $2, version = $3, updated_at = now() where code = $1 and version = $4", [s.code, pgJson(s), s.version, prev]);
  return r.rowCount === 1;
}

/* ---------------------------------------------------------------- supabase */
const sbHeaders = () => ({ apikey: SB_KEY!, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json" });
async function sbGet(code: string): Promise<DemoState | null> {
  const r = await fetch(`${SB_URL}/rest/v1/demo_sessions?code=eq.${encodeURIComponent(code)}&select=state,version`, { headers: sbHeaders(), cache: "no-store" });
  if (!r.ok) throw new Error(`Supabase read failed: ${r.status} ${await r.text()}`);
  const rows = (await r.json()) as { state: DemoState; version: number }[];
  return rows.length ? { ...rows[0].state, version: rows[0].version } : null;
}
async function sbInsert(s: DemoState) {
  const r = await fetch(`${SB_URL}/rest/v1/demo_sessions`, { method: "POST", headers: { ...sbHeaders(), Prefer: "return=minimal" }, body: JSON.stringify({ code: s.code, state: s, version: s.version }) });
  if (!r.ok) throw new Error(`Supabase insert failed: ${r.status} ${await r.text()}`);
}
async function sbUpdate(s: DemoState, prev: number): Promise<boolean> {
  const r = await fetch(`${SB_URL}/rest/v1/demo_sessions?code=eq.${encodeURIComponent(s.code)}&version=eq.${prev}`, {
    method: "PATCH",
    headers: { ...sbHeaders(), Prefer: "return=representation" },
    body: JSON.stringify({ state: s, version: s.version, updated_at: new Date().toISOString() }),
  });
  if (!r.ok) throw new Error(`Supabase update failed: ${r.status} ${await r.text()}`);
  return ((await r.json()) as unknown[]).length === 1;
}

/* ----------------------------------------------------------------- records */
/*
 * Every application has its own record (T…) and every job its own plan (J…), both kept like a session. One person's
 * record is never shared with another's, so twenty people can be interviewed at once without waiting on each other.
 * The code is a long random secret. Without a database they are files next to the other talent data, so they survive restarts.
 */
export const isRecord = (code: string) => /^[TJ][A-Z2-7]{20}$/.test(code);
const RDIR = path.join(process.env.TALENT_DATA_DIR || path.join(process.cwd(), ".data", "talent"), "records");
const rg = globalThis as unknown as { __recMem?: Map<string, DemoState>; __recWrite?: Map<string, Promise<void>>; __recWatch?: (s: DemoState) => Promise<void> };
const recs = (rg.__recMem ??= new Map());
const writes = (rg.__recWrite ??= new Map());
const recFile = (code: string) => path.join(RDIR, `${code}.json`);
async function recGet(code: string): Promise<DemoState | null> {
  const hit = recs.get(code);
  if (hit) return hit;
  try {
    const s = JSON.parse(await fs.readFile(recFile(code), "utf8")) as DemoState;
    if (!recs.has(code)) recs.set(code, s);
    return recs.get(code)!;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}
/** Saves the newest version. Writes to one file never overlap. */
function recSave(code: string): Promise<void> {
  const p = (writes.get(code) ?? Promise.resolve()).catch(() => {}).then(async () => {
    const s = recs.get(code);
    if (!s) return;
    await fs.mkdir(RDIR, { recursive: true });
    await fs.writeFile(`${recFile(code)}.tmp`, JSON.stringify(s));
    await fs.rename(`${recFile(code)}.tmp`, recFile(code));
  });
  writes.set(code, p);
  return p.finally(() => {
    if (writes.get(code) === p) writes.delete(code);
  });
}
/** Adds a new record or plan. */
export async function addRecord(s: DemoState): Promise<void> {
  if (storeMode !== "memory") return db.insert(s);
  recs.set(s.code, structuredClone(s));
  await recSave(s.code);
}
export async function dropRecords(codes: string[]): Promise<void> {
  const l = codes.filter(isRecord);
  if (!l.length) return;
  if (storeMode === "postgres") await (await pg()).query("delete from demo_sessions where code = any($1)", [l]);
  else if (storeMode === "supabase") await fetch(`${SB_URL}/rest/v1/demo_sessions?code=in.(${l.join(",")})`, { method: "DELETE", headers: sbHeaders() });
  else
    for (const c of l) {
      recs.delete(c);
      await writes.get(c)?.catch(() => {});
      await fs.rm(recFile(c), { force: true });
    }
}
/** Told about every change to a record, so lists and dashboards stay in step. */
export const onRecordChange = (f: (s: DemoState) => Promise<void>) => {
  rg.__recWatch = f;
};
async function changed(s: DemoState) {
  if (!isRecord(s.code) || s.code[0] !== "T") return;
  if (!rg.__recWatch) await import("./talent/record");
  await rg.__recWatch?.(s).catch((e) => console.error("[record sync]", e));
}

/* ---------------------------------------------------------------- facade */
const db = {
  get: (code: string) => (storeMode === "postgres" ? pgGet(code) : sbGet(code)),
  insert: (s: DemoState) => (storeMode === "postgres" ? pgInsert(s) : sbInsert(s)),
  update: (s: DemoState, prev: number) => (storeMode === "postgres" ? pgUpdate(s, prev) : sbUpdate(s, prev)),
};

export async function getState(code: string): Promise<DemoState | null> {
  if (storeMode === "memory") {
    const s = isRecord(code) ? await recGet(code) : mem.get(code);
    return s ? structuredClone(s) : null;
  }
  return db.get(code);
}

export async function createState(code: string): Promise<DemoState> {
  const s = newState(code);
  if (storeMode === "memory") mem.set(code, structuredClone(s));
  else await db.insert(s);
  return s;
}

export async function resetState(code: string, scenario = "full"): Promise<DemoState> {
  const fresh = newState(code);
  applyScenario(fresh, scenario);
  if (storeMode === "memory") {
    mem.set(code, structuredClone(fresh));
    return fresh;
  }
  for (let i = 0; i < 5; i++) {
    const cur = await db.get(code);
    if (!cur) {
      await db.insert(fresh);
      return fresh;
    }
    fresh.version = cur.version + 1;
    if (await db.update(fresh, cur.version)) return fresh;
  }
  throw new Error("Busy, please retry");
}

/** Sessions taking incoming calls right now, the one switched on most recently first. */
export async function inboundSessions(): Promise<DemoState[]> {
  const now = Date.now();
  if (storeMode === "memory")
    return [...mem.values()].filter((x) => (x.inbound?.until ?? 0) > now).sort((a, b) => b.inbound!.at - a.inbound!.at).slice(0, 5).map((s) => structuredClone(s));
  if (storeMode === "postgres") {
    const r = await (await pg()).query<{ state: DemoState; version: number }>("select state, version from demo_sessions where (state->'inbound'->>'until')::bigint > $1 order by (state->'inbound'->>'at')::bigint desc limit 5", [now]);
    return r.rows.map((x) => ({ ...x.state, version: x.version }));
  }
  const r = await fetch(`${SB_URL}/rest/v1/demo_sessions?select=state,version&state->inbound->until=gt.${now}&order=state->inbound->at.desc&limit=5`, { headers: sbHeaders(), cache: "no-store" });
  if (!r.ok) throw new Error(`Supabase read failed: ${r.status}`);
  return ((await r.json()) as { state: DemoState; version: number }[]).map((x) => ({ ...x.state, version: x.version }));
}

/** Read-modify-write with retry. `fn` mutates the draft; return false to skip the write. */
export async function mutate(code: string, fn: (s: DemoState) => void | boolean | Promise<void | boolean>): Promise<DemoState> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const cur = await getState(code);
    if (!cur) throw new Error("Session not found");
    const prev = cur.version;
    const res = await fn(cur);
    if (res === false) return cur;
    cur.version = prev + 1;
    if (storeMode === "memory") {
      const m = isRecord(code) ? recs : mem;
      const live = m.get(code);
      if (live && live.version !== prev) continue;
      if (!live && m === recs) throw new Error("Session not found"); // deleted while we were working
      m.set(code, structuredClone(cur));
      if (m === recs) await recSave(code);
      await changed(cur);
      return cur;
    }
    if (await db.update(cur, prev)) {
      await changed(cur);
      return cur;
    }
    await new Promise((r) => setTimeout(r, 40 + Math.random() * 120));
  }
  throw new Error("Busy, please retry");
}
