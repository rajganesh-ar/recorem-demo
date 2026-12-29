import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { ipOf, limited } from "@/lib/talent/auth";
import { extractText, MAX_FILE, tidy } from "@/lib/talent/extract";
import { receive } from "@/lib/talent/service";
import { getDb, sha } from "@/lib/talent/store";

export const dynamic = "force-dynamic";

/** Partner API: an ATS or a form tool sends a candidate. Needs the client's key: Authorization: Bearer rk_… */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const no = (error: string, status = 400) => NextResponse.json({ error }, { status });
  const slug = (await params).slug;
  if (limited(`api:${slug}:${ipOf(req)}`, 120, 60_000)) return no("Too many requests", 429);
  const db = await getDb();
  const c = db.clients.get(slug);
  const key = /^Bearer (rk_[0-9a-f]{48})$/.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!c?.apiKeyHash || !key || !timingSafeEqual(Buffer.from(sha(key)), Buffer.from(c.apiKeyHash))) return no("Wrong or missing key", 401);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_FILE * 1.4) return no("Too big", 413);
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return no("Send JSON");
  const s = (k: string, max: number) => (typeof b[k] === "string" ? (b[k] as string).trim().slice(0, max) : "");
  const j = db.jobs.get(s("jobId", 60));
  if (!j || j.clientId !== c.id) return no("Unknown jobId");
  let text = tidy(s("cvText", 60000));
  const file = s("fileName", 200) || "cv.txt";
  if (typeof b.cvBase64 === "string") {
    try {
      text = await extractText(Buffer.from(b.cvBase64, "base64"), file);
    } catch {
      return no("Couldn't read cvBase64. Send a PDF or Word file and its fileName.");
    }
  }
  if (!s("name", 80) || !text) return no("name and cvText (or cvBase64) are required");
  const r = await receive(c, j, { name: s("name", 80), email: s("email", 120), phone: s("phone", 30), text, file, consentTraining: b.consentTraining === true, consentCall: b.consentCall === true }, "API");
  return NextResponse.json({ ok: true, candidateId: r.id, matchScore: r.score }, { status: 201 });
}
