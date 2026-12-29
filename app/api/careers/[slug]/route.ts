import { NextResponse } from "next/server";
import { ipOf, limited } from "@/lib/talent/auth";
import { extractText, MAX_FILE } from "@/lib/talent/extract";
import { receive } from "@/lib/talent/service";
import { stepsFor } from "@/lib/talent/plan";
import { getDb } from "@/lib/talent/store";
import type { Client, TJob } from "@/lib/talent/types";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ slug: string }> };
const xml = (s: string) => s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Sample employers show their pages, so the demo works, but the pages say they are samples. */
const isOpen = (j: TJob) => j.open && (!j.closes || j.closes > Date.now());
const out = (j: TJob, c: Client) => ({ id: j.id, title: j.title, location: j.location, pay: j.pay, kind: j.kind ?? "", jd: j.jd, must: j.must, nice: j.nice, minYears: j.minYears, sector: j.sector, checks: j.checks, at: j.opened ?? j.at, closes: j.closes ?? null, short: j.short ?? "", steps: stepsFor(j).filter((s) => !["consent", "aedt_notice"].includes(s.type)).map((s) => ({ type: s.type, name: s.name, detail: s.detail })), employer: { id: c.id, name: c.name, color: c.color, logo: c.logo ?? "" } });

/** Open jobs for one client, or "all" for every employer. Public, and usable from any website. Add ?format=xml for a job-board feed. */
export async function GET(req: Request, { params }: Ctx) {
  const db = await getDb();
  const { slug } = await params;
  if (slug === "all") {
    const jobs = [...db.jobs.values()].filter((j) => isOpen(j) && db.clients.has(j.clientId)).sort((a, b) => (b.opened ?? b.at) - (a.opened ?? a.at));
    return NextResponse.json({ client: null, jobs: jobs.map((j) => out(j, db.clients.get(j.clientId)!)) }, { headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=30" } });
  }
  const c = db.clients.get(slug);
  if (!c) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const jobs = [...db.jobs.values()].filter((j) => j.clientId === c.id && isOpen(j)).sort((a, b) => b.at - a.at);
  const cors = { "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=30" };
  const u = new URL(req.url);
  if (u.searchParams.get("format") === "xml") {
    const base = `${req.headers.get("x-forwarded-proto") ?? u.protocol.replace(":", "")}://${req.headers.get("x-forwarded-host") ?? req.headers.get("host")}`;
    return new Response(`<?xml version="1.0" encoding="utf-8"?>\n<source><publisher>${xml(c.name)}</publisher>${jobs.map((j) => `<job><title>${xml(j.title)}</title><referencenumber>${xml(j.id)}</referencenumber><url>${xml(`${base}/careers/${c.id}?job=${j.id}`)}</url><company>${xml(c.name)}</company><city>${xml(j.location)}</city><salary>${xml(j.pay)}</salary><description>${xml(j.jd)}</description><date>${new Date(j.at).toUTCString()}</date></job>`).join("")}</source>`, { headers: { ...cors, "Content-Type": "application/xml; charset=utf-8" } });
  }
  return NextResponse.json({ client: { id: c.id, name: c.name, color: c.color, tagline: c.tagline, region: c.region, headline: c.headline ?? "", about: c.about ?? "", perks: c.perks ?? [], site: c.site ?? "", logo: c.logo ?? "", faq: c.faq ?? [], sample: c.id.startsWith("sample-") }, jobs: jobs.map((j) => out(j, c)) }, { headers: cors });
}

export async function POST(req: Request, { params }: Ctx) {
  const no = (error: string, status = 400) => NextResponse.json({ error }, { status });
  // A college or an event sends many people from one connection, so this only stops scripts.
  if (limited(`apply:${ipOf(req)}`, 100, 600_000)) return no("Too many applications from this connection. Please try again in ten minutes.", 429);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_FILE + 100_000) return no("The CV is too big (8 MB at most)", 413);
  const db = await getDb();
  const c = db.clients.get((await params).slug);
  const fd = await req.formData().catch(() => null);
  if (!c || !fd) return no("Not found", 404);
  const s = (k: string, max: number) => String(fd.get(k) ?? "").trim().slice(0, max);
  if (s("website", 10)) return NextResponse.json({ ok: true }); // hidden field that only bots fill in
  const j = db.jobs.get(s("jobId", 60));
  if (!j || j.clientId !== c.id || !isOpen(j)) return no("This job is no longer open");
  const name = s("name", 80);
  const email = s("email", 120);
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return no("Please enter your name and a valid email");
  if (s("consent", 5) !== "yes") return no("Please agree to us using your details for this application");
  if (limited(`apply:${j.id}:${email.toLowerCase()}`, 3, 86_400_000)) return no("You've applied to this job a few times today. Use the link from your first application.", 429);
  const f = fd.get("cv");
  if (!(f instanceof File) || !f.size) return no("Please attach your CV");
  if (f.size > MAX_FILE) return no("The CV is too big (8 MB at most)", 413);
  let text: string;
  try {
    text = await extractText(Buffer.from(await f.arrayBuffer()), f.name);
  } catch {
    return no("We couldn't read that file. Please upload a PDF or Word document.");
  }
  const via = s("via", 12) === "live" ? "Live event" : "Careers page";
  const r = await receive(c, j, { name, email, phone: s("phone", 30), text, file: f.name.slice(0, 200), consentTraining: s("training", 5) === "yes", consentCall: s("call", 5) === "yes" }, via);
  return NextResponse.json({ ok: true, page: `/me/${r.code}` });
}
