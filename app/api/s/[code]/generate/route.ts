import { NextResponse } from "next/server";
import { generateFromJD } from "@/lib/ai";
import { getState, mutate } from "@/lib/store";
import { audit } from "@/lib/state";
import { mkStep } from "@/lib/seed";
import { gate } from "@/lib/gate";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const g0 = await gate(req, (await params).code, "reset");
  if (g0 instanceof NextResponse) return g0;
  const code = g0.code;
  const { jobId, jd } = (await req.json()) as { jobId: string; jd?: string };
  const s = await getState(code);
  const job = s?.jobs.find((j) => j.id === jobId);
  if (!s || !job) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const text = (jd ?? job.jd).trim();
  if (text.length < 40) return NextResponse.json({ error: "Paste a fuller job description" }, { status: 400 });

  await mutate(code, (st) => {
    st.generating = { jobId, startedAt: Date.now() };
    const j = st.jobs.find((x) => x.id === jobId)!;
    j.jd = text;
    audit(st, "Employer", `Asked Recorem AI to draft the workflow, interview and assessment for “${text.split("\n")[0].slice(0, 80)}”`, { jobId });
  });
  try {
    const g = await generateFromJD(text);
    await mutate(code, (st) => {
      const j = st.jobs.find((x) => x.id === jobId)!;
      Object.assign(j, {
        title: g.title,
        employer: g.employer,
        location: g.location,
        pay: g.pay,
        slug: j.slug === "custom" ? g.slug : j.slug,
        steps: g.steps.map((x) => ({ ...mkStep(x.type), name: x.name, detail: x.detail })),
        blueprint: g.blueprint,
        assessment: g.assessment,
        generatedBy: g.by,
        generatedAt: Date.now(),
        status: "draft",
      });
      st.generating = null;
      audit(st, g.by === "claude" ? "Recorem AI" : "Recorem AI (simulated)", `Drafted ${g.steps.length} workflow steps, a ${g.blueprint.competencies.length}-part interview and ${g.assessment.questions.length} assessment questions. Waiting for employer review.`, { jobId });
    });
    return NextResponse.json({ ok: true, by: g.by });
  } catch (e) {
    await mutate(code, (st) => {
      st.generating = null;
      console.error("[generate]", e);
      audit(st, "Recorem", "Drafting failed. Please try again.", { jobId });
    });
    return NextResponse.json({ error: "Recorem AI is unavailable right now. Please try again." }, { status: 500 });
  }
}
