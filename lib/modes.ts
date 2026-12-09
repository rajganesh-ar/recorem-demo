import "server-only";
import type { Modes } from "./types";
import { aiMode } from "./ai";
import { voiceMode } from "./voice";
import { storeMode } from "./store";

export const modes = (): Modes => ({ ai: aiMode, voice: voiceMode, store: storeMode, model: "recorem-ai", passcode: !!process.env.DEMO_PASSCODE });
