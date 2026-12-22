import type { Candidate, DemoState, Job } from "./types";

/** Shared by the pages and the server: the rules for candidates who phone Ava. */

export const CALL_IN_MINUTES = 30; // how long a confirmation lasts
export const CALL_IN_HOURS = 8; // how long incoming calls stay on

export const callInOpen = (s: DemoState) => (s.inbound?.until ?? 0) > Date.now();

/** The presenter's switch for real outgoing calls. */
export const realCallsOn = (s: DemoState) => (s.realCallsUntil ?? 0) > Date.now();

/** True while the candidate's confirmation is valid: in time, and the role and company haven't been edited since. */
export const callInConfirmed = (s: DemoState, c: Candidate, j: Job) =>
  callInOpen(s) && !!c.callIn?.confirmedAt && c.callIn.until > Date.now() && c.callIn.title === j.title && c.callIn.employer === j.employer;

/** "+12145550100" → "+1 214 555 0100"; other numbers are left as they are. */
export const fmtUs = (p: string | null | undefined) => p?.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "+1 $1 $2 $3");
