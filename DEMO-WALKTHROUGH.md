# Recorem live demo: four-device walkthrough

**Devices:** Laptop 1, Laptop 2, iPad, mobile phone
**Live site:** https://recorem-demo-production.up.railway.app
**Updated:** 16 Dec 2026 (manual editing added)

There are two demos. Pick one per meeting, or run Demo A and then show Demo B's test-centre step.

| | Demo A: tech hire with lockdown, video and co-pilot | Demo B: care worker hired in one sitting |
|---|---|---|
| Length | About 15 minutes | About 12 minutes |
| Best for | Tech employers and staffing firms worried about fake candidates and interview-help tools | Healthcare, trades, logistics and first meetings |
| In the demo library | "Tech hire with lockdown, video interview and co-pilot" | "Full journey: care worker hired in one sitting" |

---

## 1. Who holds which device

| Device | Demo A | Demo B |
|---|---|---|
| **Mobile** | Candidate: applies, takes Ava's call, gets notifications | Candidate: applies, takes Ava's call, skills check, books the practical |
| **Laptop 2** (must be **Windows** for Demo A) | The candidate's laptop: Recorem Secure, skills check, coding task, video interview | Review console |
| **iPad** (hold in **landscape**) | Interviewer: Test centre → **Interviews** tab → video interview with the co-pilot | Test centre: kiosk check-in, then the assessor's checklist |
| **Laptop 1** | Employer console in one tab, Review console in a second tab. Optional third tab: presenter screen on a TV | Employer console. Optional: presenter screen on a TV |

**Every screen shows a live strip under the header:**
- which screens are connected (green);
- what is happening right now ("Ava is interviewing Sam by phone", "Sam's PC is locked by Recorem Secure", "Video interview live");
- the latest event.

Use the strip to show the client that the devices are talking to each other.

---

## 2. The day before

1. **Deploy.** Confirm the latest version is live: open the site and check that the Employer console has a row of numbers above the jobs table.
2. **Start a session.**
   - Open the live site and click **Start demo session**. You type the demo passcode; nobody else should.
   - Note the 4-letter session code (for example `K7QD`).
3. **Real calls (optional).**
   - On the session page, click **Turn on** under "Real calls for this session". It needs the passcode and lasts 2 hours.
   - Only consenting volunteers should give their number, and Ava tells them she is an AI and that the call is recorded.
   - Test a call to the volunteer's own number first. On 22 Dec 2026 Twilio refused a US number ("Account not allowed to call"); check the Primary Customer Profile in Twilio's Trust Hub. A recent call to an Indian number stayed at "dialling"; if your volunteer is in India, plan on the simulated call (section 6).
   - **Or let the client phone Ava.** Click **Turn on** under "Incoming calls" (one-time setup: SETUP.md, c1). The candidate confirms the role and company on their phone, then sees the number. Phone it yourself once before the meeting.
4. **Laptop 2 (Demo A):**
   - Download Recorem Secure from the candidate page ("Download Recorem Secure for Windows").
   - Run it once now. Windows warns because the app isn't signed yet: choose **More info**, then **Run anyway**, so the warning doesn't appear in front of the client.
   - Close AI assistant apps, WhatsApp, Teams, Zoom and similar apps before the meeting, or the app will offer to close them (that's fine to show, but save your work first).
   - Allow the camera and microphone in Chrome or Edge for the site.
5. **iPad:**
   - Open the session's iPad link in Safari and allow the camera and microphone.
   - Turn off auto-lock for the meeting.
6. **Phone:** open the candidate link and add it to the home screen if you like. Turn the volume up for the call.
7. **Rehearse once,** end to end, with the real devices. Then click **Reset demo** on the session page.

## 3. Thirty minutes before

1. On Laptop 1, open the session page (`/s/CODE`). Under **Demo library**, click **Start this demo** on the one you're running. That resets the session; the 23 fictional sample candidates come back.
2. **Open each device's link.** The session page shows a QR code for each device. Scan it with the phone and iPad; open the links on the laptops.
   - Laptop 1: `/s/CODE/employer`, plus a second tab `/s/CODE/review` for Demo A.
   - Laptop 2: `/s/CODE/candidate` (Demo A) or `/s/CODE/review` (Demo B).
   - iPad: `/s/CODE/centre`.
   - Phone: `/s/CODE/candidate`.
3. **Check the live strip** on Laptop 1: Employer, Reviewer, Candidate and Test centre should all be green.
4. **For a busier, "live" feel (optional):**
   - On the session page, set **Simulated applicants** to about 10 candidates, one every 20 seconds, then **Start**.
   - They apply, get simulated calls, take tests (most clean, some with integrity signals) and, for the engineer job, a video interview with Ava.
   - They are labelled "simulated", never get real calls, and always stop at a human decision.
5. **Each screen has a Script button** (bottom left) with only that device's steps. Only you see it.
6. **Turn on the chime** (speaker icon, bottom right) on Laptop 1 if you want a sound with each live event.

---

## 4. Demo A: tech hire with lockdown, video interview and co-pilot (about 15 minutes)

| Time | Device | Do | Say |
|---|---|---|---|
| 0:00 | Laptop 1 (Employer) | Point at the live strip and the numbers row. Open **Insights and fairness**: pipeline by job, fairness by language, integrity summary, who ran the interviews. | "This is a hiring week across four jobs. Every number on this screen updates live while we run the demo." |
| 1:30 | Mobile | **Backend Engineer** → name, number → tick consent → **Apply**. | "No CV. One minute. Consent comes first, and the box starts unticked." |
| 2:30 | Mobile | Answer Ava's call. If real calls are off, the call runs as a simulation on screen. | "Ava says she's an AI and that the call is recorded. She asks about systems the candidate built, the hardest bug, rate limiting, and reviewing AI-written code." |
| 3:00 | Laptop 1 (Employer) | **Live calls**: the transcript and the coverage list fill in as they talk. | "Every score is backed by a quote from the candidate. Recorem AI scores; a person decides." |
| 6:00 | Laptop 2 (candidate) | Open the candidate link → type the last 4 digits of the phone number → **Continue** → on "Before you start", click **Get a code for the desktop app**. Open Recorem Secure, type the code, click **Continue**. | "For high-stakes steps we lock the PC. The candidate sees exactly what we check." |
| 7:00 | Laptop 2 | The app lists apps to close (interview-help, AI, remote control, screen sharing, messaging). Click **Close them for me**, then **Lock this PC and start**. | "Tools like Parakeet or Cluely hide from screen sharing. The app finds windows that hide from capture, so a renamed tool is still caught if it hides." |
| 8:00 | Laptop 2 | Tick consent for the camera checks. Take the skills check, then fix `paginate()` and run the tests. Try **Alt+Tab** (nothing happens). Open Task Manager (Ctrl+Shift+Esc) and start WhatsApp: the test pauses until it's closed. | "Real code and real tests. Blocked keys and apps opened mid-test are recorded as signals, not penalties." |
| 10:00 | Laptop 1 (Review tab) | The candidate is at the top of the queue with a **live** chip, and a red dot when a new signal arrives. Open **Integrity signals**: the PC name, apps closed first, blocked keys. | "Signals, not verdicts. Nobody is rejected by a machine. The reviewer can ask the candidate about anything here." |
| 11:00 | Laptop 2 | Click **Leave secure mode** → **Leave**. Book **Video call with a senior engineer**, take the two identity photos, then **Join video interview**. | "Same person on the phone, in the test and on video. That's the identity chain." |
| 11:30 | Mobile | The phone shows "Your interviewer has joined" when the iPad joins. | "The candidate always knows what's happening." |
| 11:30 | iPad (landscape) | **Interviews** tab → the candidate shows "waiting in the room" → **Join as interviewer**. Do the **same-person check** (selfie against live video). Ask two of the co-pilot's suggested questions. Mark the scorecard and submit. | "The co-pilot tracks which topics are covered and suggests follow-ups on the candidate's own code. It never judges personality, emotion or accent, and never accuses anyone." |
| 13:30 | Laptop 1 (Review tab) | Read the evidence: interview quotes, skills check, code, video transcript, signals. Optionally **Ask Recorem AI**: "Do the integrity signals change anything?" Then **Advance to employer**. | "A named person decides, with all the evidence side by side. The AI only recommends." |
| 14:30 | Laptop 1 (Employer tab) | **Verified records** → **Make offer**. | — |
| 14:45 | Mobile | The offer notification arrives. | "The candidate owns a verified record they can take to their next job." |

**Show if asked:** open the sample candidate **Ethan Walsh** in the Review console.
- His record has tab switches, blocked pastes and a large pasted block, plus a video interview where he explained his own code.
- The saved "Ask Recorem AI" answer weighs both, and suggests a short live follow-up rather than a rejection.

## 5. Demo B: care worker hired in one sitting (about 12 minutes)

Use the session page's script for "Full journey". In short:

1. **Laptop 1 (Employer):** **Draft with Recorem AI** → **Regenerate** for the CNA job. In the **Workflow builder**, drag "Auto-reject below score" in and show that it's refused. **Publish.**
2. **Mobile:** apply to Certified Nursing Assistant, take Ava's call, then take the six-question skills check. Book "Today, in 15 minutes".
3. **iPad (Kiosk):** type the booking code, take the photo, check in. Switch to **Assessor**, tick what you observe, and submit.
   - The phone shows "Checked in", then "Result recorded".
4. **Laptop 2 (Review):** read the evidence, then **Advance to employer**.
5. **Laptop 1:** **Verified records** → **Make offer**. The phone shows the offer.

To show bilingual hiring: apply to the Warehouse Associate job in Spanish (**Español**). In Insights, the fairness monitor compares English and Spanish outcomes.

---

## 5a. Demo for Mint Parkway: ESP32 internship phone interview (about 18 minutes, 12 of them on the phone)

You need the client's phone and Laptop 1. Do the one-time incoming-call setup first (SETUP.md, c1).

**Start it:** session page → Demo library → **Mint Parkway: ESP32 internship phone interview** → **Start this demo** (passcode). This clears the session, publishes their job and turns on incoming calls for 8 hours.

| Do | Say |
|---|---|
| Employer console → **Interview and assessment**. Show the 15 questions. | "This is your ESP32 internship. Every candidate gets the same 15 questions, and you can change any of them." |
| **Live calls** → open **Alex Moreno**, then **Jamie Ford**. | "These two are made up, to show a strong interview next to one that needs a closer look." |
| The client scans the Mobile code, taps the job, enters their name and number, and ticks consent. | "Play the candidate yourself. Nobody is recorded without agreeing first." |
| They check the role and company, tick the box, and the number appears. | "They confirm what they're calling about before they get the number." |
| They phone and say: "the ESP32 internship at Mint Parkway". | "If the role or company is wrong, she doesn't start." |
| **Live calls**: follow the call. Then show the score and the quotes. | "Each score is backed by the caller's own words. Recorem AI recommends; it never rejects anyone." |
| The client does the three-question skills check on their phone. | "Three real situations: a bouncing button, telling boards apart, and a board that goes quiet." |
| Review console: open the client's record. | "A named person decides, and pay is discussed at the final interview." |

**If the call doesn't work:** session page → **Incoming calls** → **Turn off**. On the phone, tap **Start over** and apply again: a simulated ESP32 call plays on screen. Say that it's simulated, and that its score is for the scripted answers, not the person's own.

**Be careful with two things:**

- Use this with the client playing the candidate, not with real applicants yet. New York City's Local Law 144 generally requires a bias audit and 10 business days' notice before an AI score is used in hiring. The green ticks in the workflow builder only check that the steps are there; they don't prove the audit or notice was done.
- The demo library shows Mint Parkway's name. Don't show that part of the session page to other clients.

---

## 5b. Optional: the employer stays in control (about 3 minutes, Laptop 1)

Use this when a client asks "can we write our own questions?" or "what if we don't want AI to design the job?". It fits after the first step of either demo.

| Do | Say |
|---|---|
| **Jobs** → **Create a job by hand**. Type a title, employer, pay and a one-line description. Include a phrase like "young, energetic" on purpose. | "Everything can be done by hand. The AI is optional." |
| **Verify with Recorem AI**. It saves first, then lists what to fix: biased wording ("young, energetic"), a missing pay range, a thin description. | "Recorem AI checks your work against fairness rules and plain English. It flags; you decide." |
| **Suggest with Recorem AI** → **Use in the form** → **Save changes**. | "It can also draft wording, but nothing changes until you accept it." |
| **Workflow builder**: a starter workflow is already there. **Suggest with Recorem AI** → add one or two steps. Drag "Auto-reject below score" in to show it's refused. | "You build the workflow; the red lines can't be switched off." |
| **Interview and assessment** → **Suggest with Recorem AI** on both sides → **Add** a few. Then **Edit by hand**: reword a question, mark the right answer, delete one, **Save changes**. **Verify with Recorem AI** again. | "Write questions yourself, take AI suggestions, or mix both. Every change is logged with who made it." |
| **Publish**. It's refused until there's at least one interview question and one skills question. | — |

All four parts (job details, workflow, phone interview, skills check) have **Suggest** and **Verify** buttons. In the simulated mode, suggestions come from templates and the checks are Recorem's built-in rules. With Recorem AI connected, it also writes new suggestions and adds its own review.

---

## 6. If something goes wrong

| Problem | What to do |
|---|---|
| Real call doesn't ring, stays at "dialling", or shows "Call failed" | On the session page, **Turn off** real calls. On the phone, tap **Start over** and apply again: the call now runs as a simulation on screen. Say: "Here we use a simulated call; the real one works the same way." |
| Ava says she can't find a confirmed role | The caller hasn't confirmed on the page, the 30 minutes ran out, or they're phoning from another number. On the phone, confirm the role and company again and call from the number typed there. |
| Ava says "How can I help?" or the incoming call drops | ElevenLabs isn't reaching the app. Check the webhook address and the Security switch (SETUP.md, c1). |
| The phone has no signal | Apply from Laptop 2 instead and skip the phone call steps. |
| Windows blocks Recorem Secure | **More info** → **Run anyway**. If the PC is locked down by company policy, skip the app: the browser version still runs full screen and blocks copy and paste. |
| The camera doesn't work in the test | Click **I can't use a camera, or I need an adjustment**. Show that this route never counts against the candidate. |
| The video call doesn't connect | Book **AI video interview with Ava (start now)** instead; it runs in one browser. Or show the sample candidate **Anjali Raman** (human video with the co-pilot) or **Mei Chen** (Ava video) in the Review console. |
| A device shows "Connection lost, retrying…" | Wait a few seconds; it reconnects by itself. If not, reload the page. Nothing is lost. |
| You need to start again | Session page → **Restart** on the current demo (passcode). Every device follows within a second; on the phone, tap **Start over**. |
| The live strip shows a screen as grey | That screen isn't open, or the device is asleep. Open its link again. |

## 7. What to say honestly

- **The sample candidates are fictional.** They're labelled "sample". The employers are fictional too.
- **No system catches all cheating.** Integrity findings are signals for a person, never verdicts. They never change a score or reject anyone.
- **What Recorem Secure can't see:** a phone, a second laptop or an earpiece; Parakeet also has a phone mode. The video interview, where candidates explain their own code, covers that. Ctrl+Alt+Del can't be blocked by any app; using it is recorded.
- **No emotion recognition.** The co-pilot doesn't judge personality, emotion, accent or honesty.
- **The demo flags "looking away"** (a head turn) as a signal. The plan says the real product won't use that on its own in its first release (plan M53).
- **The Windows app isn't signed yet,** so Windows shows a warning on first run. Windows only for now; a Mac version is planned.
- **The AI is "Recorem AI".** Don't claim it is trained on Recorem's own data yet.

## 8. Automated check before a meeting

Runs every journey (care, Spanish, tech with lockdown and video, Ava video, manual job, simulated applicants) against the live site. It uses fictional 555 numbers, so no real calls go out. Set your passcode in your own terminal first.

```powershell
$env:DEMO_PASSCODE = "<your passcode>"
node scripts/e2e.js https://recorem-demo-production.up.railway.app
```

## 9. After the meeting

1. Session page → **Turn off** real calls and incoming calls if you turned them on.
2. **Reset demo**, so the next viewer doesn't see your volunteers' names.
3. On Laptop 2, close Recorem Secure (**Leave secure mode**) if it's still open.
