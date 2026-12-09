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
| 6 | **Twilio account + one US voice number** | twilio.com | Turn on geo permissions for any non-US numbers you'll call (India, UAE, Singapore) | About $1.15/month + about $0.014/min |
| 7 | **ElevenLabs account, Agents** | elevenlabs.io | Create agent "Ava"; Security tab → allow overrides for System prompt, First message, Language; add Spanish | Creator plan or higher; about $0.08–0.10/min |
| 8 | **Import the Twilio number into ElevenLabs** and assign it to Ava | ElevenLabs → Phone numbers | `ELEVENLABS_API_KEY`, `ELEVENLABS_AGENT_ID`, `ELEVENLABS_PHONE_NUMBER_ID` | – |
| 9 | **Call allowlist**: phone numbers of people who agreed to take a demo call | You | `CALL_ALLOWLIST=+1…,+971…` (E.164, comma-separated). Everyone else gets the simulated call | – |
| 10 | Optional webhook | ElevenLabs → post-call webhook `https://<name>.up.railway.app/api/webhooks/elevenlabs` | `ELEVENLABS_WEBHOOK_SECRET` | – |

## Decisions only you can make

1. **Who are the demo volunteers?** Each needs to agree to an AI call that is recorded. Add their numbers to item 9.
2. **Which demos to show which client.** The session page has a demo library (8 demos). Suggested defaults:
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
