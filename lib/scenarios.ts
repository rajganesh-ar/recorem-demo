/** Demo scenarios: each one is a starting state plus a script for the presenter. Shared by server and screens. */

export type ScriptPage = "employer" | "review" | "candidate" | "centre" | "interviewer" | "present";

export interface ScriptStep {
  device: "Laptop 1" | "Laptop 2" | "iPad" | "Mobile" | "Presenter" | "Any";
  do: string;
  say: string;
  /** Which screen the step happens on, when a device shows more than one (e.g. Laptop 1 as employer and reviewer). */
  page?: ScriptPage;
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
  /** Prepared for one real client: only their job is shown, under their name. */
  client?: { name: string; user: string; initials: string };
  /** Starting this demo also turns on incoming calls. */
  phoneIn?: boolean;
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
    id: "secure-tech",
    title: "Tech hire with lockdown, video interview and co-pilot",
    minutes: 15,
    icon: "ti-lock-check",
    audience: "Tech employers worried about fake candidates and interview-help tools",
    summary: "A volunteer applies on the phone and gets Ava's call, then continues on a laptop: the Recorem Secure app locks the PC for the skills check and coding task, and an expert interviews them on video from the iPad with the Recorem AI co-pilot. The reviewer sees every signal live and decides.",
    devices: "Mobile (candidate), Laptop 2 (candidate's laptop), iPad (interviewer), Laptop 1 (employer and reviewer)",
    script: [
      { device: "Laptop 1", page: "employer", do: "Employer console: point at the live strip (screens connected) and the numbers row. Open Insights and fairness.", say: "This is a hiring week across four jobs. Every number updates live while we run the demo." },
      { device: "Mobile", do: "Backend Engineer → tick consent → apply.", say: "No CV. One minute. Consent comes first." },
      { device: "Mobile", do: "Answer Ava's call (or watch the simulated call if real calls are off).", say: "Ava says she's an AI and that the call is recorded, then asks about systems the candidate built." },
      { device: "Laptop 1", page: "employer", do: "Live calls: the transcript and coverage fill in as they talk.", say: "Every score is backed by a quote from the candidate." },
      { device: "Laptop 2", do: "Open the candidate link → \"Continue as …\" → Get a code for the desktop app. Open Recorem Secure and type the code. Close the flagged apps, then Lock this PC and start.", say: "For high-stakes steps the PC is locked: interview-help tools, remote control and screen sharing are closed first, with the candidate's agreement." },
      { device: "Laptop 2", do: "Skills check, then fix paginate() and run the tests. Try Alt+Tab, and open WhatsApp from Task Manager: the test pauses.", say: "Real code and real tests. The app can't see a phone, so the video interview checks they understand their own code." },
      { device: "Laptop 1", page: "review", do: "Review console: the candidate is at the top with a pulsing dot when a signal arrives. Open the Integrity signals card.", say: "Signals, not verdicts. Nobody is rejected by a machine." },
      { device: "Laptop 2", do: "Leave secure mode. Book \"Video call with a senior engineer\", take the two identity photos, join the video room.", say: "Same person on the phone, in the test and on video: that's the identity chain." },
      { device: "iPad", page: "interviewer", do: "Test centre → Interviews → Join as interviewer. Do the same-person check, then use the co-pilot's suggested questions. Submit the scorecard.", say: "The co-pilot tracks what's covered and suggests follow-ups. It never judges personality or emotion." },
      { device: "Laptop 1", page: "review", do: "Read the evidence, then Advance to employer. Switch to the employer tab: Verified records → Make offer.", say: "A named person decides. The candidate gets feedback either way." },
      { device: "Mobile", do: "Show the offer notification on the phone.", say: "The candidate owns a verified record they can take to their next job." },
    ],
  },
  {
    id: "callin",
    phoneIn: true,
    title: "Client phones Ava: incoming interview",
    minutes: 10,
    icon: "ti-phone-incoming",
    audience: "Clients who want to try it themselves, on any phone",
    summary: "The client picks a job on their phone and confirms the role and company. Then they dial a US number, Ava checks the role with them, and the interview starts. The transcript and rubric fill in on your screen, then Recorem AI scores the call with quotes and a person decides.",
    devices: "The client's phone and Laptop 1 (plus Laptop 2 for the review)",
    script: [
      { device: "Laptop 1", do: "Session page: Incoming calls turns on when you start this demo. Check it says On.", say: "You don't need an app or a login, just your phone." },
      { device: "Mobile", do: "The client opens the Mobile link, taps a job, chooses \"I'll phone Ava\", enters their name and number, and ticks consent.", say: "Consent comes first. Nobody is recorded without agreeing." },
      { device: "Mobile", do: "The client checks the role and company, ticks the box, and the number appears.", say: "They confirm exactly what they're calling about before they see the number." },
      { device: "Laptop 1", page: "employer", do: "Employer console → the same job → Live calls.", say: "This is what the hiring team sees while you talk." },
      { device: "Mobile", do: "The client phones the number from the same phone, and tells Ava the role and company.", say: "Ava says she's an AI and that the call is recorded. If the role doesn't match, there's no interview." },
      { device: "Laptop 1", page: "employer", do: "Follow the live strip and the coverage list during the call.", say: "Every caller gets the same questions and the same rubric." },
      { device: "Mobile", do: "When Ava says goodbye, the client hangs up.", say: "About seven minutes, at any time of day." },
      { device: "Laptop 1", page: "employer", do: "Show the score and the quotes behind it.", say: "Every score is backed by the caller's own words." },
      { device: "Laptop 2", do: "Review console: open the caller and read the evidence.", say: "Recorem AI recommends. A named person decides." },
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
  {
    id: "mintparkway",
    client: { name: "Mint Parkway", user: "Mint Parkway · Hiring team", initials: "MP" },
    phoneIn: true,
    title: "Mint Parkway: ESP32 engineer phone interview",
    minutes: 12,
    icon: "ti-cpu",
    audience: "Mint Parkway only (the job and screens carry their name)",
    summary: "Their entry-level ESP32 and IoT role, published and ready. The client confirms the role and company on their phone, calls Ava, and answers six questions about buttons, alarms, ESP-NOW and Python. The score and quotes appear in the console.",
    devices: "The client's phone and Laptop 1",
    script: [
      { device: "Laptop 1", page: "employer", do: "Employer console → Interview and assessment. Show the six questions and what a good answer covers.", say: "This is your ESP32 role. Every candidate gets the same six questions, and you can change any of them." },
      { device: "Laptop 1", page: "employer", do: "Live calls → open Alex Moreno, then Jamie Ford (both marked sample).", say: "These two are made up, to show a strong interview next to one that needs a closer look." },
      { device: "Mobile", do: "The client scans the Mobile code, taps the job, keeps \"I'll phone Ava\", enters their name and number, and ticks consent.", say: "Play the candidate yourself. Nobody is recorded without agreeing first." },
      { device: "Mobile", do: "They check the role and company, tick the box, and the number appears.", say: "They confirm what they're calling about before they get the number." },
      { device: "Mobile", do: "They phone the number and tell Ava: the ESP32 engineer job at Mint Parkway.", say: "Ava says she's an AI and that the call is recorded. If the role or company is wrong, she doesn't start." },
      { device: "Laptop 1", page: "employer", do: "Live calls: follow the call and the coverage list.", say: "Your team can watch, or read it later." },
      { device: "Laptop 1", page: "employer", do: "When the call ends, show the score and open the quotes.", say: "Each score is backed by the caller's own words. Recorem AI recommends; it never rejects anyone." },
      { device: "Mobile", do: "The three-question skills check opens on the phone by itself.", say: "Three real situations: a bouncing button, telling boards apart, and a board that goes quiet." },
      { device: "Laptop 1", page: "review", do: "Review console: open the client's record and read the evidence together.", say: "A named person decides, and pay is discussed at the final interview." },
    ],
  },
];

export const scenarioById = (id: string) => SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];

export const FIRST = ["Alex", "Jordan", "Taylor", "Morgan", "Casey", "Riley", "Jamie", "Avery", "Quinn", "Devon", "Skyler", "Reese", "Harper", "Rowan", "Emerson", "Hayden"];
export const FIRST_ES = ["Lucía", "Mateo", "Valeria", "Diego", "Camila", "Santiago", "Ximena", "Andrés", "Sofía", "Emiliano", "Daniela", "Joaquín"];
export const LAST = ["Brooks", "Nguyen", "Patel", "Johnson", "Kim", "Okafor", "Rivera", "Thompson", "Garcia", "Walker", "Hughes", "Bennett", "Flores", "Ramirez", "Castillo", "Morales"];
