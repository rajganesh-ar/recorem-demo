import "server-only";
import { NextResponse } from "next/server";
import { whoIs } from "./talent/auth";
import { CANDIDATE_MAY } from "./talent/record";
import { planCode } from "./talent/plan";
import { scoped } from "./talent/scope";
import { getDb } from "./talent/store";
import { isRecord } from "./store";

/*
 * Who may do what on an interview record. The address can carry three kinds of code:
 * - T… : a candidate's own secret link. They can take their own steps, and nothing else.
 * - app.<id> or job.<id> : someone signed in to the portal, for one application or one job's plan. Employers only reach their own.
 * - a short session code: the stand-alone demo, open as before.
 */
export interface Gate { code: string; role: "session" | "candidate" | "team" | "employer"; label: string }
type On = "read" | "action" | "plan" | "evidence" | "ai-interview" | "video" | "reset";
const no = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function gate(req: Request, raw: string, on: On): Promise<Gate | NextResponse> {
  const m = /^(app|job)\.([\w-]{1,60})$/.exec(raw);
  if (m) {
    const who = await whoIs(req);
    if (!who) return no("Sign in first", 401);
    const db = scoped(await getDb(), who.clientId, true);
    const role = who.clientId === null ? "team" : "employer";
    if (m[1] === "job") {
      const j = db.jobs.get(m[2]);
      if (!j || !["read", "action", "plan"].includes(on)) return no("Not found", 404);
      return { code: await planCode(j), role, label: raw };
    }
    const a = db.applications.get(m[2]);
    if (!a?.code || on === "plan" || on === "reset" || on === "ai-interview") return no("Not found", 404);
    return { code: a.code, role, label: raw };
  }
  const code = raw.toUpperCase();
  if (isRecord(code)) {
    if (code[0] !== "T" || !["read", "action", "ai-interview", "video"].includes(on)) return no("Not found", 404);
    return { code, role: "candidate", label: code };
  }
  return { code, role: "session", label: code };
}

const STAFF_PLAN = new Set(["job.update", "job.append", "job.addStep", "job.assistClear"]);
const EMPLOYER_APP = new Set(["video.join", "video.identity", "video.line"]);
const TEAM_APP = new Set([...EMPLOYER_APP, "practical.save", "centre.checkin", "score.retry"]);
/** Checks one action, and fixes the parts a caller may not choose. Returns why not, or null. */
export function allowed(g: Gate, a: Record<string, unknown>, own: { candidateId?: string; jobId: string }): string | null {
  if (g.role === "session") return null;
  const type = String(a.type ?? "");
  if (JSON.stringify(a).length > 400_000) return "That's too much at once";
  if (g.role === "candidate") {
    if (!CANDIDATE_MAY.has(type)) return "You can't do that here";
    a.candidateId = own.candidateId;
    if (type === "video.join") a.role = "candidate";
    if (type === "book") Object.assign(a, { centre: String(a.centre ?? "").slice(0, 120), slot: String(a.slot ?? "").slice(0, 80) });
    return null;
  }
  if (g.label.startsWith("job.")) {
    if (!STAFF_PLAN.has(type)) return "You can't do that here";
    a.jobId = own.jobId;
    if (type === "job.update") {
      // Title, pay and place belong to the job itself, not its plan.
      const p = (a.patch ?? {}) as Record<string, unknown>;
      a.patch = Object.fromEntries(["steps", "blueprint", "assessment"].filter((k) => p[k]).map((k) => [k, p[k]]));
    }
    return null;
  }
  if (!(g.role === "team" ? TEAM_APP : EMPLOYER_APP).has(type)) return "You can't do that here";
  if (type !== "centre.checkin") a.candidateId = own.candidateId;
  if (type === "video.join") a.role = "interviewer";
  return null;
}
