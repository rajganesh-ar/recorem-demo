/**
 * Integrity signals: shared by the candidate monitor, the server and the review screens.
 * Every signal is context for a human reviewer. None of them rejects anyone or lowers a score.
 * No emotion or expression analysis, and no automatic face recognition: the face model only
 * counts faces and estimates head direction.
 */
import type { ProctorKind, ProctorPhase } from "./types";

export const PK: Record<ProctorKind, { label: string; icon: string; camera?: boolean; hint: string }> = {
  no_face: { label: "No face in view", icon: "ti-user-off", camera: true, hint: "May have stepped away, or the camera angle changed." },
  multi_face: { label: "More than one face", icon: "ti-users", camera: true, hint: "Someone else may be helping, or just walked past." },
  look_away: { label: "Looked away for a while", icon: "ti-eye-off", camera: true, hint: "Often just thinking. Check with the other signals." },
  camera_off: { label: "Camera covered or dark", icon: "ti-video-off", camera: true, hint: "Lighting can cause this too." },
  speech: { label: "Talking heard", icon: "ti-microphone", hint: "Some people read aloud to themselves." },
  tab: { label: "Left the test tab", icon: "ti-browser", hint: "Could be a notification or another app." },
  blur: { label: "Clicked outside the test window", icon: "ti-app-window", hint: "Could be a second screen or another window." },
  fullscreen_exit: { label: "Left full screen", icon: "ti-arrows-minimize", hint: "The test paused until they came back." },
  copy: { label: "Tried to copy test text (blocked)", icon: "ti-copy", hint: "Copying questions out is blocked." },
  paste: { label: "Tried to paste (blocked)", icon: "ti-clipboard", hint: "Pasting is blocked during the test." },
  drop: { label: "Tried to drag text in (blocked)", icon: "ti-drag-drop", hint: "Dragging text in is blocked." },
  large_insert: { label: "Large block of text appeared at once", icon: "ti-text-plus", hint: "Could be autocomplete or a typing tool." },
  right_click: { label: "Right-click (blocked)", icon: "ti-pointer", hint: "Often harmless." },
  screenshot: { label: "Screenshot key pressed", icon: "ti-screenshot", hint: "Can't be blocked, only noted." },
  multi_screen: { label: "More than one screen connected", icon: "ti-devices", hint: "Many people use two screens at work." },
  virtual_camera: { label: "Virtual camera software", icon: "ti-camera-cog", hint: "Can feed a fake or recorded video." },
};

export const KINDS = Object.keys(PK) as ProctorKind[];

export const PHASE_LABEL: Record<ProctorPhase, string> = { skills: "Skills check", coding: "Coding task", video: "Video interview" };

/** Camera names that are virtual drivers rather than real webcams. */
export const VIRTUAL_CAM = /virtual|obs|manycam|snap camera|xsplit|vcam|ndi|mmhmm|e2esoft|splitcam|youcam|cyberlink|chromacam/i;

export const integrityTotal = (counts: Partial<Record<ProctorKind, number>> | undefined) => Object.values(counts ?? {}).reduce((a, b) => a + (b ?? 0), 0);
