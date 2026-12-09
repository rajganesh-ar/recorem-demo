import { NextResponse } from "next/server";
import { tick } from "@/lib/engine";
import { publicState } from "@/lib/state";
import { resetState } from "@/lib/store";
import { modes } from "@/lib/modes";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  try {
    const s = await tick(code.toUpperCase());
    if (!s) return NextResponse.json({ error: "Session not found" }, { status: 404 });
    return NextResponse.json({ state: publicState(s), modes: modes() }, { headers: { "Cache-Control": "no-store" } });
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
