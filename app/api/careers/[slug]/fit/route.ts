import { NextResponse } from "next/server";
import { ipOf, limited } from "@/lib/talent/auth";
import { extractText, MAX_FILE } from "@/lib/talent/extract";
import { classify, parseCv } from "@/lib/talent/parse";
import { scorer, total } from "@/lib/talent/score";
import { weightsFor } from "@/lib/talent/service";
import { getDb } from "@/lib/talent/store";
import { cvSummary, jobSummary } from "@/lib/talent/summary";
import type { Applicant } from "@/lib/talent/types";

export const dynamic = "force-dynamic";
/** "Which of these jobs fit me?" The CV is read, compared and forgotten: nothing is saved. */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const no = (error: string, status = 400) => NextResponse.json({ error }, { status });
  if (limited(`fit:${ipOf(req)}`, 100, 600_000)) return no("Please wait a few minutes", 429);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_FILE + 100_000) return no("The CV is too big (8 MB at most)", 413);
  const { slug } = await params;
  const db = await getDb();
  const f = (await req.formData().catch(() => null))?.get("cv");
  if (!(f instanceof File) || !f.size) return no("Please choose your CV");
  if (f.size > MAX_FILE) return no("The CV is too big (8 MB at most)", 413);
  let text: string;
  try {
    text = await extractText(Buffer.from(await f.arrayBuffer()), f.name);
  } catch {
    return no("We couldn't read that file. Please use a PDF or Word document.");
  }
  if (classify(text, f.name) !== "cv") return no("That doesn't look like a CV we can read. You can still apply to any job.");
  const a: Applicant = { ...parseCv(text, f.name), id: "x", versions: 1, source: "", at: 0, consentTraining: false, consentNote: "" };
  const jobs = [...db.jobs.values()].filter((j) => j.open && (slug === "all" || j.clientId === slug));
  const rows = jobs.map((j) => {
    const fit = jobSummary(a, j);
    return { id: j.id, match: Math.round(total(scorer(j)(a), weightsFor(db, j.clientId))), met: fit.met, missing: fit.missing, years: fit.years };
  }).sort((x, y) => y.match - x.match);
  return NextResponse.json({ me: { name: a.name, email: a.email, phone: a.phone }, summary: cvSummary(a).line, rows });
}
