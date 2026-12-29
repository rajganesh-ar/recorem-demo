import { NextResponse } from "next/server";
import { act, type Action } from "@/lib/engine";
import { allowed, gate } from "@/lib/gate";
import { getState } from "@/lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const g = await gate(req, (await params).code, "action");
  if (g instanceof NextResponse) return g;
  try {
    const a = (await req.json()) as Action;
    if (g.role !== "session") {
      const s = await getState(g.code);
      if (!s) return NextResponse.json({ error: "Not found" }, { status: 404 });
      const why = allowed(g, a as unknown as Record<string, unknown>, { candidateId: s.candidates[0]?.id, jobId: s.jobs[0].id });
      if (why) return NextResponse.json({ error: why }, { status: 403 });
    }
    const r = await act(g.code, a);
    return NextResponse.json(r);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
