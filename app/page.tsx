import type { Metadata } from "next";
import "@/components/portal/portal.css";

export const metadata: Metadata = { title: "Recorem", description: "Hire people whose skills are checked." };
/** The front door: one for employers, one for people looking for work. */
export default function Page() {
  return (
    <div className="z" style={{ background: "radial-gradient(90% 70% at 50% 0%, #1B2050 0%, #0B1022 70%)", color: "#fff", overflow: "auto" }}>
      <main style={{ margin: "auto", padding: "48px 24px", width: "min(880px,100%)", boxSizing: "border-box" }}>
        <img src="/brand/recorem-on-dark.svg" alt="Recorem" style={{ height: 34, marginBottom: 44 }} />
        <h1 style={{ fontSize: "clamp(32px,6vw,54px)", lineHeight: 1.06, letterSpacing: "-.03em", maxWidth: 680, textWrap: "balance" }}>Hire people whose skills are checked</h1>
        <p style={{ fontSize: 18, color: "#AEB7D0", maxWidth: 560, margin: "18px 0 40px" }}>Describe the job. Ava interviews everyone who applies, a person at Recorem checks the evidence, and you decide.</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,300px),1fr))", gap: 16 }}>
          {([["/app", "I'm hiring", "Create jobs, meet verified people, see every step.", "ti-briefcase"], ["/careers", "I'm looking for work", "See open jobs and apply in a minute. Always free.", "ti-search"]] as const).map(([to, t, s, ic]) => <a key={to} href={to} style={{ background: "#FFFFFF0F", border: "1px solid #FFFFFF26", borderRadius: 16, padding: "26px 28px", color: "#fff", textDecoration: "none" }}><i className={`ti ${ic}`} style={{ fontSize: 26, color: "#8FE3FF" }} /><b style={{ display: "block", fontSize: 21, margin: "12px 0 4px" }}>{t}</b><span style={{ color: "#AEB7D0" }}>{s}</span></a>)}
        </div>
        <p style={{ marginTop: 40, fontSize: 13.5 }}><a href="/s" style={{ color: "#8E98AF" }}>Phone and test centre walkthrough</a></p>
      </main>
    </div>
  );
}
