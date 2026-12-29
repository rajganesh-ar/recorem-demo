"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ago } from "@/lib/client";
import type { Event, Task } from "@/lib/talent/next";
import type { Action } from "@/lib/talent/read";
import type { Cond, Tile } from "@/lib/talent/types";
import { get, post, type Overview } from "../talent/api";
import { AvaDock, AvaPage, useAva, type Draft } from "../talent/Ava";
import { Person } from "../talent/Bits";
import { Boards, type Meta, type View } from "../talent/Boards";
import { Connectors } from "../talent/Connect";
import { Pipeline } from "../talent/Pipeline";
import { Tune } from "../talent/Tune";
import { Applicant } from "./Applicant";
import { Applicants, Pool } from "./People";
import { Employers } from "./Employers";
import { Home } from "./Home";
import { Job } from "./Job";
import { Jobs, NewJob } from "./Jobs";
import { Crumbs, EnvCtx, Head, None, useGet, type Env, type Status } from "./kit";
import { Room } from "./Room";
import { Review } from "./Review";
import { Site } from "./Site";

export function Portal() {
  const [st, setSt] = useState<Status | null>(null);
  const [form, setForm] = useState(false);
  const [err, setErr] = useState("");
  const [pass, setPass] = useState("");
  useEffect(() => {
    get<Status>("status").then(setSt, (e) => setErr(e.message));
    setForm(location.hash === "#signin");
  }, []);
  if (st?.in && !form) return <Main key={st.clientId ?? "team"} st={st} />;
  return (
    <div className="z"><div className="z-top"><span className="logo"><img src="/brand/recorem-on-dark.svg" alt="Recorem" /></span></div>
      <form className="z-card z-form" style={{ width: "min(400px, calc(100vw - 32px))", margin: "9vh auto" }} onSubmit={async (e) => { e.preventDefault(); try { await post("login", { passcode: pass.trim() }); setErr(""); history.replaceState(null, "", "/app"); setSt(await get<Status>("status")); setForm(false); setPass(""); } catch (x) { setErr((x as Error).message); } }}>
        <div><h1>{st || err ? "Sign in" : "Loading…"}</h1><p className="dim" style={{ margin: "6px 0 0" }}>Employers: use the access code Recorem gave your company.</p></div>
        {err && <div className="z-err" role="alert" style={{ margin: 0 }}>{err}</div>}
        {st && <><label className="z-f">Access code<input type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} /></label><button className="z-btn pri lg">Sign in</button></>}
        <p className="dim" style={{ margin: 0 }}>Looking for a job? <a href="/careers">See open jobs</a></p>
      </form>
    </div>
  );
}

type Item = [key: string, name: string, icon: string, badge?: number, hot?: boolean];
function Main({ st }: { st: Status }) {
  const [hash, setHash] = useState("home");
  const [o, setO] = useState<Overview | null>(null);
  const [toast, setToast] = useState<{ t: string; bad: boolean } | null>(null);
  const [slim, setSlim] = useState(false);
  const [menu, setMenu] = useState(false);
  const [drop, setDrop] = useState<"" | "bell" | "gear">("");
  const [person, setPerson] = useState("");
  const [clientId, setClientId] = useState("");
  const [view, setView] = useState<View>({ filters: [], days: null });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [pick, setPick] = useState("");
  const [saveTick, setSaveTick] = useState(0);
  const unsaved = useRef<Draft | null>(null);
  const main = useRef<HTMLElement>(null);
  const page = hash.split("/")[0];
  const at = useRef(page);
  const alerts = useGet<{ n: number; tasks: Task[]; live: number; activity: Event[] }>("alerts", 8000);

  useEffect(() => {
    const read = () => {
      const h = location.hash.replace(/^#\/?/, "") || "home";
      // Unsaved dashboard changes come along when you look at another page.
      if (at.current === "boards" && !h.startsWith("boards") && unsaved.current) setDraft(unsaved.current);
      if (at.current !== h.split("/")[0]) main.current?.scrollTo(0, 0);
      at.current = h.split("/")[0];
      setHash(h);
      setMenu(false);
      setDrop("");
    };
    read();
    setSlim(localStorage.getItem("rnav") === "1");
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
  }, []);
  const go = useCallback((to: string) => { location.hash = `/${to}`; }, []);
  const reload = useCallback(() => get<Overview>("overview").then(setO, (e) => setToast({ t: e.message, bad: true })), []);
  useEffect(() => {
    void reload();
    const t = setInterval(() => !document.hidden && reload(), 15000);
    return () => clearInterval(t);
  }, [reload]);
  const say = useCallback((t: string, bad = false) => setToast({ t, bad }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.bad ? 7000 : 3500);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (!drop) return;
    const f = (e: Event2) => { if (!(e.target as HTMLElement).closest("[data-drop]")) setDrop(""); };
    addEventListener("click", f);
    return () => removeEventListener("click", f);
  }, [drop]);

  const openDraft = useCallback((d: Draft) => { unsaved.current = null; setDraft({ ...d }); go("boards"); }, [go]);
  const addTile = useCallback(async (t: Tile) => {
    try {
      const m = await get<Meta>("boards");
      const b = m.boards.find((x) => x.id === pick) ?? m.boards[0];
      const base = unsaved.current ?? draft ?? { ...b, id: b.builtin ? "" : b.id, name: b.builtin ? `${b.name} (my copy)` : b.name };
      const n = Math.max(0, ...base.tiles.map((x) => Number(x.id.slice(1)) || 0)) + 1;
      openDraft({ id: base.id, clientId: base.clientId, name: base.name, tiles: [...base.tiles, { ...t, id: `t${n}`, x: 0, y: Math.max(0, ...base.tiles.map((x) => x.y + x.h)), w: t.kind === "kpi" ? 3 : 6, h: t.kind === "kpi" ? 2 : 5 }] });
    } catch (e) { say((e as Error).message, true); }
  }, [pick, draft, openDraft, say]);
  const act = (a: Action, last: Tile | null) => {
    const away = at.current !== "boards";
    if (a.do === "open") go(({ people: st.team ? "pool" : "candidates", careers: "site" } as Record<string, string>)[a.page] ?? a.page);
    else if (a.do === "add") { if (last) void addTile(last); }
    else if (a.do === "save") { go("boards"); setTimeout(() => setSaveTick((x) => x + 1), away ? 800 : 0); }
    else if (a.do !== "stop") {
      go("boards");
      setView((v) => (a.do === "clear" ? { filters: [], days: null } : a.do === "range" ? { ...v, days: a.days } : { ...v, filters: [...v.filters.filter((f) => !a.filters.some((g: Cond) => g.dim === f.dim)), ...a.filters] }));
    }
  };
  const ava = useAva({ live: st.voice, page: ({ site: "careers", pool: "people", candidates: "people" } as Record<string, string>)[page] ?? page, onAction: act, onDraft: openDraft });
  const env = useMemo<Env | null>(() => o && { st, o, reload, go, person: setPerson, say }, [st, o, reload, go, say]);
  const waiting = alerts.d?.tasks.length ?? 0;
  const live = alerts.d?.live ?? 0;

  const menuItems: [string, Item[]][] = [
    ["", [["home", "Home", "ti-home"]]],
    ["Hiring", [["jobs", "Jobs", "ti-briefcase"], ["candidates", "Candidates", "ti-users"], ["pipeline", "Pipeline", "ti-layout-kanban"], ["live", "Live room", "ti-broadcast", live, true]]],
    ...(st.team ? [["Recorem", [["review", "Review desk", "ti-shield-check", alerts.d?.tasks.filter((t) => t.kind === "review").length ?? 0], ["pool", "Talent pool", "ti-address-book"], ["employers", "Employers", "ti-building"]]] as [string, Item[]]] : []),
    ["Insight", [["boards", "Dashboards", "ti-layout-dashboard"], ["ava", "Ask Ava", "ti-microphone"], ["activity", "Activity", "ti-history"]]],
    ["Set up", [["site", "Careers site", "ti-world"], ["connect", "Connectors", "ti-plug-connected"], ["tuning", "Matching", "ti-adjustments"]]],
  ];
  const client = o?.clients.find((c) => c.id === clientId) ?? o?.clients[0];
  const [, id, sub] = hash.split("/");
  const setSamples = async (on: boolean) => { document.cookie = `rs=${on ? 1 : 0}; path=/; max-age=31536000; samesite=strict`; await reload(); void alerts.load(); };

  const old = (title: string, note: string, body: React.ReactNode, fill = false) => <div className={`z-page ${fill ? "fill" : ""}`}><Crumbs at={[["Home", "home"], [title]]} /><Head title={title} sub={note} /><div className="z-old t-main">{body}</div></div>;
  return (
    <div className="z">
      <header className="z-top">
        <button className="z-ib burger" aria-label="Menu" onClick={() => setMenu(!menu)}><i className="ti ti-menu-2" /></button>
        <a className="logo" href="#/home"><img src="/brand/recorem-on-dark.svg" alt="Recorem" /></a>
        <Find go={go} person={setPerson} />
        {st.staff && <select className="z-as z-hide" aria-label="See the portal as" value={st.clientId ?? ""} onChange={async (e) => { await post("view", { clientId: e.target.value }); location.hash = "/home"; location.reload(); }}><option value="">Recorem's team</option><optgroup label="See it as an employer">{(!st.clientId && o?.clients.length ? o.clients : st.employers).map((c) => <option key={c.id} value={c.id}>{c.name}{c.sample ? " (sample)" : ""}</option>)}</optgroup></select>}
        {!st.staff && <span className="z-hide" style={{ fontSize: 13.5, color: "#C8CEE0" }}>{st.employer}</span>}
        <span data-drop style={{ position: "relative" }}><button className="z-ib" aria-label={`Waiting for you: ${waiting}`} aria-expanded={drop === "bell"} onClick={() => setDrop(drop === "bell" ? "" : "bell")}><i className="ti ti-bell" />{!!alerts.d?.n && <em>{alerts.d.n > 99 ? "99+" : alerts.d.n}</em>}</button>
          {drop === "bell" && <div className="z-drop r"><h4>Waiting for you</h4>{alerts.d?.tasks.length ? alerts.d.tasks.slice(0, 6).map((t) => <button key={t.id} className="z-hit" onClick={() => go(taskLink(t))}><b>{t.title}</b><span>{t.text}</span></button>) : <p className="dim" style={{ padding: "4px 10px" }}>Nothing. You're up to date.</p>}<h4>Latest</h4>{alerts.d?.activity.slice(0, 5).map((e) => <button key={e.id} className="z-hit" onClick={() => go(e.app ? `applicant/${e.app}` : `job/${e.job}`)}><span><b style={{ display: "inline" }}>{e.who}</b> {e.text}, {ago(e.at)}</span></button>)}</div>}</span>
        <span data-drop style={{ position: "relative" }}><button className="z-ib" aria-label="Settings" aria-expanded={drop === "gear"} onClick={() => setDrop(drop === "gear" ? "" : "gear")}><i className="ti ti-settings" /></button>
          {drop === "gear" && <div className="z-drop r" style={{ padding: 16, display: "grid", gap: 12 }}>
            {!!o?.samples && <label className="z-tick"><input type="checkbox" checked={o.samplesOn} onChange={(e) => setSamples(e.target.checked)} /><span>Show sample people<small>Made-up activity for demonstrations</small></span></label>}
            {st.team && <button className="z-lnk" onClick={async () => { setDrop(""); say(o?.samples ? "Removing the samples…" : "Adding sample people…"); try { await post("sample", { on: !o?.samples }); await reload(); say(o?.samples ? "Samples removed" : "Sample people added"); } catch (e) { say((e as Error).message, true); } }}>{o?.samples ? "Remove all sample people" : "Add sample people"}</button>}
            <div className="dim">Recorem AI: {st.ai ? "connected" : "not connected on this computer"}<br />Live voice: {st.voice ? "connected" : "not connected on this computer"}<br />Data: {st.store}</div>
            <a href="/s">Phone and test centre demo</a>
            {(st.needsPass || !st.staff) && <button className="z-btn" onClick={async () => { await post("logout", {}); location.href = "/app"; }}>Sign out</button>}
          </div>}</span>
      </header>
      {st.staff && st.employer && <div className="z-strip"><i className="ti ti-eye" /> You're seeing the portal as {st.employer}. What you do here is recorded as done by Recorem's team for them.<button className="z-lnk" onClick={async () => { await post("view", { clientId: "" }); location.reload(); }}>Back to Recorem's view</button></div>}
      <div className="z-body">
        <nav className={`z-nav ${slim ? "slim" : ""} ${menu ? "open" : ""}`} aria-label="Sections">
          {menuItems.map(([g, l]) => <div key={g}>{g && <><hr /><h5>{g}</h5></>}{l.map(([k, n, ic, b, hot]) => { const on = page === k || (k === "jobs" && page === "job") || (k === "candidates" && page === "applicant"); return <a key={k} href={`#/${k}`} className={on ? "on" : ""} aria-current={on ? "page" : undefined} title={slim ? n : undefined}><i className={`ti ${ic}`} /><span>{n}</span>{!!b && <em className={hot ? "hot" : ""}>{b}</em>}</a>; })}</div>)}
          <a className="z-hide" href="#" style={{ marginTop: 16 }} onClick={(e) => { e.preventDefault(); localStorage.setItem("rnav", slim ? "0" : "1"); setSlim(!slim); }} title={slim ? "Open the menu" : undefined}><i className={`ti ti-layout-sidebar-left-${slim ? "expand" : "collapse"}`} /><span>Make the menu small</span></a>
        </nav>
        <main className="z-main" ref={main}>
          {!o || !env ? <div className="z-none">Loading…</div> : (
            <EnvCtx.Provider value={env}>
              {page === "home" ? <Home />
                : page === "jobs" ? (id === "new" ? <NewJob /> : <Jobs />)
                : page === "job" && id ? <Job key={id} id={id} tab={sub || "overview"} />
                : page === "candidates" ? <Applicants key={id ?? ""} stage={id} />
                : page === "applicant" && id ? <Applicant key={id} id={id} tab={sub || "summary"} />
                : page === "live" ? <Room id={id} />
                : page === "review" && st.team ? <Review />
                : page === "pool" && st.team ? <div className="z-page"><Crumbs at={[["Home", "home"], ["Talent pool"]]} /><Head title="Talent pool" sub={`${o.total.toLocaleString()} people whose CVs Recorem holds. Every one has an instant summary.`} /><Pool /></div>
                : page === "employers" && st.team ? <Employers />
                : page === "site" ? <Site />
                : page === "activity" ? <Activity />
                : page === "ava" ? <div className="z-page fill"><AvaPage ava={ava} ai={o.ai} ideas={st.team ? undefined : ["Applications by stage", "Build a dashboard with the funnel, applicants by city and applications by week", "Where do our applicants come from?", ...o.jobs.filter((j) => j.open).slice(0, 2).map((j) => `Best people for the ${j.title} job`)]} onOpen={setPerson} onDraft={openDraft} onAdd={addTile} /></div>
                : page === "boards" ? old("Dashboards", "Click any bar to filter everything. Ask Ava for a new chart, or build your own.", <Boards team={st.team} samples={o.samples} samplesOn={o.samplesOn} view={view} setView={setView} draft={draft} setDraft={setDraft} unsaved={unsaved} saveTick={saveTick} pick={pick} setPick={setPick} onOpen={setPerson} onAsk={(q) => { go("ava"); void ava.ask(q); }} reload={reload} />)
                : page === "pipeline" ? old("Pipeline", "Candidates move through their own steps by themselves. People make every decision.", <Pipeline o={o} clientId={clientId} setClientId={setClientId} onOpen={(x) => go(`applicant/${x}`)} reload={reload} />, true)
                : !client ? <div className="z-page"><None icon="ti-building" text="Add an employer first." /></div>
                : page === "tuning" ? old("Matching", "Teach the ranking what a good fit looks like for this employer.", <Tune o={o} clientId={client.id} setClientId={setClientId} reload={reload} onOpen={setPerson} />)
                : page === "connect" ? old("Connectors", "Send jobs and people between Recorem and other systems.", <Connectors o={o} c={client} set={setClientId} reload={reload} />)
                : <div className="z-page"><None icon="ti-map-off" text="There's nothing at this address."><button className="z-btn" onClick={() => go("home")}>Go home</button></None></div>}
            </EnvCtx.Provider>
          )}
        </main>
      </div>
      {!["ava", "live", "home"].includes(page) && <AvaDock ava={ava} open={() => go("ava")} />}
      {person && <Person id={person} onClose={() => setPerson("")} onForget={st.team ? async () => { try { await post("forget", { candidateId: person }); setPerson(""); void reload(); say("Deleted"); } catch (e) { say((e as Error).message, true); } } : undefined} />}
      {toast && <div className={toast.bad ? "z-err" : "z-ok"} role={toast.bad ? "alert" : "status"} style={{ position: "fixed", left: "50%", bottom: 24, transform: "translateX(-50%)", zIndex: 120, margin: 0, boxShadow: "0 12px 32px #0B122033", maxWidth: "calc(100vw - 32px)" }}>{toast.t}</div>}
    </div>
  );
}
type Event2 = globalThis.MouseEvent;
export const taskLink = (t: Task) => (t.app ? `applicant/${t.app}${t.go && ["messages"].includes(t.go) ? `/${t.go}` : ""}` : `job/${t.job}${t.go ? `/${t.go}` : ""}`);

interface Hits { jobs: Hit[]; apps: Hit[]; people: Hit[]; clients: Hit[] }
interface Hit { id: string; title: string; sub: string }
function Find({ go, person }: { go: (s: string) => void; person: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [r, setR] = useState<Hits | null>(null);
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (q.trim().length < 2) return setR(null);
    let off = false;
    const t = setTimeout(() => get<Hits>(`find?q=${encodeURIComponent(q.trim())}`).then((x) => !off && setR(x), () => {}), 160);
    return () => { off = true; clearTimeout(t); };
  }, [q]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)) { e.preventDefault(); box.current?.focus(); } };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, []);
  const pick = (f: () => void) => () => { f(); setQ(""); setR(null); };
  const group = (n: string, l: Hit[], f: (h: Hit) => void) => !!l.length && <><h4>{n}</h4>{l.map((h) => <button key={h.id} className="z-hit" onClick={pick(() => f(h))}><b>{h.title}</b><span>{h.sub}</span></button>)}</>;
  return (
    <div className="z-find" role="search" onKeyDown={(e) => { if (e.key === "Escape") { setQ(""); box.current?.blur(); } }}>
      <i className="ti ti-search" /><input ref={box} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a person or a job" aria-label="Find a person or a job" />
      {r && <div className="z-drop">{group("Applicants", r.apps, (h) => go(`applicant/${h.id}`))}{group("Jobs", r.jobs, (h) => go(`job/${h.id}`))}{group("Talent pool", r.people, (h) => person(h.id))}{group("Employers", r.clients, () => go("employers"))}{!r.apps.length && !r.jobs.length && !r.people.length && !r.clients.length && <p className="dim" style={{ padding: 8, margin: 0 }}>Nothing found.</p>}</div>}
    </div>
  );
}

function Activity() {
  const { d, err } = useGet<{ rows: Event[] }>("activity", 15000);
  return <div className="z-page"><Crumbs at={[["Home", "home"], ["Activity"]]} /><Head title="Activity" sub="Everything that happened, newest first." />{!d ? <None icon="ti-history" text={err || "Loading…"} /> : d.rows.length ? <Lines rows={d.rows} full /> : <None icon="ti-history" text="Nothing has happened yet." />}</div>;
}
export function Lines({ rows, full }: { rows: Event[]; full?: boolean }) {
  return <div>{rows.map((e) => <div className="z-line" key={e.id}><i className={`ti ti-${e.icon}`} /><div><b>{e.who}</b> {e.app ? <a href={`#/applicant/${e.app}`} style={{ color: "inherit", textDecoration: "none" }}>{e.text}</a> : e.text}{full && e.sim && <> <span className="z-chip">simulated</span></>}</div><time dateTime={new Date(e.at).toISOString()}>{ago(e.at)}</time></div>)}</div>;
}
