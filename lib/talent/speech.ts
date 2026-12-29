import "server-only";
import { limited } from "./auth";

/*
 * Live voice through ElevenLabs. The browser streams the microphone straight to their live transcription with a
 * single-use token made here, and we stream their speech back as raw audio. The key never leaves this server.
 * Our own search and Recorem AI decide every word she says; ElevenLabs only hears and speaks.
 */
const KEY = process.env.ELEVENLABS_API_KEY;
const BASE = process.env.ELEVENLABS_BASE_URL || "https://api.elevenlabs.io";
const TTS = process.env.VOICE_TTS_MODEL || "eleven_flash_v2_5"; // quickest to start speaking
const STT = process.env.VOICE_STT_MODEL || "scribe_v3_live";
const DAILY = Number(process.env.VOICE_DAILY_CHARS) || 100_000;
const SARAH = "EXAVITQu4vr4xnSDxMaL"; // a standard ElevenLabs voice, used when none is chosen
export const RATE = 24_000;
export const voiceReady = !!KEY;
export class VoiceError extends Error {}

let voice: Promise<string> | null = null;
/** The chosen voice, or the one the phone interviewer Ava already uses, so she sounds the same everywhere. */
const voiceId = () => (voice ??= (async () => {
  if (process.env.ELEVENLABS_VOICE_ID) return process.env.ELEVENLABS_VOICE_ID;
  const agent = process.env.ELEVENLABS_AGENT_ID;
  for (let i = 0; agent && i < 2; i++) try {
    const r = await fetch(`${BASE}/v1/convai/agents/${encodeURIComponent(agent)}`, { headers: { "xi-api-key": KEY! }, signal: AbortSignal.timeout(4000) });
    const j = (await r.json()) as { conversation_config?: { tts?: { voice_id?: string } } };
    if (r.ok && j.conversation_config?.tts?.voice_id) return j.conversation_config.tts.voice_id;
  } catch { /* asked twice, then the standard voice */ }
  return SARAH;
})());

const why = (s: number) => (s === 401 || s === 403 ? "The voice service refused our key" : s === 429 ? "The voice service is busy" : "The voice service didn't answer");
let down = { until: 0, why: "" }; // she couldn't speak a moment ago (no credit left, for example), so nobody starts with a voice that will drop
export async function voiceSession() {
  if (Date.now() < down.until) throw new VoiceError(down.why);
  const r = await fetch(`${BASE}/v1/single-use-token/realtime_scribe`, { method: "POST", headers: { "xi-api-key": KEY! }, signal: AbortSignal.timeout(8000) }).catch(() => null);
  const j = (await r?.json().catch(() => null)) as { token?: string } | null;
  if (!r?.ok || !j?.token) {
    console.error("[voice token]", r?.status);
    throw new VoiceError(why(r?.status ?? 0));
  }
  await voiceId(); // settled before her first word
  return { token: j.token, model: STT, rate: RATE, baseUri: process.env.ELEVENLABS_WS_URL || null };
}

/** How it should sound, not how it's written. */
export const forSpeech = (s: string) => s
  .replace(/S\/4\s?HANA/gi, "S 4 HANA").replace(/\bFICO\b/g, "fye-co").replace(/\bCI\/CD\b/g, "C I C D").replace(/\bUI\/UX\b/g, "U I U X").replace(/\bLPA\b/g, "lakhs a year")
  .replace(/(\d)\s?%/g, "$1 percent").replace(/(\d)\+/g, "$1 or more").replace(/\byrs?\b/g, "years").replace(/(\d)\s*[–-]\s*(\d)/g, "$1 to $2").replace(/[*_#`•]/g, "").replace(/\s+/g, " ").trim();

let day = "";
let used = 0;
export async function speak(text: string, before: string, who: string, signal: AbortSignal): Promise<ReadableStream<Uint8Array>> {
  const said = forSpeech(text).slice(0, 700);
  if (!said) throw new VoiceError("Nothing to say");
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) [day, used] = [today, 0];
  if (used + said.length > DAILY) throw new VoiceError("Today's voice limit is reached. Typing still works.");
  if (limited(`say:${who}`, 60, 60_000)) throw new VoiceError("Too much speech at once. Wait a moment.");
  used += said.length;
  const r = await fetch(`${BASE}/v1/text-to-speech/${encodeURIComponent(await voiceId())}/stream?output_format=pcm_${RATE}`, {
    method: "POST", signal, headers: { "xi-api-key": KEY!, "Content-Type": "application/json" },
    body: JSON.stringify({ text: said, model_id: TTS, voice_settings: { stability: 0.5, similarity_boost: 0.8, speed: 1.03 }, ...(before ? { previous_text: forSpeech(before).slice(-300) } : {}) }),
  });
  if (!r.ok || !r.body) {
    console.error("[voice say]", r.status);
    if ([401, 402, 403].includes(r.status)) down = { until: Date.now() + 5 * 60_000, why: why(r.status) };
    throw new VoiceError(why(r.status));
  }
  return r.body;
}
