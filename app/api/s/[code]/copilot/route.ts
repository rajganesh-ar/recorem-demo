import { NextResponse } from "next/server";
import { copilotAssist } from "@/lib/ai";
import { getState, mutate } from "@/lib/store";
import { ensureVideo } from "@/lib/engine";
import { gate } from "@/lib/gate";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Recorem AI interview assistant: reads the live transcript and suggests what to ask next. */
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
    ensureVideo(code, st.candidates.find((x) => x.id === candidateId)!).copilotStatus = "running";
  });
  try {
    const note = await copilotAssist(j, c);
    await mutate(code, (st) => {
      const v = ensureVideo(code, st.candidates.find((x) => x.id === candidateId)!);
      v.copilot = note;
      v.copilotStatus = "done";
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[copilot]", e);
    await mutate(code, (st) => {
      ensureVideo(code, st.candidates.find((x) => x.id === candidateId)!).copilotStatus = "failed";
    });
    return NextResponse.json({ error: "Recorem AI is unavailable right now. Please try again." }, { status: 500 });
  }
}
