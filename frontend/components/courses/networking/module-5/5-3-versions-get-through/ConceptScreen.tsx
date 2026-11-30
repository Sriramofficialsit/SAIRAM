"use client";

import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import { DataTable, Figure, SecHead, SectionIndex, Takeaway } from "@/components/courses/networking/shared/concept-kit";
import "@/components/courses/networking/shared/concept.css";

// Content adapted from the supplied Networking_5_3_viz.html.
const SECTIONS = [
  { id: "versions", n: "01", kicker: "IP versions", title: "Which version gets through?" },
  { id: "dual", n: "02", kicker: "Dual stack", title: "Both work, one wins" },
  { id: "translation", n: "03", kicker: "Different versions", title: "No common language" },
  { id: "tunnel", n: "04", kicker: "An IPv4-only middle", title: "Carry the packet inside another" },
  { id: "firewall", n: "05", kicker: "Network protection", title: "Mind the blind spot" },
];

export default function ConceptScreen({ topicId = "5-3", continueHref, tracker }: {
  topicId?: string;
  continueHref: string;
  tracker: { label: string; exitHref: string; xp: number };
}) {
  return <div className="tc-page">
    <StepTracker current="concept" topicSlug={topicId} progressPct={20} {...tracker} />
    <section className="tc-hero-band"><div className="tc-hero"><div>
      <div className="tc-pill"><i />Technical concept · Topic 5.3</div>
      <h1 className="disp tc-h1">Which <span className="grad">version</span> gets through?</h1>
      <p className="tc-lead">Choose what the laptop and website speak and what lies between them. Watch packets succeed, fall back, get wrapped, or pass through translation.</p>
      <ul className="tc-meta"><li><Icon name="ic-list" size={15} />5 sections</li><li><Icon name="ic-globe" size={15} />IPv4 and IPv6</li><li><Icon name="ic-eye" size={15} />Interactive simulation next</li></ul>
    </div>
    <svg viewBox="0 0 420 240" role="img" aria-label="IPv4 and IPv6 use different address formats; a dual-stack device supports both" style={{ width:"100%", height:"auto" }}>
      <rect x="20" y="30" width="380" height="75" rx="18" fill="#e6f6fa" stroke="#0891b2" strokeWidth="2" />
      <text x="210" y="58" textAnchor="middle" fontSize="15" fontWeight="700" fill="#0e7490">IPv4 · 32 bits</text>
      <text x="210" y="86" textAnchor="middle" fontSize="22" fill="#17315f">192.168.1.10</text>
      <rect x="20" y="125" width="380" height="75" rx="18" fill="#fff4e0" stroke="#f5a524" strokeWidth="2" />
      <text x="210" y="153" textAnchor="middle" fontSize="15" fontWeight="700" fill="#8a5600">IPv6 · 128 bits</text>
      <text x="210" y="182" textAnchor="middle" fontSize="22" fill="#17315f">2001:db8:a::10</text>
      <text x="210" y="229" textAnchor="middle" fontSize="13" fill="#7383a7">Dual stack: support for both versions.</text>
    </svg></div></section>
    <div className="tc-wrap"><div className="tc-layout">
      <SectionIndex items={SECTIONS} />
      <article className="tc-article">
        <section className="tc-sec" id="versions"><SecHead {...SECTIONS[0]} />
          <p className="tc-p">IPv4 and IPv6 use different packet headers and address formats. The visualization lets the laptop and website support IPv4 only, IPv6 only, or both.</p>
          <DataTable head={["Version", "Address example", "Shown in the simulation"]} rows={[
            ["IPv4", "192.168.1.10", "A private laptop address; the home router applies NAT"],
            ["IPv6", "2001:db8:a::10", "The laptop’s example global address, carried without NAT"],
            ["IPv6 link-local", "fe80::1c4f:9e2a:7b3d:61a8", "An address with scope limited to the local link"]
          ]} />
          <p className="tc-p">The inspector shows 32-bit IPv4 and 128-bit IPv6 addresses. For the IPv6 examples it displays a 64-bit network prefix and a 64-bit interface ID. The double colon abbreviates one run of zero groups.</p>
        </section>
        <section className="tc-sec" id="dual"><SecHead {...SECTIONS[1]} />
          <p className="tc-p">Start with a dual-stack laptop, a website supporting both versions, and a middle network carrying both. Press <b>Send</b>: this model chooses IPv6.</p>
          <p className="tc-p">Change the middle to <b>IPv4-only network</b> with no helper. The IPv6 attempt fails and the laptop retries over IPv4. Follow the outbound packet, the NAT address change, and the reply returning to the laptop.</p>
          <p className="tc-p">Preview runs demonstrate the path. Real sends count toward the four exploration tasks; stage progress is saved when you continue.</p>
        </section>
        <section className="tc-sec" id="translation"><SecHead {...SECTIONS[2]} />
          <p className="tc-p">Choose an IPv6-only laptop and an IPv4-only website, with no helper. There is no shared version, so the attempt cannot proceed directly.</p>
          <p className="tc-p">Choose <b>Translation gateway</b>. The gateway rewrites the packet into the version the website understands and translates the reply back. The inspector shows the header and address changes.</p>
          <Figure n={1} title="Two helpers with different jobs">
            <DataTable head={["Helper", "What changes?", "When to try it"]} rows={[
              ["Translation", "The packet is rewritten between IPv4 and IPv6", "Laptop and website have no common version"],
              ["Tunnel", "An outer IPv4 packet carries the inner IPv6 packet", "Both endpoints use IPv6 but the middle carries only IPv4"]
            ]} />
          </Figure>
        </section>
        <section className="tc-sec" id="tunnel"><SecHead {...SECTIONS[3]} />
          <p className="tc-p">Set both endpoints to IPv6 only and the middle to IPv4 only. First send with no helper, then enable <b>Tunnel</b>.</p>
          <p className="tc-p">Router A wraps the IPv6 packet in IPv4, and router B removes the outer header. The original IPv6 packet continues to the website. The reply crosses the tunnel in the reverse direction.</p>
          <p className="tc-p">Inspect both inner and outer addresses during the crossing. The helper carries IPv6 across the IPv4-only section; it does not change an IPv6-only endpoint into an IPv4 endpoint.</p>
        </section>
        <section className="tc-sec" id="firewall"><SecHead {...SECTIONS[4]} />
          <p className="tc-p">Choose a dual-stack laptop and enable <b>Inbound attacker</b>. With <b>IPv4 rules only</b>, this demonstration blocks the IPv4 attempt but allows the unchecked IPv6 attempt to reach the laptop.</p>
          <p className="tc-p">Repeat with <b>IPv4 + IPv6 rules</b>. Both attempts are blocked. This is the upload’s example of an incomplete firewall policy; protection depends on the configured rules.</p>
          <p className="tc-p">Compare the packet inspector and journey strip. Supporting both versions also means accounting for both in firewall rules, logs, and monitoring.</p>
        </section>
        <Takeaway>Endpoints and the path need compatible IP versions. Dual stack provides a choice, translation converts between versions, and tunnels carry one inside another. Firewall policy must cover every enabled version.</Takeaway>
      </article>
    </div></div>
    <footer className="tc-foot"><div className="tc-foot-next"><span>Up next</span><b>Visualize</b></div>
      <StageContinue topicId={topicId} stage="concept" href={continueHref} style={{ background:"linear-gradient(120deg,#1d4ed8,#1739a8)", color:"#fff" }}>Continue to Visualize <Icon name="ic-arrow" size={15} /></StageContinue>
    </footer>
  </div>;
}
