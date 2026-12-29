import { getDb } from "@/lib/talent/store";

export const dynamic = "force-dynamic";
/** Short job link, for posters, QR codes and messages. */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code.toUpperCase();
  const j = [...(await getDb()).jobs.values()].find((x) => x.short === code);
  const live = new URL(req.url).searchParams.has("live") ? "&live=1" : "";
  return new Response(null, { status: 302, headers: { Location: j ? `/careers/${j.clientId}?job=${j.id}${live}` : "/careers", "Cache-Control": "no-store" } });
}
