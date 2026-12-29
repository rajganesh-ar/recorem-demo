import { NextResponse } from "next/server";
import { followUps } from "@/lib/ai";
import { getState, mutate } from "@/lib/store";
import { audit } from "@/lib/state";
import { ensureVideo } from "@/lib/engine";
import { gate } from "@/lib/gate";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** "Explain your own work" questions for the video interviewer, built from the candidate's own evidence. */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const g = await gate(req, (await params).code, "evidence");
  if (g instanceof NextResponse) return g;
  const code = g.code;
  const { candidateId } = (await req.json()) as { candidateId: string };
  const s = await getState(code);
  const c = s?.candidates.find((x) => x.id === candidateId);
  const j = s?.jobs.find((x) => x.id === c?.jobId);
  if (!c || !j) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await mutate(code, (st) => {
    ensureVideo(code, st.candidates.find((x) => x.id === candidateId)!).followupsStatus = "running";
  });
  try {
    const r = await followUps(j, c);
    await mutate(code, (st) => {
      const cc = st.candidates.find((x) => x.id === candidateId)!;
      const v = ensureVideo(code, cc);
      v.followups = r.questions;
      v.followupsBy = r.by;
      v.followupsStatus = "done";
      audit(st, r.by === "claude" ? "Recorem AI" : "Recorem AI (simulated)", `Prepared ${r.questions.length} “explain your own work” questions for ${cc.name}'s video interview, built from their own answers${cc.coding ? " and code" : ""}`, { candidateId });
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[followups]", e);
    await mutate(code, (st) => {
      ensureVideo(code, st.candidates.find((x) => x.id === candidateId)!).followupsStatus = "failed";
    });
    return NextResponse.json({ error: "Recorem AI is unavailable right now. Please try again." }, { status: 500 });
  }
}
