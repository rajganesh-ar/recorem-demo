import { FEATURES, type Applicant, type Label, type TJob, type Tuning, type Weights } from "./types";

/** Standard weights. A client's own tuning replaces them once their team has given enough feedback. */
export const BASE: Weights = { must: 0.45, title: 0.2, years: 0.15, recent: 0.1, nice: 0.05, keywords: 0.05 };
export const FEATURE_NAME: Record<keyof Weights, string> = { must: "Must-have skills", title: "Same kind of role", years: "Enough experience", recent: "Skills used recently", nice: "Nice-to-have skills", keywords: "Words from the job text" };

const STOP = new Set("the and for with you are our will have this that from your job work team role years experience skills ability strong good knowledge using must should including etc who all any can not has was were their they into more than well also per new other such like as in on of to a an or is be we at by it".split(" "));
const toks = (s: string) => (s.toLowerCase().match(/[a-z][a-z0-9+#.]{2,}/g) ?? []).filter((w) => !STOP.has(w));
const docWords = new WeakMap<Applicant, Set<string>>();
const wordsOf = (a: Applicant) => {
  let w = docWords.get(a);
  if (!w) docWords.set(a, (w = new Set(toks(a.text))));
  return w;
};
const share = (want: string[], have: string[]) => (want.length ? want.filter((x) => have.includes(x)).length / want.length : 0);

/** Every input is about the job. Names, age, gender, photo, religion, nationality and address are never used. */
export function scorer(j: TJob) {
  const tw = [...new Set(toks(j.title))];
  const count = new Map<string, number>();
  for (const w of toks(j.jd)) count.set(w, (count.get(w) ?? 0) + 1);
  const kw = [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([w]) => w);
  return (a: Applicant): Weights => {
    const t = new Set(toks(a.title));
    const words = wordsOf(a);
    return {
      must: j.must.length ? share(j.must, a.skills) : 0.5,
      title: tw.length ? tw.reduce((s, w) => s + (t.has(w) ? 1 : words.has(w) ? 0.4 : 0), 0) / tw.length : 0.5,
      years: j.minYears ? (a.years === null ? 0.4 : Math.min(1, a.years / j.minYears)) : 1,
      recent: j.must.length ? share(j.must, a.recent) : 0.5,
      nice: j.nice.length ? share(j.nice, a.skills) : 0.5,
      keywords: kw.length ? kw.filter((w) => words.has(w)).length / kw.length : 0.5,
    };
  };
}
export const total = (f: Weights, w: Weights) => {
  const sum = FEATURES.reduce((s, k) => s + w[k], 0) || 1;
  return Math.round((FEATURES.reduce((s, k) => s + f[k] * w[k], 0) / sum) * 1000) / 10;
};

/** How often the ranking puts a "good fit" above a "not a fit" from the same job (0.5 = coin toss). */
export function agreement(rows: { job: string; f: Weights; fit: boolean }[], w: Weights): number | null {
  let n = 0;
  let ok = 0;
  for (const a of rows) if (a.fit) for (const b of rows) if (!b.fit && b.job === a.job) {
    n++;
    const d = total(a.f, w) - total(b.f, w);
    ok += d > 0 ? 1 : d === 0 ? 0.5 : 0;
  }
  return n ? ok / n : null;
}

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

/** Learns the weights from the team's verdicts (logistic regression, pulled towards the standard weights). */
export function fitWeights(rows: { f: Weights; fit: boolean }[]): Weights {
  const K = FEATURES;
  const w0 = K.map((k) => BASE[k] * 6);
  const w = [...w0];
  let b = -3;
  const pos = rows.filter((r) => r.fit).length || 1;
  const neg = rows.length - pos || 1;
  for (let it = 0; it < 600; it++) {
    const g = K.map(() => 0);
    let gb = 0;
    for (const r of rows) {
      const z = K.reduce((s, k, i) => s + w[i] * r.f[k], b);
      const e = (1 / (1 + Math.exp(-z)) - (r.fit ? 1 : 0)) * (rows.length / (2 * (r.fit ? pos : neg)));
      K.forEach((k, i) => (g[i] += e * r.f[k]));
      gb += e;
    }
    K.forEach((_, i) => (w[i] = Math.max(0, w[i] - 0.5 * (g[i] / rows.length + 0.02 * (w[i] - w0[i])))));
    b -= 0.5 * (gb / rows.length);
  }
  const sum = w.reduce((a, x) => a + x, 0) || 1;
  return Object.fromEntries(K.map((k, i) => [k, Math.round((w[i] / sum) * 1000) / 1000])) as Weights;
}

export const MIN_LABELS = 10;
export function tune(clientId: string, version: number, labels: Label[], jobs: Map<string, TJob>, people: Map<string, Applicant>): Tuning {
  const sc = new Map<string, ReturnType<typeof scorer>>();
  const rows = labels.flatMap((l) => {
    const j = jobs.get(l.jobId);
    const a = people.get(l.candidateId);
    if (!j || !a) return [];
    if (!sc.has(j.id)) sc.set(j.id, scorer(j));
    return [{ job: j.id, f: sc.get(j.id)!(a), fit: l.fit, h: hash(l.id) }];
  });
  const fits = rows.filter((r) => r.fit).length;
  if (rows.length < MIN_LABELS || fits < 3 || rows.length - fits < 3) throw new Error(`Give at least ${MIN_LABELS} verdicts, with 3 or more of each kind. So far: ${fits} good fits and ${rows.length - fits} not a fit.`);
  // Hold back about a quarter, split within each kind, to test on verdicts the tuning never saw.
  const held = new Set<(typeof rows)[number]>();
  if (rows.length >= 16) for (const kind of [true, false]) rows.filter((r) => r.fit === kind).sort((a, b) => a.h - b.h).filter((_, i) => i % 4 === 0).forEach((r) => held.add(r));
  const test = rows.filter((r) => held.has(r));
  const learned = fitWeights(rows.filter((r) => !held.has(r)));
  const before = test.length ? agreement(test, BASE) : null;
  const after = test.length ? agreement(test, learned) : null;
  const better = before !== null && after !== null && after >= before;
  return {
    id: `${clientId}-v${version}`, clientId, version, at: Date.now(), weights: learned, labels: rows.length, fits, holdout: test.length, before, after, active: better,
    note: before === null || after === null ? "Not enough verdicts to test it fairly yet (16 needed, with both kinds in one job), so it is off. You can switch it on by hand." : better ? "At least as good as the standard ranking on verdicts it had not seen, so it is on." : "Worse than the standard ranking on verdicts it had not seen, so it is off.",
  };
}
