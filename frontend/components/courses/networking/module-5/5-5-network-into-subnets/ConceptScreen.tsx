"use client";

import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import { DataTable, Figure, SecHead, SectionIndex, Takeaway } from "@/components/courses/networking/shared/concept-kit";
import "@/components/courses/networking/shared/concept.css";

// Content adapted from the supplied Networking_5_5_viz.html.
const SECTIONS = [
  {
    "id": "split",
    "n": "01",
    "kicker": "Subnet sizes",
    "title": "Split one network"
  },
  {
    "id": "ranges",
    "n": "02",
    "kicker": "Address inspector",
    "title": "Find the usable range"
  },
  {
    "id": "routes",
    "n": "03",
    "kicker": "Packet paths",
    "title": "Direct or through the router?"
  },
  {
    "id": "practice",
    "n": "04",
    "kicker": "Explore",
    "title": "Predict and follow the reply"
  }
];

export default function ConceptScreen({ topicId = "5-5", continueHref, tracker }: {
  topicId?: string;
  continueHref: string;
  tracker: { label: string; exitHref: string; xp: number };
}) {
  return <div className="tc-page">
    <StepTracker current="concept" topicSlug={topicId} progressPct={20} {...tracker} />
    <section className="tc-hero-band"><div className="tc-hero"><div>
      <div className="tc-pill"><i />Technical concept · Topic 5.5</div>
      <h1 className="disp tc-h1">Split one network <span className="grad">into subnets</span></h1>
      <p className="tc-lead">Choose how many subnets to make, inspect their address ranges, then send packets between devices and watch the route they take.</p>
      <ul className="tc-meta"><li><Icon name="ic-list" size={15} />4 sections</li><li><Icon name="ic-globe" size={15} />Subnet masks and routing</li><li><Icon name="ic-eye" size={15} />Interactive simulation next</li></ul>
    </div>
    <svg viewBox="0 0 420 240" role="img" aria-label="A /24 network divided into four /26 subnets" style={{width:"100%",height:"auto"}}>
      <rect x="10" y="20" width="400" height="200" rx="20" fill="#eef7ff" stroke="#8fd0f7" />
      <text x="210" y="55" textAnchor="middle" fontSize="20" fill="#10234b">192.168.1.0/24</text>
      <text x="210" y="95" textAnchor="middle" fontSize="16" fill="#1764ed">Staff: 192.168.1.0/26</text>
      <text x="210" y="125" textAnchor="middle" fontSize="16" fill="#14a87f">Guests: 192.168.1.64/26</text>
      <text x="210" y="155" textAnchor="middle" fontSize="16" fill="#ef8a2a">Servers: 192.168.1.128/26</text>
      <text x="210" y="185" textAnchor="middle" fontSize="16" fill="#b14fd4">Cameras: 192.168.1.192/26</text>
    </svg></div></section>
    <div className="tc-wrap"><div className="tc-layout">
      <SectionIndex items={SECTIONS} />
      <article className="tc-article">
        <section className="tc-sec" id="split"><SecHead {...SECTIONS[0]} />
          <p className="tc-p">Start with 192.168.1.0/24. The simulation divides this network into one, two, or four equal subnets. Borrowing host bits increases the network prefix and reduces the addresses available in each subnet.</p>
          <DataTable head={["Subnets", "Prefix", "Mask", "Usable hosts each"]} rows={[["1","/24","255.255.255.0","254"],["2","/25","255.255.255.128","126"],["4","/26","255.255.255.192","62"]]} />
          <p className="tc-p">Choose four subnets to separate Staff, Guests, Servers, and Cameras. Each device receives an address from its group, and each subnet has a router gateway.</p>
        </section>
        <section className="tc-sec" id="ranges"><SecHead {...SECTIONS[1]} />
          <p className="tc-p">Select a subnet name to inspect its network address, broadcast address, usable range, and gateway. In this model, the first usable address is assigned to the router port.</p>
          <Figure n={1} title="Four /26 address ranges"><DataTable head={["Group", "Network", "Usable range", "Broadcast"]} rows={[["Staff","192.168.1.0","192.168.1.1 - 192.168.1.62","192.168.1.63"],["Guests","192.168.1.64","192.168.1.65 - 192.168.1.126","192.168.1.127"],["Servers","192.168.1.128","192.168.1.129 - 192.168.1.190","192.168.1.191"],["Cameras","192.168.1.192","192.168.1.193 - 192.168.1.254","192.168.1.255"]]} /></Figure>
          <p className="tc-p">Each /26 contains 64 addresses. Excluding the network and broadcast addresses leaves 62 usable addresses, including the gateway.</p>
        </section>
        <section className="tc-sec" id="routes"><SecHead {...SECTIONS[2]} />
          <p className="tc-p">Tap a sender, then a receiver. The sender compares the network portions of the source and destination using the subnet mask. The inspector shows the address AND mask results.</p>
          <p className="tc-p">Matching network results mean the devices share a subnet: the switch delivers the packet directly. Different results mean the sender passes the packet to its gateway, and the router forwards it into the destination subnet.</p>
          <p className="tc-p">The visualization animates both the ping and its reply. Select a device to inspect its address, mask, network, gateway, and subnet.</p>
        </section>
        <section className="tc-sec" id="practice"><SecHead {...SECTIONS[3]} />
          <p className="tc-p">Complete five tasks: split into four subnets, inspect a subnet, send within a subnet, send across subnets, and predict a route.</p>
          <p className="tc-p">Choose <b>Direct</b> or <b>Via the router</b> before selecting two devices. The reply confirms whether the prediction matched the route. <b>Send</b> chooses a pair, while <b>Replay</b> repeats the previous pair.</p>
          <p className="tc-p">Compare one, two, and four subnets to see how addresses and routes change. Continue with the shared lesson controls when ready.</p>
        </section>
        <Takeaway>A subnet mask identifies the network portion of an address. Devices on the same subnet communicate through their switch; packets between subnets pass through the router.</Takeaway>
      </article>
    </div></div>
    <footer className="tc-foot"><div className="tc-foot-next"><span>Up next</span><b>Visualize</b></div>
      <StageContinue topicId={topicId} stage="concept" href={continueHref} style={{ background:"linear-gradient(120deg,#1d4ed8,#1739a8)", color:"#fff" }}>Continue to Visualize <Icon name="ic-arrow" size={15} /></StageContinue>
    </footer>
  </div>;
}
