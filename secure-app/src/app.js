// Recorem Secure (demo): pairing, PC check, locked test and reporting.
const { invoke } = window.__TAURI__.core;
const { listen } = window.__TAURI__.event;

const DEFAULT_SERVER = "https://recorem-demo-production.up.railway.app";
const MUST_CLOSE = ["ai_help", "ai", "remote", "share"];
const $ = (id) => document.getElementById(id);
const show = (id) => ["pair", "check", "test"].forEach((s) => ($(s).hidden = s !== id));

let server = localStorage.getItem("server") || DEFAULT_SERVER;
let pair = null; // { session, token, url, name }
let device = null;
let last = null; // last scan
let open = []; // flagged things still running
let queue = []; // events waiting to be sent
let paused = false;
const recent = {}; // throttle repeated events

$("server").value = server;
$("server").onchange = () => {
  server = $("server").value.trim().replace(/\/$/, "") || DEFAULT_SERVER;
  localStorage.setItem("server", server);
};

function note(kind, detail) {
  const k = kind + "|" + (detail || "");
  if (Date.now() - (recent[k] || 0) < 10000) return;
  recent[k] = Date.now();
  queue.push({ kind, detail });
}

async function api(body) {
  const r = await fetch(`${server}/api/s/${pair ? pair.session : body._session}/secure`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Server error ${r.status}`);
  return j;
}

function deviceOf(s) {
  return { os: s.os, host: s.host, monitors: s.monitors, vm: s.vm, remote: s.remote, appVersion: "0.1.0" };
}

const mustClose = (s) => [...s.apps.filter((a) => MUST_CLOSE.includes(a.category)), ...s.hidden];

/* ------------------------------------------------------------------ 1. pair */

$("code").addEventListener("keydown", (e) => e.key === "Enter" && $("pairBtn").click());
$("pairBtn").onclick = async () => {
  $("pairErr").textContent = "";
  const code = $("code").value.trim().toUpperCase();
  const m = code.match(/^([A-Z0-9]{4})-([A-Z0-9]{6})$/);
  if (!m) return ($("pairErr").textContent = "The code looks like ABCD-K7Q2XB.");
  $("pairBtn").disabled = true;
  try {
    const s = await invoke("scan");
    device = deviceOf(s);
    const r = await api({ _session: m[1], op: "pair", pairCode: code, device });
    pair = { session: m[1], token: r.token, url: r.url, name: r.name };
    $("who").textContent = r.name;
    $("hello").textContent = `Hi ${r.name.split(" ")[0]}. Here's what we found on this PC.`;
    show("check");
    render(s);
  } catch (e) {
    $("pairErr").textContent = e.message || "Couldn't reach Recorem. Check your internet connection.";
  }
  $("pairBtn").disabled = false;
};

/* -------------------------------------------------------------- 2. PC check */

function row(state, title, sub) {
  const icon = { ok: "✓", warn: "!", bad: "✕" }[state];
  return `<div class="chk ${state}"><i>${icon}</i><div>${title}${sub ? `<small>${sub}</small>` : ""}</div></div>`;
}
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function render(s) {
  last = s;
  const close = mustClose(s);
  const html = [
    close.length ? row("bad", `${close.length} program${close.length > 1 ? "s" : ""} to close`, "Interview-help, AI, remote-control or screen-sharing tools, or windows hidden from screen capture.") : row("ok", "No interview-help, AI, remote or screen-sharing tools running"),
    s.hidden.length ? row("bad", "A window is hiding itself from screen capture", s.hidden.map((h) => esc(h.name)).join(", ")) : row("ok", "No hidden overlay windows"),
    s.remote ? row("bad", "This is a remote desktop session", "Take the test on the PC in front of you.") : row("ok", "Not a remote session"),
    s.vm ? row("warn", "Running in a virtual machine", `${esc(s.vm)}. You can continue; the reviewer will see this.`) : row("ok", "Not a virtual machine"),
    s.monitors > 1 ? row("warn", `${s.monitors} screens connected`, "Please disconnect the extra screen. If you can't, you can continue; it's noted.") : row("ok", "One screen"),
    s.audio.length ? row("warn", "Virtual audio device active", `${s.audio.map(esc).join(", ")}. These can route audio to other apps; it's noted.`) : row("ok", "No virtual audio devices"),
  ];
  $("checks").innerHTML = html.join("");
  $("closeBox").hidden = !close.length;
  $("closeList").innerHTML = close.map((a) => `<li><b>${esc(a.name)}</b> · ${esc(a.why)}</li>`).join("");
  $("startBtn").disabled = !!close.length || s.remote;
}

$("rescan").onclick = async () => render(await invoke("scan"));

async function closeAll(list) {
  const names = [...new Set(list.map((a) => a.name))];
  const closed = await invoke("close_apps", { names });
  if (closed.length) note("app_closed", closed.join(", "));
  await new Promise((r) => setTimeout(r, 800));
  return invoke("scan");
}
$("closeBtn").onclick = async () => {
  $("closeBtn").disabled = true;
  render(await closeAll(mustClose(last)));
  $("closeBtn").disabled = false;
  report();
};

$("startBtn").onclick = async () => {
  const s = await invoke("scan");
  render(s);
  if (mustClose(s).length || s.remote) return;
  device = deviceOf(s);
  if (s.vm) note("virtual_machine", s.vm);
  if (s.monitors > 1) note("multi_screen", `${s.monitors} screens`);
  s.audio.forEach((a) => note("virtual_audio", a));
  await invoke("lock", { on: true });
  $("status").textContent = "Locked";
  $("status").className = "pill on";
  $("exitBtn").hidden = false;
  $("frame").src = server + pair.url;
  show("test");
  report();
  monitor();
};

/* ---------------------------------------------------- 3. during the test */

let timer = null;
function monitor() {
  clearInterval(timer);
  timer = setInterval(async () => {
    const s = await invoke("scan");
    const bad = mustClose(s);
    // new findings since the last check become signals
    const before = new Set(mustClose(last).map((a) => a.name.toLowerCase()));
    for (const a of bad) if (!before.has(a.name.toLowerCase())) note(a.category === "hidden" ? "hidden_window" : "cheat_app", `${a.name} (${a.why})`);
    if (s.remote && !last.remote) note("remote_session");
    if (s.monitors > 1 && s.monitors !== last.monitors) note("multi_screen", `${s.monitors} screens`);
    for (const a of s.audio) if (!last.audio.includes(a)) note("virtual_audio", a);
    last = s;
    open = bad.map((a) => ({ name: a.name, why: a.why }));
    device = deviceOf(s);
    setPaused(bad);
    report();
  }, 3000);
}

function setPaused(bad) {
  paused = bad.length > 0;
  $("pause").hidden = !paused;
  $("pauseList").innerHTML = bad.map((a) => `<li><b>${esc(a.name)}</b> · ${esc(a.why)}</li>`).join("");
  $("status").textContent = paused ? "Paused" : "Locked";
  $("status").className = `pill ${paused ? "warn" : "on"}`;
}
$("pauseClose").onclick = async () => {
  const s = await closeAll(mustClose(last));
  last = s;
  setPaused(mustClose(s));
  report();
};

let sending = false;
async function report() {
  if (!pair || sending) return;
  sending = true;
  const events = queue.splice(0, 20);
  try {
    await api({ op: "report", token: pair.token, open, device, events });
  } catch {
    queue.unshift(...events); // try again next time
  }
  sending = false;
}

listen("blocked-key", (e) => note("blocked_key", e.payload.key));
listen("focus-lost", () => note("blur", "Another window tried to take focus"));
listen("close-requested", () => ($("leave").hidden = false));

/* ------------------------------------------------------------------- leave */

$("exitBtn").onclick = () => ($("leave").hidden = false);
$("stay").onclick = () => ($("leave").hidden = true);
$("goLeave").onclick = async () => {
  clearInterval(timer);
  note("secure_exit", "Closed the Recorem Secure app");
  for (let i = 0; i < 20 && sending; i++) await new Promise((r) => setTimeout(r, 100));
  await report();
  await invoke("lock", { on: false });
  await invoke("quit");
};
