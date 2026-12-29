import { NextResponse } from "next/server";
import { callInProblem, tick } from "@/lib/engine";
import { publicState } from "@/lib/state";
import { getState, mutate, resetState } from "@/lib/store";
import { audit } from "@/lib/state";
import { callInNumber, inboundKey, voiceMode } from "@/lib/voice";
import { modes } from "@/lib/modes";
import { markSeen, presence } from "@/lib/presence";
import { scenarioById } from "@/lib/scenarios";
import { CALL_IN_HOURS } from "@/lib/callin";
import { gate } from "@/lib/gate";
import { candidateState } from "@/lib/talent/record";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const g = await gate(req, (await params).code, "read");
  if (g instanceof NextResponse) return g;
  try {
    const s = await tick(g.code);
    if (!s) return NextResponse.json({ error: "Session not found" }, { status: 404 });
    // A record's own code never leaves the server, except to the candidate it belongs to.
    if (g.role !== "session") return NextResponse.json({ state: g.role === "candidate" ? candidateState(s) : { ...publicState(s), code: g.label }, modes: modes(), presence: {} }, { headers: { "Cache-Control": "no-store" } });
    markSeen(s.code, new URL(req.url).searchParams.get("as"));
    return NextResponse.json({ state: publicState(s), modes: modes(), presence: presence(s.code) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

/** Take incoming calls for CALL_IN_HOURS. Returns the number and the address the voice service needs (first time only). */
async function callsOn(code: string) {
  const number = await callInNumber();
  await mutate(code, (st) => {
    st.inbound = { at: Date.now(), until: Date.now() + CALL_IN_HOURS * 60 * 60 * 1000, number };
    audit(st, "Presenter", `Incoming calls on (${CALL_IN_HOURS} hours): candidates confirm the role and company, then phone Ava`);
  });
  return { number, path: `/api/webhooks/elevenlabs/inbound?k=${inboundKey()}` };
}

/** Reset the demo to its starting state (all devices follow). */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const g = await gate(req, (await params).code, "reset");
  if (g instanceof NextResponse) return g;
  const code = g.code;
  const { passcode, scenario } = (await req.json().catch(() => ({}))) as { passcode?: string; scenario?: string };
  if (process.env.DEMO_PASSCODE && passcode !== process.env.DEMO_PASSCODE) return NextResponse.json({ error: "Wrong passcode" }, { status: 401 });
  await resetState(code.toUpperCase(), scenario ?? "full");
  // Phone-in demos start with incoming calls already on.
  if (scenarioById(scenario ?? "full").phoneIn && voiceMode === "real") return NextResponse.json({ ok: true, ...(await callsOn(code.toUpperCase())) });
  return NextResponse.json({ ok: true });
}

/**
 * Presenter switches. Both need DEMO_PASSCODE.
 * - realCalls (2 hours): real calls for every consenting applicant in this session.
 * - inbound (CALL_IN_HOURS): candidates can confirm a role and company on their page, then phone Ava for that interview.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const g = await gate(req, (await params).code, "reset");
  if (g instanceof NextResponse) return g;
  const code = g.code;
  const { passcode, realCalls, inbound } = (await req.json().catch(() => ({}))) as { passcode?: string; realCalls?: boolean; inbound?: { on: boolean } };
  if (!process.env.DEMO_PASSCODE) return NextResponse.json({ error: "Set DEMO_PASSCODE on the server before turning on real calls." }, { status: 400 });
  if (passcode !== process.env.DEMO_PASSCODE) return NextResponse.json({ error: "Wrong passcode" }, { status: 401 });
  if ((realCalls || inbound?.on) && voiceMode !== "real") return NextResponse.json({ error: "Phone calls aren't configured yet (voice keys missing)." }, { status: 400 });
  if (inbound) {
    const s = await getState(code.toUpperCase());
    if (!s) return NextResponse.json({ error: "Session not found" }, { status: 404 });
    if (inbound.on && !s.jobs.some((j) => j.status === "published" && !callInProblem(j))) return NextResponse.json({ error: "Publish a job with an AI phone interview first." }, { status: 400 });
    if (inbound.on) return NextResponse.json({ ok: true, ...(await callsOn(s.code)) });
    await mutate(s.code, (st) => {
      st.inbound = null;
      audit(st, "Presenter", "Incoming calls off");
    });
    return NextResponse.json({ ok: true, number: null, path: null });
  }
  await mutate(code.toUpperCase(), (s) => {
    s.realCallsUntil = realCalls ? Date.now() + 2 * 60 * 60 * 1000 : null;
    audit(s, "Presenter", realCalls ? "Real calls on for this session (2 hours): applicants who give consent get a real call from Ava" : "Real calls off for this session");
  });
  return NextResponse.json({ ok: true });
}
