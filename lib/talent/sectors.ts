import { skillsIn } from "./skills";
import type { Applicant, TJob } from "./types";

/** Industries and ready-made job types. An employer starts from one and changes anything. */
export interface JobType { title: string; must: string[]; nice: string[]; minYears: number; checks: string[]; about: string }
const ID = "Identity check";
const VOICE = "Voice screening with Ava";
const TEST = "Skills check";
export const SECTORS: Record<string, { rx: RegExp; skills: string[]; types: JobType[] }> = {
  Healthcare: { rx: /nurs|medical|patient|clinic|caregiver|phlebotom|pharma(?:cist|cy)|\bcna\b/i, skills: ["Patient Care", "CNA Certificate", "Registered Nurse", "Vital Signs", "Medical Assisting"], types: [
    { title: "Certified Nursing Assistant", must: ["CNA Certificate", "Patient Care", "Vital Signs"], nice: ["BLS/CPR", "Electronic Health Records"], minYears: 0, checks: [ID, "Nurse-aide registry check", VOICE, "Hands-on practical at a test centre"], about: "Support patients with daily care, take vital signs and keep accurate records." },
    { title: "Registered Nurse", must: ["Registered Nurse", "Patient Care", "BLS/CPR"], nice: ["Electronic Health Records", "Vital Signs"], minYears: 2, checks: [ID, "Nursing licence check", VOICE, TEST], about: "Plan and deliver care for a ward of patients and work closely with doctors." },
    { title: "Medical Assistant", must: ["Medical Assisting", "Vital Signs"], nice: ["Electronic Health Records", "BLS/CPR"], minYears: 1, checks: [ID, "Certificate check with the issuer", VOICE, TEST], about: "Prepare patients, assist clinicians and manage records in a busy clinic." }] },
  "Skilled trades": { rx: /electrician|welder|plumb|hvac|carpent|pipefitter|mason\b/i, skills: ["Electrical Wiring", "Electrician Licence", "HVAC", "Plumbing", "Welding", "Carpentry"], types: [
    { title: "Journeyman Electrician", must: ["Electrical Wiring", "Electrician Licence", "Blueprint Reading"], nice: ["Site Safety", "Preventive Maintenance"], minYears: 4, checks: [ID, "State licence check", VOICE, "Hands-on practical at a test centre"], about: "Install and repair electrical systems in commercial buildings, to code and safely." },
    { title: "Welder", must: ["Welding", "Blueprint Reading"], nice: ["Site Safety", "Quality Inspection"], minYears: 2, checks: [ID, "Welding certificate check", "Hands-on practical at a test centre"], about: "Weld structural steel to drawing and pass inspection first time." },
    { title: "HVAC Technician", must: ["HVAC", "Preventive Maintenance"], nice: ["Electrical Wiring", "Customer Service"], minYears: 2, checks: [ID, "EPA 608 certificate check", VOICE, "Hands-on practical at a test centre"], about: "Install, service and repair heating and cooling systems at customer sites." }] },
  Construction: { rx: /\bsite (?:engineer|supervisor)|construction|civil engineer|foreman|quantity surveyor|\bbim\b|draughts|draftsman/i, skills: ["AutoCAD", "Revit/BIM"], types: [
    { title: "Site Supervisor", must: ["Site Safety", "Blueprint Reading"], nice: ["AutoCAD", "Project Management"], minYears: 5, checks: [ID, "Safety certificate check", VOICE, "Interview with a person"], about: "Run daily work on site: crews, safety, quality and progress." },
    { title: "BIM Modeller", must: ["Revit/BIM", "AutoCAD"], nice: ["Blueprint Reading"], minYears: 2, checks: [ID, TEST, "Portfolio walk-through"], about: "Build coordinated models and drawings from engineers' designs." }] },
  Hospitality: { rx: /chef|\bcook\b|hotel|housekeep|front office|front desk|receptionist|steward|waiter|barista|guest/i, skills: ["Guest Service", "Opera PMS", "Housekeeping", "Food Safety", "Cooking"], types: [
    { title: "Front Office Associate", must: ["Guest Service", "Opera PMS"], nice: ["Customer Service", "Point of Sale"], minYears: 1, checks: [ID, VOICE, TEST], about: "Welcome guests, manage check-in and solve problems with a smile." },
    { title: "Commis Chef", must: ["Cooking", "Food Safety"], nice: ["Inventory Control"], minYears: 1, checks: [ID, "Food safety certificate check", "Hands-on practical at a test centre"], about: "Prepare stations and dishes to standard in a high-volume kitchen." },
    { title: "Housekeeping Supervisor", must: ["Housekeeping", "Guest Service"], nice: ["Inventory Control"], minYears: 3, checks: [ID, VOICE, "Interview with a person"], about: "Lead a team that keeps rooms and public areas guest-ready." }] },
  Logistics: { rx: /warehouse|driver|logistic|forklift|storekeeper|deliver(?:y|ies) (?:driver|associate|partner)|dispatch/i, skills: ["Forklift", "Warehouse Operations", "Commercial Driving", "Last-mile Delivery", "Inventory Control"], types: [
    { title: "Warehouse Associate", must: ["Warehouse Operations", "Inventory Control"], nice: ["Forklift"], minYears: 0, checks: [ID, VOICE, TEST], about: "Receive, pick, pack and count stock accurately and safely." },
    { title: "Forklift Operator", must: ["Forklift", "Warehouse Operations"], nice: ["Site Safety"], minYears: 1, checks: [ID, "Operator certificate check", "Hands-on practical at a test centre"], about: "Move and stack loads safely in a busy distribution centre." },
    { title: "Commercial Driver", must: ["Commercial Driving"], nice: ["Last-mile Delivery"], minYears: 2, checks: [ID, "Driving licence check", VOICE], about: "Deliver on time and follow every road and load safety rule." }] },
  Manufacturing: { rx: /machinist|\bcnc\b|production (?:operator|supervisor)|assembly|quality inspector|maintenance technician/i, skills: ["CNC Machining", "Quality Inspection", "Preventive Maintenance"], types: [
    { title: "CNC Machinist", must: ["CNC Machining", "Blueprint Reading"], nice: ["Quality Inspection"], minYears: 2, checks: [ID, "Certificate check with the issuer", "Hands-on practical at a test centre"], about: "Set up and run CNC machines and hold tight tolerances." },
    { title: "Quality Inspector", must: ["Quality Inspection", "Blueprint Reading"], nice: ["Excel"], minYears: 2, checks: [ID, TEST, VOICE], about: "Inspect parts against drawings and record what you find." }] },
  "Retail and sales": { rx: /\bsales\b|retail|cashier|store (?:manager|associate)|business development|account executive/i, skills: ["Retail Sales", "Point of Sale", "Sales Outreach", "CRM"], types: [
    { title: "Store Associate", must: ["Retail Sales", "Point of Sale"], nice: ["Customer Service"], minYears: 0, checks: [ID, VOICE], about: "Help customers, run the till and keep the shop floor ready." },
    { title: "Inside Sales Representative", must: ["Sales Outreach", "CRM"], nice: ["Customer Service"], minYears: 1, checks: [ID, VOICE, "Role-play call"], about: "Find, call and qualify new customers, and keep the pipeline honest." }] },
  "Customer support": { rx: /customer (?:service|support|care)|call cent|help ?desk/i, skills: ["Customer Service", "Call Handling"], types: [
    { title: "Customer Support Representative", must: ["Customer Service", "Call Handling"], nice: ["CRM"], minYears: 0, checks: [ID, VOICE, TEST], about: "Answer customers by phone and chat, and fix the problem the first time." }] },
  "Finance and office": { rx: /accountant|payroll|bookkeep|recruiter|human resources|\bhr\b|office (?:manager|assistant)|teacher/i, skills: ["Accounting", "Payroll", "Tally", "Recruiting", "Teaching"], types: [
    { title: "Accountant", must: ["Accounting", "Excel"], nice: ["Tally", "Payroll"], minYears: 2, checks: [ID, "Degree check", TEST], about: "Keep the books, close the month and prepare clear reports." },
    { title: "Technical Recruiter", must: ["Recruiting"], nice: ["CRM", "Excel"], minYears: 2, checks: [ID, VOICE, "Interview with a person"], about: "Find, screen and look after candidates for technical roles." }] },
  Technology: { rx: /developer|software|engineer|\bsap\b|data |cloud|devops|architect|\bqa\b|tester|programmer|admin|analyst|consultant|\bit\b/i, skills: [], types: [
    { title: "Senior Java Developer", must: ["Java", "Spring Boot", "Microservices"], nice: ["AWS", "Kafka", "Docker"], minYears: 6, checks: [ID, VOICE, "Coding task", "Explain your own work"], about: "Build and run Java services that other teams rely on." },
    { title: "SAP FICO Consultant", must: ["SAP FICO", "SAP HANA"], nice: ["Accounting", "SAP MM"], minYears: 6, checks: [ID, "SAP certificate check", VOICE, "Interview with an expert"], about: "Lead finance workstreams on S/4HANA projects." },
    { title: "Generative AI Engineer", must: ["Python", "Generative AI", "RAG"], nice: ["LangChain", "AWS", "AI Agents"], minYears: 3, checks: [ID, VOICE, "Coding task", "Explain your own work"], about: "Build and measure AI features that customers use every day." },
    { title: "DevOps Engineer", must: ["AWS", "Kubernetes", "Terraform"], nice: ["CI/CD", "Docker", "Linux"], minYears: 4, checks: [ID, VOICE, "Practical task"], about: "Keep releases fast and systems reliable." },
    { title: "ServiceNow Developer", must: ["ServiceNow", "JavaScript"], nice: ["REST APIs", "Agile/Scrum"], minYears: 3, checks: [ID, VOICE, TEST], about: "Build workflows, integrations and portals in ServiceNow." }] },
};
export const SECTOR_NAMES = [...Object.keys(SECTORS), "Other"];
/** The industry a job title and its skills point to. */
export function sectorOf(title: string, skills: string[]): string {
  const t = Object.entries(SECTORS).find(([k, s]) => k !== "Technology" && s.rx.test(title));
  if (t && !/software|developer|\bsap\b|\bdata\b|cloud|engineer\b.*\b(?:qa|test)/i.test(title)) return t[0];
  if (SECTORS.Technology.rx.test(title)) return "Technology";
  let best = "";
  let n = 1; // two matching skills needed when the title says nothing
  for (const [k, s] of Object.entries(SECTORS)) {
    const m = s.skills.filter((x) => skills.includes(x)).length;
    if (m > n) [best, n] = [k, m];
  }
  return best || (skills.length > 3 ? "Technology" : "Other");
}
const seen = new WeakMap<Applicant, string>();
export function personSector(a: Applicant): string {
  let s = seen.get(a);
  if (!s) seen.set(a, (s = sectorOf(a.title, a.skills)));
  return s;
}
export const jobSector = (j: Pick<TJob, "title" | "must" | "nice">) => sectorOf(j.title, [...j.must, ...j.nice]);
/** Sensible checks for a job that didn't start from a ready-made type. */
export function checksFor(j: Pick<TJob, "title" | "must" | "nice">): string[] {
  const types = SECTORS[jobSector(j)]?.types ?? [];
  const same = types.map((t) => ({ t, n: t.must.filter((m) => j.must.includes(m)).length + skillsIn(t.title).filter((m) => j.must.includes(m)).length })).sort((a, b) => b.n - a.n)[0];
  return same?.n ? same.t.checks : [ID, VOICE, TEST];
}
