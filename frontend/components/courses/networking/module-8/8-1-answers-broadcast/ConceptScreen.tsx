"use client";

import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import { DataTable, Figure, SecHead, SectionIndex, Takeaway } from "@/components/courses/networking/shared/concept-kit";
import "@/components/courses/networking/shared/concept.css";

const SECTIONS = [
  { id:"discover", n:"01", kicker:"Address assignment", title:"A laptop asks everyone" },
  { id:"lease", n:"02", kicker:"DHCP lease", title:"Discover, Offer, Request, ACK" },
  { id:"failure", n:"03", kicker:"No DHCP response", title:"When the server is unavailable" },
  { id:"rogue", n:"04", kicker:"Rogue DHCP", title:"The first offer can be dangerous" },
  { id:"snooping", n:"05", kicker:"Switch protection", title:"DHCP snooping blocks the rogue" },
];

export default function ConceptScreen({ topicId = "8-1", continueHref, tracker }: { topicId?: string; continueHref: string; tracker: { label: string; exitHref: string; xp: number } }) {
 return <div className="tc-page"><StepTracker current="concept" topicSlug={topicId} progressPct={20} {...tracker} />
  <section className="tc-hero-band"><div className="tc-hero"><div><div className="tc-pill"><i/>Technical concept - Topic 8.1</div><h1 className="disp tc-h1">Who answers the <span className="grad">broadcast?</span></h1><p className="tc-lead">A new computer has no address, so it broadcasts a DHCP request. Follow the lease exchange, a server outage, a rogue answer, and the switch control that blocks it.</p><ul className="tc-meta"><li><Icon name="ic-list" size={15}/>5 sections</li><li><Icon name="ic-globe" size={15}/>DHCP</li><li><Icon name="ic-eye" size={15}/>Interactive simulation next</li></ul></div><svg viewBox="0 0 420 220" role="img" aria-label="The four DHCP messages" style={{width:"100%",height:"auto"}}><rect x="15" y="20" width="390" height="180" rx="20" fill="#eef7ff" stroke="#8fd0f7"/><text x="210" y="62" textAnchor="middle" fontSize="18" fill="#8b5a00">DISCOVER - broadcast</text><text x="210" y="100" textAnchor="middle" fontSize="18" fill="#174bc1">OFFER - server reply</text><text x="210" y="138" textAnchor="middle" fontSize="18" fill="#8b5a00">REQUEST - broadcast</text><text x="210" y="176" textAnchor="middle" fontSize="18" fill="#087b5e">ACK - lease confirmed</text></svg></div></section>
  <div className="tc-wrap"><div className="tc-layout"><SectionIndex items={SECTIONS}/><article className="tc-article">
   <section className="tc-sec" id="discover"><SecHead {...SECTIONS[0]}/><p className="tc-p">Before DHCP, a new laptop has address 0.0.0.0 and does not know its gateway. It sends DHCPDISCOVER as a broadcast: the Ethernet destination is all MAC addresses and the IP destination is 255.255.255.255.</p></section>
   <section className="tc-sec" id="lease"><SecHead {...SECTIONS[1]}/><DataTable head={["Message","Direction","Purpose"]} rows={[["Discover","Broadcast","Find DHCP servers"],["Offer","Server to client","Propose address and settings"],["Request","Broadcast","Choose an offer"],["ACK","Server to client","Confirm the lease"]]}/><p className="tc-p">The accepted offer supplies an address, subnet mask, gateway, DNS server, and lease period. At half the lease, the client normally renews by unicast to the server that issued it.</p></section>
   <section className="tc-sec" id="failure"><SecHead {...SECTIONS[2]}/><p className="tc-p">If no server answers, many systems eventually assign themselves a link-local 169.254.x.x address. It can communicate only on the local link: there is no gateway or DNS server for internet access.</p></section>
   <section className="tc-sec" id="rogue"><SecHead {...SECTIONS[3]}/><p className="tc-p">A rogue DHCP server can reply faster than the real one. If a client accepts that offer, the rogue can supply itself as the gateway and DNS server, redirecting the client’s traffic.</p><Figure n={1} title="Predict the first offer"><p className="tc-p">Use the simulation to turn on the rogue server and choose the gateway you think the laptop will receive. The client selects the first acceptable offer it gets.</p></Figure></section>
   <section className="tc-sec" id="snooping"><SecHead {...SECTIONS[4]}/><p className="tc-p">DHCP snooping marks trusted switch ports, such as the port to the legitimate router. It drops server responses arriving on untrusted ports, preventing the attacker’s offer from reaching the laptop.</p><p className="tc-p">Complete the five real user runs to unlock Continue to Game. Automatic previews are intentionally not counted.</p></section>
   <Takeaway>DHCP begins with broadcasts because the client has no usable network identity. Trust the legitimate server path, limit who can answer, and use DHCP snooping to stop rogue offers at the switch.</Takeaway>
  </article></div></div><footer className="tc-foot"><div className="tc-foot-next"><span>Up next</span><b>Visualize</b></div><StageContinue topicId={topicId} stage="concept" href={continueHref} style={{background:"linear-gradient(120deg,#1d4ed8,#1739a8)",color:"#fff"}}>Continue to Visualize <Icon name="ic-arrow" size={15}/></StageContinue></footer></div>;
}
