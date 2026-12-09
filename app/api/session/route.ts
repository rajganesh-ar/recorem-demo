import { NextResponse } from "next/server";
import { createState, getState } from "@/lib/store";
import { modes } from "@/lib/modes";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(modes());
}

export async function POST(req: Request) {
  const { passcode } = (await req.json().catch(() => ({}))) as { passcode?: string };
  if (process.env.DEMO_PASSCODE && passcode !== process.env.DEMO_PASSCODE) return NextResponse.json({ error: "Wrong passcode" }, { status: 401 });
  for (let i = 0; i < 5; i++) {
    const code = Array.from({ length: 4 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 32)]).join("");
    if (await getState(code)) continue;
    await createState(code);
    return NextResponse.json({ code });
  }
  return NextResponse.json({ error: "Try again" }, { status: 500 });
}
