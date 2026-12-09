/** Demo scenarios: each one is a starting state plus a script for the presenter. Shared by server and screens. */

export interface ScriptStep {
  device: "Laptop 1" | "Laptop 2" | "iPad" | "Mobile" | "Presenter" | "Any";
  do: string;
  say: string;
}

export interface Scenario {
  id: string;
  title: string;
  minutes: number;
  icon: string;
  audience: string;
  summary: string;
  devices: string;
  script: ScriptStep[];
}

export const SCENARIOS: Scenario[] = [
  {
    id: "full",
    title: "Full journey: care worker hired in one sitting",
    minutes: 12,
    icon: "ti-heart-handshake",
    audience: "First meeting with any client",
    summary: "Recorem AI drafts the CNA job, a volunteer applies on their phone and gets a real AI call, takes the skills check, does the practical on the iPad, and a human reviewer advances them to an offer.",
    devices: "All four devices, plus the presenter screen if you have a TV",
    script: [
      { device: "Laptop 1", do: "Draft with Recorem AI → Regenerate for the CNA job.", say: "Paste any job description. Recorem AI drafts the workflow, the phone interview and the skills check in under a minute." },
      { device: "Laptop 1", do: "Workflow builder: drag “Auto-reject below score” onto the flow, then click Remove.", say: "Employers can design anything, but Recorem refuses unfair or unlawful steps. AI never rejects a person." },
      { device: "Laptop 1", do: "Publish.", say: "The job is live on the candidate app." },
      { device: "Mobile", do: "Volunteer picks the CNA job, ticks consent, applies.", say: "No CV. One minute. Consent first." },
      { device: "Mobile", do: "Answer the call from Ava.", say: "Ava says she is an AI and that the call is recorded, then interviews against the rubric." },
      { device: "Laptop 2", do: "Show the transcript, scores and evidence quotes.", say: "Every score is backed by the candidate's own words." },
      { device: "Mobile", do: "Skills check (6 questions), then book “Today, in 15 minutes”.", say: "Integrity signals are recorded as context, never as automatic penalties." },
      { device: "iPad", do: "Kiosk: type the booking code, photo, check in. Assessor: tick the checklist, submit.", say: "Partner test centres run the hands-on part on Recorem's tablet app." },
      { device: "Laptop 2", do: "Advance to employer.", say: "A named person makes the decision. The AI only recommends." },
      { device: "Laptop 1", do: "Verified records → Make offer. Show the phone.", say: "The candidate sees feedback and owns a verified record they can take anywhere." },
    ],
  },
  {
    id: "bilingual",
    title: "Bilingual hiring: warehouse interview in Spanish",
    minutes: 8,
    icon: "ti-language",
    audience: "Logistics, retail, hospitality employers",
    summary: "A candidate applies in Spanish and Ava interviews in Spanish. The reviewer sees Spanish evidence scored on the same rubric, and the fairness monitor compares outcomes by language.",
    devices: "Mobile, Laptop 1, Laptop 2",
    script: [
      { device: "Mobile", do: "Warehouse Associate → Español → apply.", say: "Same job, same rubric, in the candidate's language." },
      { device: "Mobile", do: "Take the call in Spanish.", say: "Ava interviews in Spanish; physical questions only cover essential tasks, with accommodation offered." },
      { device: "Laptop 2", do: "Open the candidate: Spanish quotes, same scores.", say: "Scoring ignores accent, grammar and language." },
      { device: "Laptop 1", do: "Insights and fairness.", say: "We watch outcomes by language group with the four-fifths rule, and a person investigates any gap." },
    ],
  },
  {
    id: "trades",
    title: "Licensed trades: electrician with licence check and practical",
    minutes: 10,
    icon: "ti-bolt",
    audience: "Construction and facilities contractors",
    summary: "The workflow requires a TDLR licence check (try removing it). The candidate wires a 3-way switch at a partner trade school while the assessor scores it on the iPad.",
    devices: "Laptop 1, Mobile, iPad, Laptop 2",
    script: [
      { device: "Laptop 1", do: "Select Journeyman Electrician → Workflow builder. Remove the TDLR licence check.", say: "Licensed roles can't publish without the licence check." },
      { device: "Laptop 1", do: "Click “Add TDLR check”.", say: "One click fixes it." },
      { device: "Mobile", do: "Apply to the electrician job; take the call; 8 questions; book the practical.", say: "Safety and code knowledge first, by voice and on the phone." },
      { device: "iPad", do: "Check in, then score the 3-way switch practical.", say: "A certified assessor records what they saw, with a photo." },
      { device: "Laptop 2", do: "Decide.", say: "Hands-on evidence, not a CV claim." },
    ],
  },
  {
    id: "tech",
    title: "Software engineer: coding task with real tests",
    minutes: 10,
    icon: "ti-code",
    audience: "Tech employers and staffing firms",
    summary: "After the AI call, the candidate fixes a real bug and runs real tests in the browser. The reviewer sees the code, test runs and paste events, and asks Recorem AI about the evidence.",
    devices: "Mobile or a laptop as the candidate, Laptop 2",
    script: [
      { device: "Mobile", do: "Apply to Backend Engineer; take the call.", say: "System design and debugging stories, scored on a rubric." },
      { device: "Mobile", do: "Answer 3 questions, then fix paginate() and run the tests.", say: "Real code, real tests, in the browser." },
      { device: "Laptop 2", do: "Open the coding card, then Ask Recorem AI: “Do the integrity signals change anything?”", say: "Recorem AI answers only from the evidence and never decides." },
    ],
  },
  {
    id: "compliance",
    title: "Compliance guardrails: the builder says no",
    minutes: 6,
    icon: "ti-shield-lock",
    audience: "Legal, HR compliance and enterprise buyers",
    summary: "The CNA job starts in New York City with three problems built in: automatic rejection, a background check before the offer, and no AI-use notice. Publishing is locked until each is fixed.",
    devices: "Laptop 1 (and the presenter screen)",
    script: [
      { device: "Laptop 1", do: "Workflow builder for the CNA job. Show the red steps and the locked Publish button.", say: "This is what a typical ATS would let you publish. Recorem won't." },
      { device: "Laptop 1", do: "Click the AI step → set “below the pass mark” back to Human review.", say: "AI never rejects. Below the bar means a human looks." },
      { device: "Laptop 1", do: "Fix the background check order, then “Add AEDT notice”.", say: "NYC Fair Chance Act and Local Law 144, checked automatically." },
      { device: "Laptop 1", do: "Switch the location to Dallas, then back to NYC.", say: "The rules follow the location of the job." },
      { device: "Laptop 1", do: "Publish.", say: "Only a lawful, fair workflow goes live." },
    ],
  },
  {
    id: "integrity",
    title: "Integrity and human judgement",
    minutes: 6,
    icon: "ti-eye-check",
    audience: "Buyers worried about cheating and AI interviews",
    summary: "A candidate passed everything, but the record shows tab switches and pastes during the coding task. The reviewer asks Recorem AI, weighs it, and chooses a human interview instead of a rejection.",
    devices: "Laptop 2",
    script: [
      { device: "Laptop 2", do: "Open “Chris Palmer”. Point at the integrity signals and the coding card (5/5 on the first run, 3 pastes).", say: "Signals, not verdicts." },
      { device: "Laptop 2", do: "Ask Recorem AI: “Do the integrity signals change anything?”", say: "It summarises the evidence; it does not judge." },
      { device: "Laptop 2", do: "Choose “Human interview first”.", say: "When in doubt, a person talks to the candidate. Nobody is rejected by a machine." },
    ],
  },
  {
    id: "volume",
    title: "Hiring day at scale",
    minutes: 5,
    icon: "ti-users-group",
    audience: "High-volume hourly employers",
    summary: "Simulated candidates apply every few seconds across all four jobs and move through calls, skills checks and practicals on their own. Watch the dashboards fill and the review queue grow.",
    devices: "Presenter screen, Laptop 1 (Insights), Laptop 2 (queue)",
    script: [
      { device: "Presenter", do: "Open the presenter screen and let it run.", say: "Every applicant is called within a minute, at 2 a.m. or on a Sunday." },
      { device: "Laptop 1", do: "Live calls, then Insights and fairness.", say: "Speed to interview, completion rates and fairness, live." },
      { device: "Laptop 2", do: "Show the queue: every decision still waits for a person.", say: "Scale without letting the AI decide." },
    ],
  },
  {
    id: "solo",
    title: "Solo presenter: autopilot candidate",
    minutes: 7,
    icon: "ti-player-play",
    audience: "When no volunteer phone is available",
    summary: "A simulated candidate applies to the CNA job by themselves and works through the whole journey while you narrate on the presenter screen. You make the final decision on Laptop 2.",
    devices: "Presenter screen and Laptop 2 (one laptop is enough)",
    script: [
      { device: "Presenter", do: "Open the presenter screen. The candidate applies within about 10 seconds.", say: "This is a simulated candidate; everything else is the real product flow." },
      { device: "Presenter", do: "Narrate the call, the skills check and the practical as they happen.", say: "Consent, disclosure, rubric scoring, integrity signals, assessor evidence." },
      { device: "Laptop 2", do: "When the practical is in, decide.", say: "The journey stops at a human every time." },
    ],
  },
];

export const scenarioById = (id: string) => SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];

export const FIRST = ["Alex", "Jordan", "Taylor", "Morgan", "Casey", "Riley", "Jamie", "Avery", "Quinn", "Devon", "Skyler", "Reese", "Harper", "Rowan", "Emerson", "Hayden"];
export const FIRST_ES = ["Lucía", "Mateo", "Valeria", "Diego", "Camila", "Santiago", "Ximena", "Andrés", "Sofía", "Emiliano", "Daniela", "Joaquín"];
export const LAST = ["Brooks", "Nguyen", "Patel", "Johnson", "Kim", "Okafor", "Rivera", "Thompson", "Garcia", "Walker", "Hughes", "Bennett", "Flores", "Ramirez", "Castillo", "Morales"];
