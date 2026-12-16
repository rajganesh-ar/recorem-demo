"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { DemoState, Modes } from "./types";
import type { Seat } from "./presence";
import type { Action } from "./engine";

export function useDemo(code: string, every = 1000, seat?: Seat) {
  const [state, setState] = useState<DemoState | null>(null);
  const [presence, setPresence] = useState<Partial<Record<Seat, number>>>({});
  const [modes, setModes] = useState<Modes | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const r = await fetch(`/api/s/${code}${seat ? `?as=${seat}` : ""}`, { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) setError(j.error ?? "Error");
      else {
        setError(null);
        setState(j.state);
        setModes(j.modes);
        setPresence(j.presence ?? {});
      }
    } catch {
      setError("Connection lost, retrying…");
    } finally {
      busy.current = false;
    }
  }, [code, seat]);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, every);
    return () => clearInterval(t);
  }, [refresh, every]);

  const act = useCallback(
    async (a: Action) => {
      const r = await fetch(`/api/s/${code}/action`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(a) });
      const j = await r.json();
      refresh();
      if (!r.ok) throw new Error(j.error ?? "Error");
      return j as { ok: true; candidateId?: string; jobId?: string };
    },
    [code, refresh],
  );

  const generate = useCallback(
    async (jobId: string, jd?: string) => {
      const r = await fetch(`/api/s/${code}/generate`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId, jd }) });
      const j = await r.json();
      refresh();
      if (!r.ok) throw new Error(j.error ?? "Error");
      return j;
    },
    [code, refresh],
  );

  return { state, modes, error, act, generate, refresh, presence };
}

export const ago = (t: number | null | undefined) => {
  if (!t) return "";
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return `${Math.max(0, s)}s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
};
export const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Downscale a photo to a small JPEG data URL so it fits in the shared state. */
export async function shrinkPhoto(file: File, max = 480): Promise<string> {
  const url = URL.createObjectURL(file);
  const img = new Image();
  await new Promise((ok, bad) => {
    img.onload = ok;
    img.onerror = bad;
    img.src = url;
  });
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  return c.toDataURL("image/jpeg", 0.7);
}
