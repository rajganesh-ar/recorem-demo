// Loads a folder of CVs into Recorem Talent.
// First turn the folder into text (tools/extract.py makes extracted.jsonl), then:
//   npx tsx scripts/import-cvs.ts http://localhost:3100 <extracted.jsonl> <raw folder> ["who confirmed the training opt-in, and when"]
// For the live site, set DEMO_PASSCODE in your own terminal first.
import fs from "node:fs";
import path from "node:path";
import { extractText } from "../lib/talent/extract";

const [base, jsonl, raw, note] = process.argv.slice(2);
let cookie = "";
const post = async (p: string, b: unknown) => {
  const r = await fetch(`${base}/api/talent/${p}`, { method: "POST", headers: { "Content-Type": "application/json", cookie }, body: JSON.stringify(b) });
  const j = await r.json();
  if (!r.ok) throw new Error(`${p}: ${j.error}`);
  const c = r.headers.get("set-cookie");
  if (c) cookie = c.split(";")[0];
  return j;
};
const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));

(async () => {
  if (process.env.DEMO_PASSCODE) await post("login", { passcode: process.env.DEMO_PASSCODE });
  const rows: { file: string; text: string }[] = fs.readFileSync(jsonl, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const files = new Map(walk(raw).map((f) => [path.basename(f), f]));
  for (const r of rows) if (!r.text && /\.docx?$/i.test(r.file) && files.has(r.file)) r.text = await extractText(fs.readFileSync(files.get(r.file)!), r.file).catch(() => "");
  const sum = { added: 0, merged: 0 };
  const skipped: { file: string; kind: string }[] = [];
  const jds = new Map<string, { title: string; must: string[]; nice: string[]; minYears: number; location: string; text: string; file: string }>();
  for (let i = 0; i < rows.length; i += 200) {
    const r = await post("import", { items: rows.slice(i, i + 200).map(({ file, text }) => ({ file, text })), source: "Sample CVs", consentTraining: !!note, consentNote: note });
    sum.added += r.added;
    sum.merged += r.merged;
    skipped.push(...r.skipped);
    for (const j of r.jds) if (!jds.has(j.title.toLowerCase())) jds.set(j.title.toLowerCase(), j);
  }
  console.log("People:", sum, "Skipped:", skipped.length);
  fs.writeFileSync(path.join(path.dirname(jsonl), "skipped.json"), JSON.stringify(skipped, null, 1));
  const have = new Set((await (await fetch(`${base}/api/talent/overview`, { headers: { cookie } })).json()).jobs.map((j: { title: string }) => j.title.toLowerCase()));
  for (const j of jds.values()) {
    if (have.has(j.title.toLowerCase())) continue;
    // Closed, so nothing from a client's document appears on a public page until someone opens it.
    await post("job", { clientId: "kaveri", title: j.title, location: j.location, jd: j.text, must: j.must, nice: j.nice, minYears: j.minYears, open: false, source: "Found among the CVs" });
    console.log("Job:", j.title);
  }
})();
