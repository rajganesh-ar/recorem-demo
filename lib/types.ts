export type StepType =
  | "consent"
  | "aedt_notice"
  | "ai_call"
  | "assessment"
  | "practical_centre"
  | "expert_interview"
  | "id_check"
  | "registry_check"
  | "license_check"
  | "human_review"
  | "human_interview"
  | "background_check"
  | "offer"
  | "auto_reject";

export interface StepConfig {
  passMark?: number; // 0-100, for scored steps
  ifBelow?: "human_review" | "auto_reject";
  deadlineHours?: number; // candidate steps
  owner?: string; // human steps
}

export interface Step {
  id: string;
  type: StepType;
  name: string;
  detail: string;
  config?: StepConfig;
}

export interface Competency {
  id: string;
  name: string;
  question: string;
  lookFor: string;
}

export interface Blueprint {
  persona: string; // "Ava"
  languages: string[]; // ["en"] or ["en","es"]
  minutes: number;
  competencies: Competency[];
}

export interface Question {
  id: string;
  prompt: string;
  options: string[];
  answerIndex: number;
  competency: string;
  why: string;
}

export interface Practical {
  title: string;
  where: string; // "Partner test centre" | "Expert interview"
  checklist: string[];
}

export interface CodingTest {
  name: string;
  args: unknown[];
  expect: unknown;
}

export interface CodingTask {
  title: string;
  prompt: string;
  fnName: string;
  starter: string;
  tests: CodingTest[];
}

export interface CodingRun {
  code: string;
  passed: number;
  total: number;
  runs: number;
  submittedAt: number | null;
  results: { name: string; ok: boolean; got: string }[];
}

export interface QA {
  q: string;
  a: string;
  by: "claude" | "mock";
  at: number;
}

export interface Assessment {
  coding?: CodingTask;
  intro: string;
  minutes: number;
  questions: Question[];
  practical: Practical;
  accommodationNote: string;
}

/** Any place. The rules read the city, state or country from it. */
export type Location = string;

export interface Job {
  id: string;
  slug: "cna" | "electrician" | "engineer" | "warehouse" | "custom";
  title: string;
  employer: string;
  location: Location;
  pay: string;
  jd: string;
  status: "draft" | "published";
  generatedBy: "seed" | "claude" | "mock" | null;
  generatedAt: number | null;
  steps: Step[];
  blueprint: Blueprint | null;
  assessment: Assessment | null;
  autoCall: boolean;
  publishedAt: number | null;
  /** Last edit made by hand (not by Recorem AI). */
  editedAt?: number | null;
  editedBy?: string | null;
  /** Latest Recorem AI suggestion or check, per part of the job. The employer accepts or ignores it. */
  assist?: Partial<Record<AssistPart, AiAssist>>;
}

export type AssistPart = "details" | "workflow" | "interview" | "assessment";

export interface AiFinding {
  level: "fix" | "improve";
  where: string;
  issue: string;
  fix: string;
  source: "rules" | "ai";
}

export interface AiSuggestion {
  details?: { title: string; employer: string; location: Location; pay: string; jd: string };
  steps?: { type: StepType; name: string; detail: string }[];
  competencies?: { name: string; question: string; lookFor: string }[];
  questions?: { prompt: string; options: string[]; answerIndex: number; competency: string; why: string }[];
  checklist?: string[];
}

export interface AiAssist {
  mode: "suggest" | "verify";
  status: "running" | "done" | "failed";
  by: "claude" | "mock" | null;
  at: number;
  summary?: string;
  findings?: AiFinding[];
  suggestion?: AiSuggestion;
}

export interface Line {
  role: "agent" | "user";
  text: string;
  t: number; // seconds into call
  q?: number; // interviews in the browser: which question this belongs to (-1 greeting, -2 closing)
}

export type CallStatus = "none" | "queued" | "dialling" | "in-progress" | "processing" | "done" | "failed";

export interface CallInfo {
  status: CallStatus;
  mode: "real" | "mock" | "web"; // web: the candidate talks or types to Ava on their own page
  conversationId: string | null;
  callSid: string | null;
  startedAt: number | null;
  endedAt: number | null;
  durationSecs: number | null;
  transcript: Line[];
  script: Line[]; // mock only
  summary: string;
  error: string | null;
  lastPolledAt: number;
  direction?: "inbound" | "outbound"; // inbound: the candidate phoned Ava
  web?: { i: number; probed: boolean; by: "voice" | "typing" } | null; // where a browser interview has got to
}

export interface CompetencyScore {
  competencyId: string;
  name: string;
  score: number; // 1-4
  evidence: string; // quote from candidate
  note: string;
}

export type CallOutcome = "interviewed" | "declined" | "wrong_role" | "ended_early";

export interface CallScore {
  by: "claude" | "mock" | "rules"; // rules: a plain check of what was covered, used when Recorem AI isn't connected
  scores: CompetencyScore[];
  overall: number; // 0-100
  summary: string;
  strengths: string[];
  growth: string[];
  recommendation: "advance" | "human_interview" | "needs_review";
  rationale: string;
  at: number;
  outcome?: CallOutcome; // used for people who phone in: anything but "interviewed" is never scored
}

export interface AssessmentRun {
  startedAt: number | null;
  submittedAt: number | null;
  answers: (number | null)[];
  secs: number[];
  tabSwitches: number;
  pastes: number;
  correct: number | null;
}

export interface Booking {
  centre: string;
  slot: string;
  code: string;
  checkedInAt: number | null;
  idPhoto: string | null;
}

export interface PracticalRun {
  items: { label: string; ok: boolean | null }[];
  notes: string;
  photo: string | null;
  assessor: string;
  passed: boolean | null;
  submittedAt: number | null;
}

export interface Decision {
  by: string;
  outcome: "advance" | "human_interview" | "not_now";
  reason: string;
  at: number;
}

export type ProctorKind = "no_face" | "multi_face" | "look_away" | "camera_off" | "speech" | "tab" | "blur" | "fullscreen_exit" | "copy" | "paste" | "drop" | "large_insert" | "right_click" | "screenshot" | "multi_screen" | "virtual_camera" | "cheat_app" | "hidden_window" | "remote_session" | "virtual_machine" | "virtual_audio" | "blocked_key" | "secure_exit" | "app_closed";
export type ProctorPhase = "skills" | "coding" | "video";
export interface ProctorEnv {
  camera: string; // device label, e.g. "Integrated Webcam"
  virtualCam: boolean;
  screens: "one" | "several" | "unknown";
  faceModel: boolean; // in-browser face detection loaded
  mic: boolean;
  fullscreen: boolean; // browser supports full screen
}
/** Integrity monitoring during the skills check, coding task and video interview. Signals only. */
export interface ProctorRun {
  consentAt: number | null;
  declined: boolean; // chose the no-camera route; never counts against them
  camera: boolean;
  env: ProctorEnv | null;
  counts: Partial<Record<ProctorKind, number>>;
  byPhase: Partial<Record<ProctorPhase, Partial<Record<ProctorKind, number>>>>;
  events: { kind: ProctorKind; phase: ProctorPhase; at: number; detail?: string; snap?: string | null }[];
  snaps: { at: number; phase: ProctorPhase; img: string }[]; // periodic small photos
}

/** Recorem Secure: the Windows desktop app that locks the PC during the tests. */
export interface SecureRun {
  pairCode: string; // e.g. MMR5-K7Q2XB, typed into the desktop app
  token: string; // secret the desktop app uses after pairing
  createdAt: number;
  pairedAt: number | null;
  lastSeenAt: number | null;
  exitedAt: number | null;
  device: { os: string; host: string; monitors: number; vm: string | null; remote: boolean; appVersion: string } | null;
  open: { name: string; why: string }[]; // flagged apps still running at the last check
  closed: string[]; // apps the candidate closed before starting
}

/** Video interview step (expert / team interview) with the same-person check. */
export interface VideoRun {
  room: string;
  consentAt: number | null; // candidate agreed to the identity photos and the video call
  selfie: string | null; // front-facing photo (small JPEG data URL), demo stand-in for an ID + liveness provider
  selfieTurn: string | null; // second photo with the head turned (simple liveness prompt)
  candidateJoinedAt: number | null;
  interviewerJoinedAt: number | null;
  identity: { result: "same" | "unsure" | "different"; by: string; at: number; snapshot: string | null } | null;
  followups: { q: string; why: string }[];
  followupsBy: "claude" | "mock" | null;
  followupsStatus: "none" | "running" | "done" | "failed";
  /** "ai": Ava runs the interview. "human": an expert interviewer, with the Recorem AI assistant. */
  mode?: "human" | "ai";
  startedAt?: number | null;
  /** Live transcript. role "agent" = Ava or the human interviewer, "user" = the candidate. */
  transcript?: Line[];
  ai?: { conversationId: string | null; mode: "real" | "mock"; status: "live" | "done" | "failed"; endedAt: number | null; score: CallScore | null; scoreStatus: "none" | "running" | "done" | "failed" } | null;
  copilot?: CopilotNote | null;
  copilotStatus?: "none" | "running" | "done" | "failed";
}

/** What the Recorem AI assistant shows a human interviewer during the video interview. */
export interface CopilotNote {
  at: number;
  by: "claude" | "mock";
  lines: number; // transcript lines it had read
  coverage: { topic: string; status: "not_yet" | "partial" | "covered"; note: string }[];
  next: { q: string; why: string }[];
  checks: { said: string; earlier: string; ask: string }[];
  summary: string;
}

export type Stage =
  | "applied"
  | "calling"
  | "interviewed"
  | "assessment"
  | "booked"
  | "practical_done"
  | "decided"
  | "offered";

export interface Candidate {
  id: string;
  jobId: string;
  name: string;
  phone: string; // server only, masked for clients
  phoneMasked: string;
  language: "en" | "es";
  consentCall: boolean;
  consentTraining: boolean;
  consentAt: number;
  appliedAt: number;
  sample: boolean;
  auto: { nextAt: number; mockAI: boolean; n: number } | null; // autopilot (simulated candidate)
  humanRequested: boolean;
  stage: Stage;
  call: CallInfo;
  callScore: CallScore | null;
  scoreStatus: "none" | "pending" | "running" | "done" | "failed";
  assessment: AssessmentRun;
  booking: Booking | null;
  practical: PracticalRun | null;
  decision: Decision | null;
  offerAt: number | null;
  coding: CodingRun | null;
  asks: QA[];
  video?: VideoRun | null; // optional: sessions saved before v3.2 don't have it
  proctor?: ProctorRun | null;
  secure?: SecureRun | null;
  callIn?: { title: string; employer: string; confirmedAt: number | null; until: number } | null; // chose to phone Ava: the role and company they confirmed on the page
}

export interface AuditEvent {
  at: number;
  actor: string;
  text: string;
  candidateId?: string;
  jobId?: string;
}

export interface DemoState {
  code: string;
  createdAt: number;
  version: number;
  jobs: Job[];
  candidates: Candidate[];
  audit: AuditEvent[];
  generating: { jobId: string; startedAt: number } | null;
  scenario: string;
  realCallsUntil?: number | null; // presenter switch: real calls to any consenting applicant in this session until this time
  inbound?: { at: number; until: number; number: string | null } | null; // presenter switch: candidates can confirm a role and phone Ava until this time
  autopilot: { jobIds: string[]; remaining: number; every: number; nextAt: number; mockAI: boolean; n: number } | null;
}

export interface Modes {
  ai: "claude" | "mock";
  voice: "real" | "mock";
  video: "real" | "mock";
  store: "postgres" | "supabase" | "memory";
  model: string;
  passcode: boolean;
}
