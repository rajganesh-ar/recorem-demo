/** Recorem Talent: the CV pool, matching, tuning and career-page side of the demo. */
export type Region = "US" | "IN" | "GCC" | "SEA" | "Other";

export interface Applicant {
  id: string;
  name: string;
  email: string;
  phone: string;
  region: Region;
  location: string;
  title: string;
  years: number | null;
  skills: string[];
  recent: string[]; // skills named in the first part of the CV
  degrees: string[];
  certs: string[];
  noticeDays: number | null;
  text: string; // full CV text (never sent to the browser in lists)
  file: string;
  source: string; // "Import", "Careers: <client>", "API: <client>"
  at: number;
  versions: number; // how many files were merged into this person
  consentTraining: boolean;
  consentNote: string;
  consentCall?: boolean;
  sample?: boolean; // made-up person, for demos
  needsReview?: string; // e.g. a scan with no readable text
  brief?: { text: string; points: string[]; at: number } | null; // summary written by Recorem AI
}

export interface Client {
  id: string; // also the slug in the careers address
  name: string;
  region: Region;
  color: string;
  tagline: string;
  sample: boolean;
  webhook: string;
  webhookSecret: string;
  apiKeyHash: string;
  apiKeyHint: string;
  about?: string; // careers page: who they are
  headline?: string;
  perks?: string[];
  site?: string;
  logo?: string; // small picture, as a data address
  faq?: { q: string; a: string }[];
  loginHash?: string; // the employer's own access code, hashed
  loginHint?: string;
  sector?: string;
  at: number;
}

export interface TJob {
  id: string;
  clientId: string;
  title: string;
  location: string;
  pay: string;
  jd: string;
  must: string[];
  nice: string[];
  minYears: number;
  open: boolean;
  at: number;
  source: string;
  sector: string; // see sectors.ts
  checks: string[]; // what is verified before an offer
  plan?: string; // the hiring plan's record. Never sent to a browser.
  short?: string; // short link: /j/<short>
  opened?: number; // first time it was published
  kind?: string; // full time, part time, contract
  openings?: number;
  closes?: number | null;
  views?: number;
  ready?: boolean; // the employer has looked through the plan
  asks?: { at: number; by: string; note: string; done?: number }[]; // the employer asked Recorem to invite people from the pool
}

export interface Application {
  id: string;
  jobId: string;
  clientId: string;
  candidateId: string;
  at: number;
  via: string;
  stage: Stage;
  stageAt: number;
  log: { stage: Stage; at: number; by: string; reason?: string }[]; // candidate steps move by themselves; every decision is a person's
  code?: string; // this person's own record in the interview engine. It opens their page, so only Recorem's team ever sees it.
  sum?: Sum; // copied from the record after every change
  review?: Verdict | null;
  notes?: { id: string; by: string; text: string; stars: number | null; at: number }[];
  messages?: Msg[];
  meet?: Meet | null;
  offer?: Offer | null;
  feedback?: { text: string; by: string; at: number } | null; // written for the candidate
  withdrawn?: number | null;
  share?: string | null; // public address of the Verified by Recorem page, when the candidate has turned it on
}
/** Where someone has got to, for lists and dashboards. */
export interface Sum {
  talk: "none" | "live" | "scoring" | "done" | "failed";
  lines: number;
  score: number | null; // interview, 0 to 100
  scoreBy: "ai" | "rules" | "simulated" | null;
  check: "none" | "live" | "done" | "skip";
  right: number | null;
  of: number;
  code: string | null; // coding task, "4/5"
  hands: "none" | "booked" | "done" | "skip";
  signals: number;
  person: boolean; // asked for a person
  sim: boolean;
  next: string; // what this person does next
  at: number;
}
/** Recorem's review: which levels were checked and how. It advises; the employer decides. */
export interface Verdict { by: string; outcome: "verified" | "unsure"; levels: { n: Level; how: string }[]; note: string; at: number }
export type Level = 1 | 2 | 3 | 4;
export interface Msg { id: string; from: "candidate" | "employer" | "recorem"; name: string; text: string; at: number }
export interface Meet { slots: number[]; picked: number | null; minutes: number; how: "video" | "phone" | "in person"; place: string; by: string; at: number }
export interface Offer { pay: string; start: string; note: string; by: string; at: number; until: number | null; answer: "accepted" | "declined" | null; answeredAt: number | null; why: string }
/** Verified by Recorem: what each level means. */
export const LEVELS: Record<Level, { name: string; what: string }> = {
  1: { name: "Identity", what: "The person is who they say they are" },
  2: { name: "Credentials", what: "Licences, degrees and certificates, checked with whoever issued them" },
  3: { name: "Skills", what: "Interview and skills check for this role" },
  4: { name: "Proven", what: "Hands-on or video proof of the work, by the same person" },
};

/** The hiring steps, in order. "rejected" can follow any of them and is only ever set by a person. */
export const STAGES = ["applied", "screening", "assessment", "review", "interview", "offer", "hired"] as const;
export type Stage = (typeof STAGES)[number] | "rejected";
export const STAGE_NAME: Record<Stage, string> = { applied: "Applied", screening: "Interview with Ava", assessment: "Skills check", review: "Recorem review", interview: "Employer interview", offer: "Offer", hired: "Hired", rejected: "Not selected" };

/** A step's name inside a sentence: "reached interview with Ava". */
export const stageLow = (s: Stage) => (s === "review" ? STAGE_NAME.review : STAGE_NAME[s].charAt(0).toLowerCase() + STAGE_NAME[s].slice(1));

/* Dashboards: a tile says what to count and how to draw it. The server always works out the figures. */
export const SOURCES = ["people", "applications", "jobs", "verdicts"] as const;
export const KINDS = ["kpi", "bar", "column", "line", "funnel", "matrix", "table"] as const;
export const DIMS = ["skill", "industry", "city", "country", "experience", "education", "notice", "channel", "employer", "job", "stage", "week", "month", "status", "verdict", "data"] as const;
export const MEASURES = ["count", "avgYears", "avgMatch", "hireRate", "daysToHire"] as const;
export type Source = (typeof SOURCES)[number];
export type Dim = (typeof DIMS)[number];
export type Measure = (typeof MEASURES)[number];
export interface Cond { dim: Dim; value: string }
export interface Tile { id: string; title: string; kind: (typeof KINDS)[number]; source: Source; measure: Measure; by: Dim | null; by2: Dim | null; limit: number; filters: Cond[]; x: number; y: number; w: number; h: number }
export interface Board { id: string; clientId: string; name: string; tiles: Tile[]; at: number; by: string; builtin?: boolean }
export interface TileData { rows: { name: string; n: number | null; k?: number }[]; cols?: string[]; cells?: (number | null)[][]; value: number | null; records: number; more: number; unit: string; ignored: Dim[]; spark?: number[] }

export interface Label {
  id: string; // jobId:candidateId, one verdict per pair
  clientId: string;
  jobId: string;
  candidateId: string;
  fit: boolean;
  reason: string;
  at: number;
}

export const FEATURES = ["must", "title", "years", "recent", "nice", "keywords"] as const;
export type Feature = (typeof FEATURES)[number];
export type Weights = Record<Feature, number>;

export interface Tuning {
  id: string;
  clientId: string;
  version: number;
  at: number;
  weights: Weights;
  labels: number;
  fits: number;
  holdout: number;
  before: number | null; // held-out agreement with the team, standard weights (0-1)
  after: number | null;
  active: boolean;
  note: string;
}

export interface Review {
  id: string; // jobId:candidateId
  jobId: string;
  candidateId: string;
  score: number;
  verdict: "strong" | "possible" | "weak";
  summary: string;
  strengths: { point: string; quote: string; found: boolean }[];
  gaps: string[];
  ask: string;
  at: number;
}

export interface Match {
  id: string;
  name: string;
  title: string;
  years: number | null;
  location: string;
  region: Region;
  score: number;
  parts: Weights;
  has: string[];
  missing: string[];
  applied: boolean;
  label: boolean | null;
  review: Review | null;
}

export interface Filters {
  skills: string[];
  anySkills: string[];
  minYears: number | null;
  maxYears: number | null;
  region: Region | null;
  location: string | null;
  noticeMax: number | null;
  text: string | null;
  role?: string | null; // a word from the job title, such as electrician
}
