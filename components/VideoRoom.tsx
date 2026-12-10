"use client";
import { useEffect, useRef, useState } from "react";
import { Room, RoomEvent, Track, type RemoteTrack } from "livekit-client";

type Props = { code: string; candidateId: string; role: "candidate" | "interviewer"; otherLabel: string; onJoined?: () => void };

/**
 * Two-person video room. Real mode uses the LiveKit room the server issues a token for.
 * Simulated mode (no video keys on the server) shows only this device's camera.
 * The remote <video> has id "remote-video" so the interviewer panel can take a snapshot for the identity check.
 */
export function VideoRoom({ code, candidateId, role, otherLabel, onJoined }: Props) {
  const local = useRef<HTMLVideoElement>(null);
  const remote = useRef<HTMLVideoElement>(null);
  const audioBox = useRef<HTMLDivElement>(null);
  const room = useRef<Room | null>(null);
  const [mode, setMode] = useState<"real" | "mock" | null>(null);
  const [status, setStatus] = useState("Connecting…");
  const [other, setOther] = useState(false);
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [left, setLeft] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (left) return;
    let stop = false;
    let mockStream: MediaStream | null = null;
    (async () => {
      try {
        const r = await fetch(`/api/s/${code}/video`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ candidateId, role }) });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "Could not open the video room");
        if (stop) return;
        setMode(j.mode);
        if (j.mode === "mock") {
          mockStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          if (stop) return mockStream.getTracks().forEach((t) => t.stop());
          if (local.current) local.current.srcObject = mockStream;
          setStatus("Simulated video: the video service isn't connected, so each side sees only its own camera.");
          onJoined?.();
          return;
        }
        const rm = new Room({ adaptiveStream: true, dynacast: true });
        room.current = rm;
        const attach = (track: RemoteTrack) => {
          if (track.kind === Track.Kind.Video && remote.current) {
            track.attach(remote.current);
            setOther(true);
          } else if (track.kind === Track.Kind.Audio && audioBox.current) {
            audioBox.current.appendChild(track.attach());
          }
        };
        rm.on(RoomEvent.TrackSubscribed, (track) => attach(track))
          .on(RoomEvent.TrackUnsubscribed, (track) => {
            track.detach();
            if (track.kind === Track.Kind.Video) setOther(false);
          })
          .on(RoomEvent.ParticipantConnected, () => setStatus("Connected"))
          .on(RoomEvent.ParticipantDisconnected, () => {
            setOther(false);
            setStatus(`${otherLabel} left the room`);
          })
          .on(RoomEvent.Disconnected, () => setStatus("Disconnected"));
        await rm.connect(j.url, j.token);
        if (stop) return rm.disconnect();
        await rm.localParticipant.enableCameraAndMicrophone();
        const lt = rm.localParticipant.getTrackPublication(Track.Source.Camera)?.track;
        if (lt && local.current) lt.attach(local.current);
        rm.remoteParticipants.forEach((p) => p.trackPublications.forEach((pub) => pub.track && attach(pub.track as RemoteTrack)));
        setStatus(rm.remoteParticipants.size ? "Connected" : `Waiting for ${otherLabel.toLowerCase()} to join…`);
        onJoined?.();
      } catch (e) {
        const m = (e as Error).message || "";
        setErr(/permission|denied|notallowed|notfound|device/i.test(m) ? "Camera or microphone is blocked or missing. Allow access in your browser's address bar, then press Leave and Rejoin." : m || "Could not open the video room");
        setStatus("");
      }
    })();
    return () => {
      stop = true;
      room.current?.disconnect();
      room.current = null;
      mockStream?.getTracks().forEach((t) => t.stop());
    };
  }, [code, candidateId, role, left]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleMic = async () => {
    await room.current?.localParticipant.setMicrophoneEnabled(!mic);
    setMic(!mic);
  };
  const toggleCam = async () => {
    await room.current?.localParticipant.setCameraEnabled(!cam);
    setCam(!cam);
  };

  if (left)
    return (
      <div className="vroom ended">
        <i className="ti ti-phone-off" style={{ fontSize: 36 }} />
        <p>You left the video interview.</p>
        <button className="btn" onClick={() => setLeft(false)}>
          Rejoin
        </button>
      </div>
    );

  return (
    <div className="vroom">
      <div className="vmain">
        <video id="remote-video" ref={remote} autoPlay playsInline style={{ display: other ? "block" : "none" }} />
        {!other && (
          <div className="vwait">
            <i className={`ti ${mode === "mock" ? "ti-video-off" : "ti-loader-2 spin"}`} style={{ fontSize: 34 }} />
            <div>{mode === "mock" ? `${otherLabel}'s video appears here when the video service is connected.` : status}</div>
          </div>
        )}
        <video ref={local} className="vself" autoPlay playsInline muted />
        <div ref={audioBox} style={{ display: "none" }} />
        <span className={`chip ${mode === "real" ? "ok" : "warn"} vbadge`}>{mode === "real" ? "Live video" : mode === "mock" ? "Simulated video" : "…"}</span>
      </div>
      {err && <div className="err">{err}</div>}
      {mode === "mock" && <p className="note" style={{ margin: "6px 0 0" }}>{status}</p>}
      <div className="vctl">
        {mode === "real" && (
          <>
            <button className={`btn ${mic ? "" : "bad"}`} onClick={toggleMic}>
              <i className={`ti ${mic ? "ti-microphone" : "ti-microphone-off"}`} /> {mic ? "Mute" : "Unmute"}
            </button>
            <button className={`btn ${cam ? "" : "bad"}`} onClick={toggleCam}>
              <i className={`ti ${cam ? "ti-video" : "ti-video-off"}`} /> {cam ? "Camera off" : "Camera on"}
            </button>
          </>
        )}
        <span style={{ flex: 1 }} />
        <button className="btn bad" onClick={() => setLeft(true)}>
          <i className="ti ti-phone-off" /> Leave
        </button>
      </div>
      <p className="note" style={{ margin: "6px 0 0" }}>Not recorded in this demo.</p>
    </div>
  );
}

/** Grab a small JPEG from a <video> element (for the identity comparison). */
export function snapshot(v: HTMLVideoElement | null, max = 360): string | null {
  if (!v || !v.videoWidth) return null;
  const k = Math.min(1, max / Math.max(v.videoWidth, v.videoHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(v.videoWidth * k);
  c.height = Math.round(v.videoHeight * k);
  c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.7);
}
