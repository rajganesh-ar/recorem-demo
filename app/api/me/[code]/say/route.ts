import { NextResponse } from "next/server";
import { limited } from "@/lib/talent/auth";
import { findMe } from "@/lib/talent/me";
import { RATE, speak, VoiceError, voiceReady } from "@/lib/talent/speech";
import { getState } from "@/lib/store";

export const dynamic = "force-dynamic";
/** Ava's voice for the candidate's interview. It only ever reads out what Ava has just said in this interview. */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const no = (error: string, status = 400) => NextResponse.json({ error }, { status });
  const code = (await params).code.toUpperCase();
  if (!voiceReady) return no("Live voice isn't connected on this server", 503);
  if (!(await findMe(code))) return no("Not found", 404);
  if (limited(`mesay:${code}`, 80, 600_000)) return no("Please wait a little", 429);
  const b = (await req.json().catch(() => ({}))) as { text?: string; before?: string };
  const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const text = String(b.text ?? "").slice(0, 700);
  const said = flat((await getState(code))?.candidates[0].call.transcript.filter((l) => l.role === "agent").map((l) => l.text).join(" ") ?? "");
  const own = /^(of course\. i've asked|no problem\. come back)/i.test(text);
  if (!flat(text) || (!own && !said.includes(flat(text)))) return no("Not part of this interview", 403);
  try {
    return new Response(await speak(text, String(b.before ?? "").slice(0, 400), `me:${code}`, req.signal), { headers: { "Content-Type": "audio/pcm", "X-Rate": String(RATE), "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
  } catch (e) {
    return no(e instanceof VoiceError ? e.message : "Voice stopped", 502);
  }
}
