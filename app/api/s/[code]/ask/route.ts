import { NextResponse } from "next/server";
import { askAboutCandidate } from "@/lib/ai";
import { getState, mutate } from "@/lib/store";
import { audit } from "@/lib/state";
import { gate } from "@/lib/gate";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const g = await gate(req, (await params).code, "evidence");
  if (g instanceof NextResponse) return g;
  const code = g.code;
  const { candidateId, question } = (await req.json()) as { candidateId: string; question: string };
  const q = (question ?? "").trim().slice(0, 500);
  if (!q) return NextResponse.json({ error: "Ask a question" }, { status: 400 });
  const s = await getState(code);
  const c = s?.candidates.find((x) => x.id === candidateId);
  const j = s?.jobs.find((x) => x.id === c?.jobId);
  if (!c || !j) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    const r = await askAboutCandidate(j, c, q);
    await mutate(code, (st) => {
      const cc = st.candidates.find((x) => x.id === candidateId)!;
      cc.asks = [...(cc.asks ?? []), { q, a: r.a, by: r.by, at: Date.now() }].slice(-20);
      audit(st, "Reviewer", `Asked ${r.by === "claude" ? "Recorem AI" : "Recorem AI (simulated)"} about ${cc.name}: “${q.slice(0, 80)}”`, { candidateId });
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[ask]", e);
    return NextResponse.json({ error: "Recorem AI is unavailable right now. Please try again." }, { status: 500 });
  }
}
