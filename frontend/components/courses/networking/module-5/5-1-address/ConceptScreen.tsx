"use client";

import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import { DataTable, Figure, SecHead, SectionIndex, Takeaway } from "@/components/courses/networking/shared/concept-kit";
import "@/components/courses/networking/shared/concept.css";

// Explanations adapted from the supplied Networking_5_1_viz.html.
const SECTIONS = [
  { id: "addresses", n: "01", kicker: "Two addresses", title: "Which address gets it there?" },
  { id: "arp", n: "02", kicker: "Address resolution", title: "Ask, then remember" },
  { id: "routing", n: "03", kicker: "Across networks", title: "A new frame on each link" },
  { id: "moving", n: "04", kicker: "Changing networks", title: "Office to café" },
  { id: "security", n: "05", kicker: "ARP spoofing", title: "Survive the liar" },
];

export default function ConceptScreen({ topicId = "5-1", continueHref, tracker }: {
  topicId?: string;
  continueHref: string;
  tracker: { label: string; exitHref: string; xp: number };
}) {
  return <div className="tc-page">
    <StepTracker current="concept" topicSlug={topicId} progressPct={20} {...tracker} />
    <section className="tc-hero-band"><div className="tc-hero"><div>
      <div className="tc-pill"><i />Technical concept · Topic 5.1</div>
      <h1 className="disp tc-h1">Which <span className="grad">address</span> gets it there?</h1>
      <p className="tc-lead">Pick a network and a destination, then send a packet from a laptop. Watch ARP find the MAC address it needs, and see which address changes at each router.</p>
      <ul className="tc-meta"><li><Icon name="ic-list" size={15} />5 sections</li><li><Icon name="ic-pin" size={15} />IP and MAC addresses</li><li><Icon name="ic-eye" size={15} />Interactive simulation next</li></ul>
    </div>
    <svg viewBox="0 0 420 250" role="img" aria-label="A laptop sends a packet through a gateway to a web server, with a new frame on each link" style={{ width:"100%", height:"auto" }}>
      <path d="M65 120H355" stroke="#8cbaff" strokeWidth="4" />
      {[{ x:60, name:"Laptop", fill:"#e8f5ff" }, { x:210, name:"Gateway", fill:"#e5fbf4" }, { x:360, name:"Server", fill:"#f0eaff" }].map(node => <g key={node.name}>
        <rect x={node.x-43} y="80" width="86" height="80" rx="20" fill={node.fill} stroke="#8cbaff" strokeWidth="2" />
        <text x={node.x} y="126" textAnchor="middle" fill="#17315f" fontSize="14" fontWeight="700">{node.name}</text>
      </g>)}
      <text x="210" y="45" textAnchor="middle" fill="#174bc1" fontSize="15" fontWeight="700">IP: the destination across networks</text>
      <text x="210" y="205" textAnchor="middle" fill="#5b6f98" fontSize="14">MAC: the next device on this link</text>
    </svg></div></section>
    <div className="tc-wrap"><div className="tc-layout">
      <SectionIndex items={SECTIONS} />
      <article className="tc-article">
        <section className="tc-sec" id="addresses"><SecHead {...SECTIONS[0]} />
          <p className="tc-p">The upload follows a laptop sending to a local printer or a web server on another network. The frame inspector separates the MAC addresses used on the current link from the IP addresses of the packet’s endpoints.</p>
          <DataTable head={["Address", "Example from the office", "Role in the simulation"]} rows={[
            ["Laptop IP", "192.168.1.23", "Identifies the laptop on its current network"],
            ["Laptop MAC", "3C:22:FB:7A:91:0E", "The laptop’s fixed link-layer address"],
            ["Gateway IP", "192.168.1.1", "The next hop for the remote web server"],
            ["Web server IP", "203.0.113.10", "The packet’s remote destination"]
          ]} />
        </section>
        <section className="tc-sec" id="arp"><SecHead {...SECTIONS[1]} />
          <p className="tc-p">With an empty cache, the laptop asks an ARP question: <b>Who has this IP address?</b> The question is broadcast on the local network. The answer provides a MAC address that the laptop saves in its ARP cache.</p>
          <p className="tc-p">Choose the printer and press <b>Send</b>. Then send again. The first run asks with ARP; the second can use the saved entry. <b>Clear</b> empties the cache so you can repeat the comparison.</p>
          <p className="tc-p">Preview animations do not save entries or count tasks. Real sends populate the cache as their answers arrive.</p>
        </section>
        <section className="tc-sec" id="routing"><SecHead {...SECTIONS[2]} />
          <Figure n={1} title="Local destination or another network?" note="The upload keeps the IP pair fixed to illustrate routing. Its inspector explains that NAT can rewrite the source IP when leaving a private network.">
            <DataTable head={["Destination", "Whose MAC does ARP find?", "What happens next?"]} rows={[
              ["Printer on this network", "The printer’s MAC", "A single frame crosses the switch to the printer"],
              ["Web server on another network", "The gateway’s local MAC", "Routers build new frames for the following links"]
            ]} />
          </Figure>
          <p className="tc-p">The laptop does not need the remote web server’s MAC address. Select the web server and follow the link-by-link strip: each router changes the MAC pair when it creates the next frame.</p>
        </section>
        <section className="tc-sec" id="moving"><SecHead {...SECTIONS[3]} />
          <p className="tc-p">Switch from the office to café Wi-Fi. In the simulation, the laptop gets <b>10.0.0.57</b> on the new network and starts with a fresh ARP cache.</p>
          <p className="tc-p">Send once with the fixed manufacturer MAC, then with a random MAC per network. The fixed address is recognisable across the two examples; the per-network address makes that comparison harder. The inspector shows whether the address is set by the manufacturer or software.</p>
        </section>
        <section className="tc-sec" id="security"><SecHead {...SECTIONS[4]} />
          <p className="tc-p">Enable the <b>ARP spoofer</b>. The attacker sends a fake answer claiming that the requested IP is at the attacker’s MAC. In this demonstration, the laptop accepts it, sends traffic through the attacker, and the attacker forwards it onward.</p>
          <p className="tc-p">Compare <b>None</b> with <b>Encryption (HTTPS)</b>. The poisoned cache and detour remain in both runs. Encryption changes what the attacker can read: the protected content appears scrambled.</p>
          <p className="tc-p">Watch the fake cache entry, highlighted address changes, and outcome banner. Turning the risk off removes fake entries so you can try ordinary delivery again.</p>
        </section>
        <Takeaway>ARP finds the MAC address of the next device on the local link. Routers create new frames as the packet moves between networks. Encryption protects content even when spoofing diverts the traffic.</Takeaway>
      </article>
    </div></div>
    <footer className="tc-foot"><div className="tc-foot-next"><span>Up next</span><b>Visualize</b></div>
      <StageContinue topicId={topicId} stage="concept" href={continueHref} style={{ background:"linear-gradient(120deg,#1d4ed8,#1739a8)", color:"#fff" }}>Continue to Visualize <Icon name="ic-arrow" size={15} /></StageContinue>
    </footer>
  </div>;
}
