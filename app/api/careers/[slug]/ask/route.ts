import { NextResponse } from "next/server";
import { ipOf, limited } from "@/lib/talent/auth";
import { getDb } from "@/lib/talent/store";
import { aboutJob } from "@/lib/talent/write";

export const dynamic = "force-dynamic";
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const b = (await req.json().catch(() => ({}))) as { jobId?: string; q?: string };
  const q = String(b.q ?? "").trim().slice(0, 500);
  const db = await getDb();
  const j = db.jobs.get(String(b.jobId));
  const c = j && db.clients.get(j.clientId);
  if (!j?.open || !c || !["all", c.id].includes((await params).slug)) return NextResponse.json({ error: "This job is no longer open" }, { status: 404 });
  if (!q) return NextResponse.json({ error: "Ask a question" }, { status: 400 });
  if (limited(`about:${ipOf(req)}`, 30, 600_000)) return NextResponse.json({ error: "Please wait a few minutes" }, { status: 429 });
  return NextResponse.json(await aboutJob(j, c, q));
}
