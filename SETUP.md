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

### c1) Incoming calls: the candidate phones Ava

No outgoing call is made, so Twilio's limits on outgoing calls don't apply. Set it up once:

1. On the session page, turn on **Incoming calls** (passcode, auto-off after 2 hours), then click **Copy address**. Keep the address private: it contains a key.
2. In ElevenLabs, open **Agents → Settings** and paste the address as the **conversation initiation webhook**.
3. Open the agent "Ava" → **Security** tab → turn on **Fetch initiation client data from a webhook**. Keep the overrides for System prompt, First message and Language on.
4. Check that the phone number is assigned to Ava (Phone numbers).
5. Phone the number from your own phone, first without confirming a role (Ava should ask you to confirm on the page), then after confirming one.

The address stays the same until `ELEVENLABS_API_KEY` or the domain changes. After either, copy it again.

How it decides who gets an interview:

| Caller | What happens |
|---|---|
| Confirmed the role and company on the candidate page, phones from the number they entered | Ava asks which role and company they're calling about. If both match, she asks for their agreement and starts. |
| Confirmed, but the number is hidden or different, and nobody else is waiting to phone | Same, and Ava also checks their first name. She doesn't reveal the role, company or name. |
| Hasn't confirmed, or the number is hidden and several people are waiting | No interview and no record. Ava asks them to confirm on the page first. |
| Names a different role or company | No interview. Nothing is scored, the transcript isn't kept in Recorem, and they must confirm again. |
| Says no to the AI or to recording | Same as above. ElevenLabs may still hold its own recording; delete it there. |
| Incoming calls are off | Ava says no interview is open. |

A confirmation lasts 30 minutes. It's cancelled if the role or company is edited, or the job is unpublished. Someone who has finished the interview can't phone again to replace it. The rules are in `lib/callin.ts` and `startInboundCall` in `lib/engine.ts`.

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

### c2b) Two AIs in the video step
Software and AI/ML candidates choose how to do the video interview when they book:

**1. "AI video interview with Ava (start now)": Ava runs the interview.**
- The candidate takes the identity photos, then talks with Ava in the browser. Their camera and the integrity checks stay on.
- Ava asks the five "explain your own work" questions. She adds up to two follow-ups that go deeper into each answer, and never hints, judges or accuses.
- When it ends, Recorem AI scores the transcript against those questions. The reviewer sees the score, the transcript and the integrity signals, and decides.
- Uses the same ElevenLabs agent as the phone call (`ELEVENLABS_API_KEY`, `ELEVENLABS_AGENT_ID`). No phone number is involved, and the overrides you already enabled are enough.
- Without the voice keys, Ava is simulated: the browser reads her questions aloud and captions the answers.

**2. "Video call with a senior engineer": a person interviews, and Recorem AI assists.**
- Both sides have **live captions** (on by default). These use the browser's built-in speech recognition in Chrome, Edge or Safari.
- The interviewer's **Recorem AI assistant** panel updates about every 25 seconds as the transcript grows. It shows:
  - which planned questions are covered;
  - 2–3 suggested next questions;
  - "worth checking" items, where something said now doesn't match the earlier answers or code.
- It never judges personality, emotion or accent, and never recommends hiring or rejecting.

The candidate's consent text names whichever of the two applies.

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

### c4) Recorem Secure: the Windows lockdown app (demo)
The folder `secure-app/` is a small Windows desktop app built with Tauri and Rust. It locks the PC for the skills check and coding task.

**Flow:**
1. On the pre-test screen, the candidate clicks **Get a code for the desktop app** and sees a code like `MMR5-K7Q2XB`.
2. They open Recorem Secure and type the code. The app pairs with the session, checks the PC, and asks them to close anything flagged. It can close those apps for them.
3. They click **Lock this PC and start**. The app goes full screen and loads the same test inside its window.

**While locked:**
- **Blocked:** the Windows key, Alt+Tab, Alt+Esc, Ctrl+Esc, Alt+F4 and Print Screen. Ctrl+Alt+Del can't be blocked by any app.
- **Protected:** the app's own window is hidden from screen capture, so a helper on a screen share sees nothing, and the clipboard is cleared.
- **Pauses the test:** a flagged program starting mid-test. It stays paused until that program is closed.
- **Noted for the reviewer:** focus loss, blocked keys and leaving secure mode. These appear on the **Integrity signals** card, with the PC name and what was closed first.

**What it checks, every 3 s:**
- programs by name: live interview-answer tools (Parakeet, Final Round, Interview Coder, Cluely, LockedIn and others), AI assistants, remote-control tools, and screen-share, recording and messaging apps;
- **windows hidden from screen capture**, which is how live-answer overlays avoid being seen;
- remote desktop sessions, virtual machines, extra monitors and active virtual audio devices.

**Build it** (Rust, Node and Visual Studio C++ tools are installed on this PC):
```powershell
cd secure-app
npm install
npm run build
```
The installer appears in `secure-app/src-tauri/target/release/bundle/nsis/`. If the installer step fails to download its tool from GitHub, the app still works on its own: `secure-app/src-tauri/target/release/recorem-secure.exe` (Windows 10/11 already has the WebView2 it needs). `recorem-secure.exe --scan` prints the PC check without locking anything. Use `npm run dev` to run it without installing. Under **Server** on the first screen you can point it at `http://localhost:3100` for local testing.

**Limits (say these honestly in demos):**
- It can't see a phone or a second laptop, including Parakeet's phone mode. The camera and the "explain your own work" interview cover that.
- A renamed tool is still caught if it hides its window from capture, but not otherwise.
- It isn't code-signed, so Windows SmartScreen warns on install. Signing (Azure Trusted Signing, about $10 a month) is yours to set up.
- Windows only for now. A Mac version needs different system permissions.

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

## 7. One system: jobs, live interviews, review and careers pages

| Address | Who it's for |
|---|---|
| `/app` | Employers and Recorem's team. The whole portal. |
| `/careers` | Everyone looking for work. `/careers/<employer>` is one employer's own page, and what gets embedded on their site. |
| `/j/<code>` | Short link and QR code for one job. |
| `/me/<code>` | One candidate's private page: progress, interview with Ava, skills check, messages, interview times, offer. |
| `/me/verified/<code>` | The evidence behind a "Verified by Recorem" badge. Only there while the candidate keeps it on. |
| `/s` | The earlier phone and test centre walkthrough. |

### a) The flow
1. **The employer creates the job.** Pick a ready-made role or paste a description. The portal writes the description, hiring plan, interview questions and work scenarios, then always shows the next step.
2. **They publish and share it:** link, QR code, poster, post text, website embed, job feed.
3. **People apply and talk to Ava,** any number at the same time. Every CV gets a summary. The Live room shows everyone at once, with a big-screen mode for events.
4. **Recorem only reviews.** The review desk checks the evidence and passes people on as verified, or with a question. Recorem's team can't make offers, set interview times or turn people down.
5. **The employer decides:** interview times, offer, or a kind no with a reason and optional feedback.

### b) Who can sign in
- **Recorem's team** uses `DEMO_PASSCODE`. On a hosted server without it, `/app` stays closed. On your own PC it opens without one. The box at the top right shows the portal as any employer sees it.
- **An employer** uses its own access code: Connectors, pick the employer, "Make an access code". They sign in at `/app#signin` and see only their own jobs and people. A new code signs out everyone using the old one.

### c) Settings
| Setting | What it does |
|---|---|
| `ANTHROPIC_API_KEY` | Written descriptions, CV summaries, follow-up questions, interview scoring, fuller answers from Ava. Without it, all of these fall back to built-in rules, and the interview shows how much was covered instead of an AI score. |
| `ELEVENLABS_API_KEY` | Live voice. Without it, Ava uses the browser's own voice (Chrome or Edge), and candidates can always type. |
| `ELEVENLABS_VOICE_ID` | Optional. Without it she uses the phone agent's voice (`ELEVENLABS_AGENT_ID`), then a standard one. |
| `VOICE_TTS_MODEL`, `VOICE_STT_MODEL` | Optional. Default `eleven_flash_v2_5` (quickest) and `scribe_v3_live`. |
| `VOICE_DAILY_CHARS` | Optional. Most characters Ava may speak in a day, default 100000. Counted per running server. |
| `TALENT_DATA_DIR` | Optional. Where data is kept when there is no `DATABASE_URL`. Default `.data/talent`. |
| `NEXT_DIST` | Optional. Another folder for the built app, so two copies can run on one PC. |
| `TALENT_ALLOW_LOCAL_HOOKS` | Tests only. Never set it on a hosted server. |

The ElevenLabs key needs access to Text to Speech and Speech to Text. Put keys in `.env.local` on your PC, or in Railway's Variables. Never in the code.

**Phones and the microphone:** browsers only allow the microphone on `https` addresses or on the PC itself. On your office Wi-Fi, phones can apply and type their answers. Speaking from a phone needs the hosted address.

### d) What leaves the server
- With an AI key: interview answers, CV text and questions to Ava go to the AI service. Names, contacts and birth dates are removed from CV reviews and training files first.
- With a voice key: microphone audio and the words Ava speaks go to ElevenLabs. She stops listening after 90 quiet seconds.

### e) Rules built in
- A person makes every hiring decision. Nothing rejects anyone by itself, Ava refuses to move people, and turning someone down needs a job-related reason.
- Names, age, gender and address never affect a match score.
- Candidates can ask for a person at any time. It never counts against them.
- CVs are used for training only when the person opted in.
- Only made-up people can have a simulated interview, and they are marked "simulated" everywhere.

### f) Bringing CVs in
Small batches: Talent pool, "Add CVs". Large folders, with the server running:
```
npx tsx scripts/import-cvs.ts http://localhost:3100 <extracted.jsonl> <folder> "<who confirmed the opt-in, and when>"
```

### g) Sample activity
The settings button at the top right loads five made-up employers and about 260 made-up people across healthcare, trades, hospitality, logistics, manufacturing and technology. They are marked everywhere and come off in one click. Real people are never touched.

### h) Limits
- Runs on **one** server process. Don't scale the Railway service past one replica.
- Connectors that work: careers embed, link, webhooks (Slack, Zapier, Make, n8n), candidate API, XML and JSON job feeds, CSV. Not built: Greenhouse, Bullhorn, Zoho Recruit, Naukri, LinkedIn, WhatsApp.
- Emails and texts aren't sent. Candidates keep their private link, and messages show on their page.

### i) Tests
Each needs its own server with an empty `TALENT_DATA_DIR`; the first lines of each file say how to start it: `scripts/flow-test.mjs` (the whole journey with five people at once), `scripts/talent-test.mjs`, `scripts/e2e.js`, `scripts/talent-ai-test.mjs`, `scripts/talent-voice-test.mjs`. The last two use stand-ins, so they check the wiring, not the quality of the real AI or voice.
