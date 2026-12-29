"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { Board, Cond, Dim, Measure, Source, Tile, TileData } from "@/lib/talent/types";
import { get, post, type Row } from "./api";
import type { Draft } from "./Ava";
import { People } from "./Bits";
import { Chart } from "./Charts";

export interface Meta { boards: Board[]; options: Partial<Record<Dim, string[]>>; fields: Record<Source, Dim[]>; measures: Record<Source, Measure[]>; measureNames: Record<Measure, string> }
const ROW = 46;
const GAP = 12;
const KIND: [Tile["kind"], string, string][] = [["kpi", "Number", "ti-number"], ["bar", "Bars", "ti-chart-bar"], ["column", "Columns", "ti-chart-histogram"], ["line", "Line over time", "ti-chart-line"], ["funnel", "Hiring funnel", "ti-filter"], ["matrix", "Grid of two fields", "ti-grid-dots"], ["table", "Table", "ti-table"]];
const SRC: Record<Source, string> = { people: "People", applications: "Applications", jobs: "Jobs", verdicts: "Verdicts" };
export const DIM: Record<Dim, string> = { skill: "Skill", industry: "Industry", city: "City", country: "Country", experience: "Experience", education: "Education", notice: "Notice period", channel: "Channel", employer: "Employer", job: "Job", stage: "Stage", week: "Week", month: "Month", status: "Open or closed", verdict: "Verdict", data: "Sample or real" };

/** Everything slides up into free space; the tile being moved goes first at its spot. */
function pack(tiles: Tile[], moved = ""): Tile[] {
  const done: Tile[] = [];
  for (const t of [...tiles].sort((a, b) => a.y - (a.id === moved ? 0.5 : 0) - (b.y - (b.id === moved ? 0.5 : 0)) || a.x - b.x)) {
    const y = done.filter((p) => p.x < t.x + t.w && t.x < p.x + p.w).reduce((m, p) => Math.max(m, p.y + p.h), 0);
    done.push({ ...t, y });
  }
  return tiles.map((t) => done.find((d) => d.id === t.id)!);
}

export interface View { filters: Cond[]; days: number | null }
export function Boards({ team, samples, samplesOn, view, setView, draft, setDraft, unsaved, saveTick, pick, setPick, onOpen, onAsk, reload }: {
  team: boolean; samples: number; samplesOn: boolean; view: View; setView: (v: View) => void; draft: Draft | null; setDraft: (d: Draft | null) => void; unsaved: RefObject<Draft | null>; saveTick: number; pick: string; setPick: (id: string) => void; onOpen: (id: string) => void; onAsk: (q: string) => void; reload: () => void;
}) {
  const clearDraft = useCallback(() => setDraft(null), [setDraft]);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [work, setWork] = useState<Draft | null>(null); // the copy being looked at or changed
  const [edit, setEdit] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [sel, setSel] = useState("");
  const [data, setData] = useState<Record<string, TileData>>({});
  const [ms, setMs] = useState<number | null>(null);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [asTable, setAsTable] = useState<Set<string>>(new Set());
  const [people, setPeople] = useState<{ title: string; total: number; rows: Row[] } | null>(null);
  const [sure, setSure] = useState(false);
  const [words, setWords] = useState("");
  const [loading, setLoading] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(1000);
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number; size: boolean } | null>(null);
  const load = useCallback(() => get<Meta>("boards").then((m) => { setMeta(m); return m; }, (e) => { setErr(e.message); return null; }), []);
  useEffect(() => { void load(); }, [load, samples, samplesOn]);
  const saved = meta?.boards.find((b) => b.id === pick) ?? meta?.boards[0];
  useEffect(() => {
    if (draft) {
      setWork({ ...draft, tiles: pack(draft.tiles) });
      setEdit(true);
      setDirty(true);
      setSel("");
    } else if (saved) {
      setWork(saved);
      setEdit(false);
      setDirty(false);
      setSel("");
    }
    setSure(false);
  }, [draft, saved?.id, saved?.at]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, [!!work && !!meta]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { unsaved.current = dirty ? work : null; }, [dirty, work, unsaved]);
  useEffect(() => {
    if (!dirty) return;
    const stop = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", stop);
    return () => removeEventListener("beforeunload", stop);
  }, [dirty]);

  // Figures come again when a tile or filter changes, and every 15 seconds so new applications show up.
  const need = useMemo(() => JSON.stringify([work?.tiles.map(({ x, y, w: a, h, title, ...t }) => t), view, samplesOn, samples]), [work, view, samplesOn, samples]);
  useEffect(() => {
    if (!work?.tiles.length) return;
    let live = true;
    const go = () => post<{ data: Record<string, TileData>; ms: number }>("tiles", { tiles: work.tiles, ...view }).then((r) => { if (live) { setData(r.data); setMs(r.ms); setErr(""); } }, (e) => live && setErr(e.message));
    void go();
    const id = setInterval(() => !document.hidden && go(), 15000);
    return () => { live = false; clearInterval(id); };
  }, [need]); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (tiles: Tile[], moved = "") => {
    setWork((b) => b && { ...b, tiles: pack(tiles, moved) });
    setDirty(true);
  };
  const patch = (id: string, p: Partial<Tile>) => change(work!.tiles.map((t) => (t.id === id ? { ...t, ...p } : t)), id);
  const add = (kind: Tile["kind"]) => {
    const n = Math.max(0, ...work!.tiles.map((t) => Number(t.id.slice(1)) || 0)) + 1;
    const bottom = Math.max(0, ...work!.tiles.map((t) => t.y + t.h));
    const t: Tile = { id: `t${n}`, title: kind === "kpi" ? "Applications" : kind === "line" ? "Applications by week" : kind === "funnel" ? "Hiring funnel" : kind === "matrix" ? "Employer by stage" : "Applications by stage", kind, source: "applications", measure: "count", by: kind === "line" ? "week" : kind === "kpi" || kind === "funnel" ? null : kind === "matrix" ? "employer" : "stage", by2: kind === "matrix" ? "stage" : null, limit: kind === "line" ? 12 : 8, filters: [], x: 0, y: bottom, w: kind === "kpi" ? 3 : 6, h: kind === "kpi" ? 2 : 5 };
    change([...work!.tiles, t]);
    setSel(t.id);
    setTimeout(() => document.getElementById(`tile-${t.id}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 60);
  };
  const save = useCallback(async () => {
    if (!work) return;
    const builtin = meta?.boards.find((b) => b.id === work.id)?.builtin;
    try {
      const r = await post<{ board: Board }>("board", { ...work, id: builtin ? "" : work.id, name: builtin && work.name === meta?.boards.find((b) => b.id === work.id)?.name ? `${work.name} (my copy)` : work.name });
      await load();
      clearDraft();
      setPick(r.board.id);
      setEdit(false);
      setDirty(false);
      setSel("");
      setErr("");
      setNote("Saved");
      setTimeout(() => setNote(""), 2000);
    } catch (e) {
      setErr((e as Error).message);
    }
  }, [work, meta, load, clearDraft, setPick]);
  const seenTick = useRef(saveTick);
  useEffect(() => {
    if (saveTick !== seenTick.current) {
      seenTick.current = saveTick;
      void save();
    }
  }, [saveTick, save]);
  const drop = () => {
    clearDraft();
    if (saved) setWork(saved);
    setEdit(false);
    setDirty(false);
    setSel("");
  };
  const toggle = (dim: Dim, value: string) => {
    const has = view.filters.some((f) => f.dim === dim && f.value === value);
    setView({ ...view, filters: has ? view.filters.filter((f) => !(f.dim === dim && f.value === value)) : [...view.filters.filter((f) => f.dim !== dim), { dim, value }] });
  };
  const setOne = (dim: Dim, value: string) => setView({ ...view, filters: [...view.filters.filter((f) => f.dim !== dim), ...(value ? [{ dim, value }] : [])] });
  const show = async (t: Tile) => {
    try {
      const r = await post<{ total: number; rows: Row[] }>("drill", { tile: t, ...view });
      setPeople({ title: t.title, ...r });
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const sample = async (on: boolean) => {
    setLoading(true);
    try {
      document.cookie = "rs=1; path=/; max-age=31536000; samesite=strict";
      await post("sample", { on });
      reload();
      await load();
    } catch (e) {
      setErr((e as Error).message);
    }
    setLoading(false);
  };

  const narrow = w < 640;
  const col = (w + GAP) / 12;
  const place = (t: Tile) => ({ left: t.x * col, top: t.y * (ROW + GAP), width: t.w * col - GAP, height: t.h * (ROW + GAP) - GAP });
  const grab = (e: React.PointerEvent, t: Tile, size: boolean) => {
    if (e.button) return;
    e.preventDefault();
    e.stopPropagation();
    setSel(t.id);
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const [x0, y0] = [e.clientX, e.clientY];
    const s0 = box.current!.closest(".scroll")!;
    const top0 = s0.scrollTop;
    const move = (m: PointerEvent) => {
      const dx = m.clientX - x0;
      const dy = m.clientY - y0 + (s0.scrollTop - top0);
      setDrag({ id: t.id, dx, dy, size });
      const cx = Math.round(dx / col);
      const cy = Math.round(dy / (ROW + GAP));
      const min = t.kind === "kpi" ? 2 : 3;
      setWork((b) => {
        if (!b) return b;
        const p = size ? { w: Math.max(min, Math.min(12 - t.x, t.w + cx)), h: Math.max(2, Math.min(12, t.h + cy)) } : { x: Math.max(0, Math.min(12 - t.w, t.x + cx)), y: Math.max(0, t.y + cy) };
        return { ...b, tiles: pack(b.tiles.map((q) => (q.id === t.id ? { ...q, ...p } : q)), t.id) };
      });
    };
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      setDrag(null);
      setDirty(true);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  };

  if (!work || !meta) return <div className="empty">{err || "Loading…"}</div>;
  const cur = work.tiles.find((t) => t.id === sel);
  const height = Math.max(1, ...work.tiles.map((t) => t.y + t.h)) * (ROW + GAP);
  const isBuiltin = !!meta.boards.find((b) => b.id === work.id)?.builtin;
  return (
    <div className="b-wrap">
      <div className="b-bar">
        <select className="in b-pick" aria-label="Dashboard" value={draft ? "" : work.id} onChange={(e) => { clearDraft(); setPick(e.target.value); }} disabled={dirty && !draft}>
          {draft && <option value="">Draft: {work.name}</option>}
          <optgroup label="Ready-made">{meta.boards.filter((b) => b.builtin).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</optgroup>
          {meta.boards.some((b) => !b.builtin) && <optgroup label="Saved">{meta.boards.filter((b) => !b.builtin).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</optgroup>}
        </select>
        {edit ? <><button className="btn pri" onClick={save}><i className="ti ti-device-floppy" /> Save{isBuiltin && " as my copy"}</button><button className="btn" onClick={drop}>{draft ? "Discard draft" : dirty ? "Discard changes" : "Done"}</button></> : <button className="btn" onClick={() => setEdit(true)}><i className="ti ti-pencil" /> Edit</button>}
        <button className="btn" onClick={() => setDraft({ id: "", clientId: "", name: "New dashboard", tiles: [] })} disabled={dirty}><i className="ti ti-plus" /> New</button>
        {!isBuiltin && work.id && !dirty && (sure ? <span className="b-sure">Delete this dashboard? <button className="btn sm bad" onClick={async () => { try { await post("board.delete", { id: work.id }); setPick(""); await load(); } catch (e) { setErr((e as Error).message); } }}>Delete</button> <button className="btn sm" onClick={() => setSure(false)}>Keep</button></span> : <button className="btn" onClick={() => setSure(true)} aria-label="Delete this dashboard" title="Delete this dashboard"><i className="ti ti-trash" /></button>)}
        <span className="note" role="status" style={{ marginLeft: "auto" }}>{note || (ms !== null && `Live, worked out in ${ms} ms`)}</span>
      </div>
      <div className="b-bar b-fil" aria-label="Filters">
        {(["employer", "industry", "job", "country", "stage"] as Dim[]).filter((d) => team || (d !== "employer" && d !== "industry")).map((d) => { const v = view.filters.find((f) => f.dim === d)?.value ?? ""; const o = meta.options[d] ?? []; return <select key={d} className={`in ${v ? "set" : ""}`} aria-label={DIM[d]} value={v} onChange={(e) => setOne(d, e.target.value)}><option value="">{{ employer: "All employers", industry: "All industries", job: "All jobs", country: "All countries", stage: "All stages" }[d as string]}</option>{v && !o.includes(v) && <option>{v}</option>}{o.map((x) => <option key={x}>{x}</option>)}</select>; })}
        <select className={`in ${view.days ? "set" : ""}`} aria-label="Period" value={view.days ?? ""} onChange={(e) => setView({ ...view, days: Number(e.target.value) || null })}><option value="">All time</option>{[...new Set([7, 30, 60, 90, ...(view.days ? [view.days] : [])])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>Last {n} days</option>)}</select>
        {view.filters.filter((f) => !["employer", "industry", "job", "country", "stage"].includes(f.dim)).map((f) => <button key={f.dim + f.value} className="chip acc b-chip" onClick={() => toggle(f.dim, f.value)} aria-label={`Remove filter ${f.value}`}>{DIM[f.dim]}: {f.value} <i className="ti ti-x" /></button>)}
        {(view.filters.length > 0 || view.days) && <button className="btn sm" onClick={() => setView({ filters: [], days: null })}>Clear all</button>}
      </div>
      {err && <div className="err">{err}</div>}
      <div className="b-main">
        <div className="scroll" style={{ flex: 1 }}>
          {team && !samples && !edit && <div className="banner b-sample"><span><b>Want to see every industry in action?</b> Load five made-up employers with sample applicants. They are clearly marked and come off in one click.</span><button className="btn" disabled={loading} onClick={() => sample(true)}>{loading ? "Loading…" : "Load sample activity"}</button></div>}
          {samples > 0 && samplesOn && !edit && <div className="note b-sample2">Includes {samples} made-up sample people and their applications.{team && <> <button className="t-link" disabled={loading} onClick={() => sample(false)}>{loading ? "Working…" : "Remove them"}</button></>}</div>}
          {edit && <div className="b-build card">
            <label>Name<input className="in" value={work.name} maxLength={60} onChange={(e) => { setWork({ ...work, name: e.target.value }); setDirty(true); }} /></label>
            <div className="b-pal" role="group" aria-label="Add a tile">{KIND.map(([k, n, ic]) => <button key={k} className="btn sm" onClick={() => add(k)}><i className={`ti ${ic}`} /> {n}</button>)}</div>
            <form onSubmit={(e) => { e.preventDefault(); if (words.trim()) { onAsk(/dash ?board/i.test(words) ? words : `Build a dashboard with ${words}`); setWords(""); } }}><input className="in" value={words} onChange={(e) => setWords(e.target.value)} placeholder="Or describe it: funnel, applicants by city and hires by month for Sunrise Care" aria-label="Describe a dashboard" /><button className="btn" disabled={!words.trim()}><i className="ti ti-sparkles" /> Draft it</button></form>
          </div>}
          {!work.tiles.length && <div className="card empty">Add a tile above, or describe the dashboard you want.</div>}
          <div ref={box} className={`b-grid ${edit ? "edit" : ""}`} style={narrow ? undefined : { height }}>
            {[...work.tiles].sort((a, b) => a.y - b.y || a.x - b.x).map((t, i) => {
              const d = data[t.id];
              const mv = drag?.id === t.id;
              return (
                <section key={t.id} id={`tile-${t.id}`} aria-label={t.title} className={`card b-tile ${sel === t.id && edit ? "sel" : ""} ${mv ? "mv" : ""}`} style={{ ...(narrow ? { height: t.h * (ROW + GAP) - GAP } : place(t)), animationDelay: `${i * 45}ms` }} onClick={() => edit && setSel(t.id)}>
                  <header onPointerDown={edit && !narrow ? (e) => grab(e, t, false) : undefined}>
                    {edit && !narrow && <i className="ti ti-grip-vertical" aria-hidden />}
                    <h4>{t.title}</h4>
                    {!edit && t.kind !== "kpi" && <button title={asTable.has(t.id) ? "Show the chart" : "Show as a table"} aria-label={asTable.has(t.id) ? "Show the chart" : "Show as a table"} onClick={() => setAsTable((s) => { const n = new Set(s); if (!n.delete(t.id)) n.add(t.id); return n; })}><i className={`ti ${asTable.has(t.id) ? "ti-chart-bar" : "ti-table"}`} /></button>}
                    {!edit && t.source !== "jobs" && <button title="See the people behind this" aria-label={`See the people behind ${t.title}`} onClick={() => show(t)}><i className="ti ti-users" /></button>}
                    {edit && <button title="Remove tile" aria-label={`Remove ${t.title}`} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); change(work.tiles.filter((x) => x.id !== t.id)); }}><i className="ti ti-x" /></button>}
                  </header>
                  <div className="b-body">{d ? <Chart t={t} d={d} table={asTable.has(t.id)} picked={new Set(view.filters.filter((f) => f.dim === (t.kind === "funnel" ? "stage" : t.by)).map((f) => f.value.toLowerCase()))} onPick={!edit && (t.kind === "funnel" || (t.by && t.by !== "week" && t.by !== "month")) ? (n) => toggle(t.kind === "funnel" ? "stage" : t.by!, n) : undefined} /> : <div className="c-none">…</div>}</div>
                  {!!d?.ignored.length && <div className="b-ign">Not filtered by {d.ignored.map((x) => DIM[x].toLowerCase()).join(", ")}</div>}
                  {edit && !narrow && <span className="b-size" onPointerDown={(e) => grab(e, t, true)} title="Drag to resize" />}
                </section>
              );
            })}
          </div>
        </div>
        {edit && cur && <Settings key={cur.id} t={cur} meta={meta} team={team} on={(p) => patch(cur.id, p)} close={() => setSel("")} />}
      </div>
      {people && <div className="t-drawer" role="dialog" aria-label="People"><div className="pane-h">{people.title}<button className="btn sm" onClick={() => setPeople(null)} aria-label="Close"><i className="ti ti-x" /></button></div><div className="scroll" style={{ flex: 1 }}><p className="note" style={{ padding: "0 14px" }}>{people.total.toLocaleString()} {people.total === 1 ? "record" : "records"}{people.total > people.rows.length && `, first ${people.rows.length} shown`}</p><div className="t-scrollx"><People rows={people.rows} onOpen={onOpen} /></div></div></div>}
    </div>
  );
}

function Settings({ t, meta, team, on, close }: { t: Tile; meta: Meta; team: boolean; on: (p: Partial<Tile>) => void; close: () => void }) {
  const f = meta.fields[t.source].filter((d) => team || d !== "employer");
  const [fd, setFd] = useState<Dim>("stage");
  const [fv, setFv] = useState("");
  const time = (d: Dim) => d === "week" || d === "month";
  const setKind = (kind: Tile["kind"]) => on({ kind, ...(kind === "funnel" ? { source: "applications", by: null, by2: null, measure: "count" } : kind === "kpi" ? { by: null, by2: null } : { by: kind === "line" ? (t.by && time(t.by) ? t.by : "week") : (t.by && (kind === "table" || !time(t.by)) ? t.by : f.find((d) => !time(d))!), by2: kind === "matrix" ? (t.by2 ?? f.find((d) => d !== t.by && !time(d))!) : null }) });
  const setSrc = (source: Source) => {
    const n = meta.fields[source];
    on({ source, by: t.by && n.includes(t.by) ? t.by : t.kind === "kpi" ? null : t.kind === "line" ? "week" : n[0], by2: t.by2 && n.includes(t.by2) ? t.by2 : t.kind === "matrix" ? n[1] : null, measure: meta.measures[source].includes(t.measure) ? t.measure : "count", filters: t.filters.filter((c) => n.includes(c.dim)) });
  };
  const opts = meta.options[fd];
  return (
    <aside className="card b-set" aria-label="Tile settings">
      <div className="pane-h">Tile<button className="btn sm" onClick={close} aria-label="Close settings"><i className="ti ti-x" /></button></div>
      <div className="t-form pad">
        <label>Title<input className="in" value={t.title} maxLength={80} onChange={(e) => on({ title: e.target.value })} /></label>
        <label>Show as<select className="in" value={t.kind} onChange={(e) => setKind(e.target.value as Tile["kind"])}>{KIND.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        {t.kind !== "funnel" && <>
          <label>Look at<select className="in" value={t.source} onChange={(e) => setSrc(e.target.value as Source)}>{Object.entries(SRC).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          <label>Measure<select className="in" value={t.measure} onChange={(e) => on({ measure: e.target.value as Measure })}>{meta.measures[t.source].map((m) => <option key={m} value={m}>{meta.measureNames[m]}</option>)}</select></label>
        </>}
        {t.kind !== "kpi" && t.kind !== "funnel" && <label>Split by<select className="in" value={t.by ?? ""} onChange={(e) => on({ by: e.target.value as Dim })}>{f.filter((d) => (t.kind === "line" ? time(d) : true) && d !== t.by2).map((d) => <option key={d} value={d}>{DIM[d]}</option>)}</select></label>}
        {t.kind === "matrix" && <label>And by<select className="in" value={t.by2 ?? ""} onChange={(e) => on({ by2: e.target.value as Dim })}>{f.filter((d) => d !== t.by).map((d) => <option key={d} value={d}>{DIM[d]}</option>)}</select></label>}
        {t.kind !== "kpi" && t.kind !== "funnel" && <label>{t.kind === "line" ? "Periods" : "Rows, at most"}<input className="in" type="number" min={3} max={52} value={t.limit} onChange={(e) => on({ limit: Math.max(3, Math.min(52, Number(e.target.value) || 8)) })} /></label>}
        <div><div className="b-lab">Only count</div>
          <div className="t-chips">{t.filters.map((c, i) => <button key={i} className="chip acc b-chip" onClick={() => on({ filters: t.filters.filter((_, k) => k !== i) })} aria-label={`Remove ${c.value}`}>{DIM[c.dim]}: {c.value} <i className="ti ti-x" /></button>)}</div>
          <div className="b-add"><select className="in" aria-label="Field" value={fd} onChange={(e) => { setFd(e.target.value as Dim); setFv(""); }}>{f.filter((d) => !time(d)).map((d) => <option key={d} value={d}>{DIM[d]}</option>)}</select>
            {opts ? <select className="in" aria-label="Value" value={fv} onChange={(e) => setFv(e.target.value)}><option value="">Choose…</option>{opts.map((o) => <option key={o}>{o}</option>)}</select> : <input className="in" aria-label="Value" value={fv} onChange={(e) => setFv(e.target.value)} placeholder={fd === "skill" ? "Java" : "Value"} />}
            <button className="btn sm" disabled={!fv.trim() || !f.includes(fd)} onClick={() => { on({ filters: [...t.filters, { dim: fd, value: fv.trim() }] }); setFv(""); }}>Add</button></div>
        </div>
        <div><div className="b-lab">Place and size</div><div className="b-move">
          {([["Left", "ti-arrow-left", { x: Math.max(0, t.x - 1) }], ["Right", "ti-arrow-right", { x: Math.min(12 - t.w, t.x + 1) }], ["Up", "ti-arrow-up", { y: Math.max(0, t.y - 3) }], ["Down", "ti-arrow-down", { y: t.y + 6 }]] as const).map(([n, ic, p]) => <button key={n} className="btn sm" aria-label={`Move ${n.toLowerCase()}`} title={`Move ${n.toLowerCase()}`} onClick={() => on(p)}><i className={`ti ${ic}`} /></button>)}
          <button className="btn sm" onClick={() => on({ w: Math.max(2, t.w - 1) })}>Narrower</button><button className="btn sm" onClick={() => on({ w: Math.min(12 - t.x, t.w + 1) })}>Wider</button><button className="btn sm" onClick={() => on({ h: Math.max(2, t.h - 1) })}>Shorter</button><button className="btn sm" onClick={() => on({ h: Math.min(12, t.h + 1) })}>Taller</button>
        </div></div>
      </div>
    </aside>
  );
}
