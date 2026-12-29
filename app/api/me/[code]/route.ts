import { NextResponse } from "next/server";
import { ipOf, limited } from "@/lib/talent/auth";
import { meDo, meView } from "@/lib/talent/me";
import { VoiceError, voiceReady, voiceSession } from "@/lib/talent/speech";
import { findMe } from "@/lib/talent/me";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
type Ctx = { params: Promise<{ code: string }> };
const no = (error: string, status = 400) => NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(req: Request, { params }: Ctx) {
  if (limited(`me:${ipOf(req)}`, 600, 60_000)) return no("Please slow down", 429);
  const v = await meView((await params).code.toUpperCase());
  return v ? NextResponse.json(v, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } }) : no("This page is no longer available", 404);
}
export async function POST(req: Request, { params }: Ctx) {
  const code = (await params).code.toUpperCase();
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== (req.headers.get("x-forwarded-host") ?? req.headers.get("host"))) return no("Not allowed", 403);
  if (limited(`medo:${code}`, 90, 60_000)) return no("Please slow down", 429);
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    if (b.op === "voice.token") {
      if (!voiceReady) return no("Live voice isn't connected on this server", 503);
      const m = await findMe(code);
      if (!m || m.app.withdrawn || !["none", "live", "failed"].includes(m.app.sum?.talk ?? "none")) return no("There's no interview to start", 403);
      if (limited(`mevoice:${code}`, 8, 600_000)) return no("Please wait a few minutes, or type your answers", 429);
      return NextResponse.json(await voiceSession());
    }
    return NextResponse.json((await meDo(code, b)) ?? { ok: true });
  } catch (e) {
    return no(e instanceof Error ? e.message : "Something went wrong", e instanceof VoiceError ? 502 : 400);
  }
}
