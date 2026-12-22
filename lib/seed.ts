import type { Assessment, Blueprint, Job, Line, Step, StepType } from "./types";

export const STEP_LIBRARY: Record<StepType, { name: string; detail: string; icon: string; owner: string }> = {
  consent: { name: "Consent to AI call", detail: "Candidate ticks consent on the apply form. Recording and AI disclosed.", icon: "ti-shield-check", owner: "Candidate" },
  aedt_notice: { name: "AEDT notice (10 business days)", detail: "NYC Local Law 144 notice and bias-audit summary published.", icon: "ti-bell", owner: "Recorem" },
  ai_call: { name: "AI phone interview", detail: "Ava calls within 1 minute of applying. About 7 minutes.", icon: "ti-phone-call", owner: "AI" },
  assessment: { name: "Skills assessment", detail: "Short scenario test on the phone. Integrity signals recorded.", icon: "ti-checklist", owner: "Candidate" },
  practical_centre: { name: "Practical at partner centre", detail: "Hands-on task, watched by a certified assessor on iPad.", icon: "ti-building", owner: "Partner centre" },
  expert_interview: { name: "Expert interview", detail: "30-minute interview with a senior practitioner.", icon: "ti-user-star", owner: "Expert" },
  id_check: { name: "ID check", detail: "Photo ID matched at the centre or by video.", icon: "ti-id", owner: "Partner centre" },
  registry_check: { name: "Nurse Aide Registry check", detail: "Texas Nurse Aide Registry status confirmed.", icon: "ti-certificate", owner: "Recorem" },
  license_check: { name: "TDLR licence check", detail: "Texas electrician licence looked up and confirmed.", icon: "ti-license", owner: "Recorem" },
  human_review: { name: "Human review", detail: "A named reviewer reads the evidence and decides.", icon: "ti-user-check", owner: "Reviewer" },
  human_interview: { name: "Hiring manager interview", detail: "Final conversation with the employer.", icon: "ti-users", owner: "Employer" },
  background_check: { name: "Background check (after offer)", detail: "Run only after a conditional offer. FCRA notices.", icon: "ti-file-search", owner: "Employer" },
  offer: { name: "Conditional offer", detail: "Employer sends the offer from the verified record.", icon: "ti-mail-check", owner: "Employer" },
  auto_reject: { name: "Auto-reject below score", detail: "Reject candidates automatically when the AI score is low.", icon: "ti-ban", owner: "AI" },
};

let n = 0;
export const sid = (p = "s") => `${p}${Date.now().toString(36)}${(n++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export const mkStep = (type: StepType): Step => ({ id: sid("st"), type, name: STEP_LIBRARY[type].name, detail: STEP_LIBRARY[type].detail });

const steps = (...t: StepType[]) => t.map(mkStep);

/* ------------------------------------------------------------------ JDs */
export const JD: Record<string, string> = {
  cna: `Certified Nursing Assistant (CNA) — Sunrise Care Center, Dallas, TX
$19–22 per hour · Full time · Day, evening and weekend shifts

Sunrise Care Center is a 120-bed skilled nursing and rehab community. We are hiring CNAs to give residents safe, dignified daily care.

What you will do
- Help residents with bathing, dressing, eating, toileting and mobility
- Take and record vital signs; report changes in condition to the charge nurse
- Use safe transfer techniques and gait belts; prevent falls and pressure injuries
- Follow infection-control and hand-hygiene procedures
- Respect privacy, dignity and resident rights

Requirements
- Active Texas Nurse Aide Registry listing (CNA)
- CPR / BLS (or willing to obtain within 30 days)
- Able to work rotating weekends`,
  electrician: `Journeyman Electrician — Pecan Grove Electric, Dallas, TX
$28–34 per hour · Full time · Commercial and light industrial

Pecan Grove Electric is a 60-person contractor working on retail fit-outs, schools and light industrial sites across DFW.

What you will do
- Install and terminate conduit, wire, panels, switches and lighting to NEC and local code
- Follow lockout/tagout and site safety plans every day
- Troubleshoot and repair circuits with meters and testers
- Read prints and work with the site lead and other trades

Requirements
- Active Texas TDLR Journeyman Electrician licence
- 4+ years commercial experience
- OSHA 10 (OSHA 30 a plus); own hand tools; valid driver's licence`,
  engineer: `Backend Engineer (TypeScript) — Brightpath Software, Remote (US)
$130,000–155,000 · Full time

Brightpath builds scheduling and billing software used by 4,000 clinics. Our backend is TypeScript on Node, Postgres and a queue.

What you will do
- Design and build APIs and background jobs in TypeScript
- Own performance and reliability of services (rate limiting, caching, query tuning)
- Review code, including AI-assisted code, with care
- Work with product and support to fix real customer problems

Requirements
- 4+ years building production backends; strong TypeScript and SQL
- Experience with Postgres performance and observability
- Clear written communication; US work authorisation`,
  warehouse: `Warehouse Associate (bilingual English/Spanish welcome) — Kestrel Logistics, Fort Worth, TX
$17–19 per hour · Full time · 1st and 2nd shift

Kestrel runs a 400,000 sq ft distribution centre for home goods.

What you will do
- Pick, pack and stage orders with an RF scanner, accurately and safely
- Load and unload trailers; keep aisles clean and clear
- Follow safety rules: PPE, lifting technique, pedestrian lanes
- Forklift / pallet-jack work for certified associates

Requirements
- Able to perform essential functions, including lifting up to 50 lb, with or without reasonable accommodation
- Reliable attendance; able to start within 2 weeks
- Forklift experience a plus (Kestrel certifies under OSHA 1910.178)
- English or Spanish; bilingual a plus`,
};

/* ----------------------------------------------------------- blueprints */
const bp = (languages: string[], c: [string, string, string][]): Blueprint => ({
  persona: "Ava",
  languages,
  minutes: 7,
  competencies: c.map(([name, question, lookFor], i) => ({ id: `c${i + 1}`, name, question, lookFor })),
});

export const BLUEPRINTS: Record<string, Blueprint> = {
  cna: bp(["en"], [
    ["Availability and registry", "Which shifts can you work, and is your Texas Nurse Aide Registry listing active?", "Clear availability; active listing or a realistic plan."],
    ["Dignity and privacy", "Tell me about a time you protected a resident's dignity or privacy during personal care.", "Knocks, explains, covers, gives choice; specific example."],
    ["Infection control", "Walk me through how you prevent infection when moving between residents.", "Hand hygiene at the right moments, PPE, clean-to-dirty."],
    ["Safe transfers and falls", "How do you do a safe transfer from bed to wheelchair?", "Checks care plan, gait belt, locks brakes, asks for help."],
    ["Observing and reporting", "What changes in a resident would you report to the nurse right away?", "Vitals, skin, confusion, pain, intake; reports promptly."],
    ["Teamwork under pressure", "Tell me about a busy shift when you had to help a teammate.", "Prioritises safety, communicates, follows through."],
  ]),
  electrician: bp(["en"], [
    ["Licence and experience", "Tell me about your TDLR licence and the kind of commercial work you've done.", "Active journeyman licence; relevant commercial years."],
    ["Lockout/tagout", "Walk me through locking out a panel before you work on it.", "Identify, notify, isolate, lock, tag, verify zero energy."],
    ["NEC code basics", "How do you size a conductor and breaker for a 20-amp circuit?", "12 AWG copper, 20A breaker, derating awareness."],
    ["Troubleshooting", "A circuit is dead in a classroom. How do you find the fault?", "Systematic: breaker, GFCI, test points, isolate, verify."],
    ["Meters and testing", "How do you test that a circuit is safe to touch?", "Live-dead-live with a rated meter."],
    ["Working with the site lead", "Tell me about a time you disagreed with a site lead.", "Raises safety calmly, escalates, respects the plan."],
  ]),
  engineer: bp(["en"], [
    ["A system you built", "Tell me about a backend system you built recently and your part in it.", "Concrete scope, trade-offs, ownership."],
    ["Hardest bug", "What's the hardest bug you've fixed, and how did you find it?", "Hypotheses, evidence, root cause, prevention."],
    ["Rate limiting design", "How would you design rate limiting for a public API?", "Token bucket or sliding window, per-key, shared store, headers."],
    ["Slow query", "A query on a 200-million-row table got slow. What do you do?", "EXPLAIN, indexes, selectivity, batching, measure."],
    ["Reviewing AI-written code", "How do you check code an AI assistant wrote?", "Reads it, tests, edge cases, security, owns it."],
    ["Code-review disagreement", "Tell me about a code-review disagreement and how it ended.", "Evidence over ego, compromise, writes it down."],
  ]),
  warehouse: bp(["en", "es"], [
    ["Shifts and start date", "Which shift works for you, and when could you start?", "Clear availability; start within 2 weeks."],
    ["Safety habits", "What do you do to stay safe on a warehouse floor?", "PPE, lanes, lifting technique, reports hazards."],
    ["Picking accuracy", "How do you make sure you pick the right item and quantity?", "Scans, double-checks location and count, flags issues."],
    ["Essential physical tasks", "The job includes lifting up to 50 pounds. Can you do that, with or without an accommodation?", "Yes, or asks about accommodation. Never asks about medical conditions."],
    ["Forklift experience", "Have you used a forklift or pallet jack? Tell me about it.", "Honest about experience; safety awareness."],
    ["Reliability and teamwork", "Tell me about a time a teammate needed help to hit a deadline.", "Shows up, helps, communicates."],
  ]),
};

/* ---------------------------------------------------------- assessments */
const q = (prompt: string, options: string[], answerIndex: number, competency: string, why: string) => ({ id: sid("q"), prompt, options, answerIndex, competency, why });

export const ASSESSMENTS: Record<string, Assessment> = {
  cna: {
    intro: "Six short care scenarios. Pick the best action. About 8 minutes.",
    minutes: 8,
    accommodationNote: "Extra time and a screen reader are available on request.",
    questions: [
      q("A resident refuses their shower this morning. What do you do first?", ["Shower them anyway; it's on the schedule", "Ask why, offer another time or a bed bath, and tell the nurse", "Skip it and don't mention it", "Ask a family member to convince them"], 1, "Dignity and privacy", "Residents have the right to refuse; offer choices and report."),
      q("When must you clean your hands?", ["Only when they look dirty", "Before and after resident contact, and after removing gloves", "At the start and end of the shift", "Only after toileting care"], 1, "Infection control", "Hand hygiene at each moment of care."),
      q("Before a bed-to-wheelchair transfer you should…", ["Lock the wheelchair brakes and check the care plan", "Lift the resident under the arms", "Leave the brakes off so it can move", "Ask the resident to stand alone"], 0, "Safe transfers and falls", "Brakes locked, care plan followed, gait belt."),
      q("A resident's skin over the tailbone is red and doesn't fade when pressed. You…", ["Massage the area firmly", "Report it to the nurse now and reposition the resident", "Wait until the next shift", "Apply lotion and say nothing"], 1, "Observing and reporting", "Possible stage 1 pressure injury; report and offload."),
      q("You're behind on your rounds and a call light goes on. You…", ["Ignore it until rounds are done", "Answer it or ask a teammate to, and tell the nurse you're behind", "Turn the call light off", "Wait for the resident to call again"], 1, "Teamwork under pressure", "Safety first; communicate workload."),
      q("During personal care, the door is open and a visitor is in the hall. You…", ["Carry on quickly", "Close the door and curtain before you start", "Ask the visitor to look away", "Leave the door open for safety"], 1, "Dignity and privacy", "Privacy before care starts."),
    ],
    practical: { title: "Handwashing and glove skill (Texas CNA skill)", where: "Partner test centre", checklist: ["Turns on water and wets hands", "Applies soap and lathers for at least 20 seconds", "Cleans between fingers, nails and wrists", "Rinses with fingertips down", "Dries with clean towel, turns off tap with towel", "Puts on and removes gloves without contaminating hands"] },
  },
  electrician: {
    intro: "Eight questions on safety, code and testing. About 10 minutes.",
    minutes: 10,
    accommodationNote: "Extra time is available on request.",
    questions: [
      q("What is the correct order for lockout/tagout?", ["Lock, notify, test", "Notify, shut down, isolate, lock and tag, verify zero energy", "Tag, then start work", "Turn off the breaker and start"], 1, "Lockout/tagout", "Verify zero energy last."),
      q("A 20-amp general-purpose branch circuit in copper normally uses…", ["14 AWG", "12 AWG", "10 AWG", "8 AWG"], 1, "NEC code basics", "12 AWG copper for 20A."),
      q("Live-dead-live testing means…", ["Test twice for speed", "Prove the meter on a live source, test the circuit, prove the meter again", "Test live circuits only", "Test with power on, then off"], 1, "Meters and testing", "Proves the meter works before and after."),
      q("A classroom circuit is dead. Your first step is…", ["Replace the receptacles", "Check the breaker and any upstream GFCI, then test", "Call the inspector", "Pull new wire"], 1, "Troubleshooting", "Start at the source."),
      q("GFCI protection is required for receptacles in…", ["Bedrooms only", "Bathrooms, kitchens counters, outdoors and similar wet locations", "Offices only", "Nowhere in commercial work"], 1, "NEC code basics", "Wet and damp locations."),
      q("Your meter's CAT rating matters because…", ["It sets the battery life", "It shows the meter is safe for the energy level where you measure", "It's only for display", "It sets the auto-range"], 1, "Meters and testing", "Category rating for transient protection."),
      q("The site lead asks you to work a panel live to save time. You…", ["Do it carefully", "Explain the risk, ask for an outage or energised-work permit, escalate if needed", "Refuse and leave site", "Ask an apprentice to do it"], 1, "Working with the site lead", "Raise safety; follow the energised-work process."),
      q("Conduit fill limits exist to…", ["Save money", "Prevent overheating and damage when pulling", "Make inspection faster", "Reduce voltage"], 1, "NEC code basics", "Heat and pulling damage."),
    ],
    practical: { title: "Wire a 3-way switch circuit with lockout/tagout", where: "Partner trade-school centre", checklist: ["Applies lockout/tagout and verifies zero energy", "Selects correct conductor and box fill", "Wires both 3-way switches with correct travellers", "Terminations tight; no exposed copper", "Tests with meter, live-dead-live", "Circuit works from both switches; area left clean"] },
  },
  engineer: {
    coding: {
      title: "Fix the pagination bug",
      prompt: "Customers say the first item of every page is missing. Fix paginate() so all tests pass. You can run the tests as often as you like.",
      fnName: "paginate",
      starter: `// Returns one page of items starting at the cursor (an index),
// plus the cursor for the next page, or null when there are no more.
function paginate(items, cursor, limit) {
  const start = cursor ?? 0;
  const page = items.slice(start + 1, start + limit);
  const next = start + limit < items.length ? start + limit : null;
  return { page, next };
}`,
      tests: [
        { name: "first page", args: [[1, 2, 3, 4, 5], null, 2], expect: { page: [1, 2], next: 2 } },
        { name: "middle page", args: [[1, 2, 3, 4, 5], 2, 2], expect: { page: [3, 4], next: 4 } },
        { name: "last partial page", args: [[1, 2, 3, 4, 5], 4, 2], expect: { page: [5], next: null } },
        { name: "exact fit", args: [[1, 2, 3], null, 3], expect: { page: [1, 2, 3], next: null } },
        { name: "empty list", args: [[], null, 3], expect: { page: [], next: null } },
      ],
    },
    intro: "Three short questions plus a debugging task with tests. About 25 minutes.",
    minutes: 25,
    accommodationNote: "Extra time is available on request.",
    questions: [
      q("A token-bucket rate limiter across 6 API servers should keep its counters…", ["In each server's memory", "In a shared store like Redis with atomic operations", "In the client's cookies", "In Postgres with a full table lock"], 1, "Rate limiting design", "Shared, atomic state."),
      q("EXPLAIN shows a sequential scan on a 200M-row table filtered by customer_id. First move?", ["Add more RAM", "Check for and add a suitable index on customer_id, then re-measure", "Rewrite in another language", "Cache every query forever"], 1, "Slow query", "Index for the predicate, then measure."),
      q("An AI assistant wrote a function that passes the tests. Before merging you…", ["Merge it; tests pass", "Read it, add edge-case tests, check security and error handling", "Ask the AI if it's correct", "Rewrite it from scratch"], 1, "Reviewing AI-written code", "You own what you merge."),
    ],
    practical: { title: "Debug a failing pagination endpoint (tests provided), then a 30-min expert interview", where: "Expert interview (booked)", checklist: ["Reproduces the failing test", "Finds the off-by-one in the cursor", "Fixes without breaking other tests", "Adds a regression test", "Explains the trade-offs clearly", "Communicates well with the expert"] },
  },
  warehouse: {
    intro: "Six safety and situation questions. English or Spanish. About 7 minutes.",
    minutes: 7,
    accommodationNote: "Questions on physical tasks cover essential job functions only. Reasonable accommodation is available; ask anytime.",
    questions: [
      q("You see a spill in a pedestrian lane. You…", ["Walk around it", "Block it off and report it or clean it up per procedure", "Wait for the next shift", "Cover it with cardboard"], 1, "Safety habits", "Control and report hazards."),
      q("The right way to lift a 40 lb box is…", ["Bend at the waist and lift fast", "Feet apart, bend your knees, keep it close, don't twist", "Lift with one arm", "Throw it onto the pallet"], 1, "Safety habits", "Safe lifting technique."),
      q("The scanner says the item is right but the box label looks different. You…", ["Pick it anyway", "Stop, check the SKU and location, and ask your lead", "Pick two to be safe", "Skip the order"], 1, "Picking accuracy", "Verify before you pick."),
      q("A teammate is behind before a truck leaves. You…", ["Keep to your own work only", "Finish your task, then offer help and tell the lead", "Leave early", "Take over their scanner"], 1, "Reliability and teamwork", "Help and communicate."),
      q("Who may drive a forklift at Kestrel?", ["Anyone with experience", "Only associates trained and certified by Kestrel", "Anyone with a car licence", "Leads only"], 1, "Forklift experience", "OSHA 1910.178 certification by the employer."),
      q("You'll be late for your shift. You…", ["Just arrive late", "Call or message your lead before the shift starts", "Don't come in", "Tell a friend to tell someone"], 1, "Reliability and teamwork", "Give notice early."),
    ],
    practical: { title: "Forklift evaluation (optional, for certified drivers)", where: "Partner test centre", checklist: ["Pre-use inspection completed", "Seat belt on, horn at intersections", "Picks up pallet square and level", "Travels with load low and tilted back", "Stacks at height safely", "Parks with forks down, power off"] },
  },
};

/* --------------------------------------------------------------- steps */
export const STEPS: Record<string, StepType[]> = {
  cna: ["consent", "ai_call", "assessment", "registry_check", "practical_centre", "id_check", "human_review", "offer", "background_check"],
  electrician: ["consent", "ai_call", "license_check", "assessment", "practical_centre", "id_check", "human_review", "offer", "background_check"],
  engineer: ["consent", "ai_call", "assessment", "expert_interview", "human_review", "human_interview", "offer"],
  warehouse: ["consent", "ai_call", "assessment", "practical_centre", "human_review", "offer"],
};

/* ---------------------------------------------------------- mock calls */
export const L = (pairs: [string, string][], gap = 6): Line[] => {
  let t = 2;
  return pairs.map(([role, text]) => {
    const line = { role: role as "agent" | "user", text, t };
    t += Math.max(3, Math.min(9, Math.round(text.length / 22))) + (role === "agent" ? 1 : 2) + (gap - 6);
    return line;
  });
};

export function mockScript(slug: string, name: string, title: string, employer: string, lang: "en" | "es"): Line[] {
  const first = name.split(" ")[0] || "there";
  if (lang === "es")
    return L([
      ["agent", `Hola ${first}, soy Ava, una entrevistadora de inteligencia artificial de Recorem. Llamo por tu solicitud para ${title} en ${employer}. La llamada se graba y se transcribe, y una persona revisa la decisión. ¿Es un buen momento?`],
      ["user", "Sí, claro, es buen momento."],
      ["agent", "Perfecto. ¿Qué turno te funciona y cuándo podrías empezar?"],
      ["user", "Prefiero el primer turno y puedo empezar el lunes que viene."],
      ["agent", "¿Qué haces para mantenerte seguro en el almacén?"],
      ["user", "Uso chaleco y botas de seguridad, camino por los pasillos marcados y si veo un derrame lo reporto o lo limpio."],
      ["agent", "¿Cómo te aseguras de escoger el artículo y la cantidad correctos?"],
      ["user", "Escaneo la ubicación y el producto, cuento dos veces y si algo no coincide le pregunto al líder."],
      ["agent", "El trabajo incluye levantar hasta 50 libras. ¿Puedes hacerlo, con o sin una adaptación?"],
      ["user", "Sí, puedo. Levanto con las piernas y pido ayuda con cajas grandes."],
      ["agent", "Gracias. Te enviaré un enlace para una prueba corta. Una persona revisa todo. ¡Que tengas buen día!"],
    ]);
  const by: Record<string, [string, string][]> = {
    cna: [
      ["user", "I can do days and every other weekend. My registry listing is active, I renewed it in March."],
      ["agent", "Great. Tell me about a time you protected a resident's dignity or privacy during personal care."],
      ["user", "I always knock and say who I am. One lady was embarrassed about her shower, so I kept her covered with a towel and let her wash her own face and arms."],
      ["agent", "How do you prevent infection when you move between residents?"],
      ["user", "I wash or sanitise my hands before and after every resident, change gloves, and keep clean linen away from dirty."],
      ["agent", "How do you do a safe transfer from bed to wheelchair?"],
      ["user", "I check the care plan, lock the brakes, use a gait belt, and if they're a two-person assist I get help."],
      ["agent", "What changes would you report to the nurse right away?"],
      ["user", "New confusion, a fall, red skin that doesn't fade, not eating, or vitals out of range."],
    ],
    electrician: [
      ["user", "I've had my TDLR journeyman licence for five years, mostly schools and retail fit-outs."],
      ["agent", "Walk me through locking out a panel before you work on it."],
      ["user", "Tell the people affected, shut it down, lock and tag the disconnect, then test live-dead-live to prove it's dead."],
      ["agent", "A classroom circuit is dead. How do you find the fault?"],
      ["user", "Check the breaker and any GFCI upstream, then work outlet to outlet with my meter until I find the open."],
      ["agent", "Tell me about a time you disagreed with a site lead."],
      ["user", "He wanted me to work a panel hot. I explained the risk and we scheduled a short outage at lunch."],
    ],
    engineer: [
      ["user", "I built our billing event pipeline in TypeScript on Postgres and a queue. I owned the retry and idempotency design."],
      ["agent", "What's the hardest bug you've fixed?"],
      ["user", "Double charges once a month. It turned out to be a retry racing a timeout; I added an idempotency key and a unique constraint."],
      ["agent", "How would you design rate limiting for a public API?"],
      ["user", "Token bucket per API key in Redis with an atomic Lua script, and return the remaining quota in headers."],
      ["agent", "How do you check code an AI assistant wrote?"],
      ["user", "I read every line, add edge-case tests, and check error handling and security. If I can't explain it, it doesn't merge."],
    ],
    warehouse: [
      ["user", "First shift works best and I can start next Monday."],
      ["agent", "What do you do to stay safe on a warehouse floor?"],
      ["user", "Safety vest and boots, stay in the walkways, and I report spills right away."],
      ["agent", "How do you make sure you pick the right item and quantity?"],
      ["user", "Scan the location and the item, count twice, and ask my lead if something doesn't match."],
      ["agent", "The job includes lifting up to 50 pounds. Can you do that, with or without an accommodation?"],
      ["user", "Yes. I lift with my legs and team-lift the big boxes."],
    ],
  };
  const body = by[slug] ?? by.cna;
  return L([
    ["agent", `Hi ${first}, this is Ava, an AI interviewer from Recorem, calling about your application for ${title} at ${employer}. This call is recorded and transcribed, and a person reviews every decision. Is now a good time?`],
    ["user", "Yes, now is fine."],
    ["agent", BLUEPRINTS[slug]?.competencies[0].question ?? "Tell me about your experience."],
    ...body,
    ["agent", "Thank you. I'll text you a link to a short skills check next. A person reviews everything before any decision. Have a good day!"],
  ]);
}

/* ------------------------------------------------------------- jobs */
const META: Record<string, Pick<Job, "title" | "employer" | "location" | "pay">> = {
  cna: { title: "Certified Nursing Assistant", employer: "Sunrise Care Center", location: "Dallas, TX", pay: "$19–22/h" },
  electrician: { title: "Journeyman Electrician", employer: "Pecan Grove Electric", location: "Dallas, TX", pay: "$28–34/h" },
  engineer: { title: "Backend Engineer (TypeScript)", employer: "Brightpath Software", location: "Remote, US", pay: "$130–155K" },
  warehouse: { title: "Warehouse Associate (EN/ES)", employer: "Kestrel Logistics", location: "Fort Worth, TX", pay: "$17–19/h" },
};

export function seedJob(slug: "cna" | "electrician" | "engineer" | "warehouse", published: boolean): Job {
  return {
    id: `job-${slug}`,
    slug,
    ...META[slug],
    jd: JD[slug],
    status: published ? "published" : "draft",
    generatedBy: published ? "seed" : null,
    generatedAt: published ? Date.now() : null,
    steps: published ? steps(...STEPS[slug]) : [],
    blueprint: published ? structuredClone(BLUEPRINTS[slug]) : null,
    assessment: published ? structuredClone(ASSESSMENTS[slug]) : null,
    autoCall: true,
    publishedAt: published ? Date.now() - 86400000 : null,
  };
}

export function guessSlug(jd: string): Job["slug"] {
  const s = jd.toLowerCase();
  if (/nurs|cna|resident|care center/.test(s)) return "cna";
  if (/electric|tdlr|nec\b|conduit/.test(s)) return "electrician";
  if (/typescript|backend|engineer|api/.test(s)) return "engineer";
  if (/warehouse|forklift|picking|logistics/.test(s)) return "warehouse";
  return "custom";
}

export function metaFor(slug: string) {
  return META[slug];
}
