import { NextResponse } from "next/server";
import { suggestFor, verifyWithAi } from "@/lib/ai";
import { getState, mutate } from "@/lib/store";
import { audit } from "@/lib/state";
import { ruleFindings } from "@/lib/verify";
import { gate } from "@/lib/gate";
import type { AssistPart } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const PARTS: AssistPart[] = ["details", "workflow", "interview", "assessment"];
const LABEL: Record<AssistPart, string> = { details: "job details", workflow: "workflow", interview: "phone interview questions", assessment: "skills check" };

/** Recorem AI suggests or checks one part of a job. It never changes the job: the employer accepts or ignores each item. */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const g = await gate(req, (await params).code, "plan");
  if (g instanceof NextResponse) return g;
  const code = g.code;
  const { jobId, part, mode } = (await req.json()) as { jobId: string; part: AssistPart; mode: "suggest" | "verify" };
  if (!PARTS.includes(part) || !["suggest", "verify"].includes(mode)) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const s = await getState(code);
  const job = s?.jobs.find((j) => j.id === jobId);
  if (!s || !job) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await mutate(code, (st) => {
    const j = st.jobs.find((x) => x.id === jobId)!;
    j.assist = { ...j.assist, [part]: { mode, status: "running", by: null, at: Date.now() } };
  });
  try {
    if (mode === "suggest") {
      const r = await suggestFor(job, part);
      const n = (r.suggestion.steps?.length ?? 0) + (r.suggestion.competencies?.length ?? 0) + (r.suggestion.questions?.length ?? 0) + (r.suggestion.checklist?.length ?? 0) + (r.suggestion.details ? 1 : 0);
      await mutate(code, (st) => {
        const j = st.jobs.find((x) => x.id === jobId)!;
        j.assist = { ...j.assist, [part]: { mode, status: "done", by: r.by, at: Date.now(), summary: r.summary, suggestion: r.suggestion } };
        audit(st, r.by === "claude" ? "Recorem AI" : "Recorem AI (simulated)", `Suggested ${n} change${n === 1 ? "" : "s"} to the ${LABEL[part]} for ${j.title}. The employer chooses what to use.`, { jobId });
      });
    } else {
      const rules = ruleFindings(job, part);
      const r = await verifyWithAi(job, part);
      const seen = new Set(rules.map((f) => `${f.where}|${f.issue}`.toLowerCase()));
      const findings = [...rules, ...r.findings.filter((f) => !seen.has(`${f.where}|${f.issue}`.toLowerCase())).map((f) => ({ ...f, source: "ai" as const }))].sort((a, b) => (a.level === b.level ? 0 : a.level === "fix" ? -1 : 1));
      const fix = findings.filter((f) => f.level === "fix").length;
      const summary = r.summary || (findings.length ? `${fix} to fix and ${findings.length - fix} to improve. You decide what to change.` : `No problems found in the ${LABEL[part]}.`);
      await mutate(code, (st) => {
        const j = st.jobs.find((x) => x.id === jobId)!;
        j.assist = { ...j.assist, [part]: { mode, status: "done", by: r.by, at: Date.now(), summary, findings } };
        audit(st, r.by === "claude" ? "Recorem AI" : "Recorem AI (simulated)", `Checked the ${LABEL[part]} for ${j.title}: ${findings.length ? `${fix} to fix, ${findings.length - fix} to improve` : "no problems found"}.`, { jobId });
      });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[assist]", e);
    await mutate(code, (st) => {
      const j = st.jobs.find((x) => x.id === jobId)!;
      j.assist = { ...j.assist, [part]: { mode, status: "failed", by: null, at: Date.now() } };
    });
    return NextResponse.json({ error: "Recorem AI is unavailable right now. Please try again." }, { status: 500 });
  }
}
