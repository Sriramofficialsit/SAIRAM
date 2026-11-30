"use client";

import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import { DataTable, Figure, SecHead, SectionIndex, Takeaway } from "@/components/courses/networking/shared/concept-kit";
import "@/components/courses/networking/shared/concept.css";

// Content adapted from the supplied Networking_5_2_viz.html.
const SECTIONS = [
  { id: "parts", n: "01", kicker: "Reading an address", title: "Network part and host part" },
  { id: "journey", n: "02", kicker: "Delivery and replies", title: "Next door, or there and back" },
  { id: "private", n: "03", kicker: "Private networks", title: "An address the internet cannot deliver to" },
  { id: "special", n: "04", kicker: "Special addresses", title: "Self-assigned and loopback" },
  { id: "spoofing", n: "05", kicker: "Source addresses", title: "A log entry is a clue" },
];

export default function ConceptScreen({ topicId = "5-2", continueHref, tracker }: {
  topicId?: string;
  continueHref: string;
  tracker: { label: string; exitHref: string; xp: number };
}) {
  return <div className="tc-page">
    <StepTracker current="concept" topicSlug={topicId} progressPct={20} {...tracker} />
    <section className="tc-hero-band"><div className="tc-hero"><div>
      <div className="tc-pill"><i />Technical concept · Topic 5.2</div>
      <h1 className="disp tc-h1">Where does this <span className="grad">address lead?</span></h1>
      <p className="tc-lead">Pick a destination address and send a packet. Follow the network decisions, watch the reply swap addresses, and compare a forged source with the server’s log.</p>
      <ul className="tc-meta"><li><Icon name="ic-list" size={15} />5 sections</li><li><Icon name="ic-pin" size={15} />4 destinations</li><li><Icon name="ic-eye" size={15} />Interactive simulation next</li></ul>
    </div>
    <svg viewBox="0 0 420 240" role="img" aria-label="The example address 192.168.1.20 has a network part shown in blue and a host part shown in amber" style={{ width:"100%", height:"auto" }}>
      <rect x="30" y="65" width="260" height="80" rx="18" fill="#e6f6fa" stroke="#0891b2" strokeWidth="2" />
      <rect x="300" y="65" width="90" height="80" rx="18" fill="#fff4e0" stroke="#f5a524" strokeWidth="2" />
      <text x="160" y="114" textAnchor="middle" fontSize="30" fontWeight="700" fill="#087a91">192.168.1</text>
      <text x="345" y="114" textAnchor="middle" fontSize="30" fontWeight="700" fill="#a46b08">20</text>
      <text x="160" y="178" textAnchor="middle" fontSize="15" fill="#17315f">Network part</text>
      <text x="345" y="178" textAnchor="middle" fontSize="15" fill="#17315f">Host part</text>
      <text x="210" y="216" textAnchor="middle" fontSize="12" fill="#7383a7">Illustrated split; the subnet mask sets the real boundary.</text>
    </svg></div></section>
    <div className="tc-wrap"><div className="tc-layout">
      <SectionIndex items={SECTIONS} />
      <article className="tc-article">
        <section className="tc-sec" id="parts"><SecHead {...SECTIONS[0]} />
          <p className="tc-p">The visualization colours the network part blue and the host part amber. In its home-network example, the laptop and printer share <b>192.168.1</b>, while their final numbers distinguish the devices.</p>
          <p className="tc-p">This teaching view treats the first three numbers as the network part. The subnet mask determines the actual split; that detail is covered in a later topic.</p>
          <DataTable head={["Device", "Address in the simulation", "What to notice"]} rows={[
            ["Laptop", "192.168.1.10", "Leased address on the home network"],
            ["Printer", "192.168.1.20", "Same illustrated network part, different host"],
            ["Web server", "203.0.113.10", "A remote destination in the example"]
          ]} />
        </section>
        <section className="tc-sec" id="journey"><SecHead {...SECTIONS[1]} />
          <p className="tc-p">Send to the printer first. The packet stays on the home network and crosses the switch without needing a router. The reply swaps the source and destination addresses.</p>
          <Figure n={1} title="Follow a request to the web server" note="The upload introduces NAT here; its detailed operation belongs to a later topic.">
            <DataTable head={["Point in the journey", "Source", "Destination"]} rows={[
              ["Laptop sends", "192.168.1.10", "203.0.113.10"],
              ["Home router sends outward", "198.51.100.20", "203.0.113.10"],
              ["Server replies", "203.0.113.10", "198.51.100.20"],
              ["Home router returns the reply", "203.0.113.10", "192.168.1.10"]
            ]} />
          </Figure>
          <p className="tc-p">Check the web server log after a real send. In this scenario it records the home router’s outward address, rather than the laptop’s private address. Preview runs do not persist log entries or complete tasks.</p>
        </section>
        <section className="tc-sec" id="private"><SecHead {...SECTIONS[2]} />
          <p className="tc-p">Choose the office PC at <b>10.20.0.5</b>. That address identifies a device inside the office, but the home network has no direct route to that private network in this simulation.</p>
          <p className="tc-p">Watch the packet reach the ISP router and stop. Private addresses can be reused in different networks, so the public internet cannot use that address alone to find the office PC.</p>
        </section>
        <section className="tc-sec" id="special"><SecHead {...SECTIONS[3]} />
          <DataTable head={["Selection", "Example", "Behavior shown"]} rows={[
            ["Self-assigned laptop", "169.254.12.7", "The laptop received no lease and has no usable router for the chosen remote destination"],
            ["Itself", "127.0.0.1", "The loopback packet stays inside the laptop"]
          ]} />
          <p className="tc-p">Try the self-assigned address, then switch back to the leased address. Select loopback too: it works within the laptop, including when the self-assigned option is selected.</p>
        </section>
        <section className="tc-sec" id="spoofing"><SecHead {...SECTIONS[4]} />
          <p className="tc-p">Enable <b>IP spoofing</b>. The sender changes to the attacker. Send with the real source address, then choose the forged source address and send again.</p>
          <p className="tc-p">In the forged run, the server logs the claimed source, <b>198.51.100.77</b>, and sends its reply to that address. The “Really sent by” column reveals the attacker for teaching purposes; it is not information the server obtained from the source field.</p>
          <p className="tc-p">Compare the log rows and the reply paths. The demonstration shows why a source IP alone does not prove which person or device originated a packet.</p>
        </section>
        <Takeaway>The destination guides the packet’s journey, and the reply reverses the addresses it received. Private, link-local, and loopback addresses have different scopes. A logged source address is useful evidence, but it is not proof of identity.</Takeaway>
      </article>
    </div></div>
    <footer className="tc-foot"><div className="tc-foot-next"><span>Up next</span><b>Visualize</b></div>
      <StageContinue topicId={topicId} stage="concept" href={continueHref} style={{ background:"linear-gradient(120deg,#1d4ed8,#1739a8)", color:"#fff" }}>Continue to Visualize <Icon name="ic-arrow" size={15} /></StageContinue>
    </footer>
  </div>;
}
