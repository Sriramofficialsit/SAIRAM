"use client";

import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import { DataTable, Figure, SecHead, SectionIndex, Takeaway } from "@/components/courses/networking/shared/concept-kit";
import "@/components/courses/networking/shared/concept.css";

// Explanations and exercises taken from the supplied Networking_3_4_viz.html.
const SECTIONS = [
  { id: "frame", n: "01", kicker: "Frames and NICs", title: "Who gets the frame?" },
  { id: "devices", n: "02", kicker: "Inside the LAN", title: "Four devices, different decisions" },
  { id: "learning", n: "03", kicker: "MAC learning", title: "The source teaches the switch" },
  { id: "sharing", n: "04", kicker: "Shared links", title: "Send two frames at once" },
  { id: "security", n: "05", kicker: "Port security", title: "Defend the MAC table" },
];

export default function ConceptScreen({ topicId = "3-4", continueHref, tracker }: {
  topicId?: string;
  continueHref: string;
  tracker: { label: string; exitHref: string; xp: number };
}) {
  return <div className="tc-page">
    <StepTracker current="concept" topicSlug={topicId} progressPct={20} {...tracker} />
    <section className="tc-hero-band"><div className="tc-hero"><div>
      <div className="tc-pill"><i />Technical concept · Topic 3.4</div>
      <h1 className="disp tc-h1">Who gets the <span className="grad">frame?</span></h1>
      <p className="tc-lead">Pick the device in the middle and send a frame between PCs. Watch where it goes, which NICs keep it, and how a switch learns its table.</p>
      <ul className="tc-meta"><li><Icon name="ic-list" size={15} />5 sections</li><li><Icon name="ic-cpu" size={15} />4 network devices</li><li><Icon name="ic-eye" size={15} />Interactive simulation next</li></ul>
    </div>
    <svg viewBox="0 0 420 240" role="img" aria-label="PC A sends a frame through a switch to PC C" style={{ width:"100%", height:"auto" }}>
      <path d="M80 120H340" stroke="#8cbaff" strokeWidth="4" />
      {[{ x:60, name:"PC A", color:"#fff0f6" }, { x:210, name:"Switch", color:"#e8f5ff" }, { x:360, name:"PC C", color:"#e5fbf4" }].map(node => <g key={node.name}>
        <rect x={node.x-40} y="80" width="80" height="80" rx="20" fill={node.color} stroke="#8cbaff" strokeWidth="2" />
        <text x={node.x} y="126" textAnchor="middle" fill="#17315f" fontSize="15" fontWeight="700">{node.name}</text>
      </g>)}
      <rect x="111" y="40" width="48" height="28" rx="8" fill="#fff1bd" stroke="#f3b72e" />
      <text x="135" y="59" textAnchor="middle" fill="#8b5a00" fontSize="12">A → C</text>
      <text x="210" y="205" textAnchor="middle" fill="#5b6f98" fontSize="13">Learn the source. Look up the destination.</text>
    </svg></div></section>
    <div className="tc-wrap"><div className="tc-layout">
      <SectionIndex items={SECTIONS} />
      <article className="tc-article">
        <section className="tc-sec" id="frame"><SecHead {...SECTIONS[0]} />
          <p className="tc-p">Each computer has a network interface card (NIC). The simulation labels a frame with its sender and receiver. A NIC keeps a frame addressed to its own MAC address; it accepts broadcasts and ignores frames addressed to another PC.</p>
          <Figure n={1} title="Read the frame inspector" note="The simulation shortens the PCs’ MAC addresses to make them easier to follow.">
            <DataTable head={["Field", "Example", "Meaning"]} rows={[["Source MAC", "AA:01", "PC A sent this frame"], ["Destination MAC", "AA:03", "PC C is the intended receiver"], ["Broadcast destination", "FF:FF:FF:FF:FF:FF", "Every NIC should accept it"]]} />
          </Figure>
        </section>
        <section className="tc-sec" id="devices"><SecHead {...SECTIONS[1]} />
          <DataTable head={["Device", "What the simulation shows"]} rows={[
            ["Repeater", "Rebuilds a weakened signal and sends it on; it does not read addresses."],
            ["Hub", "Repeats the signal out of every other port. Every connected PC sees the frame."],
            ["Bridge", "Learns which segment holds each source. It can keep a frame on its own side or forward it across."],
            ["Switch", "Learns source MAC addresses and ports. A known destination uses one port; an unknown destination or broadcast is flooded."]
          ]} />
          <p className="tc-p">In repeater mode, the example splits a 180 m run into two 90 m stretches. The signal-strength meter is illustrative. In bridge mode, two hubs form two shared segments.</p>
        </section>
        <section className="tc-sec" id="learning"><SecHead {...SECTIONS[2]} />
          <p className="tc-p">Send <b>PC A → PC C</b> with an empty switch table. The switch learns PC A from the source address and floods the unknown destination. Send <b>PC C → PC A</b> next: the reply goes to PC A’s learned port.</p>
          <p className="tc-p">The bridge learns sources too. Send PC B → PC D, then PC A → PC B. Once the bridge knows that B is on segment 1, the second frame stays on that side.</p>
          <p className="tc-p">Preview runs demonstrate the animation. Press <b>Send</b> to teach the table and count an exploration task; <b>Clear</b> empties the current device’s table.</p>
        </section>
        <section className="tc-sec" id="sharing"><SecHead {...SECTIONS[3]} />
          <p className="tc-p">Select <b>Two at once</b> on the hub. The frames collide on the shared link, and the PCs wait before resending. On the switch, each PC has its own link and the example delivers both frames without that collision.</p>
          <p className="tc-p">A bridge separates the two segments, but the PCs sharing a hub within one segment can still collide. Compare the outcome banner and the “Who saw the frame” strip.</p>
        </section>
        <section className="tc-sec" id="security"><SecHead {...SECTIONS[4]} />
          <p className="tc-p">Enable <b>MAC flooding</b> in switch mode. In this simplified demonstration, fake source addresses fill the eight-entry table, and the attacker receives a copy of flooded traffic.</p>
          <p className="tc-p">Repeat with <b>Port security On</b>. The simulation allows one MAC address on port 5; a second address shuts down that port. Compare the MAC table and the attacker’s status with protection off and on.</p>
        </section>
        <Takeaway>Repeaters and hubs work with signals. Bridges and switches learn source addresses to decide where frames go. Use the visualization to compare delivery, collisions, MAC learning, and port security.</Takeaway>
      </article>
    </div></div>
    <footer className="tc-foot"><div className="tc-foot-next"><span>Up next</span><b>Visualize</b></div>
      <StageContinue topicId={topicId} stage="concept" href={continueHref} style={{ background:"linear-gradient(120deg,#1d4ed8,#1739a8)", color:"#fff" }}>Continue to Visualize <Icon name="ic-arrow" size={15} /></StageContinue>
    </footer>
  </div>;
}
