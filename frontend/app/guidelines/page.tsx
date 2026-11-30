import type { Metadata } from "next";
import { SiteHeader, SiteFooter } from "@/components/landing/SiteChrome";

// Community Guidelines: what members agree to at signup and before posting in
// Squads. Version 1. When the rules change in a way members must re-accept,
// bump GUIDELINES_VERSION in backend/services/chatModerationService.js.
// Plan and reasoning: frontend/app/squads/SAFETY_PLAN.md.

export const metadata: Metadata = {
  title: "Community Guidelines · CyberThulir",
  description: "The rules for Squads, Community and CTF events on CyberThulir.",
};

const RULES: { title: string; points: string[] }[] = [
  {
    title: "1. Be kind",
    points: [
      "No bullying, harassment, threats or insults, in any language.",
      "No hate or discrimination based on caste, religion, gender, sexuality, region, disability or anything else.",
      "No sexual content and no unwanted advances. Squads is for learning.",
    ],
  },
  {
    title: "2. Play fair",
    points: [
      "Don't share flags, answers or step-by-step solutions for live CTF events, in Squads or anywhere else.",
      "Every player gets their own flag. Submitting someone else's flag is detected, and both accounts are reviewed.",
      "Write-ups belong in Community after a challenge or event is over.",
    ],
  },
  {
    title: "3. Hack only what you're allowed to",
    points: [
      "Practise on the Cyber Range, CTF events and your own systems only.",
      "Don't ask for, offer or discuss attacks on real websites, people or organisations without written permission.",
      "No malware, phishing kits, stolen data or cracked accounts.",
    ],
  },
  {
    title: "4. Protect privacy",
    points: [
      "Never post anyone's phone number, address, email, photos or other personal details without their consent.",
      "Don't impersonate other members, staff or organisations.",
    ],
  },
  {
    title: "5. No spam or scams",
    points: [
      "No advertising, chain messages or mass messages.",
      "Shortened links aren't allowed: post the full link so people can see where it goes. New accounts can post links after 3 days.",
    ],
  },
];

export default function Page() {
  return (
    <div className="lp">
      <SiteHeader />
      <main style={{ maxWidth: 820, margin: "0 auto", padding: "48px 20px 72px" }}>
        <div className="eyebrow" style={{ marginBottom: 8 }}>Version 1 · November 2026</div>
        <h1 className="disp" style={{ fontSize: 34, fontWeight: 700, margin: 0 }}>Community <span className="grad">Guidelines</span></h1>
        <p className="lead" style={{ marginTop: 12 }}>
          CyberThulir is a place to learn security together. These rules apply in Squads, Community, CTF events and
          on profiles. You agree to them when you sign up and before you post in Squads.
        </p>

        {RULES.map((r) => (
          <section key={r.title} className="card" style={{ padding: "20px 22px", marginTop: 16 }}>
            <h2 className="disp" style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>{r.title}</h2>
            <ul style={{ margin: "10px 0 0", paddingLeft: 20, display: "flex", flexDirection: "column", gap: 6, fontSize: 14.5, lineHeight: 1.6, color: "#3b3550" }}>
              {r.points.map((p) => <li key={p}>{p}</li>)}
            </ul>
          </section>
        ))}

        <section className="card" style={{ padding: "20px 22px", marginTop: 16 }}>
          <h2 className="disp" style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>If something goes wrong</h2>
          <ul style={{ margin: "10px 0 0", paddingLeft: 20, display: "flex", flexDirection: "column", gap: 6, fontSize: 14.5, lineHeight: 1.6, color: "#3b3550" }}>
            <li><b>Report it:</b> use the flag button on any message. The moderators see the message and the conversation around it, even if it&apos;s deleted later, and the person never learns who reported them.</li>
            <li><b>Block:</b> from a DM or a squad&apos;s member list. Their messages are hidden for you and they can&apos;t DM you.</li>
            <li><b>Choose who can DM you:</b> Settings → Public profile. People you share no squad with arrive as message requests.</li>
          </ul>
          <p style={{ fontSize: 14.5, lineHeight: 1.6, color: "#3b3550", marginTop: 12 }}>
            Moderators may remove content and, depending on how serious it is, warn, mute for a time, suspend posting or
            close an account. Event cheating can mean disqualification and losing the certificate.
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
