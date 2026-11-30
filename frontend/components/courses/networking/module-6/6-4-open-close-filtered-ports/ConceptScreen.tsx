"use client";

import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import { DataTable, Figure, SecHead, SectionIndex, Takeaway } from "@/components/courses/networking/shared/concept-kit";
import "@/components/courses/networking/shared/concept.css";

const SECTIONS = [
  { id: "states", n: "01", kicker: "Port scan", title: "Open, closed, and filtered" },
  { id: "surface", n: "02", kicker: "Exposure", title: "Reduce the attack surface" },
  { id: "rules", n: "03", kicker: "Firewall policy", title: "Deny by default" },
  { id: "harden", n: "04", kicker: "Service security", title: "Harden what remains" },
];

export default function ConceptScreen({ topicId = "6-4", continueHref, tracker }: { topicId?: string; continueHref: string; tracker: { label: string; exitHref: string; xp: number } }) {
  return <div className="tc-page"><StepTracker current="concept" topicSlug={topicId} progressPct={20} {...tracker} />
    <section className="tc-hero-band"><div className="tc-hero"><div><div className="tc-pill"><i />Technical concept - Topic 6.4</div>
      <h1 className="disp tc-h1">Open, closed and <span className="grad">filtered ports</span></h1>
      <p className="tc-lead">Probe a server from outside, read each response, then close unneeded services and use firewall rules to limit what can be reached.</p>
      <ul className="tc-meta"><li><Icon name="ic-list" size={15} />4 sections</li><li><Icon name="ic-globe" size={15} />Port scanning</li><li><Icon name="ic-eye" size={15} />Interactive simulation next</li></ul></div>
      <svg viewBox="0 0 420 220" role="img" aria-label="Port scan results" style={{width:"100%",height:"auto"}}><rect x="15" y="20" width="390" height="180" rx="20" fill="#eef7ff" stroke="#8fd0f7"/><text x="45" y="65" fontSize="18" fill="#087b5e">Open: SYN-ACK</text><text x="45" y="110" fontSize="18" fill="#a43b0f">Closed: RST</text><text x="45" y="155" fontSize="18" fill="#55648a">Filtered: no reply</text></svg></div></section>
    <div className="tc-wrap"><div className="tc-layout"><SectionIndex items={SECTIONS} /><article className="tc-article">
      <section className="tc-sec" id="states"><SecHead {...SECTIONS[0]} /><p className="tc-p">A scanner commonly sends a TCP SYN. An open port answers with SYN-ACK because a service is listening. A closed port returns RST, showing the host is reachable but nothing accepts that connection. A filtered port is silent because a firewall dropped the probe.</p><DataTable head={["State","Response","What it indicates"]} rows={[["Open","SYN-ACK","A reachable service is listening"],["Closed","RST","Host reachable; no service accepts it"],["Filtered","No reply","A policy device dropped the probe"]]} /></section>
      <section className="tc-sec" id="surface"><SecHead {...SECTIONS[1]} /><p className="tc-p">Every reachable service is part of the attack surface. Turn off unused services such as Telnet, and bind internal services such as a database to localhost when only programs on that server need them.</p><Figure n={1} title="A closed port is better than an unnecessary service"><p className="tc-p">Closing a service removes the listener. It then returns RST rather than accepting a connection. Binding MySQL to 127.0.0.1 lets the local website use it without exposing it to the network.</p></Figure></section>
      <section className="tc-sec" id="rules"><SecHead {...SECTIONS[2]} /><p className="tc-p">Default deny starts by blocking inbound traffic and then adds only required allow rules. In this model, the website ports 80 and 443 remain public while SSH can be limited to the office network.</p></section>
      <section className="tc-sec" id="harden"><SecHead {...SECTIONS[3]} /><p className="tc-p">A service that must remain open still needs patching, encryption, strong authentication, and logging. The simulation lets you scan, inspect a port, apply each fix, and rescan to compare the exposed surface.</p></section>
      <Takeaway>Open is not automatically unsafe, but every exposed service must be intentional and hardened. Remove what is unnecessary, keep internal services local, and use deny-by-default firewall rules.</Takeaway>
    </article></div></div>
    <footer className="tc-foot"><div className="tc-foot-next"><span>Up next</span><b>Visualize</b></div><StageContinue topicId={topicId} stage="concept" href={continueHref} style={{background:"linear-gradient(120deg,#1d4ed8,#1739a8)",color:"#fff"}}>Continue to Visualize <Icon name="ic-arrow" size={15}/></StageContinue></footer>
  </div>;
}
