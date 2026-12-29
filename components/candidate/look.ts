/* An employer's colour, made safe to read: buttons and text always have enough contrast. */
const rgb = (h: string) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const lum = (c: number[]) => { const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const hex = (c: number[]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const mix = (a: number[], b: number[], k: number) => a.map((v, i) => v + (b[i] - v) * k);
const INK = [11, 18, 32];
const WHITE = [255, 255, 255];

export function look(color?: string): React.CSSProperties {
  const base = rgb(/^#[0-9a-f]{6}$/i.test(color ?? "") ? color! : "#5B5BF7");
  let strong = base;
  for (let k = 0.05; 1.05 / (lum(strong) + 0.05) < 5 && k <= 1; k += 0.05) strong = mix(base, INK, k);
  return { "--b": hex(strong), "--b2": hex(mix(strong, INK, 0.55)), "--bs": hex(mix(strong, WHITE, 0.93)), "--bl": hex(mix(strong, WHITE, 0.72)) } as React.CSSProperties;
}
export const initials = (n: string) => n.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
export const day = (t: number | string) => new Date(t).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
/** An offer's start date is typed by the employer: "2027-01-18" reads as a date, anything else stays as written. */
export const start = (s: string) => (/^\d{4}-\d\d-\d\d$/.test(s) ? day(Date.parse(`${s}T12:00`)) : s);
export const when = (t: number) => new Date(t).toLocaleString([], { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
export const size = (n: number) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`);
export const isSample = (id: string) => id.startsWith("sample-") || id === "brightpath" || id === "kaveri"; // the two example employers every new server starts with
