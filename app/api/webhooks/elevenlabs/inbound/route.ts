import { NextResponse } from "next/server";
import { startInboundCall } from "@/lib/engine";
import { inboundAllowed, inboundClosedReply, inboundReply, inboundUnconfirmedReply } from "@/lib/voice";

export const dynamic = "force-dynamic";

/**
 * The voice service calls this when someone phones Ava's number, and starts the conversation with whatever
 * we return. Only a caller who confirmed the role and company on the candidate page gets an interview.
 * If anything goes wrong, the caller hears that no interview is open rather than a generic assistant.
 */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { caller_id?: string; agent_id?: string; call_sid?: string; conversation_id?: string };
  if (!inboundAllowed(new URL(req.url).searchParams.get("k"), b.agent_id)) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  try {
    if (!b.conversation_id) return NextResponse.json(inboundClosedReply());
    const r = await startInboundCall({ callerId: b.caller_id ?? "", conversationId: b.conversation_id, callSid: b.call_sid ?? null });
    if (r === "closed") return NextResponse.json(inboundClosedReply());
    if (r === "unconfirmed") return NextResponse.json(inboundUnconfirmedReply());
    return NextResponse.json(inboundReply(r.job, r.c, r.knownNumber));
  } catch (e) {
    console.error("[inbound]", e);
    return NextResponse.json(inboundClosedReply());
  }
}
