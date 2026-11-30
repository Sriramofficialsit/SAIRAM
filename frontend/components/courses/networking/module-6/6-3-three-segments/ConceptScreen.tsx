"use client";

import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import { DataTable, Figure, SecHead, SectionIndex, Takeaway } from "@/components/courses/networking/shared/concept-kit";
import "@/components/courses/networking/shared/concept.css";

const SECTIONS = [
  { id: "handshake", n: "01", kicker: "TCP setup", title: "Three segments before data" },
  { id: "numbers", n: "02", kicker: "Sequence space", title: "Why a SYN adds one" },
  { id: "failure", n: "03", kicker: "No listener and loss", title: "What failure looks like" },
  { id: "halfopen", n: "04", kicker: "Incomplete setup", title: "Half-open connections" },
  { id: "close", n: "05", kicker: "TCP teardown", title: "FIN, acknowledgement, and TIME-WAIT" },
];

export default function ConceptScreen({ topicId = "6-3", continueHref, tracker }: {
  topicId?: string;
  continueHref: string;
  tracker: { label: string; exitHref: string; xp: number };
}) {
  return <div className="tc-page">
    <StepTracker current="concept" topicSlug={topicId} progressPct={20} {...tracker} />
    <section className="tc-hero-band"><div className="tc-hero"><div>
      <div className="tc-pill"><i />Technical concept - Topic 6.3</div>
      <h1 className="disp tc-h1">Three segments <span className="grad">before any data</span></h1>
      <p className="tc-lead">TCP establishes shared state before an application sends bytes. Follow the SYN, SYN-ACK, and ACK, then test loss, closed ports, incomplete handshakes, and connection close.</p>
      <ul className="tc-meta"><li><Icon name="ic-list" size={15} />5 sections</li><li><Icon name="ic-globe" size={15} />TCP handshake</li><li><Icon name="ic-eye" size={15} />Interactive simulation next</li></ul>
    </div>
    <svg viewBox="0 0 420 240" role="img" aria-label="The three messages in a TCP handshake" style={{ width:"100%", height:"auto" }}>
      <rect x="15" y="20" width="390" height="200" rx="20" fill="#eef7ff" stroke="#8fd0f7" />
      <text x="75" y="55" fontSize="16" fill="#17315f">Client</text><text x="300" y="55" fontSize="16" fill="#17315f">Server</text>
      <path d="M100 85H300" stroke="#f3b72e" strokeWidth="4" /><text x="164" y="78" fontSize="15" fill="#8b5a00">SYN, seq=x</text>
      <path d="M300 130H100" stroke="#5aa2f5" strokeWidth="4" /><text x="145" y="123" fontSize="15" fill="#174bc1">SYN-ACK, ack=x+1</text>
      <path d="M100 175H300" stroke="#13c99a" strokeWidth="4" /><text x="158" y="168" fontSize="15" fill="#087b5e">ACK, seq=x+1</text>
      <text x="210" y="205" textAnchor="middle" fontSize="13" fill="#7383a7">Both sides are established after the final ACK.</text>
    </svg></div></section>
    <div className="tc-wrap"><div className="tc-layout"><SectionIndex items={SECTIONS} />
      <article className="tc-article">
        <section className="tc-sec" id="handshake"><SecHead {...SECTIONS[0]} />
          <p className="tc-p">A client starts a TCP connection with SYN. The listening server answers SYN-ACK, and the client acknowledges that answer. Only after this three-way handshake can both ends treat the connection as established.</p>
          <DataTable head={["Segment", "Sender", "Meaning"]} rows={[["SYN","Client","Request a connection and announce x"],["SYN-ACK","Server","Announce y and acknowledge x + 1"],["ACK","Client","Acknowledge y + 1; data may follow"]]} />
        </section>
        <section className="tc-sec" id="numbers"><SecHead {...SECTIONS[1]} />
          <p className="tc-p">Sequence numbers count bytes in one direction. SYN and FIN each consume one position in that count even though they carry no application data. That is why the reply to a SYN with sequence x acknowledges x + 1.</p>
          <Figure n={1} title="Predict the acknowledgement"><p className="tc-p">The visualizer gives each endpoint a fresh random initial sequence number. Choose the expected acknowledgement before Send, then compare it with the segment header.</p></Figure>
        </section>
        <section className="tc-sec" id="failure"><SecHead {...SECTIONS[2]} />
          <p className="tc-p">If a SYN is lost, the client cannot know whether the network lost it or the server is slow, so it waits for a timer and retransmits. If a host receives a SYN for a closed port, it returns RST, ACK instead of SYN-ACK.</p>
        </section>
        <section className="tc-sec" id="halfopen"><SecHead {...SECTIONS[3]} />
          <p className="tc-p">A server may allocate temporary state after its SYN-ACK while it waits for the final ACK. A SYN scan or a forged source can deliberately leave that state incomplete. Real systems place limits and defenses around this pending state.</p>
        </section>
        <section className="tc-sec" id="close"><SecHead {...SECTIONS[4]} />
          <p className="tc-p">TCP closes each byte stream independently. In the usual close, one side sends FIN, the peer acknowledges it, then sends its own FIN and receives a final ACK. TIME-WAIT helps ensure late duplicate segments do not affect a later connection.</p>
          <p className="tc-p">Complete each of the six tasks by choosing a scenario and pressing Send or Replay. Previews do not count. Continue to Game unlocks only after all six tasks are complete.</p>
        </section>
        <Takeaway>The handshake gives TCP shared connection state. Sequence and acknowledgement numbers make that state explicit, while retransmissions, resets, half-open attempts, and FINs reveal how a connection changes when the happy path breaks.</Takeaway>
      </article>
    </div></div>
    <footer className="tc-foot"><div className="tc-foot-next"><span>Up next</span><b>Visualize</b></div>
      <StageContinue topicId={topicId} stage="concept" href={continueHref} style={{ background:"linear-gradient(120deg,#1d4ed8,#1739a8)", color:"#fff" }}>Continue to Visualize <Icon name="ic-arrow" size={15} /></StageContinue>
    </footer>
  </div>;
}
