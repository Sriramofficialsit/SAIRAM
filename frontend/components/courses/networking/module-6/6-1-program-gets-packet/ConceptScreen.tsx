"use client";

import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import { DataTable, Figure, SecHead, SectionIndex, Takeaway } from "@/components/courses/networking/shared/concept-kit";
import "@/components/courses/networking/shared/concept.css";

// Content adapted from the supplied Networking_6_1_viz.html.
const SECTIONS = [
  {
    "id": "program",
    "n": "01",
    "kicker": "Destination ports",
    "title": "One address, many programs"
  },
  {
    "id": "connections",
    "n": "02",
    "kicker": "Source ports",
    "title": "Two windows, two conversations"
  },
  {
    "id": "transport",
    "n": "03",
    "kicker": "TCP and UDP",
    "title": "Separate port spaces"
  },
  {
    "id": "privacy",
    "n": "04",
    "kicker": "On-path observer",
    "title": "Plain text and encryption"
  },
  {
    "id": "scan",
    "n": "05",
    "kicker": "Port discovery",
    "title": "A new port does not hide a service"
  }
];

export default function ConceptScreen({ topicId = "6-1", continueHref, tracker }: {
  topicId?: string;
  continueHref: string;
  tracker: { label: string; exitHref: string; xp: number };
}) {
  return <div className="tc-page">
    <StepTracker current="concept" topicSlug={topicId} progressPct={20} {...tracker} />
    <section className="tc-hero-band"><div className="tc-hero"><div>
      <div className="tc-pill"><i />Technical concept · Topic 6.1</div>
      <h1 className="disp tc-h1">Which program <span className="grad">gets the packet?</span></h1>
      <p className="tc-lead">One server, one IP address, five programs. Choose a port and transport, then watch the operating system deliver the packet and route the reply back to the correct client window.</p>
      <ul className="tc-meta"><li><Icon name="ic-list" size={15} />5 sections</li><li><Icon name="ic-globe" size={15} />Ports and programs</li><li><Icon name="ic-eye" size={15} />Interactive simulation next</li></ul>
    </div>
    <svg viewBox="0 0 420 240" role="img" aria-label="The operating system delivers packets to programs by transport and destination port" style={{width:"100%",height:"auto"}}>
      <rect x="15" y="20" width="390" height="200" rx="20" fill="#eef7ff" stroke="#8fd0f7" />
      <text x="210" y="58" textAnchor="middle" fontSize="19" fill="#10234b">One server, different programs</text>
      <text x="210" y="100" textAnchor="middle" fontSize="17" fill="#1764ed">TCP :443 to HTTPS</text>
      <text x="210" y="135" textAnchor="middle" fontSize="17" fill="#1764ed">TCP :80 to HTTP</text>
      <text x="210" y="170" textAnchor="middle" fontSize="17" fill="#1764ed">TCP :22 to SSH</text>
      <text x="210" y="200" textAnchor="middle" fontSize="13" fill="#7383a7">The destination port identifies the listener.</text>
    </svg></div></section>
    <div className="tc-wrap"><div className="tc-layout">
      <SectionIndex items={SECTIONS} />
      <article className="tc-article">
        <section className="tc-sec" id="program"><SecHead {...SECTIONS[0]} />
          <p className="tc-p">The IP address gets the packet to the server. Its operating system uses the transport protocol and destination port to find the listening program. Send to port 443, then port 80: the server address stays the same while the receiving program changes.</p>
          <DataTable head={["Program in this model", "Transport and port", "Payload"]} rows={[["HTTPS","TCP 443; HTTP/3 on UDP 443","Encrypted"],["HTTP","TCP 80","Plain text"],["SSH","TCP 22, or 2222 when moved","Encrypted"],["Telnet","TCP 23","Plain text"],["DNS","UDP 53","Plain text"]]} />
        </section>
        <section className="tc-sec" id="connections"><SecHead {...SECTIONS[1]} />
          <p className="tc-p">Send to TCP 443 from Window 1, then Window 2. Compare the connection rows: the IP addresses and destination port match, but each window has a different source port.</p>
          <Figure n={1} title="The five parts of a conversation"><p className="tc-p">Protocol, source IP, source port, destination IP, and destination port form the 5-tuple. The reply swaps the source and destination addresses and ports so the client operating system can deliver it to the correct window.</p></Figure>
          <p className="tc-p">The port ruler shows system ports 0-1023, registered ports 1024-49151, and dynamic/private ports 49152-65535. This model starts allocating client ports at 51514.</p>
        </section>
        <section className="tc-sec" id="transport"><SecHead {...SECTIONS[2]} />
          <p className="tc-p">TCP and UDP have separate port spaces. Select port 80 and UDP: the HTTP program listens on TCP 80, so it does not receive this UDP packet.</p>
          <p className="tc-p">Use the inspector and journey details to compare a successful delivery with a refused TCP connection or an unreachable UDP destination. Selecting a program also chooses one of its listening endpoints.</p>
        </section>
        <section className="tc-sec" id="privacy"><SecHead {...SECTIONS[3]} />
          <p className="tc-p">Send to Telnet, then SSH. The simulated on-path observer can read the plain-text Telnet login, while SSH protects its payload. The example credentials belong only to the demonstration.</p>
          <p className="tc-p">HTTP and HTTPS show the same distinction. Encryption protects the payload; the protocol, addresses, and ports remain visible to the observer.</p>
        </section>
        <section className="tc-sec" id="scan"><SecHead {...SECTIONS[4]} />
          <p className="tc-p">Move SSH from port 22 to 2222. Clients must use the new port, but the program still listens. Run <b>Scan all TCP ports</b> and watch the results identify SSH at its new endpoint.</p>
          <p className="tc-p">The scan is entirely simulated. It probes the modeled TCP port space; the UDP listeners need a separate UDP scan. Changing a port is not equivalent to hiding or protecting a service.</p>
          <p className="tc-p">Complete all five tasks with Send and Scan. Replay repeats the previous operation; Clear resets the connection table. Continue unlocks when the tasks are complete and saves progress before opening the game.</p>
        </section>
        <Takeaway>IP addresses identify hosts. Transport protocols and port numbers identify conversations and listening programs. Encryption protects payloads, while changing a port does not hide an open service from a scan.</Takeaway>
      </article>
    </div></div>
    <footer className="tc-foot"><div className="tc-foot-next"><span>Up next</span><b>Visualize</b></div>
      <StageContinue topicId={topicId} stage="concept" href={continueHref} style={{ background:"linear-gradient(120deg,#1d4ed8,#1739a8)", color:"#fff" }}>Continue to Visualize <Icon name="ic-arrow" size={15} /></StageContinue>
    </footer>
  </div>;
}
