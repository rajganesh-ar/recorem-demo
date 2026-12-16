/** Which demo screens are open right now. In memory on the server (one Railway instance); resets on restart. */
export type Seat = "hub" | "employer" | "review" | "centre" | "candidate" | "interviewer" | "present";
const SEATS: Seat[] = ["hub", "employer", "review", "centre", "candidate", "interviewer", "present"];
const seen = new Map<string, Partial<Record<Seat, number>>>();

export function markSeen(code: string, seat: string | null) {
  if (!seat || !SEATS.includes(seat as Seat)) return;
  const m = seen.get(code) ?? {};
  m[seat as Seat] = Date.now();
  seen.set(code, m);
}

/** Seconds since each seat last polled. */
export function presence(code: string): Partial<Record<Seat, number>> {
  const m = seen.get(code) ?? {};
  const now = Date.now();
  return Object.fromEntries(Object.entries(m).map(([k, t]) => [k, Math.round((now - (t ?? 0)) / 1000)]));
}
