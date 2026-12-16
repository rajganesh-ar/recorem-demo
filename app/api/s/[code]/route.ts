import { NextResponse } from "next/server";
import { tick } from "@/lib/engine";
import { publicState } from "@/lib/state";
import { mutate, resetState } from "@/lib/store";
import { audit } from "@/lib/state";
import { voiceMode } from "@/lib/voice";
import { modes } from "@/lib/modes";
import { markSeen, presence } from "@/lib/presence";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  try {
    const s = await tick(code.toUpperCase());
    if (!s) return NextResponse.json({ error: "Session not found" }, { status: 404 });
    markSeen(s.code, new URL(req.url).searchParams.get("as"));
    return NextResponse.json({ state: publicState(s), modes: modes(), presence: presence(s.code) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

/** Reset the demo to its starting state (all devices follow). */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const { passcode, scenario } = (await req.json().catch(() => ({}))) as { passcode?: string; scenario?: string };
  if (process.env.DEMO_PASSCODE && passcode !== process.env.DEMO_PASSCODE) return NextResponse.json({ error: "Wrong passcode" }, { status: 401 });
  await resetState(code.toUpperCase(), scenario ?? "full");
  return NextResponse.json({ ok: true });
}

/** Presenter switch: real calls for every consenting applicant in this session (2 hours). Needs DEMO_PASSCODE. */
export async function PATCH(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const { passcode, realCalls } = (await req.json().catch(() => ({}))) as { passcode?: string; realCalls?: boolean };
  if (!process.env.DEMO_PASSCODE) return NextResponse.json({ error: "Set DEMO_PASSCODE on the server before turning on real calls." }, { status: 400 });
  if (passcode !== process.env.DEMO_PASSCODE) return NextResponse.json({ error: "Wrong passcode" }, { status: 401 });
  if (realCalls && voiceMode !== "real") return NextResponse.json({ error: "Phone calls aren't configured yet (ElevenLabs keys missing)." }, { status: 400 });
  await mutate(code.toUpperCase(), (s) => {
    s.realCallsUntil = realCalls ? Date.now() + 2 * 60 * 60 * 1000 : null;
    audit(s, "Presenter", realCalls ? "Real calls on for this session (2 hours): applicants who give consent get a real call from Ava" : "Real calls off for this session");
  });
  return NextResponse.json({ ok: true });
}
