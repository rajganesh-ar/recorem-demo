"use client";
import { useState } from "react";
import type { AiSuggestion, AssistPart, Job } from "@/lib/types";
import { ago } from "@/lib/client";

type Apply = {
  details?: (d: NonNullable<AiSuggestion["details"]>) => void;
  steps?: (x: NonNullable<AiSuggestion["steps"]>) => void;
  competencies?: (x: NonNullable<AiSuggestion["competencies"]>) => void;
  questions?: (x: NonNullable<AiSuggestion["questions"]>) => void;
  checklist?: (x: string[]) => void;
};

/** Buttons that ask Recorem AI to suggest or check one part of a job. */
export function AssistButtons({ code, job, part, label, before }: { code: string; job: Job; part: AssistPart; label?: string; before?: () => Promise<unknown> }) {
  const [err, setErr] = useState("");
  const a = job.assist?.[part];
  const busy = a?.status === "running";
  const go = async (mode: "suggest" | "verify") => {
    setErr("");
    if (before) await before();
    const r = await fetch(`/api/s/${code}/assist`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId: job.id, part, mode }) });
    if (!r.ok) setErr(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "Recorem AI is unavailable right now.");
  };
  return (
    <>
      <button disabled={busy} onClick={() => go("suggest")} title={`Recorem AI suggests additions to the ${label ?? part}. Nothing changes until you accept.`}>
        <i className={`ti ${busy && a?.mode === "suggest" ? "ti-loader-2 spin" : "ti-sparkles"}`} /> Suggest with Recorem AI
      </button>
      <button disabled={busy} onClick={() => go("verify")} title={`Recorem AI checks the ${label ?? part} for fairness, clarity and Recorem's rules.`}>
        <i className={`ti ${busy && a?.mode === "verify" ? "ti-loader-2 spin" : "ti-shield-check"}`} /> Verify with Recorem AI
      </button>
      {err && <span className="chip bad">{err}</span>}
    </>
  );
}

/** What Recorem AI suggested or found. The employer adds items one by one, or ignores them. */
export function AssistPanel({ job, part, act, apply }: { job: Job; part: AssistPart; act: (a: { type: "job.assistClear"; jobId: string; part: AssistPart }) => Promise<unknown>; apply: Apply }) {
  const a = job.assist?.[part];
  const [used, setUsed] = useState<Record<string, true>>({});
  if (!a) return null;
  const by = a.by === "claude" ? "Recorem AI" : "Recorem AI (simulated)";
  const close = () => act({ type: "job.assistClear", jobId: job.id, part });
  const k = (kind: string, i: number) => `${a.at}-${kind}-${i}`;
  const use = (key: string, f: () => void) => {
    f();
    setUsed((u) => ({ ...u, [key]: true }));
  };
  const sug = a.suggestion;
  const left = <T,>(kind: string, xs: T[] | undefined) => (xs ?? []).map((x, i) => ({ x, key: k(kind, i) })).filter((r) => !used[r.key]);
  const steps = left("st", sug?.steps);
  const comps = left("c", sug?.competencies);
  const qs = left("q", sug?.questions);
  const cl = left("cl", sug?.checklist);
  const addAll = () => {
    if (steps.length && apply.steps) apply.steps(steps.map((r) => r.x));
    if (comps.length && apply.competencies) apply.competencies(comps.map((r) => r.x));
    if (qs.length && apply.questions) apply.questions(qs.map((r) => r.x));
    if (cl.length && apply.checklist) apply.checklist(cl.map((r) => r.x));
    setUsed((u) => ({ ...u, ...Object.fromEntries([...steps, ...comps, ...qs, ...cl].map((r) => [r.key, true])) }));
  };
  const remaining = steps.length + comps.length + qs.length + cl.length;
  return (
    <div className={`assist ${a.mode}`}>
      <div className="assist-h">
        <i className={`ti ${a.mode === "suggest" ? "ti-sparkles" : "ti-shield-check"}`} />
        <b>{a.mode === "suggest" ? "Suggestions" : "Check"}</b>
        <span className="chip acc">{by}</span>
        {a.status === "running" ? (
          <span className="note">
            <i className="ti ti-loader-2 spin" /> {a.mode === "suggest" ? "Thinking of suggestions…" : "Checking…"}
          </span>
        ) : a.status === "failed" ? (
          <span className="chip bad">Failed. Try again.</span>
        ) : (
          <span className="note">{ago(a.at)}</span>
        )}
        <span className="sp" />
        {a.mode === "suggest" && remaining > 1 && a.status === "done" && (
          <button className="btn" onClick={addAll}>
            <i className="ti ti-plus" /> Add all ({remaining})
          </button>
        )}
        <button className="btn" onClick={close} title="Dismiss">
          <i className="ti ti-x" />
        </button>
      </div>
      {a.status === "done" && a.summary && <p className="assist-sum">{a.summary}</p>}
      {a.status === "done" && a.mode === "suggest" && (
        <div className="assist-list">
          {sug?.details && apply.details && !used[k("d", 0)] && (
            <div className="assist-item">
              <div>
                <b>
                  {sug.details.title} · {sug.details.employer}
                </b>
                <div className="note">
                  {sug.details.location} · {sug.details.pay}
                </div>
                <div className="assist-jd">{sug.details.jd}</div>
              </div>
              <button className="btn pri" onClick={() => use(k("d", 0), () => apply.details!(sug.details!))}>
                Use in the form
              </button>
            </div>
          )}
          {steps.map(({ x, key }) => (
            <div className="assist-item" key={key}>
              <div>
                <b>{x.name}</b>
                <div className="note">{x.detail}</div>
              </div>
              <button className="btn" onClick={() => use(key, () => apply.steps?.([x]))}>
                <i className="ti ti-plus" /> Add
              </button>
            </div>
          ))}
          {comps.map(({ x, key }) => (
            <div className="assist-item" key={key}>
              <div>
                <b>{x.name}</b>
                <div>“{x.question}”</div>
                <div className="note">Strong answer: {x.lookFor}</div>
              </div>
              <button className="btn" onClick={() => use(key, () => apply.competencies?.([x]))}>
                <i className="ti ti-plus" /> Add
              </button>
            </div>
          ))}
          {qs.map(({ x, key }) => (
            <div className="assist-item" key={key}>
              <div>
                <b>{x.prompt}</b>
                <ol type="A" style={{ margin: "4px 0", paddingLeft: 20 }}>
                  {x.options.map((o, i) => (
                    <li key={i} className={i === x.answerIndex ? "right" : ""}>
                      {o}
                    </li>
                  ))}
                </ol>
                <div className="note">
                  {x.competency} · Why: {x.why}
                </div>
              </div>
              <button className="btn" onClick={() => use(key, () => apply.questions?.([x]))}>
                <i className="ti ti-plus" /> Add
              </button>
            </div>
          ))}
          {cl.map(({ x, key }) => (
            <div className="assist-item" key={key}>
              <div>
                <span className="note">Practical checklist · </span>
                {x}
              </div>
              <button className="btn" onClick={() => use(key, () => apply.checklist?.([x]))}>
                <i className="ti ti-plus" /> Add
              </button>
            </div>
          ))}
          {!remaining && !(sug?.details && !used[k("d", 0)]) && <p className="note">Nothing left to add.</p>}
        </div>
      )}
      {a.status === "done" && a.mode === "verify" && (
        <div className="assist-list">
          {(a.findings ?? []).map((f, i) => (
            <div className="assist-item find" key={i}>
              <span className={`chip ${f.level === "fix" ? "bad" : "warn"}`}>{f.level === "fix" ? "Fix" : "Improve"}</span>
              <div>
                <b>{f.where}:</b> {f.issue}
                <div className="note">
                  → {f.fix} <span className="src">{f.source === "rules" ? "Recorem rules" : "Recorem AI"}</span>
                </div>
              </div>
            </div>
          ))}
          {!a.findings?.length && (
            <p className="ok-line">
              <i className="ti ti-circle-check" /> Looks good. No problems found.
            </p>
          )}
          <p className="note" style={{ margin: "6px 0 0" }}>
            Checks help you; they don't block you (except Recorem's red lines at publish). Illustrative, not legal advice.
          </p>
        </div>
      )}
    </div>
  );
}
