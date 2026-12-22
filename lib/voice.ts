import "server-only";
import crypto from "node:crypto";
import type { Candidate, CallInfo, Job, Line } from "./types";

const XI = process.env.ELEVENLABS_API_KEY;
const AGENT = process.env.ELEVENLABS_AGENT_ID;
const PHONE_ID = process.env.ELEVENLABS_PHONE_NUMBER_ID;
const BASE = "https://api.elevenlabs.io";

export const voiceMode: "real" | "mock" = XI && AGENT && PHONE_ID ? "real" : "mock";

const allow = (process.env.CALL_ALLOWLIST || "")
  .split(",")
  .map((s) => s.replace(/[^\d+]/g, ""))
  .filter(Boolean);

export const normalisePhone = (p: string) => {
  let d = p.replace(/[^\d+]/g, "");
  if (!d.startsWith("+")) d = d.length === 10 ? "+1" + d : "+" + d;
  return d;
};

/** Real calls only go to numbers on the allowlist (people who agreed to take part). */
/** Real call if voice is configured AND (the session switch is on OR the number is on the allowlist). */
export const canCallReal = (phone: string, sessionOn = false) => voiceMode === "real" && (sessionOn || allow.includes(normalisePhone(phone)));

export function agentPrompt(job: Job, c: Candidate, inbound?: { knownNumber: boolean }) {
  const bp = job.blueprint!;
  const es = c.language === "es";
  const intro = inbound ? "on the phone with someone who has called in to interview for" : `calling ${c.name} about their application for`;
  const qs = bp.competencies.map((k, i) => `${i + 1}. ${k.name}: "${k.question}" (a strong answer: ${k.lookFor})`).join("\n");
  return `You are Ava, a friendly, professional AI interviewer for Recorem, ${intro} ${job.title} at ${job.employer} (${job.location}, ${job.pay}).
${es ? "Speak Spanish for the whole call (neutral Latin American Spanish). If the candidate switches to English, continue in English." : "Speak clear, warm US English."}

${inbound ? checksBefore(job, c, inbound.knownNumber) : ""}Goal: a structured screening interview of about ${bp.minutes} minutes. Ask all ${bp.competencies.length} questions in this order, one at a time:
${qs}

How to interview:
- Keep each of your turns short (1–2 sentences). Let the candidate finish; if they pause or are still thinking, give them time before you move on.
- Say technical names the way people say them: INPUT_PULLUP is "input pull-up", I2C is "I squared C".
- Ask at most one brief follow-up when an answer is vague ("Can you give me an example?"). Then move on.
- Never give feedback on whether an answer is right. Never read out or hint at the strong answers. Never promise a job.
- Never ask about age, health, disability, pregnancy, family, religion, national origin, citizenship (beyond "authorised to work in the US"), arrests or criminal history, or salary history.
- For physical work, only ask whether they can do the essential task "with or without a reasonable accommodation".
- If the candidate asks for a human, says they do not consent, or wants to stop: thank them, say a Recorem team member will call back, and end the call.
${inbound ? "- When all questions are done, say that a short skills check is next on their Recorem page, and a person reviews every decision. Thank them, say goodbye and tell them they can hang up." : `- If you reach voicemail, leave a short message that Recorem will text a link to reschedule, and end the call.
- When all questions are done, say: they will get a text with a short skills check next, and a person reviews every decision. Thank them and end the call.`}`;
}

export function firstMessage(job: Job, c: Candidate) {
  const first = c.name.split(" ")[0];
  return c.language === "es"
    ? `Hola ${first}, soy Ava, una entrevistadora de inteligencia artificial de Recorem. Llamo por tu solicitud para ${job.title} en ${job.employer}. Esta llamada se graba y se transcribe, y una persona revisa cada decisión. ¿Es un buen momento para unos ${job.blueprint!.minutes} minutos?`
    : `Hi ${first}, this is Ava, an AI interviewer from Recorem, calling about your application for ${job.title} at ${job.employer}. This call is recorded and transcribed, and a person reviews every decision. Is now a good time for about ${job.blueprint!.minutes} minutes?`;
}

/* ------------------------------------------------- people who phone Ava */

/** What Ava settles before any interview question when someone phones in. */
function checksBefore(job: Job, c: Candidate, knownNumber: boolean) {
  return `Before the interview, do these two checks in order. Don't ask any interview question until both are done.
Check 1, role and company. On the web page they confirmed the role "${job.title}" at the company "${job.employer}". Ask which role and which company they're calling about, and wait for the answer. Both must clearly be the same; short forms and small mishearings are fine. If they give only one, ask for the other.
${
  knownNumber
    ? "If it doesn't match or they aren't sure, tell them the role and company they confirmed on the page and ask if that's the one they want. If they say yes, carry on. If they want a different role or company, don't interview them: ask them to go back to the page, confirm the right one and phone again. Then say goodbye."
    : `They're phoning from a number we don't recognise, so don't tell them the role, the company or the name you have. Also ask for their first name, which should be "${c.name.split(" ")[0]}". If the role, company or name still doesn't match after two tries, don't interview them: ask them to check the page and phone again from the number they entered there. Then say goodbye.`
}
Check 2, agreement. Ask if they're happy to do a recorded interview with an AI, about ${job.blueprint!.minutes} minutes. If not, thank them and say goodbye.

`;
}

/** What Ava says first when someone phones in: the AI and recording disclosure, then the role check. */
export function inboundFirstMessage(c: Candidate, knownNumber: boolean) {
  const first = knownNumber ? ` ${c.name.split(" ")[0]}` : "";
  if (c.language === "es")
    return `Hola${first}, gracias por llamar. Soy Ava, una entrevistadora de inteligencia artificial de Recorem. Esta llamada se graba y se transcribe, y una persona revisa cada decisión. Primero, ${knownNumber ? "¿" : "¿cuál es tu nombre, y "}a qué puesto y a qué empresa se refiere tu llamada?`;
  return `Hi${first}, thanks for calling. This is Ava, an AI interviewer from Recorem. This call is recorded and transcribed, and a person reviews every decision. First, ${knownNumber ? "" : "what's your first name, and "}which role and which company are you calling about?`;
}

const override = (prompt: string, first_message: string, language: string, vars: Record<string, string>) => ({
  type: "conversation_initiation_client_data",
  dynamic_variables: vars,
  conversation_config_override: { agent: { prompt: { prompt }, first_message, language } },
});

/** Reply to the voice service for a caller who confirmed this job on the page. */
export const inboundReply = (job: Job, c: Candidate, knownNumber: boolean) =>
  override(agentPrompt(job, c, { knownNumber }), inboundFirstMessage(c, knownNumber), c.language, { candidate_name: knownNumber ? c.name : "", job_title: job.title, employer: job.employer });

/** Reply when the caller hasn't confirmed a role and company on the page. */
export const inboundUnconfirmedReply = () =>
  override(
    "You are Ava, an AI assistant for Recorem. This caller hasn't confirmed a role and company on their Recorem page, so don't run an interview, don't collect personal details and don't name any role, company or candidate. Tell them to open the Recorem page, choose the role, confirm the role and company, and phone again from the number they entered there. Then say goodbye and tell them they can hang up.",
    "Hi, this is Ava, an AI assistant from Recorem. This call is recorded. I can't find a confirmed role for this number yet. Please open your Recorem page, confirm the role and company, and then phone again from the number you entered there. Goodbye.",
    "en",
    { candidate_name: "", job_title: "", employer: "" },
  );

/** Reply when no session is taking calls. */
export const inboundClosedReply = () =>
  override(
    "You are Ava, an AI assistant for Recorem. No interview is open on this phone line right now. Don't run an interview and don't collect any personal details. Tell the caller to try again later or to speak to their Recorem contact, say goodbye, and tell them they can hang up.",
    "Hi, this is Ava, an AI assistant from Recorem. This call is recorded. There's no interview open on this line right now, so please try again later or speak to your Recorem contact. Goodbye.",
    "en",
    { candidate_name: "", job_title: "", employer: "" },
  );

/** Key in the incoming-call address, derived from the voice key so there's no extra secret to set up. */
export const inboundKey = () => (XI ? crypto.createHmac("sha256", XI).update("recorem-inbound-v1").digest("hex").slice(0, 40) : "");

export function inboundAllowed(key: string | null, agentId: unknown) {
  const want = inboundKey();
  return !!want && !!key && key.length === want.length && crypto.timingSafeEqual(Buffer.from(key), Buffer.from(want)) && agentId === AGENT;
}

/** The number people phone, for the presenter's screen. Null if the voice service doesn't say. */
export async function callInNumber(): Promise<string | null> {
  try {
    const r = await fetch(`${BASE}/v1/convai/phone-numbers/${encodeURIComponent(PHONE_ID!)}`, { headers: { "xi-api-key": XI! }, cache: "no-store", signal: AbortSignal.timeout(5000) });
    const j = (await r.json()) as { phone_number?: string };
    return r.ok && j.phone_number ? j.phone_number : null;
  } catch {
    return null;
  }
}

export async function placeCall(job: Job, c: Candidate): Promise<Partial<CallInfo>> {
  const r = await fetch(`${BASE}/v1/convai/twilio/outbound-call`, {
    method: "POST",
    headers: { "xi-api-key": XI!, "Content-Type": "application/json" },
    body: JSON.stringify({
      agent_id: AGENT,
      agent_phone_number_id: PHONE_ID,
      to_number: normalisePhone(c.phone),
      conversation_initiation_client_data: {
        dynamic_variables: { candidate_name: c.name, job_title: job.title, employer: job.employer },
        conversation_config_override: {
          agent: { prompt: { prompt: agentPrompt(job, c) }, first_message: firstMessage(job, c), language: c.language },
        },
      },
    }),
  });
  const body = (await r.json().catch(() => ({}))) as { success?: boolean; message?: string; conversation_id?: string | null; callSid?: string | null; detail?: unknown };
  if (!r.ok || body.success === false) {
    throw new Error(`ElevenLabs outbound call failed (${r.status}): ${body.message ?? JSON.stringify(body.detail ?? body).slice(0, 300)}`);
  }
  return { conversationId: body.conversation_id ?? null, callSid: body.callSid ?? null, status: "dialling" };
}

type ElConv = {
  status: "initiated" | "in-progress" | "processing" | "done" | "failed";
  transcript?: { role: "user" | "agent"; message: string | null; time_in_call_secs: number }[];
  metadata?: { call_duration_secs?: number; termination_reason?: string; error?: unknown };
  analysis?: { transcript_summary?: string } | null;
};

export function mapConversation(conv: ElConv): Partial<CallInfo> {
  const transcript: Line[] = (conv.transcript ?? []).filter((t) => t.message).map((t) => ({ role: t.role, text: t.message as string, t: t.time_in_call_secs }));
  const status: CallInfo["status"] = conv.status === "initiated" ? "dialling" : conv.status === "in-progress" ? "in-progress" : conv.status === "processing" ? "processing" : conv.status === "done" ? "done" : "failed";
  return {
    status,
    transcript,
    durationSecs: conv.metadata?.call_duration_secs ?? null,
    summary: conv.analysis?.transcript_summary ?? "",
    error: conv.status === "failed" ? String(conv.metadata?.termination_reason ?? "Call failed") : null,
  };
}

export async function fetchConversation(id: string): Promise<Partial<CallInfo>> {
  const r = await fetch(`${BASE}/v1/convai/conversations/${encodeURIComponent(id)}`, { headers: { "xi-api-key": XI! }, cache: "no-store" });
  if (!r.ok) throw new Error(`ElevenLabs conversation fetch failed (${r.status})`);
  return mapConversation((await r.json()) as ElConv);
}

/** ElevenLabs-Signature: t=<unix>,v0=<hex hmac sha256 of "<t>.<raw body>"> */
export function verifyWebhook(raw: string, header: string | null): boolean {
  const secret = process.env.ELEVENLABS_WEBHOOK_SECRET;
  if (!secret) return false;
  if (!header) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=") as [string, string]));
  const t = Number(parts.t);
  if (!t || Math.abs(Date.now() / 1000 - t) > 30 * 60) return false;
  const mac = crypto.createHmac("sha256", secret).update(`${parts.t}.${raw}`).digest("hex");
  const got = parts.v0 ?? "";
  return got.length === mac.length && crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(got));
}

/* ------------------------------------------------- Ava as the video interviewer */

export function videoAgentPrompt(job: Job, c: Candidate, questions: { q: string; why: string }[]) {
  const qs = questions.map((x, i) => `${i + 1}. "${x.q}" (a genuine answer: ${x.why})`).join("\n");
  return `You are Ava, a friendly, professional AI interviewer for Recorem, running a live video interview with ${c.name} for ${job.title} at ${job.employer}.
This is the "explain your own work" interview: the candidate already did a phone interview, a skills check${c.coding ? " and a coding task" : ""}. Your job is to hear them explain their own work in their own words.

Ask these questions in order, one at a time:
${qs}

How to interview:
- Keep each of your turns short (1–2 sentences). Let the candidate think and talk; silence is fine.
- After each answer, ask at most two short follow-ups that go deeper into THEIR specific answer ("Why that approach?", "What would break if…?", "Walk me through that step"). Then move on.
- Never give the answer, never hint, never say whether an answer is right. Never promise a job.
- If the candidate seems to be reading or repeating generic text, ask a concrete follow-up about their own choices. Never accuse anyone of cheating.
- Never ask about age, health, disability, pregnancy, family, religion, national origin, citizenship, criminal history or salary history. Don't comment on appearance, accent or emotions.
- If the candidate asks for a human, says they do not consent, or wants to stop: thank them, say a Recorem team member will follow up, and end the conversation.
- Aim for about 12 minutes. At the end, say a person reviews every decision and they will see feedback in the app. Thank them and end the conversation.`;
}

export function videoFirstMessage(job: Job, c: Candidate) {
  return `Hi ${c.name.split(" ")[0]}, I'm Ava, an AI interviewer from Recorem. This is your video interview for ${job.title} at ${job.employer}. Our conversation is recorded and transcribed, your camera checks stay on, and a person reviews every decision. I'll ask you to walk me through your own work. Ready to start?`;
}

/** One-time link that lets the candidate's browser talk to Ava without exposing the API key. */
export async function signedUrl(): Promise<string> {
  const r = await fetch(`${BASE}/v1/convai/conversation/get-signed-url?agent_id=${encodeURIComponent(AGENT!)}`, { headers: { "xi-api-key": XI! }, cache: "no-store" });
  const j = (await r.json().catch(() => ({}))) as { signed_url?: string; detail?: unknown };
  if (!r.ok || !j.signed_url) throw new Error(`Could not start the AI interview (${r.status}): ${JSON.stringify(j.detail ?? j).slice(0, 200)}`);
  return j.signed_url;
}

export const browserAgentReady = !!(XI && AGENT);
