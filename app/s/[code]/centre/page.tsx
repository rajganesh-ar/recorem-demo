"use client";
import { use, useEffect, useState } from "react";
import { useDemo, shrinkPhoto } from "@/lib/client";
import type { Candidate } from "@/lib/types";
import { Loading, ModeBanner, Toasts, ScriptDrawer } from "@/components/ui";

const ASSESSOR = "Angela Moore (certified assessor)";

export default function Centre({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const { state, modes, error, act } = useDemo(code);
  const [cid, setCid] = useState<string | null>(null);
  const [mode, setMode] = useState<"kiosk" | "assessor">("kiosk");
  if (!state) return <Loading />;
  const c = state.candidates.find((x) => x.id === cid);
  const today = state.candidates.filter((x) => x.booking && !x.sample);
  return (
    <div className="tab">
      <div className="hdr">
        <img src="/logo-white.svg" alt="Recorem" />
        <span className="prod">Partner test centre · Dallas</span>
        <span style={{ flex: 1 }} />
        <div className="tog">
          <button className={mode === "kiosk" ? "y" : ""} onClick={() => setMode("kiosk")}>
            Kiosk
          </button>
          <button className={mode === "assessor" ? "y" : ""} onClick={() => setMode("assessor")}>
            Assessor
          </button>
        </div>
      </div>
      <ModeBanner modes={modes} error={error} />
      <Toasts s={state} match={(e) => / booked /.test(e.text)} />
      <ScriptDrawer s={state} device="iPad" />
      {mode === "kiosk" ? (
        <Kiosk
          act={act}
          done={(id) => {
            setCid(id);
            setMode("assessor");
          }}
        />
      ) : c && c.practical ? (
        <Assessor c={c} title={state.jobs.find((j) => j.id === c.jobId)?.assessment?.practical.title ?? ""} act={act} back={() => setCid(null)} />
      ) : (
        <div className="kiosk">
          <h1>Today's candidates</h1>
          <p className="note">Checked-in candidates appear here for the assessor.</p>
          {today.map((x) => (
            <div key={x.id} className="item">
              <div>
                <b>{x.name}</b>
                <div className="note">
                  {state.jobs.find((j) => j.id === x.jobId)?.assessment?.practical.title} · {x.booking!.slot}
                </div>
              </div>
              {x.practical?.submittedAt ? <span className="chip ok">Submitted</span> : x.booking!.checkedInAt ? <button className="btn pri" onClick={() => setCid(x.id)}>Assess</button> : <span className="chip">Not checked in</span>}
            </div>
          ))}
          {!today.length && <div className="empty">No bookings yet.</div>}
        </div>
      )}
    </div>
  );
}

function Kiosk({ act, done }: { act: ReturnType<typeof useDemo>["act"]; done: (id: string) => void }) {
  const [code, setCode] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [step, setStep] = useState<"code" | "id">("code");
  const [err, setErr] = useState("");
  return (
    <div className="kiosk" style={{ textAlign: "center" }}>
      {step === "code" ? (
        <>
          <i className="ti ti-qrcode" style={{ fontSize: 48, color: "var(--acc)" }} />
          <h1>Welcome. Check in here.</h1>
          <p className="note" style={{ fontSize: 15 }}>Type the 6-letter booking code from your phone.</p>
          <input className="codein" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoCapitalize="characters" />
          <div style={{ marginTop: 18 }}>
            <button className="btn pri big" style={{ maxWidth: 320 }} disabled={code.length !== 6} onClick={() => setStep("id")}>
              Continue
            </button>
          </div>
        </>
      ) : (
        <>
          <i className="ti ti-id" style={{ fontSize: 48, color: "var(--acc)" }} />
          <h1>Photo ID</h1>
          <p className="note" style={{ fontSize: 15 }}>Hold your ID to the camera. The photo is only used to confirm it's you, and the ID check is simulated in this demo.</p>
          {photo ? <img src={photo} alt="ID photo" style={{ maxHeight: 200, borderRadius: 8 }} /> : null}
          <div style={{ marginTop: 12 }}>
            <label className="btn" style={{ cursor: "pointer" }}>
              <i className="ti ti-camera" /> {photo ? "Retake" : "Take photo"}
              <input type="file" accept="image/*" capture="environment" style={{ display: "none" }} onChange={async (e) => e.target.files?.[0] && setPhoto(await shrinkPhoto(e.target.files[0]))} />
            </label>
          </div>
          {err && <div className="err">{err}</div>}
          <div style={{ marginTop: 18, display: "flex", gap: 10, justifyContent: "center" }}>
            <button className="btn" onClick={() => setStep("code")}>
              Back
            </button>
            <button
              className="btn pri"
              style={{ height: 44, padding: "0 28px" }}
              onClick={async () => {
                setErr("");
                try {
                  const r = await act({ type: "centre.checkin", code, idPhoto: photo });
                  setCode("");
                  setPhoto(null);
                  setStep("code");
                  if (r.candidateId) done(r.candidateId);
                } catch (e) {
                  setErr((e as Error).message);
                }
              }}
            >
              Check in
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function Assessor({ c, title, act, back }: { c: Candidate; title: string; act: ReturnType<typeof useDemo>["act"]; back: () => void }) {
  const [items, setItems] = useState(c.practical!.items);
  const [notes, setNotes] = useState(c.practical!.notes);
  const [photo, setPhoto] = useState<string | null>(c.practical!.photo);
  const [err, setErr] = useState("");
  useEffect(() => setItems(c.practical!.items), [c.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const submitted = !!c.practical!.submittedAt;
  const set = (i: number, ok: boolean) => setItems(items.map((x, k) => (k === i ? { ...x, ok } : x)));
  return (
    <div className="kiosk" style={{ maxWidth: 900 }}>
      <button className="btn sm" onClick={back}>
        <i className="ti ti-arrow-left" /> Today's candidates
      </button>
      <div style={{ display: "flex", gap: 16, alignItems: "center", margin: "12px 0" }}>
        {c.booking?.idPhoto ? <img src={c.booking.idPhoto} alt="" style={{ width: 64, height: 64, objectFit: "cover", borderRadius: 8 }} /> : <div className="av" style={{ width: 64, height: 64, fontSize: 20 }}>{c.name[0]}</div>}
        <div>
          <h1 style={{ fontSize: 24 }}>{c.name}</h1>
          <div className="note">{title} · checked in · ID seen</div>
        </div>
        {submitted && <span className="chip ok" style={{ marginLeft: "auto" }}>Submitted</span>}
      </div>
      <div className="lbl">Observe each item. Tick only what you saw.</div>
      {items.map((it, i) => (
        <div className="item" key={it.label}>
          <span>{it.label}</span>
          <div className="tog">
            <button className={it.ok === true ? "y" : ""} disabled={submitted} onClick={() => set(i, true)}>
              <i className="ti ti-check" /> Seen
            </button>
            <button className={it.ok === false ? "n" : ""} disabled={submitted} onClick={() => set(i, false)}>
              <i className="ti ti-x" /> Not seen
            </button>
          </div>
        </div>
      ))}
      <div className="lbl" style={{ marginTop: 14 }}>Assessor notes</div>
      <textarea className="in" style={{ minHeight: 70 }} value={notes} disabled={submitted} onChange={(e) => setNotes(e.target.value)} placeholder="What you observed, in plain words" />
      <div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 12 }}>
        <label className="btn" style={{ cursor: "pointer" }}>
          <i className="ti ti-camera" /> {photo ? "Retake photo" : "Add photo"}
          <input type="file" accept="image/*" capture="environment" style={{ display: "none" }} disabled={submitted} onChange={async (e) => e.target.files?.[0] && setPhoto(await shrinkPhoto(e.target.files[0]))} />
        </label>
        {photo && <img src={photo} alt="" style={{ height: 60, borderRadius: 6 }} />}
        <span style={{ flex: 1 }} />
        {!submitted && (
          <button
            className="btn pri"
            style={{ height: 44, padding: "0 24px" }}
            disabled={items.some((x) => x.ok == null)}
            onClick={async () => {
              setErr("");
              try {
                await act({ type: "practical.save", candidateId: c.id, items, notes, photo, assessor: ASSESSOR, submit: true });
              } catch (e) {
                setErr((e as Error).message);
              }
            }}
          >
            Submit as {ASSESSOR.split(" (")[0]}
          </button>
        )}
      </div>
      {err && <div className="err">{err}</div>}
      <p className="note">The assessor records what they observed. Recorem's reviewer makes the decision.</p>
    </div>
  );
}
