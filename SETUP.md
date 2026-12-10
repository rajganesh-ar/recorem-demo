# Recorem live demo: setup guide

On screen the AI is always called **Recorem AI**. Under the hood it uses the Anthropic API key below; the vendor never appears in the interface, the audit log or error messages. The plan to train Recorem's own model is item M47 in the rebuild plan.

The app runs with **no keys at all** (everything simulated and clearly labelled). Each key you add switches one part to live:

| Part | Without keys | With keys |
|---|---|---|
| Drafting the workflow, interview and assessment; scoring the call | Built-in templates for the 4 jobs | Recorem AI (Anthropic API, model `claude-opus-5-5`) |
| Phone interview | Simulated call that plays on screen | Real call to the candidate's phone (ElevenLabs Agents + Twilio) |
| Saved demo sessions | Server memory: the 4 devices still sync, but sessions are lost on restart or redeploy | Railway Postgres (`DATABASE_URL`), table created automatically |

## 1. Run it locally first (5 minutes)

```powershell
cd D:\claude\Community-Hiring-Venture\demo\app
npm install
npm run dev
```

Open http://localhost:3100 and click **Start demo session**. The session page shows a QR code for each device. Phones on the same Wi-Fi can open `http://<your-PC-IP>:3100/s/<CODE>/candidate`.

For keys, copy `.env.example` to `.env.local` and fill in what you have.

## 2. Accounts you create

You create these yourself, add payment methods yourself, and paste the keys into Railway. I (the build assistant) never handle payment details.

### a) Anthropic API key
1. In console.anthropic.com, create an API key.
2. Set `ANTHROPIC_API_KEY`.
3. Optional settings:
   - `CLAUDE_MODEL` (default `claude-opus-5-5`).
   - `CLAUDE_EFFORT`: `low` is fastest on stage, `medium` is the default.
4. Drafting takes about 20–60 seconds. Scoring takes about 10–30 seconds.

### b) Database (Railway Postgres)
Nothing to set up by hand: section d) adds a Postgres service in the same Railway project and links its `DATABASE_URL`. The app creates its one table (`demo_sessions`) on first use. Browsers never talk to the database; only the server does.

(Supabase still works as an alternative via `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, but it isn't needed on Railway.)

### c) Twilio + ElevenLabs (real phone call)
1. **Twilio:**
   - Buy a US voice number.
   - If you'll call non-US mobiles (India, UAE, Singapore), turn on those countries under Voice → Settings → Geo permissions.
   - SMS isn't needed: the skills-check link appears on the candidate's phone screen.
2. **ElevenLabs → Agents:**
   - Create an agent named "Ava". The prompt can be anything short; the app replaces it on every call.
   - Pick a warm voice and set the LLM to Claude if it's offered.
   - **Security tab → enable overrides for: System prompt, First message, Language.** Without this, calls fail with an override error.
   - Add Spanish as an additional language, for the warehouse job.
   - Advanced: max call duration about 600 s.
3. **ElevenLabs → Phone numbers:** import the Twilio number (Account SID + Auth Token) and assign it to Ava.
4. Set these variables:
   - `ELEVENLABS_API_KEY`
   - `ELEVENLABS_AGENT_ID` (from the agent's URL or settings)
   - `ELEVENLABS_PHONE_NUMBER_ID` (from Phone numbers)
5. **Who gets a real call:** turn on **Real calls for this session** on the session page (passcode required, auto-off after 2 hours). Then anyone who applies in that session with consent gets a real call; every other session stays simulated. Optional `CALL_ALLOWLIST` (comma-separated E.164 numbers) always gets real calls. Simulated applicants never do. On a Twilio trial, the number must also be verified in Twilio.
6. **Optional webhook:**
   - In ElevenLabs Agents settings, add the post-call webhook `https://<your-domain>/api/webhooks/elevenlabs`.
   - Put its secret in `ELEVENLABS_WEBHOOK_SECRET`.
   - The app doesn't need the webhook: it polls the conversation every few seconds, and the webhook only logs that delivery works.

Every call opens with the AI and recording disclosure (see `lib/voice.ts`, `firstMessage`). The candidate can ask for a human at any time.

### c2) Video interview (expert or team interview)
For software and AI/ML jobs, the candidate books "Video call with a senior engineer". After booking, their phone shows **Join video interview**.
1. **LiveKit Cloud:** create a free project at cloud.livekit.io (the free tier is enough for demos). Under **Settings → Keys**, create a key.
2. Set these in Railway (you type them; I never do):
   - `LIVEKIT_URL` (starts with `wss://`)
   - `LIVEKIT_API_KEY`
   - `LIVEKIT_API_SECRET`
3. Without them, the video page still works in **simulated video**: each side sees only its own camera, and the identity photos, same-person check and follow-up questions all work.

What the step does:
- **Candidate:** consents, takes two photos (front, then head turned), then joins the room. In the demo this stands in for an ID document and liveness provider, and the screen says so.
- **Interviewer:** opens it from the review console (**Video interview → Open as interviewer**), or `/s/CODE/video/CANDIDATE_ID?as=interviewer`.
  - Compares the photos with a live snapshot and records Same person, Not sure or Different person. This is a signal for the reviewer, not a decision.
  - Presses **Prepare questions**: Recorem AI writes five "explain your own work" questions from the candidate's code, phone answers and skills check.
  - Fills in the scorecard and submits.
- Nothing is recorded. Photos stay in the session and go when it's reset.
- Browsers need camera and microphone permission. The page must be on https (Railway is) or localhost.

### c3) Fair-test checks (skills check, coding task, video interview)
No keys needed. Before the skills check, the candidate sees what is checked and what isn't, and gives consent. Then a camera check runs: face in view, one person, real camera, screens, microphone. The test starts in full screen.

During the skills check and coding task:
- **Blocked:** copying test text out, pasting or dragging text in, right-click. Copying and pasting inside the candidate's own code still works.
- **Paused until they come back:** leaving full screen or the test tab. If a browser can't do full screen at all, the candidate can continue without it, and the reviewer sees that.
- **Noted (camera, on the device):** no face for 4 s, more than one face, head turned away for 6 s, camera covered or dark.
- **Also noted:** about 5 s of talking, clicking outside the window, a large block of code appearing at once, the screenshot key, more than one screen, virtual camera software.
- **Photos:** a small one every 60 s and at each camera signal.
- **Deterrents:** a faint watermark with the candidate's name and ID, and question text that can't be selected.

During the video interview, the candidate's camera gets the same face checks, plus tab and window signals. There's no lockdown there.

**Where signals show up:** the reviewer's **Integrity signals** card (counts per step, photos, timeline), the interviewer's live panel, the audit log, and Ask Recorem AI.

**Ground rules:**
- Signals are things to ask about, never a penalty, and never an automatic decision.
- No emotion or expression analysis, and no automatic face recognition.
- Nothing is recorded.
- "I can't use a camera, or I need an adjustment" leads to the no-camera route (in the real product, a supervised partner-centre session).
- Face detection loads from a public CDN (jsdelivr and Google storage) the first time.

**What it can't stop:** a second device out of camera view, a hidden earpiece, or a well-prepared helper. The video interview's "explain your own work" questions are the main check for those.

### d) Railway (hosting)
The app is a normal Node server (`next start`) on one Railway service, plus a Railway Postgres database. `railway.json` in this folder sets the build, the start command, a health check on `/api/session` and **1 replica**.

1. **Put the code on GitHub** (private repo), from `demopp`. Commit and push are your call; I haven't done either.
2. **Railway → New project → Deploy from GitHub repo**, and pick the repo. If the repo holds more than this app, set **Root Directory** to the app folder in the service settings.
3. **Add the database:** in the project, **+ New → Database → PostgreSQL**.
4. **Variables:** in the app service → Variables, add:
   - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}` (a reference to the database service)
   - every key from `.env.example` that you have: `ANTHROPIC_API_KEY`, the three `ELEVENLABS_…` values, the three `LIVEKIT_…` values, optional `CALL_ALLOWLIST`
   - `DEMO_PASSCODE`, which is required to start or reset a session
   - `CLAUDE_EFFORT=low` if you want faster drafting on stage
5. **Public URL:** app service → Settings → Networking → **Generate Domain**. You get `https://<name>.up.railway.app`.
6. **Webhook (optional):** use `https://<name>.up.railway.app/api/webhooks/elevenlabs` in ElevenLabs.
7. **No custom domain for now** (decided 2026-12-09): use the Railway address `https://<name>.up.railway.app` for the demo. `demo.recorem.com` can be added later under Settings → Networking → Custom Domain, with a DNS change.

Why Railway suits the demo: the server stays running, so there are no function time limits (drafting can take a minute), no cold starts mid-demo, and the four devices always reach the same process.

**Before a client demo:** redeploys restart the server. Sessions survive because they're in Postgres, but don't deploy while a demo is running.

## 3. Running the demo (about 12 minutes)

| Device | Open |
|---|---|
| Laptop 1 (employer) | `/s/CODE/employer` |
| Laptop 2 (reviewer) | `/s/CODE/review` |
| iPad (test centre) | `/s/CODE/centre` |
| Mobile (candidate) | `/s/CODE/candidate` (scan the QR) |

1. **Laptop 1 → Draft with Recorem AI.**
   - The CNA description is already pasted. Click **Regenerate for this job** and watch Recorem AI draft it.
   - Open **Workflow builder** and drag "Auto-reject below score" onto the flow. It's blocked as a red line; click **Remove step**.
   - Switch the location to New York City to show the LL144 rule, then switch back.
   - Click **Publish**.
2. **Mobile:** pick the CNA job, fill in your name and allowlisted number, tick consent and click **Apply**. Ava calls within seconds. Laptop 1 → **Live calls** shows the timeline.
3. After the call, the transcript and Recorem AI's rubric score appear on Laptop 1 and Laptop 2. The phone shows the skills check. Answer 6 questions, then book "Today, in 15 minutes".
4. **iPad (Kiosk):** type the 6-letter booking code from the phone, take an ID photo and check in. The iPad switches to **Assessor**: tick each item, add a photo and submit.
5. **Laptop 2:** review the evidence (call, test, integrity signals, practical) and the AI's recommendation, then click **Advance**.
6. **Mobile** shows the verified record and feedback. **Laptop 1 → Verified records → Make offer.** The offer appears on the phone.

**Reset** (session page) puts everything back to the start for the next run. Sample candidates are labelled "sample" and are fictional.

## 4. Notes and limits
- **Live transcript during a real call:** the app polls ElevenLabs every ~2.5 s and shows whatever transcript the API returns while the call is in progress. If ElevenLabs only fills it at the end, the full transcript appears as soon as the call ends. This is unverified until the first real call.
- **The rules are illustrative, not legal advice** (Texas, NYC LL144, Fair Chance, ADA). The screen says so.
- **Photos** are shrunk to about 30 KB and kept in the session state. Reset clears them.
- **Polling, not websockets:** each device polls every second. That's simple and reliable through any network, and 4 devices is about 4 requests a second.

## 5. Enhanced features (v2)
- **Presenter screen** (`/s/CODE/present`, button on the session page): for a projector or TV. It shows the 7-step journey lighting up as it happens, the live call transcript with an interview-coverage meter, scores, and the audit log. A big QR code lets the audience scan and apply.
- **Live toasts on every device:** when something happens on another device (new applicant, call ended, scored, booked, decided), a notification slides in. The speaker icon (bottom right) turns on a soft chime.
- **Live interview coverage:** during a call, Laptop 1 and the presenter screen show which rubric areas Ava has covered. It's estimated from Ava's turns, so follow-up questions can make it run ahead.
- **Coding task for the Backend Engineer:** after the 3 questions, the candidate fixes a real pagination bug. Tests run in their browser in a sandboxed worker with a 2-second limit. The reviewer sees the code, tests passed, test runs and paste events.
- **Ask Recorem AI (reviewer):** questions about one candidate, answered only from that candidate's evidence. It refuses to speculate about personal characteristics and never decides. Questions and answers go in the audit log.
- **Insights and fairness (Laptop 1):** pipeline by job, median time from applying to the call, how often human decisions matched the AI's advice, "0 rejected by AI", and a language-group fairness monitor (four-fifths ratio) with a minimum group size (5 per group) before any ratio shows. The sample candidates are balanced (English 5/6, Spanish 4/5 advised advance, ratio 0.96), so no flag shows. Any ratio under 0.80 would be flagged for a person to investigate.

## 6. Builder, demo library and autopilot (v3)
- **Drag-and-drop workflow builder** (Laptop 1 → Workflow builder). Drag steps from the palette onto the flow, or drag steps to reorder. This works with a mouse and with touch on an iPad. Click a step to set:
  - its pass mark;
  - what happens below the pass mark: human review, or "reject automatically", which is blocked as a red line;
  - the time allowed to complete it;
  - who does it.
  Problem steps turn red. The funnel updates as you change the pass mark. You can also undo, and start from any of the four templates.
- **Demo library** (session page): 8 ready-made demos. Starting one resets the session to that demo's starting state and shows its script:
  - Full journey
  - Bilingual
  - Licensed trades
  - Software engineer
  - Compliance guardrails (the CNA job set in NYC with 3 problems built in)
  - Integrity (a ready-made candidate with tab-switch and paste signals)
  - Hiring day at scale (30 simulated applicants)
  - Solo presenter (one simulated candidate, for when no volunteer phone is available)
- **Script drawer**: the "Script" button at the bottom left of each device lists only that device's steps and what to say. Only the presenter sees it.
- **Simulated applicants** (session page): choose how many and how often. They never get real calls, never use the paid AI, and stop at every human decision. Each one is marked "sim".
- **"I'd rather talk to a person"** on the candidate's call screen. The request is logged, and a "Wants a person" chip appears for the employer and the reviewer.

What you need to provide is in `NEEDS-FROM-YOU.md`.
