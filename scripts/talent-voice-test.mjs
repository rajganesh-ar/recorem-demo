// Checks live voice against a stand-in for ElevenLabs. It does NOT check how the real voice sounds or how well it hears.
// Start the app with ELEVENLABS_API_KEY=stand-in ELEVENLABS_BASE_URL=http://localhost:3197 ELEVENLABS_WS_URL=ws://localhost:3197 and an EMPTY data folder.
//   node scripts/talent-voice-test.mjs http://localhost:3105           runs the checks
//   node scripts/talent-voice-test.mjs http://localhost:3105 --serve   stays up for 10 minutes, to try the page by hand
import http from "node:http";
import { createHash } from "node:crypto";
const B = process.argv[2] || "http://localhost:3105";
const LINES = ["Applications by stage for every employer.", "Build a dashboard for healthcare with the funnel and applications by week.", "Save the dashboard.", "Show the last 30 days.", "Stop."];
const log = { say: [], token: 0, frames: 0, heard: 0, keys: new Set() };
let refuse = 0, line = 0;
const srv = http.createServer((q, s) => { let b = ""; q.on("data", (x) => (b += x)); q.on("end", () => {
  if (q.url === "/log") return s.end(JSON.stringify({ ...log, keys: [...log.keys] }));
  log.keys.add(q.headers["xi-api-key"]);
  if (refuse) { s.writeHead(refuse); return s.end("{}"); }
  if (q.url.startsWith("/v1/single-use-token/realtime_scribe")) { log.token++; s.writeHead(200, { "content-type": "application/json" }); return s.end('{"token":"once"}'); }
  if (/^\/v1\/text-to-speech\/[^/]+\/stream\?output_format=pcm_24000/.test(q.url)) {
    const j = JSON.parse(b); log.say.push(j);
    const n = Math.round((j.text.length / 15) * 24000), pcm = Buffer.alloc(n * 2); // about as long as speaking it takes
    for (let i = 0; i < n; i++) { const t = i / 24000; pcm.writeInt16LE(Math.round(7000 * Math.sin(2 * Math.PI * (160 + 40 * Math.sin(t * 5)) * t) * Math.max(0, Math.sin(t * 14))), i * 2); }
    s.writeHead(200, { "content-type": "audio/pcm" });
    let at = 0; const step = () => { if (at >= pcm.length) return s.end(); s.write(pcm.subarray(at, at += 9601)); setTimeout(step, 15); }; return step(); // odd sizes on purpose
  }
  s.writeHead(404); s.end();
}); });
srv.on("upgrade", (q, k) => {
  k.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash("sha1").update(q.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64")}\r\n\r\n`);
  const send = (o) => { const b = Buffer.from(JSON.stringify(o)); k.write(Buffer.concat([b.length < 126 ? Buffer.from([0x81, b.length]) : Buffer.from([0x81, 126, b.length >> 8, b.length & 255]), b])); };
  send({ message_type: "session_started", session_id: "x", config: {} });
  let buf = Buffer.alloc(0), loud = 0, quiet = 0;
  k.on("error", () => {});
  k.on("data", (d) => { buf = Buffer.concat([buf, d]); for (;;) {
    if (buf.length < 6) return; let n = buf[1] & 127, o = 2; if (n === 126) { n = buf.readUInt16BE(2); o = 4; } else if (n === 127) { n = Number(buf.readBigUInt64BE(2)); o = 10; }
    if (buf.length < o + 4 + n) return; const m = buf.subarray(o, o + 4), p = Buffer.from(buf.subarray(o + 4, o + 4 + n)); for (let i = 0; i < n; i++) p[i] ^= m[i & 3]; const op = buf[0] & 15; buf = buf.subarray(o + 4 + n);
    if (op === 8) return k.end(); if (op !== 1) continue;
    const a = Buffer.from(JSON.parse(p).audio_base_64 ?? "", "base64"); log.frames++; let e = 0; for (let i = 0; i + 1 < a.length; i += 2) e += a.readInt16LE(i) ** 2;
    const rms = Math.sqrt(e / Math.max(1, a.length / 2)) / 32768; const say = LINES[line % LINES.length];
    if (rms > 0.03) { loud++; quiet = 0; send({ message_type: "partial_transcript", text: say.split(" ").slice(0, loud).join(" ") }); }
    else if (loud > 2 && ++quiet > 6) { loud = quiet = 0; line++; log.heard++; send({ message_type: "committed_transcript", text: say }); }
  } });
});
srv.listen(3197);
if (process.argv.includes("--serve")) { console.log("stand-in voice service on 3197"); setTimeout(() => process.exit(0), 600000); }
else {
  let bad = 0; const ok = (n, c, i = "") => { if (!c) bad++; console.log(`${c ? "PASS" : "FAIL"}  ${n}${i !== "" ? "  (" + i + ")" : ""}`); };
  const P = (p, b, h = {}) => fetch(`${B}/api/talent/${p}`, { method: "POST", headers: { "Content-Type": "application/json", ...h }, body: JSON.stringify(b) });
  ok("The page knows live voice is on", (await (await fetch(`${B}/api/talent/status`)).json()).voice === true);
  const t = await (await P("voice.token", {})).json();
  ok("A voice session gets a single-use token and never the key", t.token === "once" && !JSON.stringify(t).includes("stand-in"), t.model);
  const t0 = Date.now(); const r = await P("voice.say", { text: "S/4HANA and FICO: 70% of 12+ people.", before: "Hello." }); const rd = r.body.getReader(); await rd.read(); const first = Date.now() - t0; let n = 0; for (;;) { const x = await rd.read(); if (x.done) break; n += x.value.length; }
  ok("Speech starts before it is finished", r.status === 200 && r.headers.get("x-rate") === "24000" && first < 500 && n > 20000, `first sound after ${first} ms`);
  ok("It is written the way it should sound", log.say[0].text === "S 4 HANA and fye-co: 70 percent of 12 or more people." && log.say[0].previous_text === "Hello.", log.say[0].text);
  ok("Another website can't use the voice", (await P("voice.say", { text: "x" }, { origin: "https://evil.example" })).status === 403);
  refuse = 401; const e = await P("voice.token", {}); ok("A refused key gives a plain message", e.status === 502 && /refused/.test((await e.json()).error)); refuse = 0;
  let st = 0; for (let i = 0; i < 70 && st !== 502; i++) { const x = await P("voice.say", { text: "a." }); st = x.status; await x.arrayBuffer(); }
  ok("Runaway speech is stopped", st === 502);
  await new Promise((r) => setTimeout(r, 61000)); // a new minute
  refuse = 401; const q = await fetch(`${B}/api/talent/voice.say`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: "Hello." }) }); refuse = 0;
  if (/refused/.test((await q.json()).error ?? "")) ok("After she can't speak, nobody new starts with a voice that will drop", (await P("voice.token", {})).status === 502);
  else ok("After she can't speak, nobody new starts with a voice that will drop", false, "not reached: too much speech in this minute");
  console.log(bad ? `\n${bad} FAILED` : "\nALL PASSED"); process.exit(bad ? 1 : 0);
}
