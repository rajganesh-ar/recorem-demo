"use client";
import type { RealtimeConnection } from "@elevenlabs/client";
import { post } from "./api";

/*
 * Ava's ears and mouth in the browser. Two versions with the same shape:
 * - LiveVoice: ElevenLabs. The microphone streams to live transcription; answers stream back as raw audio and are
 *   scheduled back to back, so sentences join without gaps. Talk over her and she stops at once.
 * - BrowserVoice: the browser's own speech, used when ElevenLabs isn't connected.
 */
export interface Levels { l: number; low: number; high: number } // loudness, and the low and high parts of it, 0 to 1
export interface VoiceEvents { partial(t: string): void; heard(t: string): void; speaking(on: boolean): void; barge(): void; failed(m: string): void; /** Something worth knowing that doesn't stop the conversation. */ note?(m: string): void }
export interface Voice {
  start(): Promise<void>;
  stop(): void;
  say(t: string): void;
  hush(): void;
  levels(): Levels;
  /** What is being said now, and how far through it she is (0 to 1). */
  now(): { text: string; part: number } | null;
}
const QUIET: Levels = { l: 0, low: 0, high: 0 };
const MIC_RATE = 16_000;
const BARGE_RMS = 0.06;
const BARGE_FRAMES = 5; // a quarter of a second of talking over her
const PREROLL = 10; // half a second kept, so the start of an interruption isn't lost
const KEEP_OPEN = 5000; // the listening line closes after 15 seconds without sound, so a long answer from her would drop it

const b64 = (bufs: ArrayBuffer[]) => {
  let s = "";
  for (const b of bufs) {
    const u = new Uint8Array(b);
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  }
  return btoa(s);
};
const micError = (e: unknown) => ((e as Error)?.name === "NotAllowedError" ? "The browser blocked the microphone. Allow it from the address bar, then try again." : (e as Error)?.name === "NotFoundError" ? "No microphone found." : "The microphone couldn't start.");

interface Clip { text: string; from: number; to: number; done: boolean }
/** Where the voice gets its token and its sound. Candidates' pages use their own address: `mine(code)`. */
export interface VoiceLine { token: () => Promise<{ token: string; model: string; baseUri: string | null }>; say: string }
const TEAM: VoiceLine = { token: () => post("voice.token", {}), say: "/api/talent/voice.say" };
export const mine = (code: string): VoiceLine => ({
  token: async () => {
    const r = await fetch(`/api/me/${code}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "voice.token" }) });
    const j = await r.json().catch(() => ({ error: "Connection problem" }));
    if (!r.ok) throw new Error(j.error ?? "Error");
    return j;
  },
  say: `/api/me/${code}/say`,
});
let refusedAt = 0; // the live service said no recently, so new conversations go straight to the browser's voice
/**
 * Live voice that looks after itself. If the service refuses before she has said a word, the browser's own voice takes
 * over and says it instead. Once people have heard her she keeps that voice: if it drops, they carry on by typing.
 */
export class LiveVoice implements Voice {
  private v: Voice;
  private plain = false;
  private off = false;
  private spoke = false;
  private unsaid: string[] = [];
  constructor(private ev: VoiceEvents, private lang: string, line: VoiceLine = TEAM) {
    this.v = new ServiceVoice({
      partial: (t) => !this.plain && ev.partial(t), heard: (t) => !this.plain && ev.heard(t), barge: () => { if (!this.plain) { this.unsaid = []; ev.barge(); } },
      speaking: (on) => { if (this.plain) return; if (on) this.spoke = true; else this.unsaid = []; ev.speaking(on); },
      failed: (m) => void this.swap(m).catch((e) => !this.off && ev.failed((e as Error).message)),
    }, lang, line);
  }
  async start() {
    if (Date.now() - refusedAt < 600_000 && browserCan()) return this.swap("");
    try { await this.v.start(); } catch (e) { await this.swap((e as Error).message); }
  }
  private async swap(why: string) {
    if (this.off || this.plain) return;
    // A blocked microphone is the same for both voices.
    if (/microphone/i.test(why) || !browserCan()) throw new Error(why || "Voice isn't available here. Typing works everywhere.");
    refusedAt = Date.now();
    if (this.spoke) throw new Error("Ava's voice dropped. Nothing is lost: carry on by typing.");
    this.plain = true;
    this.v.stop();
    this.v = new BrowserVoice(this.ev, this.lang);
    this.ev.note?.("Live voice is busy, using the standard voice.");
    await this.v.start();
    const again = this.unsaid.splice(0);
    if (again.length) again.forEach((t) => this.v.say(t));
    else this.ev.speaking(false);
  }
  stop() { this.off = true; this.v.stop(); }
  say(t: string) { if (!this.plain) this.unsaid.push(t); this.v.say(t); }
  hush() { this.unsaid = []; this.v.hush(); }
  levels() { return this.v.levels(); }
  now() { return this.v.now(); }
}
class ServiceVoice implements Voice {
  private stream: MediaStream | null = null;
  private inCtx: AudioContext | null = null;
  private out: AudioContext | null = null;
  private ear: AnalyserNode | null = null;
  private mouth: AnalyserNode | null = null;
  private conn: RealtimeConnection | null = null;
  private open = false;
  private dead = false;
  private retried = 0;
  private waiting: ArrayBuffer[] = [];
  private pre: ArrayBuffer[] = [];
  private pair: ArrayBuffer[] = [];
  private loud = 0;
  private sentAt = 0;
  private talking = false;
  private clips: Clip[] = [];
  private nodes = new Set<AudioBufferSourceNode>();
  private nextAt = 0;
  private queue: Promise<void> = Promise.resolve();
  private pending = 0;
  private gen = 0;
  private abort = new AbortController();
  private before = "";
  private timer: ReturnType<typeof setInterval> | null = null;
  private bins = new Uint8Array(128);

  constructor(private ev: VoiceEvents, private lang: string, private line: VoiceLine = TEAM) {}

  async start() {
    // Made straight away, inside the click, or the browser keeps them silent.
    this.out = new AudioContext({ sampleRate: 24_000 });
    this.mouth = this.analyser(this.out);
    this.mouth.connect(this.out.destination);
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    } catch (e) {
      throw new Error(micError(e));
    }
    if (this.dead) return this.stop();
    this.inCtx = new AudioContext({ sampleRate: MIC_RATE });
    await this.inCtx.audioWorklet.addModule("/voice/pcm.js");
    if (this.dead || !this.inCtx) return;
    const src = this.inCtx.createMediaStreamSource(this.stream);
    this.ear = this.analyser(this.inCtx);
    src.connect(this.ear);
    const node = new AudioWorkletNode(this.inCtx, "recorem-pcm");
    const mute = this.inCtx.createGain();
    mute.gain.value = 0;
    src.connect(node).connect(mute).connect(this.inCtx.destination);
    node.port.onmessage = (e: MessageEvent<{ pcm: ArrayBuffer; rms: number }>) => this.frame(e.data.pcm, e.data.rms);
    this.timer = setInterval(() => this.check(), 60);
    await this.connect();
  }
  private analyser(c: AudioContext) {
    const a = c.createAnalyser();
    a.fftSize = 256;
    a.smoothingTimeConstant = 0.7;
    return a;
  }
  private async connect() {
    // The voice library is only fetched when someone talks.
    const [{ AudioFormat, CommitStrategy, RealtimeEvents, Scribe }, s] = await Promise.all([import("@elevenlabs/client"), this.line.token()]);
    if (this.dead) return;
    const conn = Scribe.connect({
      token: s.token, modelId: s.model, ...(s.baseUri ? { baseUri: s.baseUri } : {}), languageCode: this.lang.slice(0, 2),
      audioFormat: AudioFormat.PCM_16000, sampleRate: MIC_RATE, commitStrategy: CommitStrategy.VAD, vadSilenceThresholdSecs: 0.7,
    });
    this.conn = conn;
    conn.on(RealtimeEvents.PARTIAL_TRANSCRIPT, (d) => !this.talking && this.ev.partial(d.text));
    conn.on(RealtimeEvents.COMMITTED_TRANSCRIPT, (d) => { this.retried = 0; if (d.text.trim()) this.ev.heard(d.text.trim()); });
    await new Promise<void>((ok, bad) => {
      const t = setTimeout(() => bad(new Error("The voice service didn't answer.")), 8000);
      conn.on(RealtimeEvents.SESSION_STARTED, () => {
        clearTimeout(t);
        this.open = true;
        for (const f of this.waiting.splice(0)) this.send([f]);
        ok();
      });
      const lost = (d?: unknown) => {
        clearTimeout(t);
        if (this.dead || this.conn !== conn) return;
        const kind = (d as { message_type?: string } | undefined)?.message_type;
        const fatal = kind === "quota_exceeded" ? "The voice service has no credit left." : kind === "auth_error" ? "The voice service refused this session." : kind === "unaccepted_terms" ? "The voice service has terms waiting to be accepted." : "";
        if (!this.open) return bad(new Error(fatal || "The voice service didn't answer."));
        this.open = false;
        this.conn = null;
        try { conn.close(); } catch { /* already closed */ }
        if (fatal) return this.ev.failed(fatal);
        // A dropped line is picked up again quietly, a few times.
        if (++this.retried > 3) this.ev.failed("The voice line dropped. Start it again.");
        else this.connect().catch((e) => !this.dead && this.ev.failed((e as Error).message));
      };
      conn.on(RealtimeEvents.ERROR, lost);
      conn.on(RealtimeEvents.AUTH_ERROR, lost);
      conn.on(RealtimeEvents.CLOSE, lost);
    });
  }
  private frame(pcm: ArrayBuffer, rms: number) {
    this.pre.push(pcm);
    if (this.pre.length > PREROLL) this.pre.shift();
    if (this.talking) {
      // She doesn't listen to herself, but talking over her stops her.
      this.loud = rms >= BARGE_RMS ? this.loud + 1 : 0;
      if (this.loud >= BARGE_FRAMES) {
        this.hush();
        this.ev.barge();
        this.send(this.pre.splice(0));
      } else if (this.open && performance.now() - this.sentAt > KEEP_OPEN) this.send([new ArrayBuffer(pcm.byteLength * 2)]); // a moment of silence, never her own voice
      return;
    }
    this.pair.push(pcm);
    if (this.pair.length > 1) this.send(this.pair.splice(0));
  }
  private send(f: ArrayBuffer[]) {
    if (!f.length) return;
    if (!this.open || !this.conn) {
      this.waiting.push(...f);
      if (this.waiting.length > 40) this.waiting.splice(0, this.waiting.length - 40);
      return;
    }
    try {
      this.conn.send({ audioBase64: b64(f) });
      this.sentAt = performance.now();
    } catch { /* the close event deals with it */ }
  }
  say(text: string) {
    if (!text.trim() || this.dead) return;
    const gen = this.gen;
    const before = this.before;
    this.before = `${before} ${text}`.slice(-300);
    this.pending++;
    this.queue = this.queue.then(() => (gen === this.gen ? this.play(text, before, gen) : undefined)).catch((e) => {
      if (gen === this.gen && !this.dead) this.ev.failed((e as Error).message);
    }).finally(() => { this.pending--; });
  }
  private async play(text: string, before: string, gen: number) {
    const out = this.out!;
    await out.resume();
    const r = await fetch(this.line.say, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, before }), signal: this.abort.signal }).catch((e) => {
      if ((e as Error).name === "AbortError") return null;
      throw new Error("The voice line dropped.");
    });
    if (!r || gen !== this.gen) return;
    if (!r.ok || !r.body) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "The voice stopped.");
    const clip: Clip = { text, from: 0, to: 0, done: false };
    let odd: Uint8Array = new Uint8Array(0);
    const rd = r.body.getReader();
    for (;;) {
      const { done, value } = await rd.read().catch(() => ({ done: true, value: undefined }));
      if (gen !== this.gen) return;
      if (done) break;
      const all = new Uint8Array(odd.length + value!.length);
      all.set(odd);
      all.set(value!, odd.length);
      const n = all.length >> 1;
      odd = all.slice(n * 2);
      if (!n) continue;
      const buf = out.createBuffer(1, n, 24_000);
      const ch = buf.getChannelData(0);
      const dv = new DataView(all.buffer);
      for (let i = 0; i < n; i++) ch[i] = dv.getInt16(i * 2, true) / 32768;
      const s = out.createBufferSource();
      s.buffer = buf;
      s.connect(this.mouth!);
      const at = Math.max(this.nextAt, out.currentTime + 0.04);
      s.start(at);
      this.nextAt = at + buf.duration;
      this.nodes.add(s);
      s.onended = () => this.nodes.delete(s);
      if (!clip.from) {
        clip.from = at;
        this.clips.push(clip);
        this.setTalking(true);
      }
      clip.to = this.nextAt;
    }
    clip.done = true;
  }
  private check() {
    if (this.talking && !this.pending && this.out && this.out.currentTime > this.nextAt + 0.05) {
      this.clips = [];
      this.setTalking(false);
    }
  }
  private setTalking(on: boolean) {
    if (this.talking === on) return;
    this.talking = on;
    this.loud = 0;
    this.ev.speaking(on);
  }
  hush() {
    this.gen++;
    this.abort.abort();
    this.abort = new AbortController();
    for (const n of this.nodes) try { n.stop(); } catch { /* not started */ }
    this.nodes.clear();
    this.clips = [];
    this.nextAt = 0;
    this.before = "";
    this.setTalking(false);
  }
  levels(): Levels {
    const a = this.talking ? this.mouth : this.ear;
    if (!a) return QUIET;
    a.getByteFrequencyData(this.bins);
    const avg = (from: number, to: number) => {
      let s = 0;
      for (let i = from; i < to; i++) s += this.bins[i];
      return s / (to - from) / 255;
    };
    const low = avg(1, 10);
    const high = avg(14, 50);
    return { l: Math.min(1, low * 1.1 + high * 0.5), low, high };
  }
  now() {
    const t = this.out?.currentTime ?? 0;
    const c = this.clips.find((x) => t >= x.from && (t < x.to || !x.done)) ?? null;
    if (!c) return null;
    const len = c.done ? c.to - c.from : Math.max(c.to - c.from, c.text.length / 15);
    return { text: c.text, part: Math.min(1, (t - c.from) / len) };
  }
  stop() {
    this.dead = true;
    this.hush();
    if (this.timer) clearInterval(this.timer);
    try { this.conn?.close(); } catch { /* already closed */ }
    this.conn = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.inCtx?.close().catch(() => {});
    void this.out?.close().catch(() => {});
    this.stream = this.inCtx = this.out = null;
    this.ear = this.mouth = null;
  }
}

interface Rec { lang: string; interimResults: boolean; continuous: boolean; start(): void; abort(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null }
const RecCtor = () => {
  const w = window as unknown as Record<string, new () => Rec>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};
export const browserCan = () => typeof window !== "undefined" && !!RecCtor() && "speechSynthesis" in window;
/** The most natural woman's voice in the right accent. Always the same answer for the same list. */
function pick(list: SpeechSynthesisVoice[], lang: string) {
  const rate = (v: SpeechSynthesisVoice) => (v.lang.replace("_", "-") === lang ? 3 : 0) + (/natural|online|premium|enhanced/i.test(v.name) ? 6 : /google/i.test(v.name) ? 2 : 0)
    + (/female|neerja|heera|aria|jenny|\bava\b|emma|michelle|sonia|libby|natasha|samantha|karen|zira|hazel|susan|catherine/i.test(v.name) ? 5 : 0)
    - (/\bmale|david|mark|george|ravi|prabhat|guy|james|ryan|brian|andrew|christopher|eric|roger|steffan|daniel|rishi/i.test(v.name) ? 8 : 0);
  return list.filter((v) => /^en\b/i.test(v.lang)).sort((a, b) => rate(b) - rate(a) || a.name.localeCompare(b.name))[0] ?? null;
}
export class BrowserVoice implements Voice {
  private rec: Rec | null = null;
  private dead = false;
  private talking = false;
  private parts: string[] = [];
  private cur: { text: string; at: number } | null = null;
  private pulse = 0;
  private voice: SpeechSynthesisVoice | null = null; // chosen once, so she sounds the same from start to finish
  constructor(private ev: VoiceEvents, private lang: string) {}
  async start() {
    // Browsers load their voices late, and the first ask often comes back empty.
    const s = window.speechSynthesis;
    for (let i = 0; i < 15 && !s.getVoices().length; i++) await new Promise((r) => setTimeout(r, 100));
    this.voice = pick(s.getVoices(), this.lang);
    this.listen();
  }
  private listen() {
    if (this.dead || this.talking) return;
    const r = new (RecCtor())();
    this.rec = r;
    r.lang = this.lang;
    r.interimResults = true;
    r.continuous = false;
    let said = "";
    r.onresult = (e) => {
      if (this.rec !== r) return;
      this.pulse = 1;
      said = Array.from(e.results).map((x) => x[0].transcript).join(" ").trim();
      this.ev.partial(said);
    };
    r.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return;
      this.dead = true;
      this.ev.failed(e.error === "not-allowed" ? "The browser blocked the microphone. Allow it from the address bar, then try again." : e.error === "network" ? "The browser's speech service needs the internet." : `Voice stopped: ${e.error}`);
    };
    r.onend = () => {
      if (this.rec !== r || this.dead) return;
      this.rec = null;
      if (said) this.ev.heard(said); // also when it stopped before settling the last words
      setTimeout(() => !this.rec && this.listen(), 200);
    };
    try { r.start(); } catch { /* already running */ }
  }
  say(text: string) {
    this.parts.push(...(text.replace(/\bSAP\b/g, "S A P").match(/[^.!?\n]+[.!?]?/g) ?? []).map((x) => x.trim()).filter(Boolean));
    if (!this.talking) {
      this.talking = true;
      this.rec?.abort();
      this.rec = null;
      this.ev.speaking(true);
      this.next();
    }
  }
  private next() {
    const p = this.parts.shift();
    if (!p || this.dead) {
      this.cur = null;
      if (this.talking) {
        this.talking = false;
        this.ev.speaking(false);
        this.listen();
      }
      return;
    }
    const s = window.speechSynthesis;
    const u = new SpeechSynthesisUtterance(p);
    if (this.voice) u.voice = this.voice;
    u.lang = this.voice?.lang ?? this.lang;
    let over = false;
    const end = () => {
      if (over) return;
      over = true;
      clearTimeout(t);
      this.next();
    };
    // Some browsers never say they have finished.
    const t = setTimeout(end, 2500 + p.length * 110);
    u.onend = end;
    u.onerror = end;
    this.cur = { text: p, at: performance.now() };
    s.speak(u);
  }
  hush() {
    this.parts = [];
    window.speechSynthesis.cancel();
  }
  levels(): Levels {
    // The browser gives no sound levels here, so the movement follows speech rhythm instead.
    const t = performance.now() / 1000;
    if (this.talking) {
      const l = 0.35 + 0.25 * Math.sin(t * 11) * Math.sin(t * 3.7) + 0.12 * Math.sin(t * 23);
      return { l, low: l, high: 0.3 + 0.2 * Math.sin(t * 17) };
    }
    this.pulse *= 0.95;
    return { l: this.pulse * 0.5, low: this.pulse * 0.4, high: this.pulse * 0.3 };
  }
  now() {
    return this.cur ? { text: this.cur.text, part: Math.min(1, (performance.now() - this.cur.at) / 1000 / (this.cur.text.length / 15)) } : null;
  }
  stop() {
    this.dead = true;
    this.hush();
    this.rec?.abort();
    this.rec = null;
  }
}
