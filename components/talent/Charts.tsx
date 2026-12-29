"use client";
import { useEffect, useRef, useState } from "react";
import type { Tile, TileData } from "@/lib/talent/types";

const fmt = (n: number | null | undefined, unit = "") => (n === null || n === undefined ? "–" : `${n.toLocaleString("en-US")}${unit === "%" ? "%" : ""}`);
const day = (k: string) => (k.length === 7 ? new Date(`${k}-15`).toLocaleDateString("en-GB", { month: "short", year: "2-digit" }) : new Date(k).toLocaleDateString("en-GB", { day: "numeric", month: "short" }));
const UNIT: Record<string, string> = { yrs: "years", days: "days", "%": "", "": "" };

/** Numbers roll to their new value instead of jumping. */
function Roll({ n, unit }: { n: number | null; unit: string }) {
  const [v, setV] = useState(n ?? 0);
  const from = useRef(n ?? 0);
  useEffect(() => {
    if (n === null || matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden) {
      from.current = n ?? 0;
      return setV(n ?? 0);
    }
    const a = from.current;
    const t0 = performance.now();
    let id = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / 500);
      from.current = a + (n - a) * (1 - Math.pow(1 - p, 3));
      setV(from.current);
      if (p < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [n]);
  return <>{n === null ? "–" : fmt(Number.isInteger(n) ? Math.round(v) : Math.round(v * 10) / 10, unit)}</>;
}

export function Chart({ t, d, onPick, picked, table }: { t: Tile; d: TileData; onPick?: (name: string) => void; picked?: Set<string>; table?: boolean }) {
  const kind = table && t.kind !== "kpi" ? "table" : t.kind;
  const say = (r: { name: string; n: number | null }) => `${t.by === "week" ? `Week of ${day(r.name)}` : r.name}: ${fmt(r.n, d.unit)}${UNIT[d.unit] ? ` ${UNIT[d.unit]}` : ""}`;
  const on = (name: string) => !!picked?.has(name.toLowerCase());
  if (kind === "kpi")
    return (
      <div className="c-kpi">
        <b><Roll n={d.value} unit={d.unit} />{UNIT[d.unit] && d.value !== null && <small> {UNIT[d.unit]}</small>}</b>
        {d.spark && d.spark.some(Boolean) && <Spark v={d.spark} />}
      </div>
    );
  if (!d.rows.some((r) => r.n !== null && r.n !== 0) && !d.cells) return <div className="c-none">Nothing to show{d.records ? "" : " yet"}</div>;
  const max = Math.max(1, ...d.rows.map((r) => r.n ?? 0));
  if (kind === "bar")
    return (
      <div className="c-bars">
        {d.rows.map((r) => (
          <Pick key={r.name} on={on(r.name)} go={onPick && (() => onPick(r.name))} tip={say(r)}>
            <span className="k">{r.name}</span><span className="tr"><b style={{ width: `${((r.n ?? 0) / max) * 100}%` }} /></span><span className="v">{fmt(r.n, d.unit)}</span>
          </Pick>
        ))}
        {d.more > 0 && <div className="c-more">and {d.more} more</div>}
      </div>
    );
  if (kind === "column")
    return (
      <div className="c-cols">
        {d.rows.map((r) => (
          <Pick key={r.name} on={on(r.name)} go={onPick && (() => onPick(r.name))} tip={say(r)}>
            <span className="v">{fmt(r.n, d.unit)}</span><span className="tr"><b style={{ height: `${((r.n ?? 0) / max) * 100}%` }} /></span><span className="k">{r.name.replace(" years", "")}</span>
          </Pick>
        ))}
      </div>
    );
  if (kind === "line") return <Line t={t} d={d} say={say} />;
  if (kind === "funnel")
    return (
      <div className="c-fun">
        {d.rows.map((r, i) => (
          <Pick key={r.name} on={on(r.name)} go={onPick && (() => onPick(r.name))} tip={`${r.n} reached ${r.name.toLowerCase()}${i ? `, ${r.k}% of the step before` : ""}. Click for those at this step now.`}>
            <span className="k">{r.name}</span><span className="tr"><b style={{ width: `${((r.n ?? 0) / max) * 100}%` }} /></span><span className="v">{fmt(r.n)}</span><span className="p">{i ? `${r.k}%` : ""}</span>
          </Pick>
        ))}
        <div className="c-more">People who got at least this far. Percent is of the step before.</div>
      </div>
    );
  if (kind === "matrix" && d.cells && d.cols) {
    const top = Math.max(1, ...d.cells.flat().map((x) => x ?? 0));
    return (
      <div className="c-scroll"><table className="c-mat">
        <thead><tr><th />{d.cols.map((c) => <th key={c}>{c.replace(" years", "")}</th>)}{t.measure === "count" && <th>All</th>}</tr></thead>
        <tbody>{d.rows.map((r, i) => (
          <tr key={r.name}><th>{onPick ? <button onClick={() => onPick(r.name)} aria-pressed={on(r.name)}>{r.name}</button> : r.name}</th>
            {d.cells![i].map((n, k) => { const a = (n ?? 0) / top; return <td key={d.cols![k]} title={`${r.name}, ${d.cols![k]}: ${fmt(n, d.unit)}`} style={{ background: a ? `color-mix(in srgb, #4646DC ${Math.round(8 + a * 84)}%, #fff)` : undefined, color: a > 0.5 ? "#fff" : undefined }}>{n ? fmt(n, d.unit) : <i>·</i>}</td>; })}
            {t.measure === "count" && <td className="sum">{fmt(r.n)}</td>}</tr>
        ))}</tbody>
      </table>{d.more > 0 && <div className="c-more">and {d.more} more</div>}</div>
    );
  }
  const sum = t.measure === "count" ? d.records : 0;
  return (
    <div className="c-scroll"><table className="t c-tab">
      <thead><tr><th>{t.by ? t.by[0].toUpperCase() + t.by.slice(1) : "Step"}</th><th>{d.unit ? UNIT[d.unit] || "Percent" : "Count"}</th>{sum > 0 && t.kind !== "funnel" && <th>Share</th>}</tr></thead>
      <tbody>{d.rows.map((r) => <tr key={r.name} className={onPick ? "click" : ""} onClick={() => onPick?.(r.name)}><td>{t.by === "week" || t.by === "month" ? day(r.name) : r.name}</td><td>{fmt(r.n, d.unit)}</td>{sum > 0 && t.kind !== "funnel" && <td>{Math.round(((r.n ?? 0) / sum) * 100)}%</td>}</tr>)}</tbody>
    </table>{d.more > 0 && <div className="c-more">and {d.more} more</div>}</div>
  );
}
function Pick({ go, on, tip, children }: { go?: () => void; on: boolean; tip: string; children: React.ReactNode }) {
  return go ? <button onClick={go} title={tip} aria-label={tip} aria-pressed={on} className={on ? "on" : ""}>{children}</button> : <div title={tip}>{children}</div>;
}
function Spark({ v }: { v: number[] }) {
  const m = Math.max(1, ...v);
  const p = v.map((n, i) => `${(i / (v.length - 1)) * 100},${27 - (n / m) * 24}`).join(" ");
  return <svg viewBox="0 0 100 30" preserveAspectRatio="none" role="img" aria-label={`Last 12 weeks: ${v.join(", ")}`}><title>{`Last 12 weeks: ${v.join(", ")}`}</title><polyline points={p} fill="none" stroke="var(--acc)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" /></svg>;
}
function Line({ t, d, say }: { t: Tile; d: TileData; say: (r: { name: string; n: number | null }) => string }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(400);
  const [h, setH] = useState(180);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => { setW(e.contentRect.width); setH(e.contentRect.height); });
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, []);
  const n = d.rows.length;
  const raw = Math.max(1, ...d.rows.map((r) => r.n ?? 0));
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 5000].find((s) => raw / s <= 4) ?? raw / 4;
  const top = Math.ceil(raw / step) * step;
  const L = 34, R = 12, T = 10, B = 24;
  const x = (i: number) => (n === 1 ? L + (w - L - R) / 2 : L + (i / (n - 1)) * (w - L - R));
  const y = (v: number) => T + (1 - v / top) * (h - T - B);
  const pts = d.rows.flatMap((r, i) => (r.n === null ? [] : [`${x(i)},${y(r.n)}`]));
  const every = Math.ceil(n / Math.max(2, Math.floor(w / 70)));
  const pt = at !== null ? d.rows[at] : null;
  return (
    <div className="c-line" ref={box} onPointerLeave={() => setAt(null)} onPointerMove={(e) => { const b = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - b.left - L) / Math.max(1, b.width - L - R)) * (n - 1))))); }}>
      <svg width={w} height={h} role="img" aria-label={`${t.title}. ${d.rows.map(say).join(". ")}`}>
        {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map((v) => <g key={v}><line x1={L} x2={w - R} y1={y(v)} y2={y(v)} stroke="var(--line)" /><text x={L - 6} y={y(v) + 4} textAnchor="end">{v.toLocaleString("en-US")}</text></g>)}
        {d.rows.map((r, i) => i % every === 0 && <text key={r.name} x={x(i)} y={h - 6} textAnchor="middle">{day(r.name)}</text>)}
        {pts.length > 1 && <polygon points={`${x(0)},${y(0)} ${pts.join(" ")} ${x(n - 1)},${y(0)}`} fill="var(--acc)" opacity=".09" />}
        <polyline points={pts.join(" ")} fill="none" stroke="var(--acc)" strokeWidth="2" strokeLinejoin="round" />
        {pt && pt.n !== null && <><line x1={x(at!)} x2={x(at!)} y1={T} y2={h - B} stroke="var(--ink3)" strokeDasharray="3 3" /><circle cx={x(at!)} cy={y(pt.n)} r="5" fill="var(--acc)" stroke="#fff" strokeWidth="2" /></>}
        {!pt && n > 0 && d.rows[n - 1].n !== null && <circle cx={x(n - 1)} cy={y(d.rows[n - 1].n!)} r="4" fill="var(--acc)" />}
      </svg>
      {pt && <div className="c-tip" style={{ left: Math.min(w - 90, Math.max(60, x(at!))) }}>{say(pt)}</div>}
    </div>
  );
}
