import { NextResponse } from "next/server";
import { followUps } from "@/lib/ai";
import { getState, mutate } from "@/lib/store";
import { audit } from "@/lib/state";
import { ensureVideo } from "@/lib/engine";
import { gate } from "@/lib/gate";
import { browserAgentReady, signedUrl, videoAgentPrompt, videoFirstMessage } from "@/lib/voice";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Starts Ava as the video interviewer. Real mode returns a one-time link for the candidate's browser
 * plus the interview brief; simulated mode returns the questions for a scripted Ava.
 */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const g = await gate(req, (await params).code, "ai-interview");
  if (g instanceof NextResponse) return g;
  const code = g.code;
  const { candidateId, conversationId } = (await req.json()) as { candidateId: string; conversationId?: string };
  const s = await getState(code);
  const c = s?.candidates.find((x) => x.id === candidateId);
  const job = s?.jobs.find((j) => j.id === c?.jobId);
  if (!c || !job) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!c.video?.consentAt) return NextResponse.json({ error: "Take the identity photos first" }, { status: 400 });

  // second call: the browser reports the conversation id once connected
  if (conversationId) {
    await mutate(code, (st) => {
      const v = ensureVideo(code, st.candidates.find((x) => x.id === candidateId)!);
      if (v.ai) v.ai.conversationId = conversationId;
    });
    return NextResponse.json({ ok: true });
  }

  let questions = c.video.followups;
  if (!questions.length) {
    try {
      questions = (await followUps(job, c)).questions;
    } catch (e) {
      console.error("[ai-interview] followups", e);
      return NextResponse.json({ error: "Recorem AI couldn't prepare the questions. Please try again." }, { status: 500 });
    }
  }
  const real = browserAgentReady;
  let url: string | null = null;
  if (real) {
    try {
      url = await signedUrl();
    } catch (e) {
      console.error("[ai-interview]", e);
      return NextResponse.json({ error: "Ava couldn't start right now. Please try again in a minute." }, { status: 502 });
    }
  }
  await mutate(code, (st) => {
    const cc = st.candidates.find((x) => x.id === candidateId)!;
    const v = ensureVideo(code, cc);
    if (!v.followups.length) {
      v.followups = questions;
      v.followupsStatus = "done";
    }
    v.mode = "ai";
    v.startedAt = Date.now();
    v.transcript = [];
    v.ai = { conversationId: null, mode: real ? "real" : "mock", status: "live", endedAt: null, score: null, scoreStatus: "none" };
    audit(st, "Recorem", `${cc.name} started the AI video interview with Ava${real ? "" : " (simulated voice)"}. ${questions.length} "explain your own work" questions.`, { candidateId });
  });
  const firstMessage = videoFirstMessage(job, c);
  return NextResponse.json(
    real
      ? { mode: "real", signedUrl: url, prompt: videoAgentPrompt(job, c, questions), firstMessage, language: c.language }
      : { mode: "mock", firstMessage, questions },
  );
}
