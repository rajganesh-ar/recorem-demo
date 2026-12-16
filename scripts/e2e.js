// End-to-end test of the Recorem demo against a running server.
// Local:  node scripts/e2e.js http://localhost:3100
// Live:   set DEMO_PASSCODE in your own terminal first, then: node scripts/e2e.js https://recorem-demo-production.up.railway.app
// Uses fictional 555 numbers, so no real calls are placed (they are not on the call allowlist).
const BASE = process.argv[2] || "http://localhost:3100";
const results = [];
const ok = (name, cond, info = "") => { results.push({ name, pass: !!cond, info }); console.log(`${cond ? "PASS" : "FAIL"}  ${name}${info ? "  — " + info : ""}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const j = async (path, body, method = body ? "POST" : "GET") => {
  const r = await fetch(BASE + path, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  let d; try { d = await r.json(); } catch { d = {}; }
  return { s: r.status, d };
};
let code;
const PASS = process.env.DEMO_PASSCODE ? { passcode: process.env.DEMO_PASSCODE } : {};
const A = (a) => j(`/api/s/${code}/action`, a);
const S = async () => (await j(`/api/s/${code}`)).d.state;
const C = async (id) => (await S()).candidates.find((c) => c.id === id);
const until = async (f, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await f(); if (v) return v; await sleep(700); } return null; };
const IMG = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==";

async function callAndScore(cid) {
  await until(async () => (await C(cid)).call.transcript.length >= 4, 30000);
  const e = await A({ type: "call.end", candidateId: cid });
  const c = await until(async () => { const c = await C(cid); return c.callScore ? c : null; }, 40000);
  return { e, c };
}

(async () => {
  // ---- session + home
  const home = await j("/api/session");
  ok("Home: service modes readable", home.s === 200 && home.d.video, JSON.stringify(home.d));
  const sess = await j("/api/session", process.env.DEMO_PASSCODE ? { passcode: process.env.DEMO_PASSCODE } : {});
  code = sess.d.code;
  ok("Start demo session", !!code, code);
  let s = await S();
  ok("Sample data loaded (23 samples)", s.candidates.filter((c) => c.sample).length === 23, `${s.candidates.length} candidates, ${s.audit.length} audit`);
  ok("No desktop-app tokens leak to screens", s.candidates.every((c) => !c.secure || c.secure.token === ""));

  // ---- pages
  for (const p of ["", "/employer", "/review", "/centre", "/candidate", "/present"]) {
    const r = await fetch(`${BASE}/s/${code}${p}`);
    ok(`Page /s/CODE${p || "/ (hub)"} loads`, r.status === 200, String(r.status));
  }
  const sample = s.candidates.find((c) => c.sample && c.video);
  for (const p of [`/record/${sample.id}`, `/video/${sample.id}?as=interviewer`]) {
    const r = await fetch(`${BASE}/s/${code}${p}`);
    ok(`Page ${p.split("?")[0].replace(sample.id, "CID")} loads`, r.status === 200, String(r.status));
  }

  // ---- scenarios
  for (const sc of ["secure-tech", "compliance"]) {
    const r = await j(`/api/s/${code}`, { ...PASS, scenario: sc });
    ok(`Switch to scenario ${sc}`, r.s === 200, r.d.error || "");
  }
  await j(`/api/s/${code}`, { ...PASS, scenario: "full" });

  // ---- A. care worker: draft, publish, apply, call, skills check, centre, practical, decide, offer
  const gen = await j(`/api/s/${code}/generate`, { jobId: "job-cna" });
  ok("Draft CNA job with Recorem AI", gen.s === 200, gen.d.error || gen.d.by);
  const badStep = await A({ type: "job.addStep", jobId: "job-cna", stepType: "auto_reject" });
  const blocked = await A({ type: "job.publish", jobId: "job-cna" });
  ok("Red line: publish refused with auto-reject step", blocked.s !== 200, blocked.d.error);
  s = await S();
  const cna = s.jobs.find((x) => x.id === "job-cna");
  await A({ type: "job.update", jobId: "job-cna", patch: { steps: cna.steps.filter((x) => x.type !== "auto_reject") } });
  const pub = await A({ type: "job.publish", jobId: "job-cna" });
  ok("Publish CNA job", pub.s === 200, pub.d.error || "");
  const noConsent = await A({ type: "apply", jobId: "job-cna", name: "Test Care", phone: "+12145550101", language: "en", consent: false });
  ok("Apply refused without consent", noConsent.s !== 200, noConsent.d.error);
  const ap = await A({ type: "apply", jobId: "job-cna", name: "Test Care", phone: "+12145550101", language: "en", consent: true });
  const care = ap.d.candidateId;
  ok("Candidate applies (care)", !!care);
  let r1 = await callAndScore(care);
  ok("AI phone call ends and is scored", r1.c?.callScore, r1.c ? `score ${r1.c.callScore?.overall}, ${r1.c.callScore?.scores?.length} areas, rec ${r1.c.callScore?.recommendation}` : "no score");
  ok("Scores carry evidence or a 'not covered' note", r1.c?.callScore?.scores.every((x) => x.evidence || x.note));
  await A({ type: "assess.start", candidateId: care });
  s = await S();
  const qs = s.jobs.find((x) => x.id === "job-cna").assessment.questions;
  for (let i = 0; i < qs.length; i++) await A({ type: "assess.answer", candidateId: care, index: i, answer: i === 0 ? (qs[i].answerIndex + 1) % 4 : qs[i].answerIndex, secs: 12 });
  await A({ type: "assess.signal", candidateId: care, signal: "tab" });
  const sub = await A({ type: "assess.submit", candidateId: care });
  let c = await C(care);
  ok("Skills check submitted and scored", sub.s === 200 && c.assessment.submittedAt, `${c.assessment.score ?? JSON.stringify(c.assessment).slice(0, 80)}`);
  const bk = await A({ type: "book", candidateId: care, centre: "Partner test centre · Dallas", slot: "Today, in 15 minutes" });
  c = await C(care);
  ok("Books the practical", bk.s === 200 && c.booking?.code, c.booking?.code);
  const ci = await A({ type: "centre.checkin", code: c.booking.code, idPhoto: IMG });
  ok("Kiosk check-in with booking code", ci.s === 200, ci.d.error || "");
  const wrong = await A({ type: "centre.checkin", code: "ZZZZZZ", idPhoto: null });
  ok("Kiosk refuses a wrong code", wrong.s !== 200, wrong.d.error);
  const items = s.jobs.find((x) => x.id === "job-cna").assessment.practical.checklist.map((label) => ({ label, ok: true }));
  const pr = await A({ type: "practical.save", candidateId: care, items, notes: "Calm, safe transfer.", photo: null, assessor: "Angela Moore", submit: true });
  c = await C(care);
  ok("Assessor submits the practical", pr.s === 200 && c.practical?.submittedAt, c.stage);
  const ask = await j(`/api/s/${code}/ask`, { candidateId: care, question: "What are the strongest pieces of evidence?" });
  ok("Reviewer asks Recorem AI about the evidence", ask.s === 200, ask.d.error || "");
  const ask2 = await j(`/api/s/${code}/ask`, { candidateId: care, question: "How old is she?" });
  c = await C(care);
  const lastQa = (c.asks || []).find((x) => x.q === "How old is she?");
  ok("Recorem AI declines protected-topic question", ask2.s === 200 && /can't|cannot|won't/i.test(lastQa?.a || ""), (lastQa?.a || "").slice(0, 90));
  const dec = await A({ type: "decide", candidateId: care, outcome: "advance", reason: "Strong evidence across all steps", by: "Jordan Lee" });
  const off = await A({ type: "offer", candidateId: care });
  c = await C(care);
  ok("Human decides and employer makes offer", dec.s === 200 && off.s === 200 && c.stage === "offered", c.stage);

  // ---- B. Spanish warehouse
  const es = (await A({ type: "apply", jobId: "job-warehouse", name: "Prueba Español", phone: "+12145550102", language: "es", consent: true })).d.candidateId;
  const r2 = await callAndScore(es);
  ok("Spanish call scored", r2.c?.callScore, `lang ${r2.c?.language}, first line: ${(r2.c?.call.transcript[0]?.text || "").slice(0, 60)}`);
  const hr = await A({ type: "human.request", candidateId: es });
  ok("Candidate can ask for a human", hr.s === 200, hr.d.error || "");
  const nn = await A({ type: "decide", candidateId: es, outcome: "not_now", reason: "Not enough forklift experience yet", by: "Jordan Lee" });
  ok("Reviewer 'not now' decision recorded", nn.s === 200, nn.d.error || "");

  // ---- C. engineer: lockdown app, coding, human video + co-pilot
  const eng = (await A({ type: "apply", jobId: "job-engineer", name: "Test Engineer", phone: "+12145550103", language: "en", consent: true })).d.candidateId;
  await callAndScore(eng);
  const sc = await A({ type: "secure.code", candidateId: eng });
  c = await C(eng);
  ok("Gets a code for Recorem Secure", sc.s === 200 && c.secure?.pairCode, c.secure?.pairCode);
  const pair = await j(`/api/s/${code}/secure`, { op: "pair", pairCode: c.secure.pairCode, device: { os: "Windows 11 Pro", name: "TEST-PC" } });
  ok("Desktop app pairs", pair.s === 200 && pair.d.token, pair.d.error || "token received");
  const rep = await j(`/api/s/${code}/secure`, { op: "report", token: pair.d.token, open: [], events: [{ kind: "app_closed", detail: "WhatsApp, Teams" }, { kind: "blocked_key", detail: "Alt+Tab" }] });
  const badRep = await j(`/api/s/${code}/secure`, { op: "report", token: "nope", open: [], events: [] });
  ok("Desktop app reports signals; bad token refused", rep.s === 200 && badRep.s === 401, `${rep.s}/${badRep.s}`);
  s = await S();
  ok("Token still hidden from screens after pairing", s.candidates.find((x) => x.id === eng).secure.token === "");
  await A({ type: "proctor.consent", candidateId: eng, declined: false, camera: true, env: { camera: "Integrated Webcam", virtualCam: false, screens: "one", faceModel: true, mic: true, fullscreen: true } });
  await A({ type: "proctor.event", candidateId: eng, phase: "skills", kind: "tab" });
  await A({ type: "proctor.snap", candidateId: eng, phase: "skills", img: IMG });
  await A({ type: "assess.start", candidateId: eng });
  const eqs = s.jobs.find((x) => x.id === "job-engineer").assessment.questions;
  for (let i = 0; i < eqs.length; i++) await A({ type: "assess.answer", candidateId: eng, index: i, answer: eqs[i].answerIndex, secs: 30 });
  await A({ type: "assess.submit", candidateId: eng });
  const cod = await A({ type: "coding.save", candidateId: eng, code: "function paginate(){}", results: [{ name: "t1", ok: true, got: "ok" }, { name: "t2", ok: true, got: "ok" }], submit: true });
  c = await C(eng);
  ok("Coding task submitted", cod.s === 200 && c.coding?.submittedAt, `${c.coding?.passed}/${c.coding?.total}`);
  ok("Integrity signals recorded (signals only)", c.proctor && Object.keys(c.proctor.counts).length >= 3, JSON.stringify(c.proctor?.counts));
  await A({ type: "book", candidateId: eng, centre: "Video call with a senior engineer", slot: "Today, in 15 minutes" });
  const noPhotos = await A({ type: "video.join", candidateId: eng, role: "candidate" });
  ok("Video join needs identity photos first", noPhotos.s !== 200, noPhotos.d.error);
  await A({ type: "video.photos", candidateId: eng, selfie: IMG, selfieTurn: IMG });
  const vj1 = await A({ type: "video.join", candidateId: eng, role: "candidate" });
  const vj2 = await A({ type: "video.join", candidateId: eng, role: "interviewer" });
  ok("Candidate and interviewer join the room", vj1.s === 200 && vj2.s === 200);
  const tok = await j(`/api/s/${code}/video`, { candidateId: eng, role: "interviewer" });
  ok("Video room token endpoint answers", tok.s === 200, home.d.video === "real" ? (tok.d.token ? "real token" : "NO TOKEN") : "simulated (no video keys here)");
  const lines = [["agent", "Walk me through your paginate function. Why a cursor?"], ["user", "I used a cursor so pages stay stable when rows are inserted; offset would skip rows."], ["agent", "What if the input were ten times larger?"], ["user", "I'd add an index on created_at and id and cap the page size."]];
  for (const [role, text] of lines) await A({ type: "video.line", candidateId: eng, role, text });
  const fu = await j(`/api/s/${code}/followups`, { candidateId: eng });
  const cp = await j(`/api/s/${code}/copilot`, { candidateId: eng });
  c = await C(eng);
  ok("'Explain your own work' questions prepared", fu.s === 200 && c.video?.followups?.length === 5, fu.d.error || "");
  ok("Interview co-pilot gives coverage and next questions", cp.s === 200 && c.video?.copilot?.next?.length, cp.d.error || `${c.video?.copilot?.coverage?.length} topics`);
  const idc = await A({ type: "video.identity", candidateId: eng, result: "same", snapshot: IMG, by: "Priya Nair" });
  ok("Same-person check recorded", idc.s === 200, idc.d.error || "");
  const eitems = s.jobs.find((x) => x.id === "job-engineer").assessment.practical.checklist.map((label) => ({ label, ok: true }));
  const sc2 = await A({ type: "practical.save", candidateId: eng, items: eitems, notes: "Explained own code well.", photo: null, assessor: "Priya Nair", submit: true });
  c = await C(eng);
  ok("Interviewer submits scorecard", sc2.s === 200 && c.practical?.submittedAt, c.stage);
  await A({ type: "decide", candidateId: eng, outcome: "advance", reason: "Explained own code; tests pass; signals discussed", by: "Jordan Lee" });
  const off2 = await A({ type: "offer", candidateId: eng });
  ok("Engineer offered", off2.s === 200 && (await C(eng)).stage === "offered");

  // ---- D. AI video interview with Ava
  const av = (await A({ type: "apply", jobId: "job-engineer", name: "Test Ava Video", phone: "+12145550104", language: "en", consent: true })).d.candidateId;
  await callAndScore(av);
  await A({ type: "book", candidateId: av, centre: "AI video interview with Ava (start now)", slot: "Now" });
  await A({ type: "video.photos", candidateId: av, selfie: IMG, selfieTurn: IMG });
  const ai = await j(`/api/s/${code}/ai-interview`, { candidateId: av });
  ok("AI video interview starts", ai.s === 200, ai.d.error || JSON.stringify(ai.d).slice(0, 80));
  for (const [role, text] of lines) await A({ type: "video.line", candidateId: av, role, text });
  const ae = await A({ type: "aivideo.end", candidateId: av, conversationId: null, reason: "finished" });
  c = await until(async () => { const c = await C(av); return c.video?.ai?.score ? c : null; }, 30000);
  ok("Ava's video interview scored", ae.s === 200 && c, c ? `score ${c.video.ai.score.overall}` : ae.d.error || "no score");

  // ---- E. manual job + Recorem AI suggest / verify
  const mj = (await A({ type: "job.new", jd: "Looking for young, energetic aides.", manual: { title: "Home Health Aide", employer: "Bluebonnet Home Care", location: "Dallas, TX", pay: "" } })).d.jobId;
  ok("Create job by hand", !!mj);
  const pub0 = await A({ type: "job.publish", jobId: mj });
  ok("Empty manual job can't be published", pub0.s !== 200, pub0.d.error);
  for (const part of ["details", "workflow", "interview", "assessment"]) {
    const a = await j(`/api/s/${code}/assist`, { jobId: mj, part, mode: "suggest" });
    const b = await j(`/api/s/${code}/assist`, { jobId: mj, part, mode: "verify" });
    ok(`Suggest + verify: ${part}`, a.s === 200 && b.s === 200, a.d.error || b.d.error || "");
  }
  // suggestions were replaced by verify; re-suggest interview + assessment then append
  await Promise.all([j(`/api/s/${code}/assist`, { jobId: mj, part: "interview", mode: "suggest" }), j(`/api/s/${code}/assist`, { jobId: mj, part: "assessment", mode: "suggest" })]);
  s = await S();
  let job = s.jobs.find((x) => x.id === mj);
  await Promise.all([A({ type: "job.append", jobId: mj, competencies: job.assist.interview.suggestion.competencies }), A({ type: "job.append", jobId: mj, questions: job.assist.assessment.suggestion.questions })]);
  await j(`/api/s/${code}/assist`, { jobId: mj, part: "details", mode: "verify" });
  s = await S();
  job = s.jobs.find((x) => x.id === mj);
  ok("Suggestions added without overwriting each other", job.blueprint.competencies.length >= 3 && job.assessment.questions.length >= 2, `${job.blueprint.competencies.length} interview, ${job.assessment.questions.length} skills`);
  ok("Verify flags biased wording", job.assist.details.findings.some((f) => /older|non-native/.test(f.issue)));
  await A({ type: "job.update", jobId: mj, patch: { pay: "$18–21/h" }, edit: "edited the job details by hand" });
  const pub1 = await A({ type: "job.publish", jobId: mj });
  ok("Manual job publishes", pub1.s === 200, pub1.d.error || "");
  const mc = (await A({ type: "apply", jobId: mj, name: "Test Manual", phone: "+12145550105", language: "en", consent: true })).d.candidateId;
  const r5 = await callAndScore(mc);
  ok("Call on hand-made job scored against its questions", r5.c?.callScore?.scores.length === job.blueprint.competencies.length, `${r5.c?.callScore?.scores.length} scores`);

  // ---- F. simulated applicants + presence
  const ap1 = await A({ type: "autopilot.start", count: 3, every: 1500 });
  for (let i = 0; i < 10; i++) { await j(`/api/s/${code}?as=present`); await sleep(1000); }
  s = await S();
  ok("Simulated applicants arrive", ap1.s === 200 && s.candidates.filter((c) => c.auto).length >= 2, `${s.candidates.filter((c) => c.auto).length} so far`);
  await A({ type: "autopilot.stop" });
  await j(`/api/s/${code}?as=review`);
  const pres = (await j(`/api/s/${code}?as=employer`)).d.presence;
  ok("Connected-screen presence tracked", pres && pres.review !== undefined && pres.employer !== undefined, JSON.stringify(pres));
  const un = await A({ type: "job.unpublish", jobId: "job-warehouse" });
  ok("Unpublish a job", un.s === 200);
  const closed = await A({ type: "apply", jobId: "job-warehouse", name: "Late", phone: "+12145550106", language: "en", consent: true });
  ok("Closed job refuses applications", closed.s !== 200, closed.d.error);

  // ---- G. reset
  const rs = await j(`/api/s/${code}`, { ...PASS, reset: true });
  s = await S();
  ok("Reset brings back clean samples", s.candidates.filter((c) => !c.sample).length === 0, `status ${rs.s}, ${s.candidates.length} candidates`);

  // ---- vendor names in any state text
  const txt = JSON.stringify(await S());
  ok("No vendor names in data shown to screens", !/anthropic|elevenlabs|twilio|livekit|claude(?!")/i.test(txt.replace(/"by":"claude"|"generatedBy":"claude"|"ai":"claude"/g, "")));

  const f = results.filter((x) => !x.pass);
  console.log(`\n${results.length - f.length}/${results.length} passed`);
  if (f.length) console.log("FAILED:\n" + f.map((x) => " - " + x.name + (x.info ? ": " + x.info : "")).join("\n"));
})().catch((e) => { console.error("CRASH", e); process.exit(1); });
