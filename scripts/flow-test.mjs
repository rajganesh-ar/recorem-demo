// The whole journey as one system: an employer writes a job, five people apply and talk to Ava at the same time,
// Recorem reviews, the employer decides. Run against an EMPTY throwaway TALENT_DATA_DIR:
//   TALENT_DATA_DIR=<empty folder> npx next start -p 3102   then   node scripts/flow-test.mjs http://localhost:3102
import http from "node:http";
const B = process.argv[2] || "http://localhost:3102";
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; console.log(`${c ? "  ok  " : "FAILED"} ${n}${c ? "" : `  ${typeof x === "string" ? x : JSON.stringify(x)?.slice(0, 400)}`}`); };
const jar = () => ({ c: {} });
const call = async (j, m, p, b) => {
  const h = { cookie: Object.entries(j.c).map(([k, v]) => `${k}=${v}`).join("; ") };
  if (b && !(b instanceof FormData)) h["Content-Type"] = "application/json";
  const r = await fetch(B + p, { method: m, headers: h, body: b instanceof FormData ? b : b ? JSON.stringify(b) : undefined, redirect: "manual" });
  for (const s of r.headers.getSetCookie()) { const [kv] = s.split(";"); const i = kv.indexOf("="); kv.slice(i + 1) ? (j.c[kv.slice(0, i)] = kv.slice(i + 1)) : delete j.c[kv.slice(0, i)]; }
  const t = await r.text();
  let d; try { d = JSON.parse(t); } catch { d = t; }
  return { s: r.status, d, h: r.headers };
};
const team = jar(), emp = jar(), other = jar(), pub = jar();
const T = (p, b) => call(team, b ? "POST" : "GET", `/api/talent/${p}`, b);
const E = (p, b) => call(emp, b ? "POST" : "GET", `/api/talent/${p}`, b);
const M = (code, b) => call(pub, b ? "POST" : "GET", `/api/me/${code}`, b);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 30000) => { const t = Date.now(); for (;;) { const v = await fn(); if (v || Date.now() - t > ms) return v; await wait(700); } };

/* the employer writes a job and follows the next steps */
await T("client", { name: "Flow Hotels", region: "US", sector: "Hospitality", tagline: "Friendly city hotels" });
await T("client", { name: "Rival Rooms", region: "US", sector: "Hospitality" });
await T("view", { clientId: "flow-hotels" });
ok("Recorem's team can see the portal as one employer", (await T("status")).d.employer === "Flow Hotels" && (await T("status")).d.staff);
ok("…and then sees only that employer", (await T("overview")).d.clients.length === 1);
await T("view", { clientId: "" });
// The employer's side is played through the same switch, in its own browser.
await call(emp, "POST", "/api/talent/view", { clientId: "flow-hotels" });
await call(other, "POST", "/api/talent/view", { clientId: "rival-rooms" });
const w = await E("job.write", { clientId: "flow-hotels", title: "Front Office Associate", location: "Austin, TX", pay: "$19–23/h", must: ["Guest Service", "Opera PMS"], nice: [], minYears: 1, sector: "Hospitality", kind: "Full time" });
ok("A job description is written from a few facts", w.d.jd?.includes("Guest Service") && w.d.jd.includes("$19–23/h"), w.d);
let r = await E("job", { clientId: "flow-hotels", title: "Front Office Associate", location: "Austin, TX", pay: "$19–23/h", jd: w.d.jd, must: ["Guest Service", "Opera PMS"], nice: ["Customer Service"], minYears: 1, open: false, kind: "Full time", openings: 2 });
const jid = r.d.job.id;
ok("The plan's own code is never sent to the browser", !JSON.stringify(r.d).match(/J[A-Z2-7]{20}/));
let j = (await E(`job/${jid}`)).d;
ok("A new job gets a plan with steps, questions and scenarios", j.plan.steps.length >= 6 && j.plan.blueprint.competencies.length >= 5 && j.plan.assessment.questions.length >= 5, j.plan);
ok("The next step is to look through the plan", j.steps.find((s) => s.state === "now")?.key === "plan", j.steps);
ok("The best answers in the skills check aren't all in the same place", new Set(j.plan.assessment.questions.map((q) => q.answerIndex)).size >= 3 && j.plan.assessment.questions.every((q) => q.options[q.answerIndex]), j.plan.assessment.questions.map((q) => q.answerIndex));
{ const qs = j.plan.blueprint.competencies.map((c) => c.question); ok("No two interview questions are the same, and availability comes last", new Set(qs).size === qs.length && /When could you start/.test(qs.at(-1)), qs); }
ok("Questions use the job's own skills", j.plan.blueprint.competencies.some((c) => /Opera PMS|Guest Service/.test(c.question)));
r = await call(emp, "POST", `/api/s/job.${jid}/action`, { type: "job.update", jobId: "x", patch: { title: "Hacked", blueprint: { ...j.plan.blueprint, competencies: j.plan.blueprint.competencies.map((c, i) => (i === 1 ? { ...c, question: "How do you welcome a tired guest?" } : c)) } } });
j = (await E(`job/${jid}`)).d;
ok("The employer can change a question, but not the title through the plan", r.s === 200 && j.plan.blueprint.competencies[1].question === "How do you welcome a tired guest?" && j.plan.title === "Front Office Associate", r.d);
ok("Another employer can't open the job", (await call(other, "GET", `/api/talent/job/${jid}`)).s === 404 && (await call(other, "GET", `/api/s/job.${jid}`)).s === 404);
r = await call(emp, "POST", `/api/s/job.${jid}/action`, { type: "job.update", patch: { steps: [] } });
ok("A job can't open without its safeguards", (await E("job.open", { jobId: jid, open: true })).s === 400);
await call(emp, "POST", `/api/s/job.${jid}/action`, { type: "job.update", patch: { steps: j.plan.steps } });
await E("job.ready", { jobId: jid });
ok("After the check, the next step is to publish", (await E(`job/${jid}`)).d.steps.find((s) => s.state === "now")?.key === "publish", (await E(`job/${jid}`)).d.steps);
ok("Publishing works", (await E("job.open", { jobId: jid, open: true })).s === 200);
ok("The next step is then to share it", (await E(`job/${jid}`)).d.steps.find((s) => s.state === "now")?.key === "share");

/* careers page */
const cp = (await call(pub, "GET", "/api/careers/flow-hotels")).d;
ok("The job is on the careers page with its steps", cp.jobs?.[0]?.id === jid && cp.jobs[0].steps.length >= 4, cp);
ok("The board for every employer shows it too", (await call(pub, "GET", "/api/careers/all")).d.jobs.some((x) => x.id === jid));
r = await call(pub, "GET", `/j/${cp.jobs[0].short}`);
ok("The short link opens the job", r.s === 302 && r.h.get("location").includes(jid));
ok("A visitor can ask about the job", /\$19–23/.test((await call(pub, "POST", "/api/careers/flow-hotels/ask", { jobId: jid, q: "What is the pay?" })).d.a));
const cv = (n, more = "") => new File([`${n}\nFront Office Associate\n${n.split(" ")[0].toLowerCase()}@example.com\n+1 512 555 01${10 + n.length}\nAustin, TX\n\nSUMMARY\n4 years of experience in hotel front office and guest service.\n\nSKILLS\nGuest Service, Opera PMS, Customer Service\n\nEXPERIENCE\nHotel receptionist 2020 - 2024. Welcomed guests, managed check-in with Opera PMS and solved problems. ${more}\n\nEDUCATION\nDiploma in Hospitality\nNotice period: 15 days`], "cv.txt", { type: "text/plain" });
let fd = new FormData(); fd.set("cv", cv("Fit Checker"));
r = await call(pub, "POST", "/api/careers/flow-hotels/fit", fd);
ok("A CV shows which jobs fit, and why", r.d.rows?.[0]?.met.includes("Opera PMS") && r.d.me.email === "fit@example.com", r.d);
ok("…and nothing is stored", (await T("people?text=Fit%20Checker")).d.total === 0);
ok("\"Do I have to pay anything?\" is answered with no, not with the salary", /Applying is free/.test((await call(pub, "POST", "/api/careers/flow-hotels/ask", { jobId: jid, q: "Do I have to pay anything?" })).d.a) || !(await call(pub, "POST", "/api/careers/flow-hotels/ask", { jobId: jid, q: "Do I have to pay anything?" })).d.a.includes("$19"));

/* five people apply and talk to Ava at the same time */
const names = ["Ana One", "Ben Two", "Cara Three", "Dev Four", "Eli Five"];
const apply = async (n) => { const f = new FormData(); for (const [k, v] of Object.entries({ jobId: jid, name: n, email: `${n.split(" ")[0].toLowerCase()}@example.com`, consent: "yes", call: "yes", via: "live" })) f.set(k, v); f.set("cv", cv(n)); return call(pub, "POST", "/api/careers/flow-hotels", f); };
const t0 = Date.now();
const res = await Promise.all(names.map(apply));
ok("Five people apply at once and each gets their own page", res.every((x) => /^\/me\/T[A-Z2-7]{20}$/.test(x.d.page)) && new Set(res.map((x) => x.d.page)).size === 5, res.map((x) => x.d));
const codes = res.map((x) => x.d.page.split("/").pop());
const start = await Promise.all(codes.map((c) => M(c, { op: "talk.start", by: "typing" })));
ok("All five interviews start", start.every((x) => x.s === 200 && /Ava, an AI interviewer/.test(x.d.say)), start.map((x) => x.d));
await Promise.all(codes.map((c) => M(c, { op: "talk.say", text: "Yes, ready" })));
const wall = (await E(`wall/${jid}`)).d;
ok("The live room shows five interviews running", wall.rows.filter((x) => x.sum?.talk === "live").length === 5 && wall.rows.every((x) => x.line), wall.rows?.map((x) => x.sum));
ok("Every applicant has a CV summary at once", wall.rows.every((x) => /must-haves/.test(x.fit)));
const talk = async (c, i) => {
  let of = 9, n = 0, probes = 0, last;
  for (; n < 20; n++) {
    last = (await M(c, { op: "talk.say", text: i === 4 && n === 1 ? "It depends." : `At my last hotel I did this every day. For example, one guest number ${i} arrived late, so I explained the options, found a room and checked back after ten minutes. That is answer ${n}.` })).d;
    if (i === 4 && n === 1) probes = last.i === 1 ? 1 : 0;
    of = last.of;
    if (last.over) break;
  }
  return { n: n + 1, of, over: last.over, probes, say: last.say };
};
const talks = await Promise.all(codes.map(talk));
ok("All five finish, one answer per question", talks.slice(0, 4).every((x) => x.over && x.n === x.of), talks);
ok("A very short answer gets one follow-up question", talks[4].over && talks[4].n === talks[4].of + 1 && talks[4].probes === 1, talks[4]);
ok("Ava says goodbye once and promises nothing", talks.every((x) => /person at Recorem reads/.test(x.say)), talks.map((x) => x.say));
const me0 = await until(async () => { const v = await Promise.all(codes.map((c) => M(c))); return v.every((x) => x.d.talk.status === "done") && v[0].d; });
ok(`Five interviews are finished and checked (${Math.round((Date.now() - t0) / 1000)} s)`, !!me0);
ok("Answers don't mix between people", (await Promise.all(codes.map((c) => M(c)))).every((x, i) => x.d.talk.lines.filter((l) => l.role === "user" && /guest number/.test(l.text)).every((l) => l.text.includes(`number ${i} `))));

/* what a candidate can't do */
const raw = JSON.stringify((await M(codes[0])).d);
ok("A candidate never sees scores, answers or scoring notes", !/"overall"|"rationale"|"evidence"/.test(raw) && !/"answerIndex":[0-3]/.test(raw) && !/"lookFor":"[^"]/.test(raw) && !/"why":"[^"]/.test(raw));
const s0 = (await call(pub, "GET", `/api/s/${codes[0]}`)).d;
ok("…nor through the interview engine", !JSON.stringify(s0).match(/"overall"|"answerIndex":[0-3]|"why":"[^"]/) && s0.state.audit.length === 0);
for (const [n, a] of [["decide", { type: "decide", outcome: "advance", reason: "x" }], ["change the job", { type: "job.update", patch: {} }], ["score themselves", { type: "practical.save", items: [], notes: "", passed: true }], ["send themselves an offer", { type: "offer" }]]) ok(`A candidate can't ${n}`, (await call(pub, "POST", `/api/s/${codes[0]}/action`, { ...a, candidateId: s0.state.candidates[0].id })).s === 403);
ok("A candidate can't take the interview twice", (await M(codes[0], { op: "talk.start", by: "typing" })).s === 400);
ok("A made-up code opens nothing", (await M("T" + "A".repeat(20))).s === 404 && (await call(pub, "GET", `/api/s/T${"A".repeat(20)}`)).s === 404);

/* skills check */
const qs = s0.state.jobs[0].assessment.questions;
const check = async (c, right) => {
  const id = (await call(pub, "GET", `/api/s/${c}`)).d.state.candidates[0].id;
  const A = (b) => call(pub, "POST", `/api/s/${c}/action`, { candidateId: id, ...b });
  await A({ type: "proctor.consent", declined: true, camera: false, env: null });
  const a = await A({ type: "assess.start" });
  for (let i = 0; i < qs.length; i++) await A({ type: "assess.answer", index: i, answer: right ? 1 : 0, secs: 9 });
  return [a, await A({ type: "assess.submit" })];
};
r = (await Promise.all(codes.map((c, i) => check(c, i !== 3)))).flat();
ok("All five take the skills check", r.every((x) => x.s === 200), r.map((x) => x.d));
const rows = (await E(`applicants?job=${jid}`)).d;
ok("Everyone moves to Recorem's review by themselves", rows.count.review === 5, rows.count);
ok("The employer sees the results, never the secret page address", rows.rows.every((x) => x.sum.right !== null) && !JSON.stringify(rows).match(/T[A-Z2-7]{20}/));

/* Recorem reviews, the employer decides */
const id = (n) => rows.rows.find((x) => x.name === n).id;
ok("The review queue has five people", (await T("queue")).d.waiting.length === 5);
ok("An employer can't open the review queue or give a verdict", (await E("queue")).s === 403 && (await E("verdict", { id: id("Ana One"), outcome: "verified", note: "x", levels: [{ n: 3, how: "x" }] })).s === 403);
ok("An employer can't skip Recorem's review", (await E("stage", { id: id("Ana One"), stage: "offer" })).s === 403 && (await E("offer", { id: id("Ana One"), pay: "$20", start: "1 Feb" })).s === 403);
ok("Recorem can't turn anyone down or send an offer", (await T("stage", { id: id("Ana One"), stage: "rejected", reason: "x" })).s === 403 && (await T("offer", { id: id("Ana One"), pay: "$20", start: "1 Feb" })).s === 403);
ok("Recorem can't claim a level that wasn't checked", (await T("verdict", { id: id("Ana One"), outcome: "verified", note: "Good", levels: [{ n: 4, how: "Practical" }] })).s === 400);
const full = (await T(`applicant/${id("Ana One")}`)).d;
ok("The reviewer sees the answers, the score and what was asked", full.record?.c.callScore?.scores.length >= 5 && full.record.c.call.transcript.length > 8 && full.page === `/me/${codes[0]}`, full.record?.c?.callScore);
ok("Without Recorem AI the score says it's a plain check", full.record.c.callScore.by === "rules" ? /not an AI score/.test(full.record.c.callScore.summary) : true);
await T("verdict", { id: id("Ana One"), outcome: "verified", note: "Clear, detailed answers.", levels: [{ n: 1, how: "Photo ID on video" }, { n: 3, how: "Interview and skills check" }] });
await T("verdict", { id: id("Dev Four"), outcome: "unsure", note: "Ask again about guest complaints.", levels: [] });
const e1 = (await E(`applicant/${id("Ana One")}`)).d;
ok("Verified people go to the employer", e1.app.stage === "interview" && e1.app.review.levels.length === 2 && e1.page === null && !JSON.stringify(e1).includes(codes[0]), e1.app);
ok("People Recorem isn't sure about go to the employer too", (await E(`applicant/${id("Dev Four")}`)).d.app.stage === "interview");
ok("The employer's list says who to meet", (await E("home")).d.tasks.some((t) => /Meet Ana One/.test(t.title)), (await E("home")).d.tasks);
const at = Date.now() + 2 * 86400000;
ok("The employer offers times", (await E("meet", { id: id("Ana One"), slots: [at, at + 3600000], minutes: 30, how: "video" })).s === 200);
ok("The candidate can only pick an offered time", (await M(codes[0], { op: "meet", at: at + 1 })).s === 400 && (await M(codes[0], { op: "meet", at })).s === 200);
await M(codes[0], { op: "message", text: "Is parking free?" });
ok("Messages go both ways", (await E("alerts")).d.tasks.some((t) => /Is parking free/.test(t.text)) && (await E("message", { id: id("Ana One"), text: "Yes, it is." })).s === 200 && (await M(codes[0])).d.app.messages.length === 2);
await E("note", { id: id("Ana One"), text: "Very warm.", stars: 5 });
ok("Private notes never reach the candidate", !JSON.stringify((await M(codes[0])).d).includes("Very warm"));
ok("The employer sends an offer", (await E("offer", { id: id("Ana One"), pay: "$22/h", start: "1 February", days: 7 })).s === 200);
ok("Only the candidate can accept it", (await M(codes[1], { op: "offer", answer: "accepted" })).s === 400 && (await M(codes[0], { op: "offer", answer: "accepted" })).s === 200);
ok("Accepting means hired", (await E(`applicant/${id("Ana One")}`)).d.app.stage === "hired");
r = await E("stage", { id: id("Dev Four"), stage: "rejected", reason: "Needs more front desk experience", share: true, feedback: "Thank you for your time. We need more front desk experience for this one." });
ok("Turning someone down takes a reason, and they can read the feedback", r.s === 200 && /Thank you for your time/.test((await M(codes[3])).d.app.feedback.text));
const look = async (t) => (await call(jar(), "GET", `/me/verified/${t}`)).d;
ok("A verified page doesn't exist for a made-up address", /isn(&#x27;|'|’)t shared/.test(await look("0".repeat(32))));
const sh = (await M(codes[0], { op: "share", on: true })).d.share;
ok("…a link exists only after they turn it on", /^[0-9a-f]{32}$/.test(sh) && (await M(codes[1], { op: "share", on: true })).s === 400);
const card = await look(sh);
ok("…it shows the name and level, and nothing private", card.includes("Ana One") && /Level \d/.test(card) && !/@example|Very warm|22\/h/.test(card));
ok("Another employer sees none of it", (await call(other, "GET", `/api/talent/applicant/${id("Ana One")}`)).s === 404 && (await call(other, "GET", `/api/s/app.${id("Ana One")}`)).s === 404 && (await call(other, "GET", "/api/talent/applicants")).d.total === 0);
const away = (p) => new Promise((res, rej) => { const u = new URL(B); http.get({ host: u.hostname, port: u.port, path: p, headers: { Host: "example.com" } }, (x) => { x.resume(); res(x.statusCode); }).on("error", rej); });
const ownRec = (await call(jar(), "GET", `/api/s/${codes[0]}`)).d.state;
ok("A candidate's own link shows only them, without scores, scoring notes or answers", ownRec.candidates.length === 1 && !ownRec.candidates[0].callScore && !ownRec.audit.length && ownRec.jobs[0].blueprint.competencies.every((x) => !x.lookFor) && ownRec.candidates[0].assessment.correct === null, ownRec.candidates.length);
const back = await call(jar(), "GET", `/s/${codes[0]}/employer`);
ok("…and changing the address to a staff screen leads back to their own page", back.s === 307 && back.h.get("location").endsWith(`/me/${codes[0]}`), back.s);
ok("A candidate's link opens nothing meant for staff", (await Promise.all([`/api/s/app.${codes[0]}`, `/api/s/job.${jid}`, "/api/talent/home", `/api/talent/wall/${jid}`, "/api/talent/people"].map(away))).every((x) => x === 401 || x === 404));
ok("Someone not signed in can't open staff addresses", (await away(`/api/s/app.${id("Ana One")}`)) === 401 && (await away(`/api/talent/applicant/${id("Ana One")}`)) === 401);

/* leaving, asking for a person, second go */
ok("Asking for a person during the interview works", await (async () => { const x = await apply("Fay Six"); const c = x.d.page.split("/").pop(); await M(c, { op: "talk.start", by: "typing" }); const y = (await M(c, { op: "talk.say", text: "Can I talk to a real person?" })).d; return y.over && y.left === "person" && (await T("queue")).d.people.some((p) => p.name === "Fay Six"); })());
ok("Recorem can offer a second go", (await T("redo", { id: id("Cara Three"), what: "talk" })).s === 200 && (await M(codes[2], { op: "talk.start", by: "typing" })).s === 200);
ok("Someone can withdraw", (await M(codes[1], { op: "withdraw" })).s === 200 && (await E("stage", { id: id("Ben Two"), stage: "interview" })).s === 400);
await M(codes[4], { op: "erase", sure: true });
ok("Someone can delete everything about them", (await M(codes[4])).s === 404 && !(await E(`applicants?job=${jid}`)).d.rows.some((x) => x.name === "Eli Five"));

/* Ava is friendly and shows she listened */
{
  const x = await apply("Gia Seven"); const c = x.d.page.split("/").pop();
  const hi = (await M(c, { op: "talk.start", by: "typing" })).d.say;
  const q1 = (await M(c, { op: "talk.say", text: "Yes, ready" })).d.say;
  await M(c, { op: "talk.say", text: "I can start in two weeks and I am free for day shifts and one weekend a month." });
  const y = (await M(c, { op: "talk.say", text: "I used Opera PMS every day for three years, and I trained two new people on how to check guests in with it." })).d.say;
  const z = (await M(c, { op: "talk.say", text: "I don't know, sorry." })).d.say;
  ok("Ava greets people warmly and tells them to take their time", /good to meet you/.test(hi) && /take your time/.test(hi) && /AI interviewer/.test(hi) && q1.length > 10, hi);
  ok("She mentions something the person just said", /Opera PMS/.test(y.split(".")[0]), y);
  ok("Not knowing an answer is all right", /^That's all right/.test(z), z);
  ok("She never says how good an answer was", ![y, z].some((t) => /\b(great|excellent|perfect|impressive|good answer|well done|correct|wrong)\b/i.test(t)), [y, z]);
}

/* a whole room on one Wi-Fi */
const room = await Promise.all(Array.from({ length: 15 }, (_, i) => apply(`Room${String.fromCharCode(65 + i)} Guest`)));
ok("Fifteen people can apply in the same second from one connection", room.every((x) => /^\/me\/T/.test(x.d.page)) && new Set(room.map((x) => x.d.page)).size === 15, room.filter((x) => !x.d.page).map((x) => x.d));
const seats = room.map((x) => x.d.page.split("/").pop());
ok("…and all fifteen start their interview together", (await Promise.all(seats.map((c) => M(c, { op: "talk.start", by: "typing" })))).every((x) => x.s === 200));
const said = await Promise.all(seats.map((c) => M(c)));
ok("…each seeing only their own name", said.every((x, i) => { const t = JSON.stringify(x.d); return t.includes(`Room${String.fromCharCode(65 + i)}`) && !room.some((_, k) => k !== i && t.includes(`Room${String.fromCharCode(65 + k)} `)); }));

/* simulated applicants */
const jp = (await E(`job/${jid}`)).d;
await call(emp, "POST", `/api/s/job.${jid}/action`, { type: "job.update", patch: { blueprint: { ...jp.plan.blueprint, competencies: jp.plan.blueprint.competencies.map((c, i) => (i === 2 ? { ...c, question: "Tell me about a tricky check-out.", lookFor: "Zebramark: names the guest's worry and the fix" } : c)) } } });
ok("Five simulated applicants can be added", (await E("sim", { jobId: jid, n: 5 })).d.added === 5);
const sim = await until(async () => { const x = (await E(`wall/${jid}`)).d.rows.filter((y) => y.sample); return x.filter((y) => y.sum?.talk === "live").length >= 4 && x; }, 20000);
ok("They are interviewed side by side and marked as simulated", !!sim && sim.every((x) => x.sum.sim), sim);
if (process.argv.includes("--long")) ok("They finish by themselves and wait for a person", !!(await until(async () => { const x = (await E(`wall/${jid}`)).d.rows.filter((y) => y.sample); return x.every((y) => y.stage === "review"); }, 150000)));
const simmed = (await E(`wall/${jid}`)).d.rows.filter((y) => y.sample);
const scripts = await Promise.all(simmed.map(async (x) => (await E(`applicant/${x.id}`)).d.record?.c.call.transcript ?? []));
ok("A simulated applicant never reads the scoring note aloud", scripts.length === 5 && scripts.every((l) => !/Zebramark/i.test(JSON.stringify(l))) && (!process.argv.includes("--long") || scripts.every((l) => l.some((x) => /tricky check-out/.test(x.text)))), scripts.map((l) => l.length));
ok("They can be cleared in one go", (await E("sim", { jobId: jid, clear: true })).d.removed === 5 && !(await E(`wall/${jid}`)).d.rows.some((x) => x.sample));

/* sample people */
await T("sample", { on: true });
const sa = (await T("applicants?stage=review")).d.rows.filter((x) => x.sample);
const so = (await T(`applicant/${sa[0].id}`)).d;
ok("Sample people open with a full interview to look at", so.record?.c.call.transcript.length > 5 && so.record.c.callScore?.overall === sa[0].sum.score, [so.record?.c.callScore?.overall, sa[0].sum]);
ok("…and stay at their step", so.app.stage === "review");
await T("sample", { on: false });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
