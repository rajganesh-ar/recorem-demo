import { NextResponse } from "next/server";
import { gate } from "@/lib/gate";
import { getState } from "@/lib/store";
import { roomName, videoMode, videoToken } from "@/lib/video";

export const dynamic = "force-dynamic";

/** Token for the candidate's video interview room. Simulated mode returns { mode: "mock" } and the page shows only the local camera. */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const g = await gate(req, (await params).code, "video");
  if (g instanceof NextResponse) return g;
  const code = g.code;
  const b = (await req.json()) as { candidateId: string; role: "candidate" | "interviewer" };
  const candidateId = b.candidateId;
  const role = g.role === "candidate" ? "candidate" : g.role === "session" ? b.role : "interviewer";
  const s = await getState(code);
  const c = s?.candidates.find((x) => x.id === candidateId);
  if (!c) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (role === "candidate" && !c.video?.consentAt) return NextResponse.json({ error: "Take the identity photos first" }, { status: 400 });
  const room = roomName(code, c.id);
  if (videoMode !== "real") return NextResponse.json({ mode: "mock", room });
  const who = role === "candidate" ? { id: `cand-${c.id}`, name: c.name } : { id: `int-${c.id}-${Date.now().toString(36)}`, name: "Expert interviewer" };
  const t = await videoToken(room, who.id, who.name);
  return NextResponse.json({ mode: "real", room, ...t });
}
