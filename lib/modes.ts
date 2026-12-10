import "server-only";
import type { Modes } from "./types";
import { aiMode } from "./ai";
import { voiceMode } from "./voice";
import { storeMode } from "./store";
import { videoMode } from "./video";

export const modes = (): Modes => ({ ai: aiMode, voice: voiceMode, video: videoMode, store: storeMode, model: "recorem-ai", passcode: !!process.env.DEMO_PASSCODE });
