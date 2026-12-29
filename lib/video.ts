import "server-only";
import { createHash } from "node:crypto";
import { AccessToken } from "livekit-server-sdk";

/**
 * Video rooms for the expert / team interview step.
 * Real mode needs LIVEKIT_URL (wss://…), LIVEKIT_API_KEY and LIVEKIT_API_SECRET.
 * Without them the room page shows only the local camera (simulated mode).
 */
const URL_ = process.env.LIVEKIT_URL;
const KEY = process.env.LIVEKIT_API_KEY;
const SECRET = process.env.LIVEKIT_API_SECRET;

export const videoMode: "real" | "mock" = URL_ && KEY && SECRET ? "real" : "mock";

/** A record's code is its owner's secret, so the room is named after a fingerprint of it. */
export const roomName = (code: string, candidateId: string) => `recorem-${code.length > 8 ? createHash("sha256").update(code).digest("hex").slice(0, 16) : code}-${candidateId}`;

export async function videoToken(room: string, identity: string, name: string): Promise<{ url: string; token: string } | null> {
  if (videoMode !== "real") return null;
  const at = new AccessToken(KEY!, SECRET!, { identity, name, ttl: "2h" });
  at.addGrant({ room, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: false });
  return { url: URL_!, token: await at.toJwt() };
}
