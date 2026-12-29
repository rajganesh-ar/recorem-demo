/*
 * Interview questions, skills-check scenarios and hands-on tasks for every industry. A job gets a sensible plan from here
 * straight away; Recorem AI can then tailor it, and the employer can change every word.
 * "say" is an example answer. It's only ever used by simulated applicants, never to score a real one.
 */
import { SKILL_Q } from "./skill-questions";
export interface Comp { name: string; q: string; look: string; say: string }
export type Mcq = [prompt: string, options: [string, string, string, string], answer: number, competency: string, why: string];
export interface Bank { comps: Comp[]; mcq: Mcq[]; hands: { title: string; list: string[] } }

export const START: Comp = { name: "Availability", q: "When could you start, and which hours or shifts suit you?", look: "Gives a clear start date, notice period and working hours", say: "I can start in two weeks, that is my notice period. Day shifts suit me best, and I can do one weekend a month." };
export const TEAM: Comp = { name: "Working with others", q: "Tell me about a time a colleague needed your help. What did you do?", look: "Gives a real example, explains what they did and how it ended", say: "Last month a colleague was behind before a deadline. I finished my own part, took over two of his tasks and we handed it in on time." };
/** For any must-have skill. */
const HELD = /\b(certificat\w*|certified|licen[cs]e\w*|registration|diploma|degree|permit|card)\b/i;
/** For office and technical jobs, where nobody works shifts. */
export const NOTICE: Comp = { name: "Availability", q: "When could you start, and how much notice do you need to give?", look: "Gives a clear start date and notice period", say: "My notice period is one month, so I could start in about five weeks." };
export const skillComp = (s: string, employer: string, second = false): Comp => SKILL_Q[s] ? { name: s, q: SKILL_Q[s].q, look: SKILL_Q[s].look, say: SKILL_Q[s].say[0] } : HELD.test(s) ? {
  name: s,
  q: `Do you hold a current ${s}, and how have you used it at work?`,
  look: `Says whether they hold ${s}, that it is current, and gives a real example of work that needed it`,
  say: `Yes, my ${s} is current and I can bring it with me. I've used it in my last two jobs, and I'd like to bring that to ${employer}.`,
} : ({
  name: s,
  // Two skills in one interview shouldn't get the same sentence twice.
  q: second ? `What is the hardest thing you've had to do with ${s}, and how did you manage it?` : `Tell me about a recent piece of work where you used ${s}. What was your part, and what was the result?`,
  look: `Describes real work with ${s}, their own part in it, and a result`,
  say: `At my last company I used ${s} for about three years. I led one project where I did the main ${s} work myself, tested it with the team, and we cut the time it took by a third. I'd like to bring that to ${employer}.`,
});

export const BANK: Record<string, Bank> = {
  Healthcare: {
    comps: [
      { name: "Dignity and privacy", q: "Tell me about a time you protected a patient's dignity or privacy.", look: "Explains, covers, closes doors, gives choice, with a specific example", say: "I always knock, say who I am and explain each step. One patient was embarrassed about washing, so I kept her covered with a towel and let her do what she could herself." },
      { name: "Infection control", q: "How do you prevent infection when you move from one patient to the next?", look: "Hand hygiene before and after contact, gloves, clean to dirty", say: "I clean my hands before and after every patient, change gloves each time, and keep clean linen away from dirty linen." },
      { name: "Observing and reporting", q: "What changes in a patient would you report straight away?", look: "Vital signs, pain, confusion, skin, breathing, reports promptly", say: "New confusion, chest pain, trouble breathing, a fall or a sudden change in vital signs. I tell the nurse at once and write it in the record." },
    ],
    mcq: [
      ["A patient refuses a wash this morning. What do you do first?", ["Wash them anyway, it's on the schedule", "Ask why, offer another time, and tell the nurse", "Skip it and say nothing", "Ask the family to persuade them"], 1, "Dignity and privacy", "The patient can refuse; offering a choice and reporting it keeps them safe."],
      ["When must you clean your hands?", ["Only when they look dirty", "Before and after each patient, and after removing gloves", "At the start and end of a shift", "Only after toileting care"], 1, "Infection control", "Hands carry infection even when they look clean."],
      ["A reading looks very different from the last one. What do you do?", ["Write it down and carry on", "Check it again, then report it to the nurse now", "Wait for the next round", "Round it to a normal number"], 1, "Observing and reporting", "Repeat to rule out an error, then report without delay."],
      ["You're about to help someone from bed to a chair. What comes first?", ["Lift them under the arms", "Check the care plan and lock the brakes", "Ask them to stand alone", "Move the chair away to make space"], 1, "Safe moving", "The care plan says how they move; locked brakes prevent falls."],
      ["A visitor asks you about another patient's condition. You…", ["Tell them quietly", "Explain you can't share that, and point them to the nurse", "Say you don't care", "Show them the chart"], 1, "Dignity and privacy", "Health details are private."],
    ],
    hands: { title: "Hand washing and safe transfer", list: ["Cleans hands for at least 20 seconds", "Explains each step to the patient", "Checks the care plan and locks the brakes", "Uses the right lifting aid", "Protects privacy and dignity", "Records what was done"] },
  },
  "Skilled trades": {
    comps: [
      { name: "Making it safe", q: "Walk me through how you make equipment safe before you start work on it.", look: "Isolates, locks and tags, tests that it is dead or off, tells people nearby", say: "I tell everyone nearby, switch it off, lock and tag it, then test that it's dead with a meter I have just proved on a live source." },
      { name: "Finding a fault", q: "Something you installed has stopped working. How do you find the fault?", look: "Works step by step from the source, tests and rules things out", say: "I start at the supply and work forward. I check the breaker, test each point with a meter and rule things out one by one until I find it." },
      { name: "Reading drawings", q: "What do you do when the drawing doesn't match what you find on site?", look: "Stops, checks, asks the supervisor and gets the change recorded", say: "I stop, measure again and call the site lead. I don't guess. Once it's agreed we mark the change on the drawing." },
    ],
    mcq: [
      ["What is the correct order before working on a live panel?", ["Lock it, then tell people", "Tell people, switch off, lock and tag, test that it's dead", "Tag it and start", "Switch off and start"], 1, "Making it safe", "Testing last proves it is really dead."],
      ["You find a damaged cable on a tool you need today. You…", ["Tape it up and carry on", "Take it out of use, tag it and report it", "Use it carefully", "Give it to someone else"], 1, "Making it safe", "Damaged tools injure people; tagging stops the next person using it."],
      ["A drawing shows a pipe where you find a beam. You…", ["Drill anyway", "Stop and ask before changing anything", "Move the pipe where you like", "Skip that part and say nothing"], 1, "Reading drawings", "Changes need agreement and a record."],
      ["Why do you test your meter before and after use?", ["To charge it", "To prove the meter itself works", "To save time later", "It's not needed"], 1, "Finding a fault", "A dead meter makes a live wire look safe."],
      ["The site lead asks you to skip a safety step to save time. You…", ["Do it this once", "Explain the risk and offer a safe way", "Walk off site", "Ask an apprentice to do it"], 1, "Making it safe", "Raise the risk calmly and offer another way."],
    ],
    hands: { title: "Set task at the bench", list: ["Checks tools and protective equipment", "Isolates and proves it is dead", "Works to the drawing", "Finishes to the right size and tolerance", "Tests the finished work", "Leaves the bench clean and safe"] },
  },
  Construction: {
    comps: [
      { name: "Site safety", q: "You see someone working at height without a harness. What do you do?", look: "Stops the work, makes it safe, talks to the person, records it", say: "I stop the work straight away and get them down. Then I explain why, make sure they have a harness that fits, and record it in the site log." },
      { name: "Planning the day", q: "How do you plan a day when two crews need the same area?", look: "Sets priorities, sequences the work, tells both crews early", say: "I look at what blocks the most people, put that crew first and tell both teams the evening before. I keep a second task ready so no one waits." },
      { name: "Quality and drawings", q: "How do you make sure the work matches the latest drawings?", look: "Checks revision numbers, inspects at stages, records problems", say: "I check the revision before each stage, remove old copies from site and inspect before anything gets covered up." },
    ],
    mcq: [
      ["Which drawing do you build from?", ["The one you printed first", "The latest approved revision", "The clearest one", "Any, they're all similar"], 1, "Quality and drawings", "Old revisions cause rework."],
      ["Rain starts while people are on scaffolding. You…", ["Let them finish", "Stop, bring them down and inspect before going back up", "Hand out umbrellas", "Tell them to work faster"], 1, "Site safety", "Wet boards are a fall risk; inspect after bad weather."],
      ["A delivery blocks the emergency route. You…", ["Leave it until lunch", "Have it moved now", "Put a cone beside it", "Wait for the driver"], 1, "Site safety", "Emergency routes stay clear at all times."],
      ["Concrete has been poured and a dimension is wrong. You…", ["Cover it", "Record it and tell the engineer the same day", "Hope no one checks", "Blame the crew"], 1, "Quality and drawings", "Early reporting keeps the fix small."],
      ["Work is running a day late. The best first step is to…", ["Cut the safety briefing", "Find what is holding it up and re-plan with the crews", "Say nothing", "Ask for overtime for everyone"], 1, "Planning the day", "Fix the cause, then re-plan."],
    ],
    hands: { title: "Mark-up and walk-round", list: ["Finds the latest revision", "Spots the safety problems in the photo set", "Marks up a drawing clearly", "Explains the order of work", "Writes a short site note", "Raises risks early"] },
  },
  Hospitality: {
    comps: [
      { name: "Unhappy guests", q: "A guest is upset about their room or their meal. How do you handle it?", look: "Listens, says sorry, offers a fix, follows up", say: "I listen without interrupting, say sorry and repeat the problem so they know I heard it. Then I offer a fix I can do now, and I check back ten minutes later." },
      { name: "Busy periods", q: "How do you keep your standards up when it's very busy?", look: "Prioritises, prepares ahead, asks for help early", say: "I prepare as much as I can before the rush, do the urgent things first and tell my supervisor early if we need another pair of hands." },
      { name: "Clean and safe", q: "What do you do to keep your area clean and safe for guests?", look: "Cleans as they go, checks temperatures or spills, reports problems", say: "I clean as I go, put a sign on any spill and wipe it at once, and I log fridge temperatures at the start and end of the shift." },
    ],
    mcq: [
      ["A guest says their booking isn't in the system. You…", ["Tell them to call the website", "Check with them, look for other spellings and offer a solution", "Say it's not your problem", "Ask them to come back later"], 1, "Unhappy guests", "Own the problem first."],
      ["You notice water on the lobby floor. You…", ["Tell housekeeping at the end of the shift", "Mark it and wipe it up now", "Walk around it", "Wait for someone to complain"], 1, "Clean and safe", "Slips happen in seconds."],
      ["Two tables need you at the same time. You…", ["Serve the louder one", "Acknowledge both and say when you'll be there", "Avoid eye contact", "Ask one to leave"], 1, "Busy periods", "A quick word keeps both guests calm."],
      ["A guest tells you about a nut allergy. You…", ["Say it should be fine", "Tell the kitchen and confirm the dish is safe", "Suggest they pick the nuts out", "Write it on your hand"], 1, "Clean and safe", "Allergies can be life-threatening; confirm with the kitchen."],
      ["A guest leaves a phone behind. You…", ["Keep it until they call you", "Hand it in and log it", "Post it online", "Put it back on the table"], 1, "Unhappy guests", "Lost property is logged so it can be returned."],
    ],
    hands: { title: "Service or station set-up", list: ["Prepares the area to standard", "Greets warmly and clearly", "Handles a changed request calmly", "Keeps clean and dirty items apart", "Finishes in the set time", "Leaves the area guest-ready"] },
  },
  Logistics: {
    comps: [
      { name: "Working safely", q: "What do you do to stay safe around moving vehicles and heavy loads?", look: "Protective gear, marked lanes, lifting technique, reports hazards", say: "I wear my vest and boots, stay in the marked lanes and make eye contact with drivers. For heavy boxes I lift with my legs or get help." },
      { name: "Getting it right", q: "How do you make sure the right item goes to the right place?", look: "Scans, checks the count twice, reports a mismatch", say: "I scan the location and the item, count twice, and if something doesn't match I tell the lead instead of guessing." },
      { name: "When things go wrong", q: "A delivery or an order is going to be late. What do you do?", look: "Tells people early, gives a new time, looks for a way round", say: "I call as soon as I know, give an honest new time and check if another route or another driver can help." },
    ],
    mcq: [
      ["The scanner shows 10 units but you count 9. You…", ["Send it anyway", "Report the mismatch and correct the record", "Take one from another order", "Ignore it"], 1, "Getting it right", "Stock records only work if mismatches are reported."],
      ["A load looks unstable on the forklift. You…", ["Drive slowly", "Lower it and restack it", "Ask someone to hold it", "Speed up to get it over with"], 1, "Working safely", "Never move an unstable load, and never use a person as support."],
      ["You're not sure a box is too heavy. You…", ["Lift it quickly", "Test the weight and use an aid or ask for help", "Drag it with your back bent", "Leave it for someone else"], 1, "Working safely", "Test first, then use help."],
      ["The address on the parcel is unreadable. You…", ["Guess", "Check the system or ask before leaving", "Leave it at the nearest house", "Throw it away"], 1, "Getting it right", "Checking takes a minute; a wrong delivery takes a day."],
      ["An aisle is blocked by a pallet. You…", ["Climb over it", "Move it safely or report it straight away", "Leave it", "Push it with a forklift you're not trained on"], 1, "Working safely", "Clear aisles prevent injuries."],
    ],
    hands: { title: "Pick, pack and move", list: ["Checks equipment before use", "Wears protective gear", "Picks the right items and count", "Lifts and stacks safely", "Keeps aisles clear", "Completes the record"] },
  },
  Manufacturing: {
    comps: [
      { name: "Quality", q: "You find a part that is just outside the limit. What do you do?", look: "Stops, separates the part, checks others, reports it", say: "I set it aside with a label, check the last few parts and the tool, and tell the quality lead before I run any more." },
      { name: "Machine set-up", q: "How do you check a machine before you start a run?", look: "Guards, tooling, settings, first piece measured", say: "I check the guards and the emergency stop, confirm the tool and the settings, then run one piece and measure it before the full run." },
      { name: "Keeping it running", q: "How do you spot that a machine needs attention?", look: "Sound, vibration, heat, drift in size, reports early", say: "The sound changes, or sizes start to drift. I stop, look at the tool wear and log it for maintenance before it breaks." },
    ],
    mcq: [
      ["Parts are drifting towards the upper limit. You…", ["Wait until one fails", "Adjust now and check the next parts", "Change the drawing", "Mix them with good parts"], 1, "Quality", "Acting on the trend prevents scrap."],
      ["A guard is slowing you down. You…", ["Take it off", "Leave it on and report the problem", "Tie it open", "Ask a colleague to hold it"], 1, "Machine set-up", "Guards are never bypassed."],
      ["What do you do with the first piece of a run?", ["Ship it", "Measure it against the drawing", "Throw it away", "Keep it as a souvenir"], 1, "Quality", "First-piece inspection catches set-up errors."],
      ["You smell burning near a motor. You…", ["Finish the batch", "Stop the machine and report it", "Open a window", "Turn it up"], 1, "Keeping it running", "Stop first."],
      ["A measuring tool was dropped. You…", ["Keep using it", "Have it checked before you use it again", "Bend it back", "Use it for rough work"], 1, "Quality", "A knocked gauge gives wrong readings."],
    ],
    hands: { title: "Set up, run and measure", list: ["Checks guards and emergency stop", "Sets tooling to the drawing", "Measures the first piece", "Holds the tolerance", "Records the readings", "Cleans down safely"] },
  },
  "Retail and sales": {
    comps: [
      { name: "Understanding the customer", q: "A customer isn't sure what they need. How do you help them choose?", look: "Asks questions, listens, suggests a fit, no pressure", say: "I ask what they want to use it for and their budget, show two options and explain the difference honestly." },
      { name: "Hearing no", q: "Tell me about a time a customer said no. What did you do next?", look: "Stays polite, learns why, leaves the door open", say: "I thanked her and asked what was missing. It was the delivery time, so I called back when we had stock and she bought it." },
      { name: "Honest numbers", q: "How do you keep your till or your sales records accurate?", look: "Checks daily, records at once, reports differences", say: "I record every sale straight away, count at the end of the shift and report any difference the same day." },
    ],
    mcq: [
      ["A customer asks for something you don't sell. You…", ["Say no and walk away", "Suggest the closest option or where to find it", "Pretend it's coming tomorrow", "Sell them something else quickly"], 1, "Understanding the customer", "Honest help brings people back."],
      ["The till is short at closing. You…", ["Add your own money", "Recount and report it", "Say nothing", "Blame the last shift"], 1, "Honest numbers", "Reporting protects you and the shop."],
      ["A prospect says “not now”. You…", ["Call every day", "Ask when suits, note it and follow up then", "Delete them", "Argue"], 1, "Hearing no", "Respect the timing and keep the record."],
      ["You realise you quoted the wrong price. You…", ["Hope they don't notice", "Tell them at once and put it right", "Blame the system", "Cancel the sale"], 1, "Honest numbers", "Early honesty keeps the customer."],
      ["Which question helps most at the start?", ["“Want to buy it?”", "“What will you use it for?”", "“How much money do you have?”", "“Is that all?”"], 1, "Understanding the customer", "Use tells you what fits."],
    ],
    hands: { title: "Role-play with a customer", list: ["Opens warmly", "Asks open questions", "Repeats back the need", "Suggests a good fit honestly", "Handles an objection calmly", "Closes with a clear next step"] },
  },
  "Customer support": {
    comps: [
      { name: "Calming a caller", q: "A caller is angry before you've said a word. What do you do?", look: "Lets them speak, shows understanding, takes ownership, gives a next step", say: "I let them finish, say I can hear how frustrating it is, and tell them exactly what I'll do in the next five minutes." },
      { name: "Solving it once", q: "How do you make sure a problem is really solved?", look: "Finds the cause, confirms with the customer, writes notes", say: "I ask them to try it while we're still on the line, then I write what caused it so the next person can see it." },
      { name: "Not knowing", q: "What do you do when you don't know the answer?", look: "Says so honestly, finds out, calls back when promised", say: "I say I want to get it right, ask a specialist and call back at the time I promised, even if I only have half the answer." },
    ],
    mcq: [
      ["A customer has explained the problem three times already. You…", ["Ask them to explain again", "Read the notes and repeat the problem back to them", "Transfer them", "Tell them to email"], 1, "Solving it once", "Reading the notes shows respect and saves time."],
      ["You promised a call back at 3 but have no answer yet. You…", ["Wait until you have it", "Call at 3 and say what happens next", "Send a survey", "Close the ticket"], 1, "Not knowing", "Keeping the promise matters more than having everything."],
      ["The caller is shouting. The best first sentence is…", ["“Calm down.”", "“I can hear this has been frustrating. Let me help.”", "“That's our policy.”", "“Please hold.”"], 1, "Calming a caller", "Acknowledge first, then act."],
      ["Someone asks for another customer's address. You…", ["Give it if they sound nice", "Explain that you can't share it", "Give half of it", "Ask why and then share it"], 1, "Solving it once", "Personal details stay private."],
      ["When is a ticket finished?", ["When the call ends", "When the customer confirms it works", "After 24 hours", "When you go home"], 1, "Solving it once", "The customer decides if it's fixed."],
    ],
    hands: { title: "Live role-play call", list: ["Greets and confirms the caller", "Listens without interrupting", "Asks the right questions", "Explains the fix in plain words", "Confirms it worked", "Writes clear notes"] },
  },
  "Finance and office": {
    comps: [
      { name: "Accuracy", q: "How do you check your work before you send it?", look: "Reconciles, second look, checks totals and dates", say: "I reconcile the totals to the bank, look at anything unusual compared with last month, and leave it for ten minutes before a final read." },
      { name: "Deadlines", q: "Tell me about a month-end or a deadline that went wrong. What did you change?", look: "Owns it, explains the cause, describes the fix", say: "Invoices came in late one month, so I started sending a reminder on the 25th and we closed two days earlier from then on." },
      { name: "Confidential information", q: "How do you handle confidential information at work?", look: "Limits access, locks, shares only when needed", say: "I share it only with people who need it, lock my screen, and never send pay details in an open email." },
    ],
    mcq: [
      ["An invoice arrives with new bank details. You…", ["Pay it", "Call the supplier on a number you already have", "Reply to the email to check", "Split the payment"], 1, "Confidential information", "Changed bank details are a common fraud; confirm using a known number."],
      ["The ledger and the bank differ by a small amount. You…", ["Add a balancing entry", "Find the difference", "Ignore it, it's small", "Wait for year end"], 1, "Accuracy", "Small differences can hide large ones."],
      ["You get a file you shouldn't have. You…", ["Read it", "Tell the sender and delete it", "Forward it", "Keep it just in case"], 1, "Confidential information", "Report it and don't keep it."],
      ["Two urgent requests arrive together. You…", ["Do the one from the most senior person", "Ask about deadlines and agree an order", "Do both badly", "Pick at random"], 1, "Deadlines", "Agreeing the order avoids surprises."],
      ["You spot your own mistake after sending. You…", ["Hope no one sees it", "Correct it and tell people straight away", "Fix it next month", "Blame the template"], 1, "Accuracy", "Quick correction limits the damage."],
    ],
    hands: { title: "Work sample", list: ["Follows the instructions", "Finds the planted errors", "Shows the working", "Presents it clearly", "Finishes in the set time", "Flags what is unclear"] },
  },
  Technology: {
    comps: [
      { name: "Solving a hard problem", q: "What is the hardest problem you've fixed recently, and how did you find the cause?", look: "States a theory, tests it with evidence, finds the root cause, prevents it", say: "Our service slowed down every evening. I compared the logs with the traffic, saw one query without an index, added it and set an alert so we'd catch it earlier next time." },
      { name: "Design choices", q: "Tell me about a technical decision you made and what you gave up for it.", look: "Names options, trade-offs and why it fitted", say: "We chose a queue instead of direct calls. It added some delay, but a failure in one service no longer broke the others." },
      { name: "Checking AI-written code", q: "How do you check work that an AI assistant wrote?", look: "Reads it, tests edge cases, checks security, takes ownership", say: "I read every line as if a colleague wrote it, test the edge cases and check for unsafe input. If I can't explain it, I don't merge it." },
    ],
    mcq: [
      ["A release breaks the live system. What do you do first?", ["Start debugging on live", "Roll back, then find the cause", "Wait for more reports", "Email the customer"], 1, "Solving a hard problem", "Restore service first, then learn."],
      ["You find a password in the code. You…", ["Leave a comment", "Replace the password and move it to a secret store", "Rename the variable", "Delete the file only"], 1, "Checking AI-written code", "It is in the history now, so it must be changed."],
      ["A report that took 2 seconds now takes 40. You start by…", ["Buying a bigger server", "Measuring where the time goes", "Rewriting it", "Caching everything"], 1, "Solving a hard problem", "Measure before changing."],
      ["An AI assistant gives you code that works in one test. You…", ["Merge it", "Read it and test the edge cases", "Ask it if it's right", "Ship it with a warning"], 1, "Checking AI-written code", "You own what you merge."],
      ["The requirement is unclear. You…", ["Build your best guess", "Ask, and write down what was agreed", "Wait", "Build two versions"], 1, "Design choices", "A short question is cheaper than rework."],
    ],
    hands: { title: "Explain your own work", list: ["Walks through a real piece of their work", "Explains why it was built that way", "Handles a changed requirement", "Finds an edge case", "Knows the limits of the solution", "Communicates clearly"] },
  },
  Other: {
    comps: [
      { name: "Doing it well", q: "What does doing this job well look like to you?", look: "Specific, realistic, linked to the job", say: "Doing what I promised on time, checking my work, and telling people early if something will be late." },
      { name: "Solving problems", q: "Tell me about a problem at work that you solved.", look: "Real example, their own part, a result", say: "Orders kept getting lost between two teams, so I set up one shared list. We went from five missed orders a week to none." },
      { name: "Learning", q: "Tell me about something new you had to learn quickly.", look: "How they learned it, who helped, how it went", say: "We changed systems in a week. I practised in the evenings, wrote a one-page guide and helped two colleagues with it." },
    ],
    mcq: [
      ["You notice a safety problem that isn't your job. You…", ["Walk past", "Report it straight away", "Mention it next week", "Take a photo for fun"], 1, "Doing it well", "Anyone can report a hazard."],
      ["You won't finish on time. You…", ["Say nothing until the deadline", "Tell people early and suggest a new plan", "Do half and hope", "Ask someone else to explain"], 1, "Doing it well", "Early notice gives people choices."],
      ["Two instructions disagree. You…", ["Follow the one you like", "Ask which one applies", "Do neither", "Do both"], 1, "Solving problems", "A quick question prevents rework."],
      ["You made a mistake nobody has seen. You…", ["Keep quiet", "Put it right and say so", "Blame the process", "Wait and see"], 1, "Solving problems", "Owning it builds trust."],
      ["You're shown a new way of working. You…", ["Keep the old way", "Try it, then share what works and what doesn't", "Complain", "Wait until others learn it"], 1, "Learning", "Trying first gives useful feedback."],
    ],
    hands: { title: "Work sample", list: ["Understands the task", "Asks good questions", "Works in a sensible order", "Finishes in the set time", "Checks the result", "Explains what they did"] },
  },
};
/** One more scenario that fits every job. */
export const GENERAL: Mcq = ["You realise you'll be late for work tomorrow. You…", ["Tell them when you arrive", "Let your manager know as soon as you can", "Ask a friend to cover without saying", "Take the day off"], 1, "Reliability", "Early notice lets the team plan."];
