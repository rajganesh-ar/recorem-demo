# What I need from you to run the live demo

Everything works without any of this, in simulated mode, and the screens label what is simulated. Each item below turns one part live. I never create accounts, add payment methods or handle card details: those are yours.

## Must have (for a client demo on Railway)

| # | What | Where | What to send back or set | Cost (rough) |
|---|---|---|---|---|
| 1 | **GitHub private repo** with the `demo/app` folder | github.com | Tell me when it's there, or ask me to commit locally first | Free |
| 2 | **Railway account and project** from that repo | railway.com | Nothing to send; set the variables below in Railway | Hobby plan about $5/month + usage |
| 3 | **Railway PostgreSQL** in the same project | Railway → + New → Database | Set `DATABASE_URL = ${{Postgres.DATABASE_URL}}` on the app | Included in usage |
| 4 | **Demo passcode** | You choose | Set `DEMO_PASSCODE` (stops strangers resetting a session) | Free |
| 5 | **Anthropic API key** (powers "Recorem AI") | console.anthropic.com | Set `ANTHROPIC_API_KEY`; optional `CLAUDE_EFFORT=low` for faster drafting | About $0.10–0.50 per full demo run |

## For the real phone call (the "wow" moment)

| # | What | Where | What to set | Cost (rough) |
|---|---|---|---|---|
| 6 | **Twilio free trial + one voice number** | twilio.com | Free trial works on the $10 budget: calls only go to numbers verified in Twilio (max 5), only within your sign-up country, with a short "trial account" message first | $0 on trial |
| 7 | **ElevenLabs Starter, Agents** | elevenlabs.io | Create agent "Ava"; Security tab → allow overrides for System prompt, First message, Language; add Spanish | About $6/month, 75 min (about 10 demo calls) |
| 8 | **Import the Twilio number into ElevenLabs** and assign it to Ava | ElevenLabs → Phone numbers | `ELEVENLABS_API_KEY`, `ELEVENLABS_AGENT_ID`, `ELEVENLABS_PHONE_NUMBER_ID` | – |
| 9 | **Real calls in a meeting** | Session page → "Real calls for this session" → Turn on (asks for the demo passcode) | Optional `CALL_ALLOWLIST` for numbers that should always get real calls | – |
| 9b | **Incoming calls** (the client phones Ava) | Session page → Incoming calls → Turn on → Copy address. Then ElevenLabs: paste it in Agents settings and turn on the webhook for Ava (SETUP.md, c1) | – | Same per-minute cost as other calls |
| 10 | Optional webhook | ElevenLabs → post-call webhook `https://<name>.up.railway.app/api/webhooks/elevenlabs` | `ELEVENLABS_WEBHOOK_SECRET` | – |

## For the video interview step

| # | What | Where | What to set | Cost (rough) |
|---|---|---|---|---|
| 11 | **LiveKit Cloud project** (powers "Recorem Video") | cloud.livekit.io → Settings → Keys | `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` in Railway | Free tier for demos |

Without it, the video step runs as simulated video, and everything else in it still works.

## Client meeting flow: the client enters their number and gets a call

1. Before the meeting: start the demo, then on the session page turn on **Real calls for this session** (asks for your demo passcode). It turns off by itself after 2 hours.
2. On a Twilio trial only: in the Twilio console, **Phone Numbers → Verified Caller IDs → Add**, type the client's number, and the client reads out (or types) the code Twilio texts them. About a minute. The client must be in your Twilio sign-up country. Remove old numbers afterwards (5 maximum).
3. The client scans the candidate QR code, picks the job, types their number, ticks consent and applies. Ava calls within seconds.

Upgrading Twilio later removes step 2 and the country limit.

## Client meeting flow: the client phones Ava

Use this when outgoing calls aren't available. Do item 9b first.

1. Publish the job, then turn on **Incoming calls** on the session page.
2. The client scans the candidate QR code, picks the job, chooses **I'll phone Ava**, types their number and ticks consent.
3. They check the role and company, tick the box, and the number appears.
4. They phone from the same phone and tell Ava the role and company. If both match, the interview starts.

## Decisions only you can make

1. **Who are the demo volunteers?** Each needs to agree to an AI call that is recorded. Add their numbers to item 9.
2. **Which demos to show which client.** The session page has a demo library (11 demos). Suggested defaults:
   - First meeting: "Full journey" (12 min).
   - Logistics clients: "Bilingual hiring" (8 min).
   - Legal, HR or enterprise buyers: "Compliance guardrails" (6 min).
   - No volunteer phone available: "Solo presenter" (7 min).
3. **Sample employer names.** The demo uses fictional employers (Sunrise Care Center, Pecan Grove Electric, Kestrel Logistics, Brightpath Software). Tell me if a client should see their own name on a job; I'll only add it with their OK.
4. **Commit and push.** Nothing is committed yet. Say the word and I'll make the first commit locally; pushing to GitHub is your step or your explicit go-ahead.
5. **Custom domain:** not now (decided 9 Dec). The Railway address is used.

## Hardware on the day

- Laptop 1 (employer), Laptop 2 (reviewer), an iPad (test centre, camera allowed in the browser), a phone (candidate), and optionally a TV or projector for the presenter screen.
- One reliable network. A phone hotspot is a good backup: every device only needs internet access to the Railway address.
- The volunteer's phone must be able to receive a call from a US number.

## Check before each client demo (10 minutes)

1. Open the Railway address; the landing page should show "Saved demo sessions: Postgres", "Recorem AI: Live" and "Phone interview: Real calls".
2. Start the chosen demo from the session page, then open the four devices from the QR codes.
3. Make one test call to your own allowlisted number.
4. Don't redeploy on Railway during the demo.
