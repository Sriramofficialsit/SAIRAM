"use client";

import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import { DataTable, Figure, SecHead, SectionIndex, Takeaway } from "@/components/courses/networking/shared/concept-kit";
import "@/components/courses/networking/shared/concept.css";

// Content adapted from the supplied Networking_5_4_viz.html.
const SECTIONS = [
  {
    "id": "sharing",
    "n": "01",
    "kicker": "NAT and PAT",
    "title": "Share one public address"
  },
  {
    "id": "inbound",
    "n": "02",
    "kicker": "Inbound traffic",
    "title": "Knock from outside"
  },
  {
    "id": "carrier",
    "n": "03",
    "kicker": "Carrier NAT",
    "title": "Behind the carrier"
  },
  {
    "id": "security",
    "n": "04",
    "kicker": "Connection direction",
    "title": "NAT is not a firewall"
  }
];

export default function ConceptScreen({ topicId = "5-4", continueHref, tracker }: {
  topicId?: string;
  continueHref: string;
  tracker: { label: string; exitHref: string; xp: number };
}) {
  return <div className="tc-page">
    <StepTracker current="concept" topicSlug={topicId} progressPct={20} {...tracker} />
    <section className="tc-hero-band"><div className="tc-hero"><div>
      <div className="tc-pill"><i />Technical concept · Topic 5.4</div>
      <h1 className="disp tc-h1">Who is behind <span className="grad">one public address</span>?</h1>
      <p className="tc-lead">Send traffic out of a home network and back in. Follow address and port changes, compare NAT table rows, and see what happens when a connection starts outside.</p>
      <ul className="tc-meta"><li><Icon name="ic-list" size={15} />4 sections</li><li><Icon name="ic-globe" size={15} />NAT and PAT</li><li><Icon name="ic-eye" size={15} />Interactive simulation next</li></ul>
    </div>
    <svg viewBox="0 0 420 240" role="img" aria-label="Laptop and phone share one public address through different translated ports" style={{width:"100%",height:"auto"}}>
      <rect x="15" y="25" width="390" height="190" rx="20" fill="#eef7ff" stroke="#8fd0f7" />
      <text x="210" y="60" textAnchor="middle" fontSize="18" fill="#10234b">Two devices, one public address</text>
      <text x="210" y="100" textAnchor="middle" fontSize="16" fill="#1764ed">Laptop: 192.168.1.10</text>
      <text x="210" y="130" textAnchor="middle" fontSize="16" fill="#1764ed">Phone: 192.168.1.23</text>
      <text x="210" y="170" textAnchor="middle" fontSize="18" fill="#10234b">Public: 198.51.100.4</text>
      <text x="210" y="195" textAnchor="middle" fontSize="13" fill="#7383a7">PAT uses ports to tell the replies apart.</text>
    </svg></div></section>
    <div className="tc-wrap"><div className="tc-layout">
      <SectionIndex items={SECTIONS} />
      <article className="tc-article">
        <section className="tc-sec" id="sharing"><SecHead {...SECTIONS[0]} />
          <p className="tc-p">The laptop, phone, and camera have private addresses inside the home. With PAT enabled, the router rewrites outgoing source addresses and ports. The website sees the router?s public address, while the NAT table records where each reply belongs.</p>
          <DataTable head={["Device", "Private address", "Internet sees"]} rows={[["Laptop","192.168.1.10","198.51.100.4"],["Phone","192.168.1.23","198.51.100.4"],["Camera","192.168.1.50","198.51.100.4"]]} />
          <p className="tc-p">Send from the laptop, then the phone. Compare the rows: the public address is shared, but translated ports differ. Follow the return packet as the router translates its destination back to the right device.</p>
          <p className="tc-p">Switch NAT off and send again. In this simulation the packet leaves with a private source and is dropped on the internet. Preview runs demonstrate the path; real sends populate the table and count toward exploration tasks.</p>
        </section>
        <section className="tc-sec" id="inbound"><SecHead {...SECTIONS[1]} />
          <p className="tc-p">Choose <b>Outsider ? port 8080</b> with forwarding off. No inside device started this connection, so no table row tells the router where to send it. The packet is dropped.</p>
          <p className="tc-p">Enable <b>Forward port 8080</b> and send again. The permanent rule rewrites the destination to the camera at 192.168.1.50:8080. In this model, the outsider reaches the camera through that rule.</p>
          <Figure n={1} title="Two ways a mapping appears"><DataTable head={["Mapping", "Created by", "Purpose"]} rows={[["Outbound PAT row","A device sends first","Route replies to that connection"],["Port-forward rule","A configured rule","Direct inbound port 8080 to the camera"]]} /></Figure>
        </section>
        <section className="tc-sec" id="carrier"><SecHead {...SECTIONS[2]} />
          <p className="tc-p">Switch the ISP to <b>CGNAT (shared)</b>. The home router?s outside address becomes 100.64.0.7, from the shared range 100.64.0.0/10. The ISP translates it again to 198.51.100.200.</p>
          <p className="tc-p">Outbound traffic passes through two NATs. A website sees the carrier?s address, shared by multiple customers. An address alone therefore does not identify one device or one customer.</p>
          <p className="tc-p">Keep the camera forward rule on and try inbound port 8080. In this scenario the carrier has no matching entry, so the packet is dropped before it reaches the home rule.</p>
        </section>
        <section className="tc-sec" id="security"><SecHead {...SECTIONS[3]} />
          <p className="tc-p">Choose <b>Camera malware calls out</b> with PAT enabled. The camera starts a connection to its controller; NAT creates a row and lets the reply return through it.</p>
          <p className="tc-p">NAT translates addresses and ports. It does not inspect whether the connection is wanted or malicious. The simulation shows why dropped unsolicited traffic does not make NAT a substitute for firewall policy.</p>
          <p className="tc-p">Use the packet inspector, journey strip, and NAT table together. Replay repeats the selected scenario; Clear resets the dynamic table. Complete the four exploration tasks, then continue using the shared lesson controls.</p>
        </section>
        <Takeaway>PAT lets multiple devices share an address by tracking ports. Port forwarding opens an inbound mapping, CGNAT adds another translation layer, and an outbound malware connection can receive replies through NAT.</Takeaway>
      </article>
    </div></div>
    <footer className="tc-foot"><div className="tc-foot-next"><span>Up next</span><b>Visualize</b></div>
      <StageContinue topicId={topicId} stage="concept" href={continueHref} style={{ background:"linear-gradient(120deg,#1d4ed8,#1739a8)", color:"#fff" }}>Continue to Visualize <Icon name="ic-arrow" size={15} /></StageContinue>
    </footer>
  </div>;
}
