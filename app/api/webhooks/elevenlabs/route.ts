import { NextResponse } from "next/server";
import { verifyWebhook } from "@/lib/voice";

export const dynamic = "force-dynamic";

/**
 * Optional. The demo polls ElevenLabs for call status, so this webhook is not required.
 * When configured (ELEVENLABS_WEBHOOK_SECRET), it verifies the signature and logs the event,
 * which helps confirm the post-call pipeline end to end.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyWebhook(raw, req.headers.get("elevenlabs-signature"))) return NextResponse.json({ error: "bad signature" }, { status: 401 });
  const ev = JSON.parse(raw) as { type?: string; data?: { conversation_id?: string } };
  console.log("[elevenlabs webhook]", ev.type, ev.data?.conversation_id);
  return NextResponse.json({ ok: true });
}
