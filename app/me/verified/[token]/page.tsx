import type { Metadata } from "next";
import { verifiedPage } from "@/lib/talent/me";
import { LEVELS } from "@/lib/talent/types";
import { Badge } from "@/components/candidate/Badge";
import { Foot, Gone, Icon } from "@/components/candidate/bits";
import { day } from "@/components/candidate/look";
import "@/components/candidate/candidate.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Verified by Recorem", robots: { index: false, follow: false } };

/** The evidence behind a "Verified by Recorem" badge. Only there while the candidate keeps it switched on. */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const v = await verifiedPage((await params).token);
  if (!v) return <div className="k"><Gone title="This page isn't shared"><p>The candidate may have turned it off, or the link may be incomplete. Ask them for a new link.</p></Gone><Foot /></div>;
  const all = ([1, 2, 3, 4] as const).map((n) => ({ n, ...LEVELS[n], got: v.levels.find((l) => l.n === n) }));
  return (
    <div className="k">
      <main className="k-wrap k-form k-proof">
        {v.sample && <p className="k-note"><Icon n="info-circle" /> This is a made-up person, shown as an example.</p>}
        <h1>{v.name}</h1>
        <p className="k-lead">{v.role}</p>
        <Badge verified={v} role={v.role} />
        <h2>What was checked</h2>
        <ol className="k-levels">{all.map((l) => <li key={l.n} className={l.got ? "got" : ""}><span className="n">{l.got ? <Icon n="check" /> : l.n}</span><div><b>Level {l.n}: {l.name}</b><p>{l.got ? l.got.how : `Not checked for this job. ${l.what}.`}</p></div></li>)}</ol>
        {(v.interview || v.check || v.hands) && <h2>The evidence</h2>}
        {v.interview && <section className="k-card"><h3>Interview with Ava, Recorem's AI interviewer</h3><p>{day(v.interview.at)}. The answers were read by a person at Recorem.</p>{!!v.interview.topics.length && <p><b>Answered well on:</b> {v.interview.topics.join(", ")}</p>}</section>}
        {v.check && <section className="k-card"><h3>Skills check</h3><p>{v.check.right} of {v.check.of} work situations answered as expected{v.check.code ? `, and ${v.check.code} tests passed in the coding task` : ""}.</p></section>}
        {v.hands && <section className="k-card"><h3>Hands-on proof</h3><p>{v.hands.at ? day(v.hands.at) : ""}{v.hands.by ? `, watched by ${v.hands.by}` : ""}</p><ul>{v.hands.items.map((x) => <li key={x}>{x}</li>)}</ul></section>}
        <p className="k-hint">Checked by {v.reviewer} at Recorem on {day(v.at)}. This page shows what was checked for one job. It isn't a promise about future work, and the candidate can turn it off at any time.</p>
      </main>
      <Foot />
    </div>
  );
}
