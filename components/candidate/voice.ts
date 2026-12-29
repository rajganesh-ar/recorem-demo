"use client";
import { LiveVoice, type Levels, type Voice, type VoiceEvents, type VoiceLine } from "@/components/talent/voice";

/*
 * Ava's voice in a candidate's interview. Two rules on top of the shared voice code:
 * - One voice from start to finish. If the live voice drops halfway, the person carries on by typing. She never
 *   comes back sounding like somebody else unless they choose to speak again.
 * - She only starts once the microphone really works, so nobody answers a question that isn't being heard.
 */
const BLOCKED = "Your browser is blocking the microphone. Allow it next to the page address and try again, or type your answers.";
const NO_MIC = "We can't find a microphone. Plug one in and try again, or type your answers.";
const NO_EARS = "This browser can't listen to speech. Open this page in Chrome or Edge, or type your answers.";
export const DROPPED = "Ava's voice dropped. Nothing is lost: carry on by typing.";

interface Heard { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }
interface Rec { lang: string; interimResults: boolean; continuous: boolean; start(): void; abort(): void; onstart: (() => void) | null; onresult: ((e: Heard) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null }
const Ears = () => {
  const w = window as unknown as Record<string, new () => Rec>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};
const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Browsers load their voices late, and the first ask often comes back empty. */
async function voices() {
  const s = window.speechSynthesis;
  for (let i = 0; i < 15 && !s.getVoices().length; i++) await pause(100);
  return s.getVoices();
}
/** The most natural woman's voice in the right accent. Always the same answer for the same list. */
export function choose(list: SpeechSynthesisVoice[], lang: string) {
  const rate = (v: SpeechSynthesisVoice) => {
    const l = v.lang.replace("_", "-");
    if (!/^en\b/i.test(l)) return -99;
    return (l === lang ? 3 : 0) + (/natural|online|premium|enhanced/i.test(v.name) ? 6 : /google/i.test(v.name) ? 2 : 0)
      + (/female|neerja|heera|aria|jenny|\bava\b|emma|michelle|sonia|libby|natasha|samantha|karen|zira|hazel|susan|catherine/i.test(v.name) ? 5 : 0)
      - (/\bmale|david|mark|george|ravi|prabhat|guy|james|ryan|brian|andrew|christopher|eric|roger|steffan|daniel|rishi/i.test(v.name) ? 8 : 0);
  };
  return [...list].sort((a, b) => rate(b) - rate(a) || a.name.localeCompare(b.name)).find((v) => rate(v) > -99) ?? null;
}

/** True when the chosen microphone gives no sound at all, not even room noise: usually the wrong one is chosen. */
async function quietMic(s: MediaStream) {
  try {
    const a = new AudioContext();
    const n = a.createAnalyser();
    a.createMediaStreamSource(s).connect(n);
    const b = new Float32Array(n.fftSize);
    let sound = false;
    for (let i = 0; i < 24 && !sound; i++) {
      await pause(50);
      n.getFloatTimeDomainData(b);
      sound = b.some((x) => x !== 0);
    }
    const ran = a.state === "running";
    void a.close();
    return ran && !sound;
  } catch { return false; }
}

/** The browser's own speech, used when the live voice isn't available. */
class PlainVoice implements Voice {
  private rec: Rec | null = null;
  private voice: SpeechSynthesisVoice | null = null;
  private dead = false;
  private talking = false;
  private parts: string[] = [];
  private cur: { text: string; at: number } | null = null;
  private pulse = 0;
  private fails = 0;
  private begun = false; // nothing counts as an answer before she has spoken
  mic = "";
  silent = false;
  constructor(private ev: VoiceEvents, private lang: string) {}

  async start() {
    if (!Ears() || !("speechSynthesis" in window)) throw new Error(NO_EARS);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.mic = (s.getAudioTracks()[0]?.label ?? "").replace(/^(Default|Communications) - /, "").replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)$/i, "");
      this.silent = await quietMic(s);
      s.getTracks().forEach((t) => t.stop());
    } catch (e) {
      throw new Error((e as Error)?.name === "NotFoundError" ? NO_MIC : BLOCKED);
    }
    this.voice = choose(await voices(), this.lang);
    if (this.dead) return;
    // Some browsers have the button but no service behind it. Find out now, not after her first question.
    await new Promise<void>((ok, bad) => {
      let settled = false;
      const t = setTimeout(() => { settled = true; ok(); }, 1500);
      this.listen((m) => { if (settled) return this.ev.failed(m); settled = true; clearTimeout(t); bad(new Error(m)); });
    });
  }
  private listen(refuse?: (m: string) => void) {
    if (this.dead || this.talking || this.rec) return;
    const r = new (Ears())();
    this.rec = r;
    r.lang = this.lang;
    r.interimResults = true;
    r.continuous = !/Android/i.test(navigator.userAgent); // phones repeat themselves in this mode
    let open = "";
    r.onresult = (e) => {
      if (this.rec !== r || !this.begun) return;
      this.pulse = 1;
      this.fails = 0;
      open = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript.trim();
        if (e.results[i].isFinal) { if (t) this.ev.heard(t); } else open = `${open} ${t}`.trim();
      }
      if (open) this.ev.partial(open);
    };
    r.onerror = (e) => {
      if (this.rec !== r || e.error === "no-speech" || e.error === "aborted") return;
      if (e.error === "network" && !refuse && ++this.fails < 3) return; // a blip: it starts again below
      this.dead = true;
      const m = /not-allowed/.test(e.error) ? BLOCKED : e.error === "audio-capture" ? NO_MIC : NO_EARS;
      if (refuse) refuse(m); else this.ev.failed(m);
    };
    r.onend = () => {
      if (this.rec !== r) return;
      this.rec = null;
      if (this.dead) return;
      if (open) this.ev.heard(open); // it stopped before settling the last words, so keep them
      setTimeout(() => this.listen(), 80);
    };
    try { r.start(); } catch { this.rec = null; setTimeout(() => this.listen(), 400); }
  }
  say(text: string) {
    if (this.dead) return;
    this.begun = true;
    this.parts.push(...(text.replace(/\bSAP\b/g, "S A P").match(/[^.!?\n]+[.!?]*/g) ?? []).map((x) => x.trim()).filter(Boolean));
    if (this.talking) return;
    this.talking = true;
    const r = this.rec;
    this.rec = null;
    r?.abort(); // she doesn't listen to herself
    this.ev.speaking(true);
    this.next();
  }
  private next() {
    const p = this.parts.shift();
    if (!p || this.dead) {
      this.cur = null;
      if (!this.talking) return;
      this.talking = false;
      this.ev.speaking(false);
      return this.listen();
    }
    const u = new SpeechSynthesisUtterance(p);
    if (this.voice) u.voice = this.voice;
    u.lang = this.voice?.lang ?? this.lang;
    let over = false;
    const end = () => { if (!over) { over = true; clearTimeout(t); this.next(); } };
    const t = setTimeout(end, 3000 + p.length * 120); // some browsers never say they have finished
    u.onend = end;
    u.onerror = end;
    this.cur = { text: p, at: performance.now() };
    window.speechSynthesis.speak(u);
  }
  hush() { this.parts = []; window.speechSynthesis.cancel(); }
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
  now() { return this.cur ? { text: this.cur.text, part: Math.min(1, (performance.now() - this.cur.at) / 1000 / (this.cur.text.length / 15)) } : null; }
  stop() {
    this.dead = true;
    this.hush();
    const r = this.rec;
    this.rec = null;
    r?.abort();
  }
}

/** The live voice when this server has it, otherwise the browser's. Whichever she starts with, she keeps. */
export class AvaVoice implements Voice {
  private v: Voice;
  private started = false;
  private off = false;
  private swapped = false;
  private spoke = false; // somebody has heard her
  private waiting: string[] = []; // what she still has to say when nobody has
  constructor(private ev: VoiceEvents, private lang: string, live: VoiceLine | null) {
    this.v = live ? new LiveVoice(this.only({ ...ev, note: () => this.gone() }), lang, live) : new PlainVoice(ev, lang);
  }
  /** Nothing from the live voice counts once it has gone. */
  private only(e: VoiceEvents): VoiceEvents {
    const on = () => !this.swapped && !this.off;
    return { partial: (t) => on() && e.partial(t), heard: (t) => on() && e.heard(t), speaking: (x) => { if (!on()) return; if (x) { this.spoke = true; this.waiting = []; } e.speaking(x); }, barge: () => on() && e.barge(), failed: (m) => on() && e.failed(m), note: () => on() && e.note?.("") };
  }
  /** The shared code says so just before it changes to the browser's voice. */
  private gone() {
    this.swapped = true;
    this.v.hush();
    this.v.stop();
    if (!this.started || this.off) return;
    if (this.spoke) return this.ev.failed(DROPPED);
    // Nobody has heard her yet, so the browser's voice can be hers from the first word.
    const p = new PlainVoice(this.ev, this.lang);
    this.v = p;
    p.start().then(() => { if (!this.off) this.waiting.splice(0).forEach((t) => p.say(t)); }, (e) => !this.off && this.ev.failed((e as Error).message));
  }
  async start() {
    await this.v.start();
    if (this.off) return;
    if (this.swapped) {
      this.v = new PlainVoice(this.ev, this.lang);
      await this.v.start();
    }
    this.started = true;
  }
  /** The microphone in use, by name, and whether it gives no sound at all. Known for the browser's voice only. */
  get mic() { return this.v instanceof PlainVoice ? this.v.mic : ""; }
  get silent() { return this.v instanceof PlainVoice && this.v.silent; }
  stop() { this.off = true; this.v.stop(); }
  say(t: string) { if (!this.spoke && !this.swapped) this.waiting.push(t); this.v.say(t); }
  hush() { this.waiting = []; this.v.hush(); }
  levels() { return this.v.levels(); }
  now() { return this.v.now(); }
}
