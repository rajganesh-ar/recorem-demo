import { day } from "./look";

type Verified = { levels: { n: number; name: string; how: string }[]; at: number };
/** "Verified by Recorem" always shows the level, its name and the date as real text, and links to the evidence when it's public. */
export function Badge({ verified, role, href }: { verified: Verified; role: string; href?: string }) {
  const top = [...verified.levels].sort((a, b) => b.n - a.n)[0];
  const inside = <><img src="/brand/verified-by-recorem-stacked-colour.svg" alt="Verified by Recorem" height={34} /><span>{top ? `Level ${top.n}: ${top.name}` : "Checked"}<small>{role}, {day(verified.at)}</small></span></>;
  return href ? <a className="k-badge" href={href}>{inside}</a> : <div className="k-badge">{inside}</div>;
}
