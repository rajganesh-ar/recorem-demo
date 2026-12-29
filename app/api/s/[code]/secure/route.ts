import { NextResponse } from "next/server";
import { getState, isRecord, mutate } from "@/lib/store";
import { longCode } from "@/lib/talent/short";
import { audit } from "@/lib/state";
import { ensureProctor } from "@/lib/engine";
import { KINDS, PHASE_LABEL, PK } from "@/lib/integrity";
import type { Candidate, ProctorKind, ProctorPhase, SecureRun } from "@/lib/types";

export const dynamic = "force-dynamic";

// The desktop app calls this from its own origin (tauri.localhost).
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: CORS });
export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

const phaseOf = (c: Candidate): ProctorPhase => (!c.assessment.submittedAt ? "skills" : c.coding && !c.coding.submittedAt ? "coding" : c.video?.consentAt ? "video" : "coding");

type Body =
  | { op: "pair"; pairCode: string; device: SecureRun["device"] }
  | { op: "report"; token: string; open: { name: string; why: string }[]; device?: SecureRun["device"]; events: { kind: ProctorKind; detail?: string }[] };

/**
 * Recorem Secure desktop app: pair with a code, then report what the PC check finds.
 * Findings become integrity signals on the candidate, like the browser checks.
 */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  // The desktop app pairs with a short code; for a talent record that stands in for the long one.
  const typed = (await params).code.toUpperCase();
  const code = (await longCode(typed)) ?? typed;
  if (isRecord(typed)) return json({ error: "Session not found. Check the code." }, 404);
  const b = (await req.json().catch(() => null)) as Body | null;
  if (!b) return json({ error: "Bad request" }, 400);
  const s = await getState(code);
  if (!s) return json({ error: "Session not found. Check the code." }, 404);

  if (b.op === "pair") {
    const want = String(b.pairCode ?? "").trim().toUpperCase();
    const c = s.candidates.find((x) => x.secure?.pairCode === want);
    if (!c?.secure) return json({ error: "Code not found. Check it on your phone or browser." }, 404);
    await mutate(code, (st) => {
      const cc = st.candidates.find((x) => x.id === c.id)!;
      cc.secure!.pairedAt = Date.now();
      cc.secure!.lastSeenAt = Date.now();
      cc.secure!.exitedAt = null;
      cc.secure!.device = b.device ?? null;
      audit(st, "Recorem Secure", `${cc.name} opened the Recorem Secure app on ${b.device?.os ?? "a PC"} and paired it. The PC is locked down during the tests.`, { candidateId: cc.id });
    });
    return json({ ok: true, candidateId: c.id, token: c.secure.token, name: c.name, url: isRecord(code) ? `/me/${code}?secure=1` : `/s/${code}/candidate?cid=${c.id}&secure=1` });
  }

  if (b.op === "report") {
    const c = s.candidates.find((x) => x.secure?.token && x.secure.token === b.token);
    if (!c) return json({ error: "Not paired" }, 401);
    await mutate(code, (st) => {
      const cc = st.candidates.find((x) => x.id === c.id)!;
      const sec = cc.secure!;
      sec.lastSeenAt = Date.now();
      sec.open = (b.open ?? []).slice(0, 20).map((x) => ({ name: String(x.name).slice(0, 80), why: String(x.why).slice(0, 80) }));
      if (b.device) sec.device = b.device;
      const p = ensureProctor(cc);
      const phase = phaseOf(cc);
      for (const e of (b.events ?? []).slice(0, 20)) {
        if (!KINDS.includes(e.kind)) continue;
        const detail = e.detail ? String(e.detail).slice(0, 120) : undefined;
        if (e.kind === "app_closed" && detail) sec.closed = [...new Set([...sec.closed, ...detail.split(", ")])].slice(0, 30);
        if (e.kind === "secure_exit") sec.exitedAt = Date.now();
        const n = (p.counts[e.kind] ?? 0) + 1;
        p.counts[e.kind] = n;
        const ph = (p.byPhase[phase] ??= {});
        ph[e.kind] = (ph[e.kind] ?? 0) + 1;
        p.events = [...p.events, { kind: e.kind, phase, at: Date.now(), detail, snap: null }].slice(-60);
        if (n === 1 || n === 3 || n === 10) audit(st, "Integrity", `${cc.name} · ${PHASE_LABEL[phase]} (Recorem Secure): ${PK[e.kind].label.toLowerCase()}${detail ? ` (${detail})` : ""}. Signal for the reviewer, not a penalty.`, { candidateId: cc.id });
      }
    });
    return json({ ok: true });
  }
  return json({ error: "Unknown op" }, 400);
}
