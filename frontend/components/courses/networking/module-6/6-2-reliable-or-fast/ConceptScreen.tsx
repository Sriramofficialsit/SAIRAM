"use client";

import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import { DataTable, Figure, SecHead, SectionIndex, Takeaway } from "@/components/courses/networking/shared/concept-kit";
import "@/components/courses/networking/shared/concept.css";

// Content adapted from the supplied Networking_6_2_viz.html.
const SECTIONS = [
  {
    "id": "connect",
    "n": "01",
    "kicker": "TCP setup",
    "title": "Connect, then send"
  },
  {
    "id": "recovery",
    "n": "02",
    "kicker": "Lost messages",
    "title": "TCP fills the gap"
  },
  {
    "id": "udp",
    "n": "03",
    "kicker": "No transport recovery",
    "title": "What UDP delivers"
  },
  {
    "id": "flood",
    "n": "04",
    "kicker": "Handshake state",
    "title": "SYN floods and cookies"
  }
];

export default function ConceptScreen({ topicId = "6-2", continueHref, tracker }: {
  topicId?: string;
  continueHref: string;
  tracker: { label: string; exitHref: string; xp: number };
}) {
  return <div className="tc-page">
    <StepTracker current="concept" topicSlug={topicId} progressPct={20} {...tracker} />
    <section className="tc-hero-band"><div className="tc-hero"><div>
      <div className="tc-pill"><i />Technical concept · Topic 6.2</div>
      <h1 className="disp tc-h1">Reliable or fast? <span className="grad">Send six messages</span></h1>
      <p className="tc-lead">Choose TCP or UDP, decide whether message 3 is lost, and compare what the receiving program gets. Then explore a simulated attack on the TCP handshake.</p>
      <ul className="tc-meta"><li><Icon name="ic-list" size={15} />4 sections</li><li><Icon name="ic-globe" size={15} />TCP and UDP</li><li><Icon name="ic-eye" size={15} />Interactive simulation next</li></ul>
    </div>
    <svg viewBox="0 0 420 240" role="img" aria-label="TCP resends a lost message; UDP delivers the remaining messages without resending" style={{width:"100%",height:"auto"}}>
      <rect x="15" y="20" width="390" height="200" rx="20" fill="#eef7ff" stroke="#8fd0f7" />
      <text x="210" y="60" textAnchor="middle" fontSize="19" fill="#10234b">One missing message, two outcomes</text>
      <text x="210" y="110" textAnchor="middle" fontSize="17" fill="#1764ed">TCP: 1 2 [3 resent] 4 5 6</text>
      <text x="210" y="155" textAnchor="middle" fontSize="17" fill="#a46b08">UDP: 1 2 [missing] 4 5 6</text>
      <text x="210" y="195" textAnchor="middle" fontSize="13" fill="#7383a7">Compare delivery time and completeness.</text>
    </svg></div></section>
    <div className="tc-wrap"><div className="tc-layout">
      <SectionIndex items={SECTIONS} />
      <article className="tc-article">
        <section className="tc-sec" id="connect"><SecHead {...SECTIONS[0]} />
          <p className="tc-p">Select TCP and a clean network, then Send. The client and server exchange SYN, SYN-ACK, and ACK before sending data. The simulation uses six numbered messages, each carrying 500 bytes.</p>
          <p className="tc-p">Watch sequence numbers and acknowledgements in the inspector. An acknowledgement tells the sender which byte the receiver expects next. The receiving program gets the data in order.</p>
          <DataTable head={["In this model", "TCP", "UDP"]} rows={[["Setup","Three-way handshake","No handshake"],["Header shown","20 bytes","8 bytes"],["Acknowledgements","Yes","None from UDP"],["Missing message","Resent","No UDP resend"]]} />
        </section>
        <section className="tc-sec" id="recovery"><SecHead {...SECTIONS[1]} />
          <p className="tc-p">Make the network lose message 3 and send over TCP. Messages 4, 5, and 6 arrive, but the receiver holds them because byte 2001 is still missing.</p>
          <Figure n={1} title="Fill the gap before delivering later data"><p className="tc-p">Repeated ACK 2001 responses identify the missing bytes. After three duplicate acknowledgements, the sender performs a fast retransmit of message 3. The waiting messages can then reach the program together.</p></Figure>
          <p className="tc-p">The scoreboard records the resend and held messages. This delay behind missing data is head-of-line blocking.</p>
        </section>
        <section className="tc-sec" id="udp"><SecHead {...SECTIONS[2]} />
          <p className="tc-p">Keep message 3 lost and switch to UDP. The other five datagrams reach the program without waiting for it. UDP does not acknowledge or resend the missing datagram.</p>
          <p className="tc-p">On the clean network, all six happen to arrive. That does not add a delivery guarantee: the application must decide how to cope with loss or implement its own recovery. Compare the scoreboard instead of assuming every UDP application is always faster.</p>
        </section>
        <section className="tc-sec" id="flood"><SecHead {...SECTIONS[3]} />
          <p className="tc-p">Select SYN flood and run it with SYN cookies off. The simulated attacker sends connection requests without finishing the handshake, consuming the modeled server's pending-connection slots.</p>
          <p className="tc-p">Enable SYN cookies and send again. The model encodes handshake information in the SYN-ACK instead of reserving a pending slot immediately, allowing the legitimate client to complete its handshake.</p>
          <p className="tc-p">Complete the four tasks using Send or Replay. Automatic previews do not count. Continue unlocks after all four tasks and saves progress before opening the game.</p>
        </section>
        <Takeaway>TCP adds setup, acknowledgements, ordering, and recovery. UDP leaves those responsibilities to the application. Compare the delivered data and its timing, then see how SYN cookies address one form of handshake-state exhaustion.</Takeaway>
      </article>
    </div></div>
    <footer className="tc-foot"><div className="tc-foot-next"><span>Up next</span><b>Visualize</b></div>
      <StageContinue topicId={topicId} stage="concept" href={continueHref} style={{ background:"linear-gradient(120deg,#1d4ed8,#1739a8)", color:"#fff" }}>Continue to Visualize <Icon name="ic-arrow" size={15} /></StageContinue>
    </footer>
  </div>;
}
