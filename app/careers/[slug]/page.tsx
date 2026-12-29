import type { Metadata } from "next";
import { getDb } from "@/lib/talent/store";
import { Careers } from "@/components/candidate/Careers";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ job?: string }> };
/** The name people see when an employer shares the link. */
export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const db = await getDb();
  const c = db.clients.get((await params).slug);
  const j = db.jobs.get(String((await searchParams).job ?? ""));
  if (!c) return { title: "Careers" };
  return j?.open && j.clientId === c.id ? { title: `${j.title} at ${c.name}`, description: [j.location, j.pay].filter(Boolean).join(", ") } : { title: `Jobs at ${c.name}`, description: c.tagline || `Open jobs at ${c.name}` };
}
/** An employer's careers page. Opens on its own, or inside their website through /embed.js. */
export default async function Page({ params }: Props) {
  return <Careers slug={(await params).slug} />;
}
