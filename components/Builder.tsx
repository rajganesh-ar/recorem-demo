"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Job, Step, StepType } from "@/lib/types";
import { applyFix, blocking, funnel, runChecks } from "@/lib/rules";
import { STEP_LIBRARY, STEPS, mkStep } from "@/lib/seed";

const GROUPS: [string, StepType[]][] = [
  ["Candidate steps", ["consent", "ai_call", "assessment", "practical_centre", "expert_interview"]],
  ["Checks", ["id_check", "registry_check", "license_check", "aedt_notice", "background_check"]],
  ["People and decisions", ["human_review", "human_interview", "offer"]],
  ["Try a red line", ["auto_reject"]],
];
const SCORED: StepType[] = ["ai_call", "assessment", "practical_centre", "expert_interview"];
const TIMED: StepType[] = ["assessment", "practical_centre", "expert_interview"];
const HUMAN: StepType[] = ["human_review", "human_interview", "expert_interview"];
const COST: Partial<Record<StepType, string>> = { ai_call: "$0.90", assessment: "$0.40", practical_centre: "$38", expert_interview: "$85", registry_check: "$0.50", license_check: "$0.50", id_check: "$2", human_review: "$4", human_interview: "employer time", background_check: "$35 (employer)" };

type Drag = { kind: "new"; type: StepType } | { kind: "move"; id: string };

export function Builder({ job, onSave }: { job: Job; onSave: (steps: Step[]) => Promise<unknown> }) {
  const [steps, setSteps] = useState<Step[]>(job.steps);
  const [sel, setSel] = useState<string | null>(null);
  const [tab, setTab] = useState<"checks" | "step" | "funnel">("checks");
  const [over, setOver] = useState<number | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const hist = useRef<Step[][]>([]);
  const drag = useRef<Drag | null>(null);
  const dirty = useRef(false);
  const flowRef = useRef<HTMLDivElement>(null);
  const [ghost, setGhost] = useState<{ label: string; icon: string; x: number; y: number } | null>(null);

  // Follow the server unless we have a local change in flight.
  useEffect(() => {
    if (!dirty.current) setSteps(job.steps);
  }, [job.steps]);
  useEffect(() => {
    hist.current = [];
    setSel(null);
  }, [job.id]);

  const checks = useMemo(() => runChecks(job, steps), [job, steps]);
  const blocks = blocking(checks);
  const f = useMemo(() => funnel(steps), [steps]);
  const badIds = new Set(
    steps.filter((s) => s.type === "auto_reject" || s.config?.ifBelow === "auto_reject" || (blocks.some((b) => b.id === "human-decides") && s.type === "offer") || (blocks.some((b) => b.id === "bg-after-offer") && s.type === "background_check")).map((s) => s.id),
  );

  const commit = async (next: Step[], note?: string) => {
    hist.current.push(steps);
    if (hist.current.length > 30) hist.current.shift();
    setSteps(next);
    dirty.current = true;
    if (note) {
      setFlash(note);
      setTimeout(() => setFlash(null), 2400);
    }
    try {
      await onSave(next);
    } finally {
      dirty.current = false;
    }
  };
  const undo = () => {
    const prev = hist.current.pop();
    if (prev) {
      setSteps(prev);
      dirty.current = true;
      onSave(prev).finally(() => (dirty.current = false));
    }
  };

  const dropAt = (index: number) => {
    const d = drag.current;
    drag.current = null;
    setOver(null);
    if (!d) return;
    if (d.kind === "new") {
      if (d.type !== "auto_reject" && steps.some((s) => s.type === d.type)) {
        setFlash(`“${STEP_LIBRARY[d.type].name}” is already in the workflow`);
        setTimeout(() => setFlash(null), 2000);
        return;
      }
      const st = mkStep(d.type);
      if (SCORED.includes(d.type)) st.config = { passMark: 60, ifBelow: "human_review", ...(TIMED.includes(d.type) ? { deadlineHours: 72 } : {}) };
      const next = steps.slice();
      next.splice(index, 0, st);
      commit(next, d.type === "auto_reject" ? "Added, but Recorem blocks publishing: AI never rejects" : `Added “${st.name}”`);
      setSel(st.id);
      setTab("step");
    } else {
      const from = steps.findIndex((s) => s.id === d.id);
      if (from < 0) return;
      const next = steps.slice();
      const [x] = next.splice(from, 1);
      next.splice(index > from ? index - 1 : index, 0, x);
      if (next.map((s) => s.id).join() !== steps.map((s) => s.id).join()) commit(next);
    }
  };

  const dropRef = useRef(dropAt);
  dropRef.current = dropAt;
  const indexAt = (x: number, y: number): number | null => {
    const flow = flowRef.current;
    if (!flow) return null;
    const box = flow.parentElement!.getBoundingClientRect();
    if (x < box.left || x > box.right || y < box.top || y > box.bottom) return null;
    const nodes = Array.from(flow.querySelectorAll<HTMLElement>(".node"));
    for (let k = 0; k < nodes.length; k++) {
      const r = nodes[k].getBoundingClientRect();
      if (y < r.top + r.height / 2) return k;
    }
    return nodes.length;
  };
  /** Pointer-based drag: works with mouse, touch (iPad) and pen. A press without movement stays a click. */
  const startDrag = (e: React.PointerEvent, d: Drag, label: string, icon: string) => {
    if (e.button !== 0) return;
    const x0 = e.clientX, y0 = e.clientY;
    let dragging = false;
    let idx: number | null = null;
    const move = (ev: PointerEvent) => {
      if (!dragging && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
      if (!dragging) {
        dragging = true;
        drag.current = d;
        document.body.classList.add("dragging");
      }
      ev.preventDefault();
      setGhost({ label, icon, x: ev.clientX, y: ev.clientY });
      idx = indexAt(ev.clientX, ev.clientY);
      setOver(idx);
      const c = flowRef.current?.parentElement;
      if (c) {
        const r = c.getBoundingClientRect();
        if (ev.clientY < r.top + 40) c.scrollTop -= 12;
        else if (ev.clientY > r.bottom - 40) c.scrollTop += 12;
      }
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      document.body.classList.remove("dragging");
      setGhost(null);
      setOver(null);
      if (dragging) {
        suppressClick.current = true;
        setTimeout(() => (suppressClick.current = false), 50);
        if (idx != null) dropRef.current(idx);
        else drag.current = null;
      }
    };
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  const suppressClick = useRef(false);

  const Zone = ({ i }: { i: number }) => (
    <div className={`dz ${over === i ? "on" : ""}`}>
      <span>{over === i ? "Drop here" : ""}</span>
    </div>
  );

  const selected = steps.find((s) => s.id === sel) ?? null;
  const setCfg = (patch: Partial<NonNullable<Step["config"]>>) => {
    if (!selected) return;
    commit(steps.map((s) => (s.id === selected.id ? { ...s, config: { ...s.config, ...patch } } : s)));
  };

  return (
    <div className="cnt">
      {/* palette */}
      <div className="palette scroll">
        <div className="lbl">Drag steps onto the flow</div>
        {GROUPS.map(([g, ts]) => (
          <div key={g}>
            <div className="pgrp">{g}</div>
            {ts.map((t) => {
              const used = t !== "auto_reject" && steps.some((s) => s.type === t);
              return (
                <div
                  key={t}
                  className={`ptile ${t === "auto_reject" ? "red" : ""} ${used ? "used" : ""}`}
                  onPointerDown={(e) => !used && startDrag(e, { kind: "new", type: t }, STEP_LIBRARY[t].name, STEP_LIBRARY[t].icon)}
                  onClick={() => {
                    if (used || suppressClick.current) return;
                    drag.current = { kind: "new", type: t };
                    const hr = steps.findIndex((s) => s.type === "human_review");
                    dropAt(t === "background_check" || hr < 0 ? steps.length : hr);
                  }}
                  title={used ? "Already in the workflow" : "Drag onto the flow, or click to add"}
                >
                  <i className={`ti ${STEP_LIBRARY[t].icon}`} />
                  <span>{STEP_LIBRARY[t].name}</span>
                  {used ? <i className="ti ti-check" style={{ marginLeft: "auto", color: "var(--ok)" }} /> : <i className="ti ti-grip-vertical" style={{ marginLeft: "auto", color: "var(--ink3)" }} />}
                </div>
              );
            })}
          </div>
        ))}
        <div className="lbl" style={{ marginTop: 12 }}>Start from a template</div>
        <select
          className="in"
          value=""
          onChange={(e) => {
            const k = e.target.value;
            if (!k) return;
            commit(STEPS[k].map((t) => {
              const st = mkStep(t);
              if (SCORED.includes(t)) st.config = { passMark: 60, ifBelow: "human_review", ...(TIMED.includes(t) ? { deadlineHours: 72 } : {}) };
              return st;
            }), "Template loaded");
          }}
        >
          <option value="">Choose a template…</option>
          <option value="cna">Healthcare support (CNA)</option>
          <option value="electrician">Licensed trade (Electrician)</option>
          <option value="engineer">Software engineer</option>
          <option value="warehouse">Hourly logistics</option>
        </select>
      </div>

      {/* canvas */}
      <div className="canvas scroll">
        <div className="canvas-bar">
          <span className="note">{steps.length} steps · drag to reorder · click a step for its settings</span>
          <span style={{ flex: 1 }} />
          <button className="btn sm" disabled={!hist.current.length} onClick={undo}>
            <i className="ti ti-arrow-back-up" /> Undo
          </button>
        </div>
        {flash && <div className={`flash ${/blocks/.test(flash) ? "bad" : ""}`}>{flash}</div>}
        <div className="flow" ref={flowRef}>
          <div className="terminal"><i className="ti ti-user-plus" /> Candidate applies</div>
          <Zone i={0} />
          {steps.map((st, i) => (
            <div key={st.id} style={{ display: "contents" }}>
              <div
                className={`node ${badIds.has(st.id) ? "bad" : ""} ${sel === st.id ? "sel" : ""}`}
                onPointerDown={(e) => {
                  if ((e.target as HTMLElement).closest(".x")) return;
                  startDrag(e, { kind: "move", id: st.id }, st.name, STEP_LIBRARY[st.type].icon);
                }}
                onClick={() => {
                  if (suppressClick.current) return;
                  setSel(st.id);
                  setTab("step");
                }}
              >
                <i className="ti ti-grip-vertical grip" />
                <span className="n">{i + 1}</span>
                <i className={`ti ${STEP_LIBRARY[st.type].icon} ic2`} />
                <div style={{ minWidth: 0 }}>
                  <b>{st.name}</b> <span className="chip">{STEP_LIBRARY[st.type].owner}</span>
                  <div className="note">
                    {st.config?.passMark != null && <>Pass mark {st.config.passMark} · below it: {st.config.ifBelow === "auto_reject" ? <b style={{ color: "var(--bad)" }}>auto-reject</b> : "human review"}</>}
                    {st.config?.deadlineHours != null && <> · {st.config.deadlineHours} h to complete</>}
                    {st.config?.passMark == null && st.detail}
                  </div>
                </div>
                <button
                  className="x"
                  title="Remove"
                  onClick={(e) => {
                    e.stopPropagation();
                    commit(steps.filter((x) => x.id !== st.id), `Removed “${st.name}”`);
                    if (sel === st.id) setSel(null);
                  }}
                >
                  <i className="ti ti-x" />
                </button>
              </div>
              <Zone i={i + 1} />
            </div>
          ))}
          <div className="terminal end"><i className="ti ti-flag" /> Hired, with a verified record</div>
        </div>
      </div>

      {/* right pane */}
      <aside className="pane" style={{ width: 380 }}>
        <div className="tabs" style={{ padding: "0 14px" }}>
          {(
            [
              ["checks", "ti-shield-check", `Checks${blocks.length ? ` (${blocks.length})` : ""}`],
              ["step", "ti-adjustments", "Step settings"],
              ["funnel", "ti-chart-funnel", "Funnel"],
            ] as const
          ).map(([k, ic, l]) => (
            <span key={k} className={tab === k ? "on" : ""} style={{ cursor: "pointer" }} onClick={() => setTab(k)}>
              <i className={`ti ${ic}`} /> {l}
            </span>
          ))}
        </div>
        <div className="pane-b scroll">
          {tab === "checks" && (
            <>
              <div className={`chip ${blocks.length ? "bad" : "ok"}`} style={{ marginBottom: 6 }}>{blocks.length ? `${blocks.length} blocking: publishing is locked` : "All checks pass: ready to publish"}</div>
              {(["Platform red line", "Law for the location", "Employer policy"] as const).map((layer) => {
                const cs = checks.filter((c) => c.layer === layer);
                if (!cs.length) return null;
                return (
                  <div key={layer}>
                    <div className="lbl" style={{ marginTop: 8 }}>{layer}</div>
                    {cs.map((c) => (
                      <div key={c.id} className={`chk ${c.severity}`}>
                        <i className={`ti ${c.severity === "block" ? "ti-circle-x" : c.severity === "warn" ? "ti-alert-triangle" : "ti-circle-check"}`} />
                        <div>
                          {c.text}
                          {c.fix && (
                            <div style={{ marginTop: 4 }}>
                              <button className="btn sm" onClick={() => commit(applyFix(steps, c.fix!, mkStep), "Fixed")}>
                                {c.fix.label}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })}
              <p className="note">Rules packs are illustrative, not legal advice.</p>
            </>
          )}
          {tab === "step" &&
            (selected ? (
              <div>
                <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                  <div className="tile"><i className={`ti ${STEP_LIBRARY[selected.type].icon}`} /></div>
                  <div>
                    <b>{selected.name}</b>
                    <div className="note">{STEP_LIBRARY[selected.type].owner} · cost per candidate {COST[selected.type] ?? "none"}</div>
                  </div>
                </div>
                <div className="lbl" style={{ marginTop: 12 }}>Name shown to candidates</div>
                <input className="in" value={selected.name} onChange={(e) => setSteps(steps.map((s) => (s.id === selected.id ? { ...s, name: e.target.value } : s)))} onBlur={() => commit(steps)} />
                <div className="lbl" style={{ marginTop: 10 }}>Description</div>
                <textarea className="in" style={{ minHeight: 60 }} value={selected.detail} onChange={(e) => setSteps(steps.map((s) => (s.id === selected.id ? { ...s, detail: e.target.value } : s)))} onBlur={() => commit(steps)} />
                {SCORED.includes(selected.type) && (
                  <>
                    <div className="lbl" style={{ marginTop: 12 }}>
                      Pass mark: <b>{selected.config?.passMark ?? 60}</b> / 100
                    </div>
                    <input type="range" min={30} max={90} step={5} value={selected.config?.passMark ?? 60} onChange={(e) => setCfg({ passMark: Number(e.target.value) })} style={{ width: "100%", accentColor: "var(--acc)" }} />
                    <div className="note">Higher marks mean fewer candidates continue. Watch the funnel.</div>
                    <div className="lbl" style={{ marginTop: 12 }}>Candidates below the pass mark</div>
                    <div className="tog">
                      <button className={selected.config?.ifBelow !== "auto_reject" ? "y" : ""} onClick={() => setCfg({ ifBelow: "human_review" })}>
                        Human review
                      </button>
                      <button className={selected.config?.ifBelow === "auto_reject" ? "n" : ""} onClick={() => setCfg({ ifBelow: "auto_reject" })}>
                        Reject automatically
                      </button>
                    </div>
                    {selected.config?.ifBelow === "auto_reject" && <div className="err">Blocked by a platform red line: AI never rejects. Publishing stays locked until this goes back to human review.</div>}
                  </>
                )}
                {TIMED.includes(selected.type) && (
                  <>
                    <div className="lbl" style={{ marginTop: 12 }}>Time to complete</div>
                    <select className="in" value={selected.config?.deadlineHours ?? 72} onChange={(e) => setCfg({ deadlineHours: Number(e.target.value) })}>
                      {[12, 24, 48, 72, 120, 168].map((h) => (
                        <option key={h} value={h}>{h} hours{h === 72 ? " (default)" : ""}</option>
                      ))}
                    </select>
                  </>
                )}
                {HUMAN.includes(selected.type) && (
                  <>
                    <div className="lbl" style={{ marginTop: 12 }}>Who does this</div>
                    <select className="in" value={selected.config?.owner ?? ""} onChange={(e) => setCfg({ owner: e.target.value })}>
                      <option value="">Recorem review team (default)</option>
                      <option>Jordan Lee (Recorem reviewer)</option>
                      <option>Employer hiring manager</option>
                      <option>Community expert interviewer</option>
                    </select>
                  </>
                )}
                {selected.type === "ai_call" && <p className="note" style={{ marginTop: 10 }}>Ava calls within a minute of applying, discloses AI and recording, and offers a human at any time.</p>}
              </div>
            ) : (
              <p className="note">Click a step on the flow to see its settings.</p>
            ))}
          {tab === "funnel" && (
            <>
              <div className="lbl">200 applicants, estimated</div>
              {f.rows.map((r) => (
                <div key={r.id} style={{ display: "grid", gridTemplateColumns: "1fr 40px", gap: 8, alignItems: "center", fontSize: 12, marginBottom: 5 }}>
                  <div>
                    {r.name}
                    <div className="bar">
                      <b style={{ width: `${(r.in / 200) * 100}%`, transition: "width .4s" }} />
                    </div>
                  </div>
                  <span className="mono" style={{ textAlign: "right" }}>{r.in}</span>
                </div>
              ))}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginTop: 10 }}>
                <div className="stat"><b>{f.hires}</b><span>hires</span></div>
                <div className="stat"><b>${f.cost.toLocaleString()}</b><span>check costs</span></div>
                <div className="stat"><b>{f.days}d</b><span>to offer</span></div>
              </div>
            </>
          )}
        </div>
      </aside>
      {ghost && (
        <div className="ghost" style={{ left: ghost.x + 12, top: ghost.y + 8 }}>
          <i className={`ti ${ghost.icon}`} /> {ghost.label}
        </div>
      )}
    </div>
  );
}
