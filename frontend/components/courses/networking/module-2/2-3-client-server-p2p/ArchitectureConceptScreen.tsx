"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import { Arrow, DataTable, Figure, IconAt, Ico, Lab, P, PointList, SecHead, SectionIndex, Takeaway, TermCard, shuffled } from "@/components/courses/networking/shared/concept-kit";
import "@/components/courses/networking/shared/concept.css";

// Topic 2.3 — Client–Server vs Peer-to-Peer (technical concept stage).
// Content from courses/module-2/Module 2.3/Technical.html.

const SECTIONS = [
  { id: "intro", n: "01", kicker: "Introduction", title: "One side asks, the other provides" },
  { id: "cs", n: "02", kicker: "Client–server", title: "Many clients, one central server" },
  { id: "p2p", n: "03", kicker: "Peer-to-peer", title: "Every device asks and answers" },
  { id: "hybrid", n: "04", kicker: "Hybrid", title: "A server for control, peers for the rest" },
  { id: "compare", n: "05", kicker: "Comparing the three", title: "Pick the model that fits the need" },
  { id: "security", n: "06", kicker: "Cybersecurity relevance", title: "Every device that serves is a door" },
] as const;

type SecId = (typeof SECTIONS)[number]["id"];
const Head = ({ id }: { id: SecId }) => <SecHead {...SECTIONS.find((x) => x.id === id)!} />;

const SRV = { fill: "#e8f7f4", stroke: "#0e9384" };
const PEER = { fill: "#f1edfd", stroke: "#6d4fe0" };

/** a device box with icon and label, centred on (x, y) */
function Dev({ x, y, t, d = P.laptop, w = 104, tone, off }: { x: number; y: number; t: string; d?: string; w?: number; tone?: { fill: string; stroke: string }; off?: boolean }) {
  return (
    <g opacity={off ? 0.45 : 1}>
      <rect x={x - w / 2} y={y - 20} width={w} height="40" rx="10" fill={off ? "#f1f5f9" : tone ? tone.fill : "#fff"} stroke={off ? "#94a3b8" : tone ? tone.stroke : "#d6e0f7"} strokeWidth="1.5" strokeDasharray={off ? "4 3" : undefined} />
      <IconAt x={x - w / 2 + 18} y={y} d={d} size={17} cls={off ? "ico" : "ico"} />
      <text className="lbl" x={x + 9} y={y + 5} textAnchor="middle" style={{ fontSize: 12.5 }}>{t}</text>
    </g>
  );
}

function HeroArt() {
  const pcs = [[90, 90], [330, 90], [90, 230], [330, 230]];
  return (
    <svg viewBox="0 0 420 320" style={{ width: "100%", height: "auto", display: "block" }} role="img" aria-label="Four PCs: on the left side they all ask one server; dashed lines show them also sharing directly with each other">
      <circle cx="210" cy="160" r="140" fill="rgba(56,189,248,.1)" />
      <path d="M90 90 L330 90 M90 230 L330 230 M90 90 L90 230 M330 90 L330 230" stroke="#a78bfa" strokeWidth="2" strokeDasharray="5 6" fill="none" />
      {pcs.map(([x, y]) => <line key={`${x}${y}`} x1={x} y1={y} x2="210" y2="160" stroke="#38bdf8" strokeWidth="2.4" />)}
      <rect x="160" y="122" width="100" height="76" rx="16" fill="#e8f7f4" stroke="#0e9384" strokeWidth="2" />
      <IconAt x={210} y={150} d={P.server} size={30} cls="ico" />
      <text x="210" y="184" textAnchor="middle" fontSize="13" fontWeight="800" fill="#0f5f55">Server</text>
      {pcs.map(([x, y], i) => (
        <g key={i}>
          <rect x={x - 38} y={y - 28} width="76" height="56" rx="12" fill="#fff" stroke="#1d4ed8" strokeWidth="1.8" />
          <IconAt x={x} y={y - 6} d={P.desktop} size={22} />
          <text x={x} y={y + 18} textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#12224f">PC-{i + 1}</text>
        </g>
      ))}
      <text x="210" y="300" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#1739a8" letterSpacing=".6">ASK THE SERVER · OR ASK EACH OTHER</text>
    </svg>
  );
}

/** Section 1 — client and server are roles, not machines */
function RolesNotMachines() {
  return (
    <Figure n={1} title="One computer, two roles: client in one conversation, server in another">
      <svg viewBox="0 0 700 170" className="tc-d-svg" role="img" aria-label="Kevin's PC is a client when it asks a web server for a page, and a server when it shares its printer with a colleague's laptop">
        <Dev x={110} y={50} t="Web server" d={P.server} w={140} tone={SRV} />
        <rect x="280" y="56" width="140" height="62" rx="14" fill="#eef2fd" stroke="#1d4ed8" strokeWidth="2" />
        <IconAt x={306} y={87} d={P.desktop} size={22} />
        <text className="lbl" x="362" y="84" textAnchor="middle" style={{ fontSize: 13.5 }}>Kevin&rsquo;s PC</text>
        <text className="sub" x="362" y="102" textAnchor="middle">one machine</text>
        <Dev x={590} y={124} t="Colleague" d={P.laptop} w={140} />
        <Arrow x1={276} x2={184} y={56} />
        <text x="230" y="40" textAnchor="middle" fontSize="12" fontWeight="800" fill="#1739a8">CLIENT: asks for a page</text>
        <Arrow x1={516} x2={424} y={118} />
        <text x="470" y="150" textAnchor="middle" fontSize="12" fontWeight="800" fill="#0f5f55">SERVER: shares its printer</text>
        <IconAt x={500} y={86} d={P.printer} size={20} cls="ico" />
      </svg>
    </Figure>
  );
}

/** Section 2 — clients ask, the server answers */
function ClientServerStar() {
  const C = [[90, 40], [90, 170], [610, 40], [610, 170]];
  return (
    <Figure n={2} title="Client–server: clients ask, the server answers">
      <svg viewBox="0 0 700 214" className="tc-d-svg" role="img" aria-label="Four clients all connected to one central server">
        {C.map(([x, y]) => <line key={`${x}${y}`} className="link live" x1={x < 350 ? x + 52 : x - 52} y1={y} x2={x < 350 ? 290 : 410} y2={105} />)}
        <Dev x={350} y={105} t="Server" d={P.server} w={120} tone={SRV} />
        {C.map(([x, y], i) => <Dev key={i} x={x} y={y} t={`Client ${i + 1}`} />)}
        <text className="sub" x="350" y="206" textAnchor="middle">Clients never ask each other for the data.</text>
      </svg>
    </Figure>
  );
}

/** Section 2 — one server down, every client loses the service */
function ServerDown() {
  const C = [120, 290, 460, 630].map((x) => x - 30);
  return (
    <Figure n={3} title="If the server goes down, every client loses the service">
      <svg viewBox="0 0 700 160" className="tc-d-svg" role="img" aria-label="The server is switched off, so all four clients get no answer">
        <Dev x={350} y={34} t="Server: off" d={P.server} w={140} off />
        {C.map((x, i) => (
          <g key={i}>
            <line x1={350} y1={56} x2={x} y2={106} stroke="#fca5a5" strokeWidth="1.8" strokeDasharray="4 4" />
            <Dev x={x} y={126} t={`Client ${i + 1}`} w={112} />
            <circle cx={x + 48} cy={106} r="9" fill="#dc2626" />
            <path d={`M${x + 44} 102 l8 8 M${x + 52} 102 l-8 8`} stroke="#fff" strokeWidth="2" strokeLinecap="round" />
          </g>
        ))}
      </svg>
    </Figure>
  );
}

/** Section 3 — peers connect directly */
function PeerMesh() {
  const N = [[90, 40], [610, 40], [90, 170], [610, 170]];
  return (
    <Figure n={4} title="Peer-to-peer: every peer asks and answers">
      <svg viewBox="0 0 700 214" className="tc-d-svg" role="img" aria-label="Four peers each connected directly to the others, with no server">
        {N.flatMap(([x1, y1], i) => N.slice(i + 1).map(([x2, y2], k) => <line key={`${i}-${k}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#a78bfa" strokeWidth="2" strokeDasharray="5 6" />))}
        {N.map(([x, y], i) => <Dev key={i} x={x} y={y} t={`Peer ${i + 1}`} tone={PEER} />)}
        <text className="sub" x="350" y="206" textAnchor="middle">No central server: each peer shares what is stored on it.</text>
      </svg>
    </Figure>
  );
}

/** Section 3 — a peer switched off takes its files with it */
function PeerOff() {
  const N = [
    { x: 100, t: "PC-1", f: "logo" },
    { x: 266, t: "PC-2", f: "fonts" },
    { x: 433, t: "PC-3", f: "brief", off: true },
    { x: 600, t: "PC-4", f: "mockup" },
  ];
  return (
    <Figure n={5} title="Switch a peer off and only what it holds disappears">
      <svg viewBox="0 0 700 150" className="tc-d-svg" role="img" aria-label="Four PCs each hold one project file. PC-3, which holds the brief, is off, so the brief is unavailable but the other files still are">
        {N.map((n) => (
          <g key={n.t}>
            <Dev x={n.x} y={40} t={n.t} d={P.desktop} w={112} tone={PEER} off={n.off} />
            <rect x={n.x - 46} y="78" width="92" height="30" rx="8" fill={n.off ? "#fee2e2" : "#fff4e5"} stroke={n.off ? "#dc2626" : "#e2a83f"} strokeDasharray={n.off ? "4 3" : undefined} />
            <IconAt x={n.x - 30} y={93} d={P.file} size={14} cls={n.off ? "ico ico-red" : "ico ico-amber"} />
            <text x={n.x + 8} y="98" textAnchor="middle" fontSize="12.5" fontWeight="800" fill={n.off ? "#991b1b" : "#8a5c0c"}>{n.f}</text>
          </g>
        ))}
        <text x="350" y="138" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#b4323a">The brief is gone until PC-3 is back. Nobody else has a copy.</text>
      </svg>
    </Figure>
  );
}

/** Section 3 — interactive: switch a device off */
type Model = "cs" | "p2p";
function SwitchLab() {
  const [m, setM] = useState<Model>("cs");
  const [on, setOn] = useState<Record<string, boolean>>({ "PC-1": true, "PC-2": true, "PC-3": true, Server: true });
  const names = m === "cs" ? ["PC-1", "PC-2", "PC-3", "Server"] : ["PC-1", "PC-2", "PC-3"];
  const holder = m === "cs" ? "Server" : "PC-3";
  const users = ["PC-1", "PC-2"].filter((n) => on[n]);
  const msg = !on[holder]
    ? `${holder} holds the folder and is off, so nobody can open it.`
    : users.length
      ? `Folder available. ${users.join(" and ")} can open it from ${holder}.`
      : `Folder is available on ${holder}, but both users are off.`;
  return (
    <Lab title="Switch a device off" hint="PC-1 and PC-2 use a shared folder">
      <div className="tc-lab-ctrl" style={{ marginTop: 14 }}>
        <div className="tc-seg" role="group" aria-label="Model">
          <button className={m === "cs" ? "on" : ""} aria-pressed={m === "cs"} onClick={() => setM("cs")}>Client–server</button>
          <button className={m === "p2p" ? "on" : ""} aria-pressed={m === "p2p"} onClick={() => setM("p2p")}>Peer-to-peer</button>
        </div>
      </div>
      <div className="tc-devs">
        {names.map((n) => (
          <button
            key={n}
            className={`tc-dev${on[n] ? "" : " off"}${n === holder ? " hold" : ""}`}
            aria-pressed={on[n]}
            aria-label={`${n} is ${on[n] ? "on" : "off"}${n === holder ? ", holds the folder" : ""}`}
            onClick={() => setOn({ ...on, [n]: !on[n] })}
          >
            <Ico d={n === "Server" ? P.server : P.desktop} />
            <b>{n}</b>
            <small>{on[n] ? "ON" : "OFF"}{n === holder ? " · folder" : ""}</small>
          </button>
        ))}
      </div>
      <p className={`tc-lab-msg${on[holder] ? "" : " warn"}`} aria-live="polite">{msg}</p>
    </Lab>
  );
}

/** Section 4 — the server introduces, the peers share */
function HybridFigure() {
  return (
    <Figure n={6} title="Hybrid: the server sets up the link, the peers do the rest">
      <svg viewBox="0 0 700 200" className="tc-d-svg" role="img" aria-label="A server connects Peer A and Peer B, which then share directly with each other">
        <line className="link live" x1="300" y1="50" x2="110" y2="140" />
        <line className="link live" x1="400" y1="50" x2="590" y2="140" />
        <line x1="166" y1="150" x2="534" y2="150" stroke="#16a34a" strokeWidth="3" />
        <Dev x={350} y={36} t="Server" d={P.server} w={120} tone={SRV} />
        <Dev x={110} y={150} t="Peer A" tone={PEER} />
        <Dev x={590} y={150} t="Peer B" tone={PEER} />
        <text x="350" y="96" textAnchor="middle" fontSize="12.5" fontWeight="800" fill="#1739a8">1. Server connects them</text>
        <text x="350" y="138" textAnchor="middle" fontSize="12.5" fontWeight="800" fill="#15803d">2. Then they share directly</text>
        <text className="sub" x="350" y="192" textAnchor="middle">Central control where it matters, a lighter load on the server.</text>
      </svg>
    </Figure>
  );
}

/** Section 4 — a video call: login via server, 1:1 call direct, group via server */
function VideoCall() {
  const col = (x: number, t: string, s: string) => (
    <g>
      <rect x={x} y="8" width="216" height="168" rx="14" fill="#f8faff" stroke="#e1e7f5" />
      <text x={x + 108} y="30" textAnchor="middle" fontSize="13.5" fontWeight="800" fill="#12224f">{t}</text>
      <text className="sub" x={x + 108} y="166" textAnchor="middle">{s}</text>
    </g>
  );
  return (
    <Figure n={7} title="A video-call app uses both models">
      <svg viewBox="0 0 700 186" className="tc-d-svg" role="img" aria-label="Step 1: the app's server checks your login. Step 2: a one-to-one call travels directly between the two devices. Group calls usually pass through the server">
        {col(8, "1. Log in", "the server checks who you are")}
        {col(242, "2. One-to-one call", "direct between the devices")}
        {col(476, "Group call", "usually through the server")}
        <Dev x={116} y={64} t="App server" d={P.server} w={140} tone={SRV} />
        <Dev x={116} y={130} t="You" d={P.phone} w={110} />
        <line className="link live" x1="116" y1="86" x2="116" y2="108" />
        <Dev x={302} y={96} t="You" d={P.phone} w={92} tone={PEER} />
        <Dev x={398} y={96} t="Friend" d={P.phone} w={92} tone={PEER} />
        <Dev x={584} y={60} t="Server" d={P.server} w={110} tone={SRV} />
        {[516, 584, 652].map((x, i) => (
          <g key={x}>
            <line className="link live" x1="584" y1="80" x2={x} y2="112" />
            <circle cx={x} cy="126" r="14" fill="#fff" stroke="#d6e0f7" strokeWidth="1.5" />
            <IconAt x={x} y={126} d={P.phone} size={14} />
            <text className="sub" x={x} y="152" textAnchor="middle" style={{ fontSize: 10.5 }}>{["Ann", "Raj", "Li"][i]}</text>
          </g>
        ))}
      </svg>
    </Figure>
  );
}

/** Section 5 — interactive: which model fits? */
const CASES: readonly (readonly [string, string])[] = [
  ["A 200-person company wants one place for files, with backups and access control.", "Client–server"],
  ["Three friends share a folder between their laptops at home, with no budget for a server.", "Peer-to-peer"],
  ["A website must serve thousands of visitors simultaneously.", "Client–server"],
  ["Two laptops swap a file directly with each other.", "Peer-to-peer"],
  ["A video-call app logs you in through its own server, then sends the call directly between two devices.", "Hybrid"],
];
const MODELS = ["Client–server", "Peer-to-peer", "Hybrid"];
function ModelLab() {
  const [qs, setQs] = useState(CASES);
  const [qi, setQi] = useState(0);
  const [msg, setMsg] = useState("");
  const doneAll = qi >= qs.length;
  const pick = (a: string) => {
    if (doneAll) return;
    if (a !== qs[qi][1]) return setMsg("Not the best fit. Think about who needs control and how many users there are.");
    setQi(qi + 1);
    setMsg(qi + 1 >= qs.length ? "All five matched. Pick the model that fits the need." : "Correct.");
  };
  const reset = () => { setQs(shuffled(CASES)); setQi(0); setMsg(""); };
  return (
    <Lab title="Which model fits?" hint="Who needs control, and how many users?">
      <p className="tc-quiz-q">
        <span className="tc-quiz-n">{doneAll ? "Done" : `Case ${qi + 1} of ${qs.length}`}</span>
        {doneAll ? "All cases matched." : qs[qi][0]}
      </p>
      <div className="tc-lab-ctrl">
        <div className="tc-seg" role="group" aria-label="Models">
          {MODELS.map((a) => <button key={a} disabled={doneAll} onClick={() => pick(a)}>{a}</button>)}
        </div>
      </div>
      <p className={`tc-lab-msg${msg.startsWith("Not") ? " warn" : ""}`} aria-live="polite">{msg}</p>
      {doneAll && <div className="tc-lab-ctrl"><button className="tc-lab-btn" onClick={reset}>Play again</button></div>}
    </Lab>
  );
}

/** Section 6 — count the doors an attacker could try */
function DoorCount() {
  const M = [
    { x: 14, t: "Client–server", n: 1, s: "only the server answers requests", servers: [true, false, false, false, false] },
    { x: 246, t: "Peer-to-peer", n: 4, s: "every PC answers requests", servers: [false, true, true, true, true] },
    { x: 478, t: "Hybrid", n: 5, s: "the server and every sharing PC", servers: [true, true, true, true, true] },
  ];
  return (
    <Figure n={8} title="Every device that answers requests is a door someone might try">
      <svg viewBox="0 0 700 190" className="tc-d-svg" role="img" aria-label="Client–server has one door, the server. Peer-to-peer has four, one per PC. Hybrid has five: the server plus every PC that shares">
        {M.map((m) => (
          <g key={m.t}>
            <rect x={m.x} y="8" width="208" height="174" rx="14" fill="#f8faff" stroke="#e1e7f5" />
            <text x={m.x + 104} y="32" textAnchor="middle" fontSize="14" fontWeight="800" fill="#12224f">{m.t}</text>
            {m.servers.map((open, i) => {
              const x = m.x + 24 + i * 40, isSrv = i === 0;
              const show = isSrv ? m.t !== "Peer-to-peer" : true;
              if (!show) return null;
              return (
                <g key={i}>
                  <rect x={x - 14} y="52" width="28" height="40" rx="5" fill={open ? "#fee2e2" : "#fff"} stroke={open ? "#dc2626" : "#c7d7f7"} strokeWidth="1.5" />
                  {open && <circle cx={x + 7} cy="73" r="2.5" fill="#dc2626" />}
                  <text className="sub" x={x} y="108" textAnchor="middle" style={{ fontSize: 10.5 }}>{isSrv ? "Srv" : `PC${i}`}</text>
                </g>
              );
            })}
            <text x={m.x + 104} y="146" textAnchor="middle" fontSize="22" fontWeight="800" fill="#b4323a">{m.n} door{m.n > 1 ? "s" : ""}</text>
            <text className="sub" x={m.x + 104} y="168" textAnchor="middle" style={{ fontSize: 11.5 }}>{m.s}</text>
          </g>
        ))}
      </svg>
    </Figure>
  );
}

/** Section 6 — flooding the one server cuts everyone off */
function FloodTheServer() {
  return (
    <Figure n={9} title="A single server is a single point of failure">
      <svg viewBox="0 0 700 170" className="tc-d-svg" role="img" aria-label="An attacker floods the server with requests, so it cannot answer the real clients">
        <rect x="14" y="60" width="130" height="50" rx="12" fill="#fee2e2" stroke="#dc2626" strokeWidth="1.5" />
        <IconAt x={40} y={85} d={P.alert} size={20} cls="ico ico-red" />
        <text x="96" y="90" textAnchor="middle" fontSize="13" fontWeight="800" fill="#991b1b">Attacker</text>
        {Array.from({ length: 8 }, (_, i) => (
          <rect key={i} x={160 + (i % 4) * 34} y={56 + Math.floor(i / 4) * 34} width="26" height="22" rx="5" fill="#fecaca" stroke="#dc2626" />
        ))}
        <Arrow x1={300} x2={340} y={85} />
        <Dev x={420} y={85} t="Server: overloaded" d={P.server} w={150} tone={{ fill: "#fff4e5", stroke: "#d97706" }} />
        {[30, 85, 140].map((y, i) => (
          <g key={y}>
            <line x1="496" y1="85" x2="560" y2={y} stroke="#fca5a5" strokeWidth="1.8" strokeDasharray="4 4" />
            <Dev x={620} y={y} t={`Client ${i + 1}`} w={112} />
          </g>
        ))}
        <text className="sub" x="420" y="140" textAnchor="middle" style={{ fill: "#b4323a", fontWeight: 700 }}>real requests go unanswered</text>
      </svg>
    </Figure>
  );
}

export default function ArchitectureConceptScreen({
  topicId = "2-3",
  continueHref,
  tracker,
}: {
  topicId?: string;
  continueHref: string;
  tracker: { label: string; exitHref: string; xp: number };
}) {
  return (
    <div className="tc-page">
      <StepTracker current="concept" progressPct={20} label={tracker.label} exitHref={tracker.exitHref} xp={tracker.xp} />

      <section className="tc-hero-band">
        <div className="tc-hero">
          <div>
            <div className="tc-pill"><i />Technical concept · Topic 2.3</div>
            <h1 className="disp tc-h1">
              Client–server vs <span className="grad">peer-to-peer</span>
            </h1>
            <p className="tc-lead">
              <b>Who asks, who answers, and who holds the data.</b> One plan puts a central server in charge; the other lets every device share. Most real networks mix the two.
            </p>
            <ul className="tc-meta">
              <li><Icon name="ic-clock" size={15} />10 min read</li>
              <li><Icon name="ic-list" size={15} />6 sections</li>
              <li><Icon name="ic-flask" size={15} />2 interactive labs</li>
              <li><Icon name="ic-layers" size={15} />Beginner</li>
            </ul>
            <div className="tc-quote">
              <img src="/bird-mascot.jpg" alt="CyberThulir mascot" />
              <span>&ldquo;Client and server are roles, not types of machine.&rdquo;</span>
            </div>
          </div>
          <div className="tc-hero-art float">
            <HeroArt />
          </div>
        </div>
      </section>

      <div className="tc-wrap">
        <div className="tc-layout">
          <SectionIndex items={SECTIONS} />
          <article className="tc-in">
            <section className="tc-sec" id="intro">
              <Head id="intro" />
              <p className="tc-p">
                Every network conversation has two sides: one that asks for something and one that provides it. <b className="tc-em">Network architecture</b> is the plan for who plays which role.
              </p>
              <p className="tc-p">
                There are two basic plans. In <b className="tc-em">client–server</b>, one side always provides, and the others always ask. In <b className="tc-em">peer-to-peer</b>, every device does both. Many real networks combine the two, which is called a <b className="tc-em">hybrid</b>. Client and server are <i>roles</i>, not types of machine: one computer can be a client in one conversation and a server in another.
              </p>
              <RolesNotMachines />
              <div className="tc-two">
                <TermCard tone="blue" icon="ic-search" t="Client" b="A device or program that asks for a service or data." ex={<><b>e.g.</b> your browser</>} />
                <TermCard tone="teal" icon="ic-cpu" t="Server" b="A device or program that waits for requests and provides the service or data." ex={<><b>e.g.</b> a web server</>} />
              </div>
            </section>

            <section className="tc-sec" id="cs">
              <Head id="cs" />
              <p className="tc-p">
                In this model, a central <b className="tc-em">server</b> holds the data or runs the service, and many <b className="tc-em">clients</b> send it requests. The server runs software that waits for requests, answers each one using a protocol such as HTTP, and then goes back to waiting. Clients never ask each other for the data.
              </p>
              <ClientServerStar />
              <PointList
                items={[
                  { icon: "ic-check", h: "Strengths", b: "Data lives in one place, so it is easy to back up, update and control. The server can decide who may access what." },
                  { icon: "ic-zap", h: "Weaknesses", b: "If the server goes down, every client loses the service. A busy server can slow down, and a good server costs more to buy and manage." },
                  { icon: "ic-globe", h: "Where you see it", b: "Websites, email, online banking and a company file server all work this way." },
                ]}
              />
              <ServerDown />
            </section>

            <section className="tc-sec" id="p2p">
              <Head id="p2p" />
              <p className="tc-p">
                In a <b className="tc-em">peer-to-peer (P2P)</b> network, there is no central server. Each device, called a <b className="tc-em">peer</b>, is both a client and a server: it can ask other peers for data and answer their requests. Each peer shares what is stored on it.
              </p>
              <PeerMesh />
              <PointList
                items={[
                  { icon: "ic-check", h: "Strengths", b: "Cheap and simple to set up, with no dedicated server to buy. There is no single machine whose failure stops everything." },
                  { icon: "ic-zap", h: "Weaknesses", b: "Data is scattered across devices, so it is harder to back up or control. A file can become unavailable when the only peer holding it is switched off." },
                  { icon: "ic-house", h: "Where you see it", b: "Sharing files or a printer between a few computers at home, and file-sharing networks such as BitTorrent." },
                ]}
              />
              <PeerOff />
              <SwitchLab />
            </section>

            <section className="tc-sec" id="hybrid">
              <Head id="hybrid" />
              <p className="tc-p">
                Many real systems use both models at once. A <b className="tc-em">hybrid</b> network keeps a central server for tasks that need control, such as logging in and finding people or files, and lets devices share directly with each other for the rest.
              </p>
              <HybridFigure />
              <PointList
                items={[
                  { icon: "ic-msg", h: "Example: a video-call app", b: "The app's server checks your login and connects you to the person you are calling. For one-to-one calls, the call itself can travel directly between the two devices, which keeps the load off the server. Group calls usually pass through the server." },
                  { icon: "ic-house", h: "Example: a studio office", b: "A file server holds the customers' projects, with accounts and backups controlled centrally. One designer also shares a printer directly from their own PC, so that PC acts as a small server for that job." },
                  { icon: "ic-scale", h: "Strengths and weaknesses", b: "You get central control where it matters and a lighter load on the server. But there are two kinds of setup to manage and protect: the server and every device that shares something." },
                ]}
              />
              <VideoCall />
              <TermCard tone="violet" icon="ic-layers" t="Hybrid" b="A mix of client–server for some tasks and peer-to-peer for others." />
            </section>

            <section className="tc-sec" id="compare">
              <Head id="compare" />
              <DataTable
                head={["Feature", "Client–server", "Peer-to-peer", "Hybrid"]}
                rows={[
                  ["Who provides data", "The central server", "Every peer", "A server for some jobs, peers for others"],
                  ["Control and backup", "Central, easy to manage", "Scattered, left to each user", "Central for key tasks, direct elsewhere"],
                  ["Growth", "Scales well with a stronger server", "More peers add capacity, but management gets harder", "Peers share the load with the server"],
                  ["Cost and setup", "Higher: needs a server and admin", "Lower: uses existing devices", "In between, with more to configure"],
                  ["If one device fails", "Only that client is affected, unless it is the server", "Only what that peer shares becomes unavailable", "Depends on the job: a server failure stops the central tasks only"],
                  ["Typical use", "Websites, email, company systems", "Small home or office sharing, file sharing", "One-to-one video calls, offices that mix a server with shared PCs"],
                ]}
              />
              <ModelLab />
            </section>

            <section className="tc-sec" id="security">
              <Head id="security" />
              <PointList
                items={[
                  { icon: "ic-target", h: "Servers concentrate value, so attackers aim at them", b: "One server may hold the data of thousands of users. Defenders harden it, keep it updated, restrict who can reach it with firewalls and watch its logs." },
                  { icon: "ic-users", h: "In peer-to-peer, every device is also a server", b: "Each peer that accepts requests is a possible way in, and there is no central place to apply security rules. Files from unknown peers can carry malware, so share only with devices you trust." },
                  { icon: "ic-zap", h: "A single server is a single point of failure", b: "Flooding a server with requests can cut off every client at once. This is a denial-of-service attack, which you will meet in an upcoming topic." },
                  { icon: "ic-shield", h: "Hybrid networks have two sets of risks", b: "The central server needs hardening and monitoring, and every device that shares something needs its own protection. Knowing which devices act as servers, even small ones, tells defenders where to look." },
                ]}
              />
              <DoorCount />
              <FloodTheServer />
            </section>

            <Takeaway>
              Client–server puts the data and the service on a central server that many clients send requests to. Peer-to-peer lets every device act as both a client and a server. The first is easier to control but depends on one server; the second is cheap and simple but harder to manage and secure. Many real networks are hybrids that use each where it fits best.
            </Takeaway>
          </article>
        </div>
      </div>

      <footer className="tc-foot">
        <div className="tc-foot-next">
          <span>Up next</span>
          <b>Visualize</b>
        </div>
        <StageContinue topicId={topicId} stage="concept" href={continueHref} style={{ background: "linear-gradient(120deg,#1d4ed8,#1739a8)", color: "#fff" }}>
          Continue to Visualize<Icon name="ic-arrow" size={15} style={{ stroke: "#fff" }} />
        </StageContinue>
      </footer>
    </div>
  );
}
