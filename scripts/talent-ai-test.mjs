// Checks the AI wiring (streaming, tool calls, reviews, failure handling) against a stand-in for the AI service.
// It does NOT check answer quality. Start the app with ANTHROPIC_BASE_URL=http://localhost:3198 ANTHROPIC_API_KEY=stand-in and an EMPTY data folder.
import http from "node:http";
const B = process.argv[2] || "http://localhost:3104";
let bad = 0, fail = false; const seen = [];
const ok = (n, c, i = "") => { if (!c) bad++; console.log(`${c ? "PASS" : "FAIL"}  ${n}${i !== "" ? "  (" + i + ")" : ""}`); };
http.createServer((q, s) => { let b = ""; q.on("data", (x) => (b += x)); q.on("end", () => {
  const r = JSON.parse(b); seen.push(r);
  if (fail) { s.writeHead(400, { "content-type": "application/json" }); return s.end('{"type":"error","error":{"type":"invalid_request_error","message":"no"}}'); }
  const base = { id: "msg_1", type: "message", role: "assistant", model: r.model, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } };
  if (!r.stream) { s.writeHead(200, { "content-type": "application/json" }); return s.end(JSON.stringify({ ...base, stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ score: 81, verdict: "strong", summary: "Good match.", strengths: [{ point: "Uses SAP", quote: "years of experience in SAP FICO" }, { point: "Invented", quote: "won a Nobel prize" }], gaps: ["None"], ask: "Tell me about go-live." }) }] })); }
  s.writeHead(200, { "content-type": "text/event-stream" });
  const ev = (type, d) => s.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`);
  const again = JSON.stringify(r.messages).includes("tool_result");
  ev("message_start", { message: { ...base, content: [], stop_reason: null } });
  if (!again) { ev("content_block_start", { index: 0, content_block: { type: "tool_use", id: "toolu_1", name: "search_candidates", input: {} } }); ev("content_block_delta", { index: 0, delta: { type: "input_json_delta", partial_json: JSON.stringify({ skills: ["SAP FICO"], anySkills: [], minYears: null, maxYears: null, region: null, location: null, noticeMax: null, text: null }) } }); }
  else { ev("content_block_start", { index: 0, content_block: { type: "text", text: "" } }); for (const t of ["Twenty people ", "know SAP FICO."]) ev("content_block_delta", { index: 0, delta: { type: "text_delta", text: t } }); }
  ev("content_block_stop", { index: 0 }); ev("message_delta", { delta: { stop_reason: again ? "end_turn" : "tool_use", stop_sequence: null }, usage: { output_tokens: 5 } }); ev("message_stop", {}); s.end();
}); }).listen(3198);
const P = async (p, b) => (await (await fetch(`${B}/api/talent/${p}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) })).text()).trim().split("\n").map((l) => JSON.parse(l));
if ((await (await fetch(`${B}/api/talent/overview`)).json()).total) { console.log("STOP: not an empty data folder"); process.exit(1); }
await P("import", { items: Array.from({ length: 20 }, (_, i) => ({ file: `x${i}.pdf`, text: `Zubin Quill\nSAP Consultant\nzq${i}@example.com | +91 98200000${10 + i}\nDate of Birth: 1/1/1990\nSUMMARY\n9 years of experience in SAP FICO and SAP HANA.\nSKILLS\nSAP FICO\nEXPERIENCE\n${"Finance projects. ".repeat(12)}\nEDUCATION\nB.Com` })) });
let r = await P("ask", { q: "who knows SAP FICO" });
ok("Instant answer first, then the AI's words, then the end", r[0].type === "instant" && r.filter((x) => x.type === "text").map((x) => x.text).join("") === "Twenty people know SAP FICO." && r.at(-1).by === "ai");
ok("The AI's search ran on the real pool", JSON.stringify(seen[1].messages).includes('total\\":20'));
ok("People found are returned to the screen", r.at(-1).rows.length === 12);
seen.length = 0;
r = await P("review", { jobId: "j-sample-fico", count: 4 });
const rv = r.filter((x) => x.type === "review");
ok("Reviews arrive one by one", rv.length === 4 && r.at(-1).type === "done");
ok("A real quote is confirmed and an invented one is flagged", rv[0].review.strengths[0].found && !rv[0].review.strengths[1].found);
ok("No name, contact or birth date is sent for a review", !/Zubin|Quill|example\.com|982000|Date of Birth/.test(JSON.stringify(seen)));
ok("Reviews aren't paid for twice", (await P("review", { jobId: "j-sample-fico", count: 4 }))[0].total === 0);
fail = true;
r = await P("ask", { q: "who knows SAP FICO" });
ok("If the AI fails, the instant answer stands and says so", r[0].text.startsWith("20 people") && r.at(-1).by === "engine" && !!r.at(-1).note);
console.log(bad ? `\n${bad} FAILED` : "\nALL PASSED"); process.exit(bad ? 1 : 0);
