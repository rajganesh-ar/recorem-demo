import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { askPool, reviewOne, talentAi, trainingRows } from "@/lib/talent/ai";
import { ipOf, limited, needsPass, signIn, signOut, viewAs, whoIs } from "@/lib/talent/auth";
import { forget } from "@/lib/talent/forget";
import { syncPlan } from "@/lib/talent/plan";
import { jobOut, portalGet, portalPost } from "@/lib/talent/portal";
import { jobShort } from "@/lib/talent/short";
import { builtins, cleanTile, drill, FIELDS, MEASURE_NAME, MEASURE_ON, options, runTile } from "@/lib/talent/board";
import { checkHook, send } from "@/lib/talent/hooks";
import { classify, parseCv, parseJd } from "@/lib/talent/parse";
import { counts, describe, isEmpty, NO_FILTERS, readQuestion, search } from "@/lib/talent/query";
import { readAction, readBoard, readTile, understood } from "@/lib/talent/read";
import { loadSample, removeSample } from "@/lib/talent/sample";
import { scoped } from "@/lib/talent/scope";
import { checksFor, jobSector, SECTOR_NAMES, SECTORS } from "@/lib/talent/sectors";
import { RATE, speak, VoiceError, voiceReady, voiceSession } from "@/lib/talent/speech";
import { agreement, BASE, scorer, total, tune } from "@/lib/talent/score";
import { activeTuning, rank, weightsFor } from "@/lib/talent/service";
import { addPeople, getDb, remove, save, sha, talentStore, tid } from "@/lib/talent/store";
import { extractText, MAX_FILE, tidy } from "@/lib/talent/extract";
import { DIMS, STAGE_NAME, STAGES, type Applicant, type Board, type Client, type Cond, type Filters, type Stage, type Tile, type TileData, type TJob, type Tuning } from "@/lib/talent/types";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const no = (error: string, status = 400) => NextResponse.json({ error }, { status });
const row = (a: Applicant) => ({ id: a.id, name: a.name, title: a.title, years: a.years, location: a.location, region: a.region, skills: a.skills.slice(0, 8), more: Math.max(0, a.skills.length - 8), noticeDays: a.noticeDays, source: a.source, at: a.at, needsReview: a.needsReview ?? null, sample: !!a.sample });
const safeClient = ({ webhookSecret, apiKeyHash, loginHash, ...c }: Client, full = true) => ({ ...c, ...(full ? {} : { logo: c.logo ? "yes" : "", about: "", faq: [], perks: [] }), hasSecret: !!webhookSecret, hasKey: !!apiKeyHash, hasLogin: !!loginHash });
/** Sample people and activity can be hidden with one switch, kept in a cookie. */
const samplesOn = (req: Request) => !/(?:^|;\s*)rs=0(?:;|$)/.test(req.headers.get("cookie") ?? "");
const conds = (v: unknown): Cond[] => (Array.isArray(v) ? v : []).slice(0, 12).flatMap((c: Record<string, unknown>) => (DIMS.includes(c?.dim as never) && str(c?.value, 80) ? [{ dim: c.dim as Cond["dim"], value: str(c.value, 80) }] : []));
const range = (v: unknown) => (Number(v) > 0 ? Math.min(3650, Number(v)) : null);
/** What an employer's own login may do. Everything else is for Recorem's team. */
const EMPLOYER_MAY = new Set(["job.write", "job.open", "job.ready", "job.tailor", "job.copy", "job.ask", "job.delete", "sim", "profile", "redo", "note", "message", "meet", "offer", "brief", "plan.draft", "ask", "review", "label", "tune", "tuning.use", "preview", "jd", "job", "webhook", "webhook.test", "key", "stage", "board", "board.delete", "tiles", "drill", "voice.token", "voice.say", "logout"]);
/** One sentence for a chart, for reading out. */
const sayTile = (t: Tile, d: TileData): string => {
  const u = (n: number | null) => (n === null ? "no data" : `${n.toLocaleString("en-US")}${d.unit === "%" ? "%" : d.unit ? ` ${d.unit === "yrs" ? "years" : d.unit}` : ""}`);
  const has = d.rows.filter((r) => r.n);
  if (!d.records) return `There is nothing to show for ${t.title}.`;
  if (t.kind === "kpi") return `${t.title}: ${u(d.value)}.`;
  if (t.kind === "funnel") return `Of ${d.rows[0].n} applications, ${d.rows[STAGES.indexOf("interview")].n} reached an employer interview and ${d.rows[STAGES.indexOf("hired")].n} were hired.`;
  if (t.kind === "line") return `${t.title}. The latest ${t.by} has ${u(d.rows.at(-1)?.n ?? 0)}, and the highest was ${u(Math.max(...d.rows.map((r) => r.n ?? 0)))}.`;
  return `${t.title}. ${has.slice(0, 3).map((r) => `${r.name}, ${u(r.n)}`).join("; ")}.`;
};
const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const list = (v: unknown) => (Array.isArray(v) ? v.map((x) => str(x, 60)).filter(Boolean).slice(0, 15) : []);
const csv = (v: unknown) => {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // stops spreadsheet formulas hidden in a CV
  return `"${s.replace(/"/g, '""')}"`;
};
/** A streamed reply: one JSON object per line. */
const stream = (fn: (out: (o: unknown) => void) => Promise<void>) => {
  const enc = new TextEncoder();
  let open = true;
  return new Response(
    new ReadableStream({
      async start(c) {
        const out = (o: unknown) => {
          if (open) c.enqueue(enc.encode(JSON.stringify(o) + "\n"));
        };
        try {
          await fn(out);
        } catch (e) {
          console.error("[talent stream]", e);
          out({ type: "error", error: "Something went wrong. Please try again." });
        }
        if (open) c.close();
        open = false;
      },
      cancel() {
        open = false;
      },
    }),
    { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } },
  );
};
type Ctx = { params: Promise<{ path: string[] }> };

export async function GET(req: Request, { params }: Ctx) {
  const [what, id] = (await params).path;
  const who = await whoIs(req);
  if (what === "status") return NextResponse.json({ in: !!who, team: who?.clientId === null, staff: !!who?.staff, clientId: who?.clientId ?? null, employers: who?.staff ? [...(await getDb()).clients.values()].map((c) => ({ id: c.id, name: c.name, sample: c.sample })).sort((a, b) => a.name.localeCompare(b.name)) : [], employer: who?.clientId ? ((await getDb()).clients.get(who.clientId)?.name ?? "") : null, needsPass: needsPass(), ai: talentAi, voice: voiceReady, store: talentStore });
  if (!who) return no("Sign in first", 401);
  const team = who.clientId === null;
  const db = scoped(await getDb(), who.clientId, samplesOn(req));
  const u = new URL(req.url).searchParams;
  const people = [...db.people.values()];
  const mine = await portalGet(what, id, u, { db, team, staff: !!who.staff, clientId: who.clientId, by: "", samples: samplesOn(req) });
  if (mine) return mine;

  if (what === "overview") {
    const labels = [...db.labels.values()];
    return NextResponse.json({
      ai: talentAi, store: talentStore, team, ...counts(people), samples: [...(await getDb()).people.values()].filter((p) => p.sample && (team || db.people.has(p.id))).length, samplesOn: samplesOn(req),
      optedIn: people.filter((p) => p.consentTraining).length, needsReview: people.filter((p) => p.needsReview).length,
      clients: [...db.clients.values()].map((c) => ({ ...safeClient(c, !team), jobs: [...db.jobs.values()].filter((j) => j.clientId === c.id && j.open).length, applications: [...db.applications.values()].filter((a) => a.clientId === c.id).length, labels: labels.filter((l) => l.clientId === c.id).length, tuning: activeTuning(db, c.id)?.version ?? null })),
      jobs: [...db.jobs.values()].sort((a, b) => b.at - a.at).map((j) => ({ ...jobOut(j), applications: [...db.applications.values()].filter((a) => a.jobId === j.id).length })),
      recent: [...db.applications.values()].sort((a, b) => b.at - a.at).slice(0, 8).map((a) => ({ id: a.candidateId, name: db.people.get(a.candidateId)?.name ?? "Removed", job: db.jobs.get(a.jobId)?.title ?? "Removed job", via: a.via, at: a.at })),
    });
  }
  if (what === "boards") return NextResponse.json({ boards: [...builtins(!team), ...[...db.boards.values()].sort((a, b) => b.at - a.at)], options: options(db), fields: FIELDS, measures: MEASURE_ON, measureNames: MEASURE_NAME });
  if (what === "types") return NextResponse.json({ sectors: SECTOR_NAMES, types: Object.entries(SECTORS).flatMap(([sector, s]) => s.types.map((t) => ({ sector, ...t }))) });
  if (what === "pipeline") {
    const jid = u.get("job");
    const cid = u.get("client");
    const apps = [...db.applications.values()].filter((a) => (!jid || a.jobId === jid) && (!cid || a.clientId === cid)).sort((a, b) => b.stageAt - a.stageAt);
    const sc = new Map<string, ReturnType<typeof scorer>>();
    const count = Object.fromEntries([...STAGES, "rejected" as const].map((s) => [s, apps.filter((a) => a.stage === s).length]));
    const shown = [...STAGES, "rejected" as const].flatMap((s) => apps.filter((a) => a.stage === s).slice(0, 40));
    return NextResponse.json({ count, total: apps.length, rows: shown.flatMap((a) => {
      const p = db.people.get(a.candidateId);
      const j = db.jobs.get(a.jobId);
      if (!p || !j) return [];
      if (!sc.has(j.id)) sc.set(j.id, scorer(j));
      return [{ id: a.id, candidateId: p.id, name: p.name, sample: !!p.sample, job: j.title, employer: db.clients.get(j.clientId)?.name ?? "", stage: a.stage, stageAt: a.stageAt, at: a.at, via: a.via, checks: j.checks, score: Math.round(total(sc.get(j.id)!(p), weightsFor(db, j.clientId))), last: a.log.at(-1) }];
    }) });
  }
  if (what === "people" && id) {
    const a = db.people.get(id);
    if (!a) return no("Not found", 404);
    return NextResponse.json({ ...a, applications: [...db.applications.values()].filter((x) => x.candidateId === id).map((x) => ({ job: db.jobs.get(x.jobId)?.title ?? "Removed job", at: x.at, via: x.via })) });
  }
  if (what === "people") {
    const n = (k: string) => (u.get(k) ? Number(u.get(k)) : null);
    const f: Filters = { ...NO_FILTERS, skills: u.getAll("skill"), minYears: n("min"), maxYears: n("max"), region: (u.get("region") as Filters["region"]) || null, location: u.get("location"), text: u.get("text") };
    let r = search(people, f);
    if (u.get("review")) r = r.filter((x) => x.needsReview);
    const from = Math.max(0, Number(u.get("from")) || 0);
    return NextResponse.json({ total: r.length, rows: r.slice(from, from + 50).map(row) });
  }
  if (what === "matches" && id) {
    const j = db.jobs.get(id);
    if (!j) return no("Not found", 404);
    const t = Date.now();
    const all = rank(db, j);
    return NextResponse.json({ job: jobOut(j), ms: Date.now() - t, total: all.length, tuning: activeTuning(db, j.clientId)?.version ?? null, rows: all.slice(0, 50) });
  }
  if (what === "teach" && id) {
    // Mixes likely, borderline and unlikely people, so the verdicts teach something.
    const j = db.jobs.get(id);
    if (!j) return no("Not found", 404);
    const open = rank(db, j).filter((m) => m.label === null);
    const pick = [0, 0.02, 0.05, 0.1, 0.18, 0.3].map((p) => open[Math.floor(p * open.length)]).filter((m, i, l) => m && l.indexOf(m) === i);
    return NextResponse.json({ rows: pick.map(({ name, ...m }) => ({ ...m, skills: db.people.get(m.id)!.skills.slice(0, 12), degrees: db.people.get(m.id)!.degrees, certs: db.people.get(m.id)!.certs.slice(0, 3) })) });
  }
  if (what === "tuning" && id) {
    const labels = [...db.labels.values()].filter((l) => l.clientId === id);
    return NextResponse.json({
      base: BASE, weights: weightsFor(db, id), labels: labels.length, fits: labels.filter((l) => l.fit).length, exportable: labels.filter((l) => db.people.get(l.candidateId)?.consentTraining).length,
      versions: [...db.tunings.values()].filter((t) => t.clientId === id).sort((a, b) => b.version - a.version),
      recent: labels.sort((a, b) => b.at - a.at).slice(0, 12).map((l) => ({ ...l, name: db.people.get(l.candidateId)?.name ?? "Removed", job: db.jobs.get(l.jobId)?.title ?? "Removed job" })),
    });
  }
  if (what === "export" && id === "candidates.csv") {
    const head = "Name,Title,Years,Location,Region,Email,Phone,Skills,Certificates,Source,Added\r\n";
    return new Response("\ufeff" + head + people.map((a) => [a.name, a.title, a.years, a.location, a.region, a.email, a.phone, a.skills.join("; "), a.certs.join("; "), a.source, new Date(a.at).toISOString().slice(0, 10)].map(csv).join(",")).join("\r\n"), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="recorem-candidates.csv"' } });
  }
  if (what === "export" && id === "training.jsonl" && team) {
    const rows = trainingRows([...db.labels.values()].filter((l) => l.clientId === u.get("client")), db.jobs, db.people);
    return new Response(rows.map((r) => JSON.stringify(r)).join("\n"), { headers: { "Content-Type": "application/jsonl", "Content-Disposition": 'attachment; filename="recorem-training.jsonl"' } });
  }
  return no("Not found", 404);
}

export async function POST(req: Request, { params }: Ctx) {
  const [what] = (await params).path;
  // Only our own pages may change things, even with a valid cookie.
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== (req.headers.get("x-forwarded-host") ?? req.headers.get("host"))) return no("Not allowed", 403);
  if (what === "login") {
    if (limited(`login:${ipOf(req)}`, 8, 10 * 60_000)) return no("Too many tries. Wait 10 minutes.", 429);
    return (await signIn(str(((await req.json().catch(() => ({}))) as { passcode?: string }).passcode))) ? NextResponse.json({ ok: true }) : no("Wrong passcode", 401);
  }
  if (what === "logout") {
    await signOut();
    return NextResponse.json({ ok: true });
  }
  const who = await whoIs(req);
  if (!who) return no("Sign in first", 401);
  if (what === "view") {
    // Recorem's team looks at the portal the way one employer sees it, or goes back.
    if (!who.staff) return no("Only Recorem's team can do this", 403);
    const id = str(((await req.json().catch(() => ({}))) as { clientId?: string }).clientId, 60);
    if (id && !(await getDb()).clients.has(id)) return no("Not found", 404);
    await viewAs(id);
    return NextResponse.json({ ok: true });
  }
  const team = who.clientId === null;
  if (!team && !EMPLOYER_MAY.has(what)) return no("Only Recorem's team can do this", 403);
  const db = scoped(await getDb(), who.clientId, samplesOn(req));
  const by = team ? "Recorem team" : `${db.clients.get(who.clientId!)?.name ?? "Employer"}${who.staff ? " (by Recorem's team)" : ""}`;

  if (what === "upload") {
    const fd = await req.formData();
    const files = fd.getAll("files").filter((f): f is File => f instanceof File).slice(0, 25);
    const optIn = fd.get("training") === "yes";
    const out: { file: string; result: string }[] = [];
    const add: Omit<Applicant, "id" | "versions">[] = [];
    for (const f of files) {
      if (f.size > MAX_FILE) {
        out.push({ file: f.name, result: "Too big (8 MB at most)" });
        continue;
      }
      try {
        const text = await extractText(Buffer.from(await f.arrayBuffer()), f.name);
        const kind = classify(text, f.name);
        if (kind === "cv") add.push({ ...parseCv(text, f.name), source: "Upload", at: Date.now(), consentTraining: optIn, consentNote: optIn ? "Uploader confirmed the opt-in" : "Not opted in" });
        out.push({ file: f.name, result: kind === "cv" ? "Added" : kind === "jd" ? "This is a job description. Add it under Jobs." : kind === "scan" ? "No readable text (a scan)" : "Doesn't look like a CV" });
      } catch {
        out.push({ file: f.name, result: "Couldn't read this file" });
      }
    }
    const r = await addPeople(add);
    return NextResponse.json({ added: r.added, merged: r.merged, files: out });
  }

  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const job = db.jobs.get(str(b.jobId));
  const client = db.clients.get(str(b.clientId));
  try {
    const mine = await portalPost(what, b, { db, team, staff: !!who.staff, clientId: who.clientId, by, samples: samplesOn(req) });
    if (mine) return mine;
  } catch (e) {
    console.error("[portal]", what, e);
    return no((e as Error).message || "Something went wrong");
  }

  switch (what) {
    case "import": {
      // Used by scripts/import-cvs.ts, which has already turned files into text.
      const items = (Array.isArray(b.items) ? b.items : []).slice(0, 200) as { file: string; text: string }[];
      const consent = b.consentTraining === true;
      const note = str(b.consentNote, 300);
      if (consent && !note) return no("Say who confirmed the training consent");
      const skipped: { file: string; kind: string }[] = [];
      const add: Omit<Applicant, "id" | "versions">[] = [];
      const jds: { file: string; text: string }[] = [];
      for (const it of items) {
        const text = tidy(String(it.text ?? ""));
        const file = str(it.file, 200);
        const kind = classify(text, file);
        if (kind === "cv") {
          const p = parseCv(text, file);
          add.push({ ...p, source: str(b.source) || "Import", at: Date.now(), consentTraining: consent, consentNote: consent ? note : "Not opted in", ...(p.email || p.phone ? {} : { needsReview: "No email or phone in the CV" }) });
        } else if (kind === "jd") jds.push({ file, text });
        else skipped.push({ file, kind });
      }
      const r = await addPeople(add);
      return NextResponse.json({ added: r.added, merged: r.merged, skipped, jds: jds.map((x) => ({ ...parseJd(x.text, x.file), ...x })) });
    }
    case "ask": {
      const q = str(b.q, 600);
      if (!q) return no("Ask a question");
      const voice = b.voice === true;
      const page = str(b.page, 20);
      const hist = (Array.isArray(b.history) ? b.history : []).slice(-4).map((h: { q?: string; a?: string }) => ({ q: str(h.q, 600), a: str(h.a, 2000) })).filter((h) => h.q && h.a);
      const people = [...db.people.values()];
      const jobs = [...db.jobs.values()];
      return stream(async (out) => {
        const t = Date.now();
        const act = readAction(q, db);
        if (act) {
          const names: Record<string, string> = { boards: "the dashboards", people: "candidates", jobs: "jobs and matches", pipeline: "the pipeline", tuning: "tuning", careers: "the careers page", connect: "connectors" };
          out({ type: "action", action: act });
          out({ type: "instant", text: act.do === "open" ? `Opening ${names[act.page]}.` : act.do === "filter" ? `Showing only ${act.filters.map((c) => c.value).join(", ")}.` : act.do === "clear" ? "Filters cleared." : act.do === "range" ? (act.days ? `Showing the last ${act.days} days.` : "Showing all time.") : act.do === "add" ? "Added to your dashboard." : act.do === "save" ? "Saving the dashboard." : "Goodbye.", rows: [], ms: Date.now() - t });
          return out({ type: "done", by: "engine" });
        }
        if (/^(?:please |can you |ava,? )*(?:reject|move|advance|promote|shortlist)\s+\S/i.test(q)) {
          out({ type: "instant", text: "Moving or rejecting someone is a person's decision, so I can't do it. Open the pipeline and move their card yourself.", rows: [], ms: Date.now() - t });
          return out({ type: "done", by: "engine" });
        }
        const known = understood(q, db);
        const draft = readBoard(q, db, !team);
        if (draft) {
          out({ type: "board", board: draft });
          out({ type: "instant", text: `Here is a draft of ${draft.name} with ${draft.tiles.length} tile${draft.tiles.length === 1 ? "" : "s"}. Save it if you like it, or tell me what to change.`, rows: [], ms: Date.now() - t });
          return out({ type: "done", by: "engine" });
        }
        const tile = readTile(q, db);
        const td = tile && runTile(db, tile);
        if (tile && td) out({ type: "tile", tile, data: td });
        const f = readQuestion(q);
        const best = /\b(best|top|rank|shortlist|match(?:es)?|suit(?:able|ed)?|fit)\b/i.test(q) ? jobs.map((j) => ({ j, n: j.title.toLowerCase().split(/\W+/).filter((w) => w.length > 2 && q.toLowerCase().includes(w)).length })).sort((x, y) => y.n - x.n)[0] : undefined;
        let ids: string[] = [];
        let text: string;
        if (tile && td) text = sayTile(tile, td);
        else if (best && best.n >= 2) {
          const r = rank(db, best.j).slice(0, 5);
          ids = r.map((x) => x.id);
          text = `Top ${r.length} for ${best.j.title}: ${r.map((x) => `${x.name}, ${Math.round(x.score)}%`).join("; ")}.`;
        } else if (isEmpty(f)) text = `I'm not sure what to look up. The pool has ${people.length.toLocaleString("en-US")} people. Ask for a skill, years of experience, a city, or the best people for an open job.`;
        else {
          const r = search(people, f);
          ids = r.slice(0, 50).map((x) => x.id);
          text = r.length ? `${r.length.toLocaleString("en-US")} ${r.length === 1 ? "person" : "people"} ${describe(f)}. ${r.length > 3 ? "The closest are" : "They are"} ${r.slice(0, 3).map((x) => x.name + (x.years !== null ? ` with ${x.years} years` : "")).join(", ")}.${r.some((x) => x.sample) ? ` This includes ${r.filter((x) => x.sample).length} sample people.` : ""}` : `Nobody in the pool ${describe(f)}. ${f.noticeMax !== null ? "Most CVs don't state a notice period, so try without it." : "Try fewer conditions."}`;
        }
        const rows = (l: string[]) => l.slice(0, 12).flatMap((i) => (db.people.has(i) ? [row(db.people.get(i)!)] : []));
        out({ type: "instant", text, rows: rows(ids), ms: Date.now() - t });
        // Aloud, a question we fully understood is already answered; waiting for the AI would only add silence.
        if (!talentAi || (voice && known && (tile || (best && best.n >= 2) || !isEmpty(f)))) return out({ type: "done", by: "engine" });
        try {
          const r = await askPool(q, hist, db, (j) => weightsFor(db, j.clientId), { text: (x) => out({ type: "text", text: x }), tile: (tl, data) => out({ type: "tile", tile: tl, data }), board: (bd) => out({ type: "board", board: { ...bd, id: "", clientId: "" } }), action: (action) => out({ type: "action", action }) }, { voice, employer: team ? null : by, page });
          out({ type: "done", by: "ai", rows: r.ids.length ? rows(r.ids) : undefined, ms: Date.now() - t });
        } catch (e) {
          console.error("[talent ask]", e);
          out({ type: "done", by: "engine", note: "Recorem AI didn't answer, so this is the instant search result." });
        }
      });
    }
    case "review": {
      if (!job) return no("Pick a job");
      if (!talentAi) return no("Recorem AI isn't connected on this server. The match scores still work.", 503);
      const top = rank(db, job).slice(0, Math.min(15, Math.max(1, Number(b.count) || 10))).filter((m) => !m.review || m.review.at < job.at);
      const taught = [...db.labels.values()].filter((l) => l.clientId === job.clientId && l.jobId === job.id).sort((x, y) => y.at - x.at).slice(0, 10).flatMap((l) => {
        const a = db.people.get(l.candidateId);
        return a ? [{ fit: l.fit, title: a.title, skills: a.skills.slice(0, 10), reason: l.reason }] : [];
      });
      return stream(async (out) => {
        out({ type: "start", total: top.length });
        let i = 0;
        const work = async () => {
          while (i < top.length) {
            const m = top[i++];
            try {
              const r = await reviewOne(job, db.people.get(m.id)!, taught);
              await save("reviews", [r]);
              out({ type: "review", review: r });
            } catch (e) {
              console.error("[talent review]", e);
              out({ type: "failed", id: m.id });
            }
          }
        };
        // The first one alone fills the prompt cache, then five at a time.
        if (top.length > 1) {
          const rest = top.splice(1);
          await work();
          top.push(...rest);
        }
        await Promise.all(Array.from({ length: 5 }, work));
        out({ type: "done" });
      });
    }
    case "label": {
      const a = db.people.get(str(b.candidateId));
      if (!job || !a) return no("Not found", 404);
      const id = `${job.id}:${a.id}`;
      if (b.fit === null) await remove("labels", [id]);
      else await save("labels", [{ id, clientId: job.clientId, jobId: job.id, candidateId: a.id, fit: b.fit === true, reason: str(b.reason, 300), at: Date.now() }]);
      if (b.fit === true) void send(db.clients.get(job.clientId)!, "candidate.good_fit", { id: a.id, name: a.name, job: job.title, jobId: job.id });
      return NextResponse.json({ ok: true, labels: [...db.labels.values()].filter((l) => l.clientId === job.clientId).length });
    }
    case "tune": {
      if (!client) return no("Pick a client");
      const mine = [...db.tunings.values()].filter((t) => t.clientId === client.id);
      try {
        const t = tune(client.id, Math.max(0, ...mine.map((x) => x.version)) + 1, [...db.labels.values()].filter((l) => l.clientId === client.id), db.jobs, db.people);
        await save("tunings", [...(t.active ? mine.filter((x) => x.active).map((x) => ({ ...x, active: false })) : []), t]);
        return NextResponse.json({ ok: true, tuning: t });
      } catch (e) {
        return no((e as Error).message);
      }
    }
    case "tuning.use": {
      if (!client) return no("Pick a client");
      const mine = [...db.tunings.values()].filter((t) => t.clientId === client.id);
      await save("tunings", mine.map((t): Tuning => ({ ...t, active: t.version === b.version })));
      return NextResponse.json({ ok: true });
    }
    case "preview": {
      // What changes in the top 10 when tuning is on.
      if (!job) return no("Pick a job");
      const name = (m: { id: string; name: string; score: number }) => ({ id: m.id, name: m.name, score: m.score });
      const sc = scorer(job);
      const rows = [...db.labels.values()].filter((l) => l.jobId === job.id && db.people.has(l.candidateId)).map((l) => ({ job: job.id, f: sc(db.people.get(l.candidateId)!), fit: l.fit }));
      return NextResponse.json({ before: rank(db, job, BASE).slice(0, 10).map(name), after: rank(db, job).slice(0, 10).map(name), agreeBefore: agreement(rows, BASE), agreeAfter: agreement(rows, weightsFor(db, job.clientId)) });
    }
    case "jd": {
      const jd = str(b.jd, 20000);
      if (jd.length < 40) return no("Paste the full job description");
      return NextResponse.json(parseJd(jd));
    }
    case "job": {
      const old = db.jobs.get(str(b.id));
      if (str(b.id) && !old) return no("Not found", 404);
      const c = db.clients.get(str(b.clientId));
      if (!c || !str(b.title)) return no("A job needs an employer and a title");
      const open = b.open === undefined && old ? old.open : b.open !== false;
      const closes = b.closes === undefined ? old?.closes : Number(b.closes) || null;
      const j: TJob = { ...old, id: old?.id ?? tid("j"), clientId: c.id, title: str(b.title, 100), location: str(b.location, 80), pay: str(b.pay, 60), jd: str(b.jd, 20000), must: list(b.must), nice: list(b.nice), minYears: Math.max(0, Math.min(30, Number(b.minYears) || 0)), open, opened: old?.opened ?? (open ? Date.now() : undefined), short: old?.short ?? (await jobShort()), kind: b.kind === undefined ? old?.kind : str(b.kind, 30), openings: b.openings === undefined ? old?.openings : Math.max(1, Math.min(999, Math.round(Number(b.openings)) || 1)), closes, at: Date.now(), source: old?.source ?? (str(b.source, 60) || "Added by hand"), sector: "", checks: [] };
      j.sector = SECTOR_NAMES.includes(str(b.sector)) ? str(b.sector) : jobSector(j);
      j.checks = Array.isArray(b.checks) ? list(b.checks) : (old?.checks ?? checksFor(j));
      const redraw = !!old && (old.sector !== j.sector || [old.must, old.checks].map(String).join("|") !== [j.must, j.checks].map(String).join("|"));
      await save("jobs", [j]);
      if (old?.plan) await syncPlan(j, c, redraw);
      return NextResponse.json({ ok: true, job: jobOut(j) });
    }
    case "client": {
      const old = db.clients.get(str(b.id, 40));
      const name = str(b.name, 60);
      if (!name) return no("Give the employer a name");
      const id = old?.id ?? name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
      if (!id || (!old && (await getDb()).clients.has(id))) return no("Another employer already uses that name");
      const c: Client = { ...(old ?? { id, sample: false, webhook: "", webhookSecret: "", apiKeyHash: "", apiKeyHint: "", at: Date.now() }), name, region: ["US", "IN", "GCC", "SEA"].includes(str(b.region)) ? (str(b.region) as Client["region"]) : "Other", sector: SECTOR_NAMES.includes(str(b.sector)) ? str(b.sector) : (old?.sector ?? ""), color: /^#[0-9a-f]{6}$/i.test(str(b.color)) ? str(b.color) : "#5B5BF7", tagline: str(b.tagline, 120) };
      await save("clients", [c]);
      return NextResponse.json({ ok: true, client: safeClient(c) });
    }
    case "webhook": {
      if (!client) return no("Pick a client");
      const url = str(b.url, 500);
      if (url) {
        const bad = await checkHook(url);
        if (bad) return no(bad);
      }
      const secret = url ? client.webhookSecret || `whsec_${randomBytes(24).toString("hex")}` : "";
      await save("clients", [{ ...client, webhook: url, webhookSecret: secret }]);
      return NextResponse.json({ ok: true, secret: secret !== client.webhookSecret ? secret : undefined });
    }
    case "webhook.test":
      if (!client) return no("Pick a client");
      return NextResponse.json(await send(client, "test", { name: "Test candidate", job: "Test job" }));
    case "key": {
      if (!client) return no("Pick a client");
      const key = `rk_${randomBytes(24).toString("hex")}`;
      await save("clients", [{ ...client, apiKeyHash: sha(key), apiKeyHint: key.slice(-4) }]);
      return NextResponse.json({ key });
    }
    case "login.code": {
      // The employer's own way in. Making a new one signs out anyone using the old one.
      if (!client) return no("Pick a client");
      const code = b.off === true ? "" : `re_${randomBytes(16).toString("hex")}`;
      await save("clients", [{ ...client, loginHash: code ? sha(code) : "", loginHint: code.slice(-4) }]);
      return NextResponse.json({ code });
    }
    case "tiles": {
      // Figures for a dashboard, saved or still being edited.
      const extra = conds(b.filters);
      const days = range(b.days);
      const t0 = Date.now();
      const tiles = (Array.isArray(b.tiles) ? b.tiles : []).slice(0, 24).map((x, i) => cleanTile(x, i));
      return NextResponse.json({ data: Object.fromEntries(tiles.flatMap((t) => (t ? [[t.id, runTile(db, t, extra, days)]] : []))), ms: Date.now() - t0 });
    }
    case "drill": {
      const t = cleanTile({ ...(b.tile as object), kind: "bar", by: (b.tile as Tile)?.by ?? "week" }, 0);
      if (!t) return no("Nothing to show");
      const r = drill(db, t.source, [...t.filters, ...conds(b.filters)], range(b.days));
      return NextResponse.json({ total: r.length, rows: r.slice(0, 100).map((x) => ({ ...row(x.p), note: x.note })) });
    }
    case "board": {
      const old = db.boards.get(str(b.id, 60));
      const tiles = (Array.isArray(b.tiles) ? b.tiles : []).slice(0, 24).flatMap((x, i) => cleanTile(x, i) ?? []);
      if (new Set(tiles.map((t) => t.id)).size !== tiles.length) return no("Two tiles have the same id");
      const name = str(b.name, 60);
      if (!name || !tiles.length) return no("A dashboard needs a name and at least one tile");
      const bd: Board = { id: old?.id ?? tid("b"), clientId: old?.clientId ?? who.clientId ?? "", name, tiles, at: Date.now(), by };
      await save("boards", [bd]);
      return NextResponse.json({ ok: true, board: bd });
    }
    case "board.delete": {
      const old = db.boards.get(str(b.id, 60));
      if (!old) return no("Not found", 404);
      await remove("boards", [old.id]);
      return NextResponse.json({ ok: true });
    }
    case "sample": {
      if (b.on === true) return NextResponse.json({ ok: true, ...(await loadSample()) });
      await removeSample();
      return NextResponse.json({ ok: true });
    }
    case "voice.token":
      if (!voiceReady) return no("Live voice isn't connected on this server", 503);
      if (limited(`voice:${who.clientId ?? "team"}:${ipOf(req)}`, 20, 600_000)) return no("Too many voice sessions. Wait a few minutes.", 429);
      try {
        return NextResponse.json(await voiceSession());
      } catch (e) {
        return no(e instanceof VoiceError ? e.message : "Voice couldn't start", 502);
      }
    case "voice.say":
      if (!voiceReady) return no("Live voice isn't connected on this server", 503);
      try {
        return new Response(await speak(str(b.text, 700), str(b.before, 400), `${who.clientId ?? "team"}:${ipOf(req)}`, req.signal), { headers: { "Content-Type": "audio/pcm", "X-Rate": String(RATE), "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
      } catch (e) {
        return no(e instanceof VoiceError ? e.message : "Voice stopped", 502);
      }
    case "forget": {
      const id = str(b.candidateId);
      if (!db.people.has(id)) return no("Not found", 404);
      await forget(id);
      return NextResponse.json({ ok: true });
    }
  }
  return no("Not found", 404);
}
