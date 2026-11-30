"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import type { TopicScreenProps } from "@/components/courses/networking/shared/topicScreen";
import { Figure, Ico, IconAt, Journey, P, PointList, SecHead, SectionIndex, Takeaway, TermsTable, type JourneyStep } from "@/components/courses/networking/shared/concept-kit";
import "@/components/courses/networking/shared/concept.css";
import "./concept11.css";

// Topic 1.1 — What is a Network? (technical concept stage)

type Hl = "connection" | "data" | "address";

const TERMS = [
  { title: "Node", icon: "ic-cpu", body: "Any device that can send or receive data on the network: a phone, laptop, smart TV, printer, or the router itself.", ex: "Your phone and laptop are both nodes on your home Wi-Fi." },
  { title: "Protocol", icon: "ic-scale", body: "The agreed set of rules two devices follow so data sent by one is understood by the other.", ex: "Your phone and a website follow the same rules so a page loads correctly." },
  { title: "Medium", icon: "", body: "The physical path data actually travels through: a cable, or a wireless radio signal.", ex: "Wi-Fi is the medium connecting your phone to your router." },
] as const;

const STEPS: readonly JourneyStep[] = [
  {
    icon: "ic-globe", short: "Connect",
    t: "Device connects to the network and gets its own address",
    detail: "The laptop joins the Wi-Fi (or gets plugged in). It is given an address, 192.168.1.10, so other devices know where to find it.",
    ex: "Like moving into a house and getting a street address.",
  },
  {
    d: P.file, short: "Create",
    t: "Device creates data to send: a message, a request or a file",
    detail: "You press Print. The laptop turns the document into data that is ready to send to the printer.",
    ex: "Like writing a letter.",
  },
  {
    d: P.packet, short: "Split",
    t: "The data is split into small pieces, each labelled with the destination address",
    detail: "The print job is cut into small pieces. Every piece carries the printer's address, 192.168.1.20, so it can find its way on its own.",
    ex: "Like posting a long letter as several envelopes, each with the same address on it.",
  },
  {
    d: P.wifi, short: "Travel",
    t: "The pieces travel through the medium: Wi-Fi or cable",
    detail: "The pieces leave as radio waves over Wi-Fi, or as signals down a cable. The medium just carries them; it never looks inside.",
    ex: "Like the road the postal van drives on.",
  },
  {
    d: P.router, short: "Pass on",
    t: "The router or switch passes them to the right device",
    detail: "The router reads only the destination address, 192.168.1.20, and hands each piece to the printer. It never opens the file.",
    ex: "Like a post office sorting envelopes without reading them.",
  },
  {
    icon: "ic-flag", short: "Deliver",
    t: "The destination checks they arrived, replies “got it” and puts the pieces back together",
    detail: "The printer confirms each piece arrived, sends “got it” back to the laptop, puts the pieces back in order and, because both follow the same protocol, understands the data and prints it.",
    ex: "Like the letters arriving, being put in order and read by the right person.",
  },
];

const KEY_TERMS = [
  ["Node", "Any device that sends or receives data on a network", "Phone, laptop, printer, router"],
  ["Network", "Nodes connected so they can share data", "Your home Wi-Fi"],
  ["Internet", "Many networks connected to each other", "Your home network joined to the wider world"],
  ["Medium", "The physical path data travels through", "A cable or Wi-Fi radio signal"],
  ["Protocol", "The shared rules devices follow so data is understood", "Phone and website agreeing how a page loads"],
  ["Router", "Device that forwards data toward the right destination", "The box that connects your home devices"],
] as const;

const CHIPS: { key: Hl; label: string; tip: string }[] = [
  { key: "connection", label: "Connection", tip: "The link between two devices, wired or wireless. This is the line the file travels along." },
  { key: "data", label: "Data", tip: "What actually travels: files, messages, requests. Shown here as the document icon in transit." },
  { key: "address", label: "Address", tip: "Identifies a device, so the network knows exactly where to deliver something." },
];

/* one device node drawn inside the dark topology SVG */
function Node({ x, y, d, label, sub, ip, r = 40, hub }: { x: number; y: number; d: string; label: string; sub: string; ip?: string; r?: number; hub?: boolean }) {
  const s = 32 / 24;
  return (
    <g>
      <circle className={`node${hub ? " hub" : ""}`} cx={x} cy={y} r={r} />
      <g transform={`translate(${x - 12 * s},${y - 12 * s}) scale(${s})`}><path className={`ico${hub ? " ico-w" : ""}`} d={d} /></g>
      <text className="lbl" x={x} y={y + r + 20} textAnchor="middle">{label}</text>
      <text className="sub" x={x} y={y + r + 36} textAnchor="middle">{sub}</text>
      {ip && <>
        <rect className="ip-bg" x={x - 52} y={y + r + 44} width={104} height={24} rx={12} />
        <text className="ip-txt" x={x} y={y + r + 60} textAnchor="middle">{ip}</text>
      </>}
    </g>
  );
}

/** laptop → router → printer, the file bending through the router on its way */
function Topology({ vertical, cls }: { vertical?: boolean; cls: string }) {
  const id = vertical ? "docPathM" : "docPathD";
  const L = vertical ? { x: 150, y: 50 } : { x: 100, y: 130 };
  const H = vertical ? { x: 150, y: 250 } : { x: 360, y: 130 };
  const R = vertical ? { x: 150, y: 450 } : { x: 620, y: 130 };
  return (
    <svg className={`tc-svg ${cls}`} viewBox={vertical ? "0 0 300 610" : "0 0 720 260"} role="img" aria-label="A file travelling from a laptop, through a router, to a printer">
      <path id={id} d={`M${L.x},${L.y} L${H.x},${H.y} L${R.x},${R.y}`} fill="none" stroke="none" />
      <line className="link live" x1={L.x} y1={L.y} x2={H.x} y2={H.y} />
      <line className="link live" x1={H.x} y1={H.y} x2={R.x} y2={R.y} />
      <Node x={L.x} y={L.y} d={P.laptop} label="Laptop" sub="sending node" ip="192.168.1.10" r={vertical ? 34 : 40} />
      <Node x={H.x} y={H.y} d={P.router} label="Router" sub="passes it on" r={vertical ? 32 : 38} hub />
      <Node x={R.x} y={R.y} d={P.printer} label="Printer" sub="receiving node" ip="192.168.1.20" r={vertical ? 34 : 40} />
      <g>
        <rect className="doc" x={-8} y={-10} width={16} height={20} rx={3} />
        <path d="M-4,-3H4M-4,1H4M-4,5H1" stroke="#12224f" strokeWidth={1.4} />
        <animateMotion className="pk" dur="2.4s" begin="indefinite" fill="freeze"><mpath href={`#${id}`} /></animateMotion>
      </g>
    </svg>
  );
}

function HeroArt() {
  return (
    <svg viewBox="0 0 420 320" style={{ width: "100%", height: "auto", display: "block" }} role="img" aria-label="Devices connected through a router">
      <defs>
        <linearGradient id="hg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#1d4ed8" /><stop offset="1" stopColor="#38bdf8" /></linearGradient>
      </defs>
      <circle cx="210" cy="160" r="140" fill="rgba(56,189,248,.1)" />
      <circle cx="210" cy="160" r="100" fill="none" stroke="rgba(29,78,216,.18)" strokeDasharray="4 7" />
      {[[70, 80], [350, 80], [70, 250], [350, 250]].map(([x, y], i) => (
        <line key={i} x1="210" y1="160" x2={x} y2={y} stroke="#1d4ed8" strokeWidth="2.5" strokeDasharray="6 8" style={{ animation: "flow 1.4s linear infinite" }} />
      ))}
      <circle cx="210" cy="160" r="46" fill="url(#hg)" />
      <g transform="translate(184,134) scale(2.17)"><path d={P.router} fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></g>
      {[[70, 80, P.laptop, "Laptop"], [350, 80, P.tv, "Smart TV"], [70, 250, P.printer, "Printer"], [350, 250, P.phone, "Phone"]].map(([x, y, d, t]) => (
        <g key={t as string}>
          <circle cx={x as number} cy={y as number} r="34" fill="#fff" stroke="#1d4ed8" strokeWidth="1.6" />
          <g transform={`translate(${(x as number) - 14},${(y as number) - 14}) scale(1.17)`}><path d={d as string} fill="none" stroke="#1d4ed8" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></g>
          <text x={x as number} y={(y as number) + 52} textAnchor="middle" fontSize="13.5" fontWeight="700" fill="#12224f">{t as string}</text>
        </g>
      ))}
      <text x="210" y="228" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#1739a8" letterSpacing=".6">ONE NETWORK</text>
      {[0, 1, 2].map((i) => (
        <circle key={i} r="5" fill="#fbbf24">
          <animateMotion dur={`${2.4 + i * 0.5}s`} repeatCount="indefinite" path={["M70,80 L210,160", "M350,80 L210,160", "M210,160 L70,250"][i]} />
        </circle>
      ))}
    </svg>
  );
}

/** wireless card art: a router broadcasting waves that reach a laptop and a phone */
function WifiScene() {
  return (
    <>
      <path d="M68,62 Q48,52 30,56" fill="none" stroke="#38bdf8" strokeWidth="1.6" strokeDasharray="3 5" style={{ animation: "flow 1.2s linear infinite" }} />
      <path d="M82,62 Q102,48 118,50" fill="none" stroke="#38bdf8" strokeWidth="1.6" strokeDasharray="3 5" style={{ animation: "flow 1.2s linear infinite" }} />
      {[9, 16, 23].map((r, i) => (
        <path
          key={r}
          className="wifi-wave"
          d={`M${75 - r},${58 - r * 0.55} A${r},${r} 0 0 1 ${75 + r},${58 - r * 0.55}`}
          fill="none" stroke="#38bdf8" strokeWidth="2.6" strokeLinecap="round"
          style={{ animationDelay: `${i * 0.35}s` }}
        />
      ))}
      <path d="M63,68 L59,50 M87,68 L91,50" stroke="#1d4ed8" strokeWidth="2.6" strokeLinecap="round" />
      <rect x="54" y="66" width="42" height="15" rx="5" fill="#1d4ed8" />
      {[62, 68, 74].map((x) => <circle key={x} cx={x} cy="73.5" r="1.8" fill="#7ee0a8" />)}
      <rect x="80" y="72.3" width="9" height="2.4" rx="1.2" fill="#9fd8f7" />
      <rect x="14" y="44" width="30" height="20" rx="2.5" fill="#fff" stroke="#1d4ed8" strokeWidth="1.6" />
      <rect x="18" y="48" width="22" height="12" rx="1" fill="#dbe7fd" />
      <path d="M10,66 H48 L45,70 H13 Z" fill="#1d4ed8" />
      <rect x="117" y="36" width="19" height="33" rx="4" fill="#fff" stroke="#1d4ed8" strokeWidth="1.6" />
      <rect x="120" y="40" width="13" height="22" rx="1.5" fill="#dbe7fd" />
      <circle cx="126.5" cy="65.5" r="1.3" fill="#1d4ed8" />
      {[[29, 36], [126.5, 28]].map(([x, y]) => (
        <g key={x} fill="none" stroke="#1d4ed8" strokeWidth="1.5" strokeLinecap="round">
          <path d={`M${x - 5},${y} a7,7 0 0 1 10,0`} />
          <path d={`M${x - 2.5},${y + 2.6} a3.5,3.5 0 0 1 5,0`} />
          <circle cx={x} cy={y + 5} r="0.9" fill="#1d4ed8" stroke="none" />
        </g>
      ))}
    </>
  );
}

function ConnCard({ title, body, eg, kind }: { title: string; body: string; eg: string; kind: "wired" | "wireless" }) {
  return (
    <div className="card tc-lift tc-conn">
      <svg viewBox="0 0 150 100" className="tc-conn-art" aria-hidden>
        <rect x="6" y="6" width="138" height="88" rx="14" fill="#eef2fd" />
        {kind === "wired" ? (
          <>
            <rect x="12" y="38" width="34" height="24" rx="5" fill="#fff" stroke="#1d4ed8" strokeWidth="1.6" />
            <rect x="104" y="30" width="34" height="40" rx="5" fill="#1d4ed8" />
            {[38, 50, 62].map((y) => <circle key={y} cx="121" cy={y} r="3" fill="#7ee0a8" />)}
            <path d="M46,50 C70,50 80,44 104,50" fill="none" stroke="#1d4ed8" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M46,50 C70,50 80,44 104,50" fill="none" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="4 6" style={{ animation: "flow 1.2s linear infinite" }} />
          </>
        ) : (
          <WifiScene />
        )}
      </svg>
      <div className="disp tc-conn-t">{title}</div>
      <p className="tc-conn-b">{body}</p>
      <p className="tc-conn-eg"><b>Analogy:</b> {eg}</p>
    </div>
  );
}

/** a horizontal arrow for the light diagrams */
function Arrow({ x1, x2, y, cls = "arrow" }: { x1: number; x2: number; y: number; cls?: string }) {
  const dir = x2 > x1 ? 1 : -1;
  return (
    <g className={cls}>
      <line x1={x1} y1={y} x2={x2 - dir * 2} y2={y} />
      <path d={`M${x2 - dir * 8},${y - 5} L${x2},${y} L${x2 - dir * 8},${y + 5}`} />
    </g>
  );
}

/** Section 1 — one isolated device vs. a small networked cluster */
function IsolatedVsNetworked() {
  return (
    <Figure n={1} title="Isolated device vs. networked device">
      <svg viewBox="0 0 640 232" className="tc-d-svg" role="img" aria-label="An isolated device compared with a networked device">
        <text className="lbl" x="150" y="26" textAnchor="middle">Isolated</text>
        <circle cx="150" cy="114" r="52" fill="none" stroke="#c7d7f7" strokeWidth="1.5" strokeDasharray="5 5" />
        <circle className="node" cx="150" cy="114" r="30" />
        <IconAt x={150} y={114} d={P.laptop} size={30} />
        <text className="sub" x="150" y="198" textAnchor="middle">Uses only its own storage,</text>
        <text className="sub" x="150" y="213" textAnchor="middle">software and processing power</text>
        <line x1="320" y1="10" x2="320" y2="222" stroke="rgba(29,78,216,.14)" />
        <text className="lbl" x="480" y="26" textAnchor="middle">Networked</text>
        <line className="link live" x1="398" y1="66" x2="480" y2="114" />
        <line className="link live" x1="562" y1="66" x2="480" y2="114" />
        <line className="link live" x1="398" y1="162" x2="480" y2="114" />
        <line className="link live" x1="562" y1="162" x2="480" y2="114" />
        <circle className="node" cx="398" cy="66" r="24" /><IconAt x={398} y={66} d={P.laptop} size={24} />
        <circle className="node" cx="562" cy="66" r="24" /><IconAt x={562} y={66} d={P.phone} size={24} />
        <circle className="node" cx="398" cy="162" r="24" /><IconAt x={398} y={162} d={P.tv} size={24} />
        <circle className="node" cx="562" cy="162" r="24" /><IconAt x={562} y={162} d={P.printer} size={24} />
        <circle className="hub" cx="480" cy="114" r="26" /><IconAt x={480} y={114} d={P.router} size={26} cls="ico ico-w" />
        <text className="sub" x="480" y="198" textAnchor="middle">Can also use what other devices</text>
        <text className="sub" x="480" y="213" textAnchor="middle">on the network offer</text>
      </svg>
    </Figure>
  );
}

/** Section 1 — node → network → internet, the same idea at three scales */
function NodeNetworkInternet() {
  const cluster = (cx: number, cy: number) => (
    <g key={`${cx}-${cy}`}>
      <line className="link" x1={cx} y1={cy} x2={cx - 22} y2={cy - 18} />
      <line className="link" x1={cx} y1={cy} x2={cx + 22} y2={cy - 18} />
      <line className="link" x1={cx} y1={cy} x2={cx} y2={cy + 26} />
      <circle className="node" cx={cx - 22} cy={cy - 18} r="7" />
      <circle className="node" cx={cx + 22} cy={cy - 18} r="7" />
      <circle className="node" cx={cx} cy={cy + 26} r="7" />
      <circle className="hub" cx={cx} cy={cy} r="11" />
    </g>
  );
  return (
    <Figure n={2} title="Node, network, internet: the same idea at three sizes">
      <svg viewBox="0 0 640 220" className="tc-d-svg" role="img" aria-label="One node; nodes connected into a network; networks connected into the internet">
        <text className="lbl" x="100" y="26" textAnchor="middle">A node</text>
        <text className="lbl" x="320" y="26" textAnchor="middle">A network</text>
        <text className="lbl" x="540" y="26" textAnchor="middle">The internet</text>

        <circle className="node" cx="100" cy="112" r="30" /><IconAt x={100} y={112} d={P.laptop} size={30} />

        <Arrow x1={160} x2={210} y={112} />

        <line className="link live" x1="320" y1="112" x2="268" y2="70" />
        <line className="link live" x1="320" y1="112" x2="372" y2="70" />
        <line className="link live" x1="320" y1="112" x2="320" y2="168" />
        <circle className="node" cx="268" cy="70" r="18" /><IconAt x={268} y={70} d={P.laptop} size={18} />
        <circle className="node" cx="372" cy="70" r="18" /><IconAt x={372} y={70} d={P.phone} size={18} />
        <circle className="node" cx="320" cy="168" r="18" /><IconAt x={320} y={168} d={P.printer} size={18} />
        <circle className="hub" cx="320" cy="112" r="20" /><IconAt x={320} y={112} d={P.router} size={20} cls="ico ico-w" />

        <Arrow x1={420} x2={470} y={112} />

        <line className="link amber" x1="500" y1="82" x2="584" y2="82" />
        <line className="link amber" x1="500" y1="82" x2="542" y2="150" />
        <line className="link amber" x1="584" y1="82" x2="542" y2="150" />
        {cluster(500, 82)}
        {cluster(584, 82)}
        {cluster(542, 150)}

        <text className="sub" x="100" y="200" textAnchor="middle">Any single device</text>
        <text className="sub" x="320" y="200" textAnchor="middle">Nodes connected to each other</text>
        <text className="sub" x="540" y="200" textAnchor="middle">Networks connected to each other</text>
      </svg>
    </Figure>
  );
}

/** Section 2 — the four basic rules every protocol starts from */
function FourRules() {
  const R = [
    { d: P.packet, t: "Cut", s: ["the data into", "small pieces"] },
    { d: P.letter, t: "Address", s: ["put the destination", "on every piece"] },
    { d: P.wifi, t: "Send", s: ["through the cable", "or the air"] },
    { d: P.check, t: "Check", s: ["confirm every", "piece arrived"] },
  ];
  return (
    <Figure n={3} title="The basic rules are the same for cable and Wi-Fi">
      <svg viewBox="0 0 640 170" className="tc-d-svg" role="img" aria-label="Four rules: cut the data, address each piece, send it, check it arrived">
        {R.map((r, i) => {
          const x = 14 + i * 158;
          return (
            <g key={r.t}>
              <rect className="card-r" x={x} y="14" width="138" height="142" rx="14" />
              <circle className="hub" cx={x + 22} cy="36" r="11" />
              <text x={x + 22} y="40.5" textAnchor="middle" fontSize="12" fontWeight="800" fill="#fff">{i + 1}</text>
              <circle className="node" cx={x + 69} cy="70" r="22" />
              <IconAt x={x + 69} y={70} d={r.d} size={22} />
              <text className="lbl" x={x + 69} y="114" textAnchor="middle">{r.t}</text>
              <text className="sub" x={x + 69} y="132" textAnchor="middle">{r.s[0]}</text>
              <text className="sub" x={x + 69} y="147" textAnchor="middle">{r.s[1]}</text>
              {i < 3 && <Arrow x1={x + 141} x2={x + 155} y={85} />}
            </g>
          );
        })}
      </svg>
    </Figure>
  );
}

const LAB_MSG = {
  cable1: "Sends over its own cable. Only it uses that line, so the data goes straight to the router.",
  cable2: "Both send at once. Each has its own cable, so neither waits and nothing clashes.",
  wifi1: "Sends as radio waves. It listens first to check the air is free, sends the data (encrypted if the network is secured), and the router replies “got it”.",
  wifi2: "Both want the same air at once. Devices normally avoid a clash by listening first and waiting a random moment. If the signals still clash, no “got it” comes back, so each device waits and re-sends.",
};

/** Section 2 — interactive: what changes when two devices send over cable vs Wi-Fi */
function MediumLab() {
  const [wifi, setWifi] = useState(false);
  const [who, setWho] = useState<null | "a" | "b" | "both">(null);
  const second = wifi ? "Phone" : "Desktop PC";
  const aOn = who === "a" || who === "both";
  const bOn = who === "b" || who === "both";
  const clash = wifi && who === "both";
  const state = (on: boolean) => (on ? (clash ? " clash" : " send") : "");
  const msg = who === null ? "Choose who sends." : LAB_MSG[`${wifi ? "wifi" : "cable"}${who === "both" ? "2" : "1"}`];

  const A = { x: 96, y: 62 }, B = { x: 96, y: 178 }, H = { x: 540, y: 120 };
  const pa = `M${A.x + 30},${A.y} L${H.x - 32},${H.y}`;
  const pb = `M${B.x + 30},${B.y} L${H.x - 32},${H.y}`;

  return (
    <div className="tc-dark tc-lab">
      <div className="tc-dark-bar">
        <span className="tc-live"><i />Try it · Cable vs Wi-Fi</span>
        <span className="tc-lab-hint">Pick a medium, then choose who sends</span>
      </div>
      <svg className={`tc-svg lab-svg${wifi ? " is-wifi" : ""}`} viewBox="0 0 640 250" role="img" aria-label={`Two devices sending to a router over ${wifi ? "Wi-Fi" : "cable"}`}>
        {wifi && (
          <>
            <ellipse className="air" cx="320" cy="120" rx="300" ry="108" />
            <text className="sub" x="320" y="240" textAnchor="middle">Shared air: every device in range uses it</text>
            {[30, 52, 74].map((r, i) => (
              <circle key={r} className="wifi-wave" cx={H.x} cy={H.y} r={r} fill="none" stroke="rgba(56,189,248,.45)" strokeWidth="1.5" style={{ animationDelay: `${i * 0.35}s` }} />
            ))}
          </>
        )}
        <path className={`link lab-link${state(aOn)}`} d={pa} />
        <path className={`link lab-link${state(bOn)}`} d={pb} />
        {[[aOn, pa], [bOn, pb]].map(([on, p], i) =>
          on ? (
            <circle key={`${i}-${who}-${wifi}`} r="6" className={clash ? "pk-clash" : "pk-dot"}>
              <animateMotion dur="1.6s" repeatCount="indefinite" path={p as string} keyPoints={clash ? "0;0.82;0.82" : "0;1"} keyTimes={clash ? "0;0.7;1" : "0;1"} calcMode="linear" />
            </circle>
          ) : null,
        )}
        <circle className="node" cx={A.x} cy={A.y} r="30" /><IconAt x={A.x} y={A.y} d={P.laptop} size={28} />
        <circle className="node" cx={B.x} cy={B.y} r="30" /><IconAt x={B.x} y={B.y} d={wifi ? P.phone : P.desktop} size={28} />
        <circle className="node hub" cx={H.x} cy={H.y} r="32" /><IconAt x={H.x} y={H.y} d={P.router} size={30} cls="ico ico-w" />
        <text className="lbl" x={A.x} y={A.y + 50} textAnchor="middle">Laptop</text>
        <text className="lbl" x={B.x} y={B.y + 50} textAnchor="middle">{second}</text>
        <text className="lbl" x={H.x} y={H.y + 54} textAnchor="middle">Router</text>
        {clash && (
          <g className="clash-badge">
            <rect x="404" y="70" width="84" height="26" rx="13" />
            <text x="446" y="87.5" textAnchor="middle">Clash!</text>
          </g>
        )}
        {!wifi && who && <text className="sub" x="320" y="240" textAnchor="middle">Each device has its own cable</text>}
      </svg>
      <div className="tc-lab-ctrl">
        <div className="tc-seg" role="group" aria-label="Medium">
          <button className={!wifi ? "on" : ""} onClick={() => { setWifi(false); setWho(null); }} aria-pressed={!wifi}>
            <Ico d={P.cable} size={15} />Cable
          </button>
          <button className={wifi ? "on" : ""} onClick={() => { setWifi(true); setWho(null); }} aria-pressed={wifi}>
            <Ico d={P.wifi} size={15} />Wi-Fi
          </button>
        </div>
        <div className="tc-seg" role="group" aria-label="Who sends">
          <button className={who === "a" ? "on" : ""} onClick={() => setWho("a")}>Laptop sends</button>
          <button className={who === "b" ? "on" : ""} onClick={() => setWho("b")}>{second} sends</button>
          <button className={who === "both" ? "on" : ""} onClick={() => setWho("both")}>Both at once</button>
        </div>
      </div>
      <p className={`tc-lab-msg${clash ? " warn" : ""}`} aria-live="polite">{msg}</p>
    </div>
  );
}

/** Section 3 — node / medium / protocol, one small hop-chain */
function NodeMediumProtocol() {
  return (
    <Figure n={4} title="Node, medium and protocol on one network">
      <svg viewBox="0 0 640 208" className="tc-d-svg" role="img" aria-label="Node, medium and protocol on one small network">
        <line className="link amber" x1="126" y1="92" x2="290" y2="92" />
        <line className="link live" x1="350" y1="92" x2="514" y2="92" />
        {[100, 320, 540].map((x) => (
          <g key={x}><rect className="tag" x={x - 26} y="20" width="52" height="22" rx="11" /><text className="tagtxt" x={x} y="35" textAnchor="middle">Node</text></g>
        ))}
        <circle className="node" cx="100" cy="92" r="24" /><IconAt x={100} y={92} d={P.phone} size={24} />
        <circle className="hub" cx="320" cy="92" r="28" /><IconAt x={320} y={92} d={P.router} size={28} cls="ico ico-w" />
        <circle className="node" cx="540" cy="92" r="24" /><IconAt x={540} y={92} d={P.laptop} size={24} />
        <text className="sub" x="100" y="146" textAnchor="middle">Phone</text>
        <text className="sub" x="320" y="146" textAnchor="middle">Router</text>
        <text className="sub" x="540" y="146" textAnchor="middle">Laptop</text>
        <rect className="tag-amber" x="133" y="106" width="150" height="24" rx="12" /><text className="tagtxt-amber" x="208" y="122" textAnchor="middle">Medium: Wi-Fi</text>
        <rect className="tag-amber" x="357" y="106" width="150" height="24" rx="12" /><text className="tagtxt-amber" x="432" y="122" textAnchor="middle">Medium: cable</text>
        <rect x="70" y="166" width="500" height="30" rx="8" fill="#eef2fd" stroke="rgba(29,78,216,.2)" />
        <text className="tagtxt" x="320" y="185" textAnchor="middle">Protocol: the shared rules every node follows</text>
      </svg>
    </Figure>
  );
}

/** Section 4 — a file is split into labelled pieces, travels, and is put back together */
function SplitReassemble() {
  const sent = [1, 2, 3, 4];
  const got = [2, 4, 1, 3];
  return (
    <Figure n={5} title="Split, label, send, then put back together">
      <svg viewBox="0 0 640 230" className="tc-d-svg" role="img" aria-label="A print job split into four labelled pieces that arrive in any order and are reassembled; the printer replies got it">
        <text className="tagtxt" x="215" y="18" textAnchor="middle">Split and label</text>
        <text className="tagtxt" x="400" y="18" textAnchor="middle">Arrive in any order</text>
        <text className="tagtxt" x="575" y="18" textAnchor="middle">Reassemble</text>

        <rect x="30" y="66" width="54" height="68" rx="6" fill="#fff" stroke="#1d4ed8" strokeWidth="1.6" />
        <path d="M40 84h34M40 96h34M40 108h34M40 120h22" stroke="#9fb6ee" strokeWidth="3" strokeLinecap="round" />
        <text className="sub" x="57" y="156" textAnchor="middle">Print job</text>

        <Arrow x1={96} x2={146} y={100} />

        {sent.map((n, i) => (
          <g key={n}>
            <rect className="tag" x="156" y={32 + i * 38} width="118" height="28" rx="8" />
            <text className="mono-s" x="215" y={50 + i * 38} textAnchor="middle">{n}/4 · To .1.20</text>
          </g>
        ))}

        <Arrow x1={284} x2={336} y={100} cls="arrow amber" />

        {got.map((n, i) => (
          <g key={n}>
            <rect className="tag-amber" x="344" y={32 + i * 38} width="112" height="28" rx="8" />
            <text className="mono-s amber" x="400" y={50 + i * 38} textAnchor="middle">piece {n}</text>
          </g>
        ))}

        <Arrow x1={466} x2={516} y={100} />

        <rect x="548" y="66" width="54" height="68" rx="6" fill="#fff" stroke="#1d4ed8" strokeWidth="1.6" />
        <path d="M558 84h34M558 96h34M558 108h34M558 120h22" stroke="#9fb6ee" strokeWidth="3" strokeLinecap="round" />
        <circle cx="600" cy="68" r="12" fill="#16a34a" />
        <IconAt x={600} y={68} d={P.check} size={15} cls="ico ico-w" />
        <text className="sub" x="575" y="156" textAnchor="middle">Printed</text>

        <Arrow x1={575} x2={57} y={192} cls="arrow ok" />
        <rect x="236" y="180" width="168" height="24" rx="12" fill="#e8f7ee" stroke="#86d3a3" />
        <text x="320" y="196.5" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#15803d">&ldquo;Got it&rdquo; goes back</text>
        <text className="sub" x="320" y="222" textAnchor="middle">No reply means a piece was lost, so the sender sends it again</text>
      </svg>
    </Figure>
  );
}

/** Section 4 — inside the home network the router just passes data along; outside, it routes */
function LocalVsOutside() {
  return (
    <Figure n={6} title="Passing along locally vs. routing outside the network">
      <svg viewBox="0 0 640 230" className="tc-d-svg" role="img" aria-label="Inside the home network the router's switch passes data between laptop and printer; traffic to a website is routed outside">
        <rect x="14" y="14" width="400" height="200" rx="16" fill="rgba(238,242,253,.6)" stroke="#9fb6ee" strokeDasharray="6 6" />
        <text className="tagtxt" x="34" y="38">Home network</text>

        <line className="link live" x1="96" y1="80" x2="300" y2="122" />
        <line className="link live" x1="300" y1="122" x2="96" y2="168" />
        <circle className="node" cx="80" cy="80" r="24" /><IconAt x={80} y={80} d={P.laptop} size={24} />
        <circle className="node" cx="80" cy="168" r="24" /><IconAt x={80} y={168} d={P.printer} size={24} />
        <circle className="hub" cx="300" cy="122" r="30" /><IconAt x={300} y={122} d={P.router} size={28} cls="ico ico-w" />
        <text className="sub" x="80" y="118" textAnchor="middle">Laptop</text>
        <text className="sub" x="80" y="206" textAnchor="middle">Printer</text>
        <text className="lbl" x="300" y="174" textAnchor="middle" style={{ fontSize: 14 }}>Router</text>
        <text className="sub" x="300" y="190" textAnchor="middle">with a built-in switch</text>
        <rect className="tag" x="132" y="112" width="112" height="22" rx="11" />
        <text className="tagtxt" x="188" y="127" textAnchor="middle">Passed along</text>

        <line className="link amber" x1="330" y1="122" x2="540" y2="122" />
        <rect className="tag-amber" x="436" y="88" width="122" height="22" rx="11" />
        <text className="tagtxt-amber" x="497" y="103" textAnchor="middle">Routed outside</text>
        <circle className="node" cx="570" cy="122" r="28" /><IconAt x={570} y={122} d={P.globe} size={28} />
        <text className="sub" x="570" y="170" textAnchor="middle">A website on</text>
        <text className="sub" x="570" y="185" textAnchor="middle">the internet</text>
      </svg>
    </Figure>
  );
}

/** Section 5 — three independent streams reaching one router at once */
function ParallelStreams() {
  return (
    <Figure n={7} title="Three independent streams through one router">
      <svg viewBox="0 0 640 258" className="tc-d-svg" role="img" aria-label="Three devices sharing one router at the same time">
        <rect className="tag" x="200" y="6" width="240" height="26" rx="13" /><text className="tagtxt" x="320" y="23" textAnchor="middle">Shared medium: Wi-Fi</text>
        <line className="link live" x1="70" y1="50" x2="560" y2="129" />
        <line className="link amber" x1="70" y1="129" x2="560" y2="129" />
        <line className="link idle" x1="70" y1="208" x2="560" y2="129" />
        <circle className="node" cx="70" cy="50" r="24" /><IconAt x={70} y={50} d={P.laptop} size={24} />
        <circle className="node" cx="70" cy="129" r="24" /><IconAt x={70} y={129} d={P.phone} size={24} />
        <circle className="node" cx="70" cy="208" r="24" /><IconAt x={70} y={208} d={P.tv} size={24} />
        <text className="sub" x="70" y="92" textAnchor="middle">Laptop</text>
        <text className="sub" x="70" y="171" textAnchor="middle">Phone</text>
        <text className="sub" x="70" y="250" textAnchor="middle">Smart TV</text>
        <rect className="tag" x="220" y="72" width="170" height="24" rx="12" /><text className="tagtxt" x="305" y="88" textAnchor="middle">Video call data</text>
        <rect className="tag-amber" x="220" y="117" width="170" height="24" rx="12" /><text className="tagtxt-amber" x="305" y="133" textAnchor="middle">Music stream</text>
        <rect className="tag-idle" x="220" y="162" width="170" height="24" rx="12" /><text className="sub" x="305" y="178" textAnchor="middle">Idle, still connected</text>
        <circle className="hub" cx="560" cy="129" r="30" /><IconAt x={560} y={129} d={P.router} size={30} cls="ico ico-w" />
        <text className="sub" x="560" y="183" textAnchor="middle">Router</text>
        <text className="sub" x="546" y="198" textAnchor="middle">addresses and protocols</text>
        <text className="sub" x="546" y="213" textAnchor="middle">keep each stream apart</text>
      </svg>
    </Figure>
  );
}

/** Section 6 — a router with three known devices and one flagged unknown one */
function UnknownDeviceMap() {
  return (
    <Figure n={8} title="An unrecognised node on the device map">
      <svg viewBox="0 0 640 226" className="tc-d-svg" role="img" aria-label="An unknown device on a network">
        <line className="link live" x1="110" y1="56" x2="320" y2="112" />
        <line className="link live" x1="110" y1="168" x2="320" y2="112" />
        <line className="link live" x1="530" y1="56" x2="320" y2="112" />
        <line className="link amber" x1="530" y1="168" x2="320" y2="112" />
        <circle className="hub" cx="320" cy="112" r="28" /><IconAt x={320} y={112} d={P.router} size={28} cls="ico ico-w" />
        <circle className="node" cx="110" cy="56" r="24" /><IconAt x={110} y={56} d={P.laptop} size={24} />
        <circle className="node" cx="110" cy="168" r="24" /><IconAt x={110} y={168} d={P.phone} size={24} />
        <circle className="node" cx="530" cy="56" r="24" /><IconAt x={530} y={56} d={P.tv} size={24} />
        <circle className="alert-ring" cx="530" cy="168" r="24" />
        <circle cx="530" cy="168" r="24" fill="#fff4e5" stroke="#d9531f" strokeWidth="1.8" />
        <text x="530" y="176" textAnchor="middle" fontSize="20" fontWeight="700" fill="#d9531f">?</text>
        <text className="sub" x="110" y="96" textAnchor="middle">Laptop</text>
        <text className="sub" x="110" y="208" textAnchor="middle">Phone</text>
        <text className="sub" x="530" y="96" textAnchor="middle">Smart TV</text>
        <text className="warn" x="530" y="208" textAnchor="middle">Unknown device</text>
        <text className="sub" x="530" y="222" textAnchor="middle">not on the device list</text>
      </svg>
    </Figure>
  );
}

/** Section 6 — normal traffic forms a baseline; something outside it stands out */
function TrafficBaseline() {
  const pts = [8, 12, 10, 14, 11, 13, 9, 12, 10, 13, 11, 58, 54, 12, 10, 13, 11];
  const x = (i: number) => 60 + i * 34;
  const y = (v: number) => 166 - v * 2;
  const line = pts.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join(" ");
  return (
    <Figure n={9} title="Normal traffic is the baseline; unusual activity stands out">
      <svg viewBox="0 0 640 200" className="tc-d-svg" role="img" aria-label="An illustrative line of network traffic that stays inside a normal band except for one spike">
        <rect x="60" y={y(16)} width="544" height={y(6) - y(16)} fill="#eef2fd" />
        <text className="tagtxt" x="70" y={y(16) - 6}>Normal range</text>
        <line x1="60" y1="166" x2="604" y2="166" stroke="#c7d7f7" strokeWidth="1.5" />
        <line x1="60" y1="20" x2="60" y2="166" stroke="#c7d7f7" strokeWidth="1.5" />
        <text className="sub" x="604" y="186" textAnchor="end">time</text>
        <text className="sub" x="48" y="30" textAnchor="end" transform="rotate(-90 48 30)">traffic</text>
        <path d={line} fill="none" stroke="#1d4ed8" strokeWidth="2.2" strokeLinejoin="round" />
        <circle className="alert-ring" cx={x(11)} cy={y(58)} r="10" />
        <circle cx={x(11)} cy={y(58)} r="5" fill="#d9531f" />
        <text className="warn" x={x(11) + 18} y={y(58) + 4}>Unusual: worth a closer look</text>
      </svg>
    </Figure>
  );
}

// Numbered sections of the article
const SECTIONS = [
  { id: "intro", n: "01", kicker: "Introduction", title: "One device alone, versus one device connected" },
  { id: "core", n: "02", kicker: "Wired and wireless", title: "Cable or air: both follow a protocol" },
  { id: "terms", n: "03", kicker: "Important terminology", title: "Node, medium and protocol on one small network" },
  { id: "how", n: "04", kicker: "How it works", title: "A file, passed from a laptop to a printer" },
  { id: "example", n: "05", kicker: "Real-world example", title: "Three devices, one router, at the same time" },
  { id: "security", n: "06", kicker: "Cybersecurity relevance", title: "Every device is a potential entry point" },
  { id: "keyterms", n: "07", kicker: "Key terms", title: "The words to remember from this topic" },
] as const;

type SecId = (typeof SECTIONS)[number]["id"];
const Head = ({ id }: { id: SecId }) => {
  const s = SECTIONS.find((x) => x.id === id)!;
  return <SecHead n={s.n} kicker={s.kicker} title="" />;
};

// Per-term accent for the terminology cards
const TERM_TONE: Record<string, string> = { Node: "blue", Protocol: "violet", Medium: "teal" };

export default function ConceptScreen({ topicId, continueHref, tracker }: TopicScreenProps) {
  const [open, setOpen] = useState<Hl | null>(null);
  const [hover, setHover] = useState<Hl | null>(null);
  const topoRef = useRef<HTMLDivElement>(null);
  const active = open ?? hover;
  const cls = active ? `hl-${active}` : "";

  const play = () => {
    topoRef.current?.querySelectorAll<SVGAnimationElement>("animateMotion.pk").forEach((a) => {
      try { a.beginElement(); } catch { }
    });
  };

  useEffect(() => {
    const el = topoRef.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!("IntersectionObserver" in window)) { play(); return; }
    const obs = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) { play(); obs.disconnect(); }
    }, { threshold: 0.4 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest(".tc-chip")) setOpen(null); };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  const [activeSection, setActiveSection] = useState<string>("intro");

  useEffect(() => {
    const sectionIds = SECTIONS.map((s) => s.id);
    const onScroll = () => {
      let current = sectionIds[0];
      for (const id of sectionIds) {
        const el = document.getElementById(id);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= 140) {
            current = id;
          }
        }
      }
      setActiveSection(current);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
      setActiveSection(id);
    }
  };

  return (
    <div className="tc-page tc-page-11">
      <StepTracker current="concept" topicSlug={topicId} progressPct={20} label={tracker.label} exitHref={tracker.exitHref} xp={tracker.xp} />

      {/* hero */}
      <section className="tc-hero-band">
        <div className="tc-hero">
          <div>
            <div className="tc-pill"><i />Technical concept · Topic 1.1</div>
            <h1 className="disp tc-h1">
              What is a <span className="grad">network</span>?
            </h1>
            <p className="tc-lead">
              <b>A node is any device, such as a laptop, printer or mobile phone.</b> When nodes are connected to each other, they form a network. When many networks are connected to each other, they form the internet.
            </p>
            <ul className="tc-meta">
              <li><Icon name="ic-clock" size={15} />10 min read</li>
              <li><Icon name="ic-list" size={15} />7 sections</li>
              <li><Icon name="ic-layers" size={15} />Beginner</li>
            </ul>
            <div className="tc-quote">
              <img src="/bird-mascot.jpg" alt="CyberThulir mascot" />
              <span>&ldquo;Every device is a node, whether it&rsquo;s a laptop or a smart fridge.&rdquo;</span>
            </div>
          </div>
          <div className="tc-hero-art float">
            <HeroArt />
          </div>
        </div>
      </section>

      <div className="tc-wrap">
        <aside className="tc-sidebar">
          <nav className="side" aria-label="On this page">
            <div className="mods">
              <h4>Networking</h4>
              <div >Module 01 · Topic 1.1</div>
              <div className="cur">What is a network?</div>
            </div>
            <hr />
            <h4>On this page</h4>
            {SECTIONS.map((s, idx) => (
              <a
                key={s.id}
                href={`#${s.id}`}
                className={activeSection === s.id ? "act" : ""}
                onClick={(e) => handleNavClick(e, s.id)}
              >
                <span>{idx + 1}</span>
                {s.kicker}
              </a>
            ))}
          </nav>
        </aside>

        <article className="tc-in">
          <div className="tc-mobile-index">
            <SectionIndex items={SECTIONS} />
          </div>
          {/* 1 — introduction */}
          <section className="tc-sec" id="intro">
            <Head id="intro" />
            <p className="tc-p">
              A <b className="tc-em">node</b> is any device, such as a laptop, printer or mobile phone. When nodes are connected to each other, they form a <b className="tc-em">network</b>. When many networks are connected to each other, they form the <b className="tc-em">internet</b>.
            </p>
            <IsolatedVsNetworked />
            <p className="tc-p tc-p-sm">The same laptop, alone and then connected. Being connected is what lets it reach beyond itself.</p>
            <NodeNetworkInternet />
          </section>

          {/* 2 — wired and wireless */}
          <section className="tc-sec" id="core">
            <Head id="core" />
            <p className="tc-p">
              To reach another device, data has to travel through something: a cable or the air. A <b className="tc-em">protocol</b> is the set of rules both devices follow while the data travels, a bit like the manners of a conversation.
            </p>
            <p className="tc-p">
              The basic rules are the same for both: cut the data into small pieces, put the destination on each piece, send them, and check that they arrived. What changes is the extra care needed, because a cable and the air behave very differently.
            </p>
            <FourRules />
            <div className="tc-two" style={{ marginTop: 20 }}>
              <ConnCard
                kind="wired"
                title="Wired (cable)"
                body="A cable joins your device straight to the router, so only your device uses that wire. Nobody else is talking on it, so the rules stay simple. To listen in, someone would need access to that cable or the network equipment it plugs into, which is harder than picking up a Wi-Fi signal."
                eg="Like a private phone line between two people."
              />
              <ConnCard
                kind="wireless"
                title="Wireless (Wi-Fi)"
                body="Wi-Fi sends data as radio waves, and every device in range shares the same air. So the rules add more manners: listen first, wait if someone else is sending, reply “got it” after each piece, and (on a secured network) encrypt the data so others nearby cannot read it."
                eg="Like talking in a crowded room: you wait for a gap and speak in a code only your friend understands."
              />
            </div>
            <MediumLab />
          </section>

          {/* 3 — terminology */}
          <section className="tc-sec" id="terms">
            <Head id="terms" />
            <NodeMediumProtocol />
            <div className="tc-two tc-terms" style={{ marginTop: 16 }}>
              {TERMS.map((t) => (
                <div className={`tc-term ${TERM_TONE[t.title]}`} key={t.title}>
                  <span className="tc-ico">{t.title === "Medium" ? <Ico d={P.wifi} /> : <Icon name={t.icon} />}</span>
                  <div className="disp tc-term-t">{t.title}</div>
                  <p className="tc-term-b">{t.body}</p>
                  <p className="tc-term-ex"><b>e.g.</b> {t.ex}</p>
                </div>
              ))}
            </div>
          </section>

          {/* 4 — how it works */}
          <section className="tc-sec" id="how">
            <Head id="how" />
            <div className="tc-dark" ref={topoRef} style={{ marginTop: 20 }}>
              <div className="tc-dark-bar">
                <span className="tc-live"><i />Live simulation</span>
                <button className="tc-replay" onClick={play}>↻ Replay</button>
              </div>
              <div className="tc-desktop"><Topology cls={cls} /></div>
              <div className="tc-mobile" style={{ maxWidth: 320, margin: "0 auto" }}><Topology vertical cls={cls} /></div>
              <p className="tc-dark-note">
                The router doesn&rsquo;t open the file. It just reads the address and passes it to the right device.
              </p>
              <div className="tc-chips">
                <span className="tc-chips-l">Tap a term</span>
                {CHIPS.map((c) => (
                  <div
                    key={c.key}
                    className={`tc-chip${open === c.key ? " open" : ""}`}
                    onClick={() => setOpen(open === c.key ? null : c.key)}
                    onMouseEnter={() => !open && setHover(c.key)}
                    onMouseLeave={() => setHover(null)}
                  >
                    {c.label}
                    <div className="tc-tip">{c.tip}</div>
                  </div>
                ))}
              </div>
            </div>
            <Journey steps={STEPS} kicker="Follow one print job" title={<>Laptop <span>→</span> Printer, in 6 steps</>} />
            <SplitReassemble />
            <p className="tc-p">
              The laptop and printer are on the same home network, so the router (which contains a switch) simply passes the pieces between them. A router only has to <b className="tc-em">route</b> traffic when it is sent outside that network, for example to a website.
            </p>
            <LocalVsOutside />
          </section>

          {/* 5 — real-world example */}
          <section className="tc-sec" id="example">
            <Head id="example" />
            <span className="tc-scenario"><Icon name="ic-house" size={14} />Home Wi-Fi scenario</span>
            <p className="tc-p">
              You are at home. Your phone, laptop and smart TV are all connected to the same Wi-Fi router. The laptop is on a video call, the phone is streaming music, and the TV is idle but still connected.
            </p>
            <ParallelStreams />
            <p className="tc-p tc-p-sm">
              All three devices are on the same network at the same time, but each one has its own independent conversation, without needing to know anything about the others directly. Each device is a <b className="tc-em">node</b> with its own address, the Wi-Fi signal is the shared <b className="tc-em">medium</b>, and <b className="tc-em">addresses and protocols</b> make sure the video call data is not confused with the music stream, even though both pass through the same router at the same moment.
            </p>
          </section>

          {/* 6 — security relevance */}
          <section className="tc-sec" id="security">
            <Head id="security" />
            <UnknownDeviceMap />
            <PointList
              items={[
                { icon: "ic-search", h: "Every node is a potential entry point", b: "A security analyst needs to know what a node is, because part of the job is identifying every node on a network, including ones that should not be there." },
                { icon: "ic-radar", h: "Normal traffic is the baseline", b: "Understanding how devices communicate is the foundation for later topics like traffic monitoring, detecting unauthorised devices and spotting unusual network activity." },
              ]}
            />
            <TrafficBaseline />
          </section>

          {/* 7 — key terms */}
          <section className="tc-sec" id="keyterms">
            <Head id="keyterms" />
            <TermsTable rows={KEY_TERMS} />
          </section>

          <Takeaway>
            A network exists so multiple devices can communicate and share data at the same time, using a shared medium and a common set of rules, without needing to understand each other directly.
          </Takeaway>
        </article>
      </div>

      <footer className="tc-foot">
        <div className="tc-foot-next">
          <span>Up next</span>
          <b>Visualize the network</b>
        </div>
        <StageContinue topicId={topicId} stage="concept" href={continueHref} style={{ background: "linear-gradient(120deg,#1d4ed8,#1739a8)", color: "#fff" }}>
          Continue to Visualization<Icon name="ic-arrow" size={15} style={{ stroke: "#fff" }} />
        </StageContinue>
      </footer>
    </div>
  );
}
