"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import { Figure, IconAt, Journey, P, PointList, SecHead, SectionIndex, Takeaway, TermsTable, type JourneyStep } from "@/components/courses/networking/shared/concept-kit";
import "@/components/courses/networking/shared/concept.css";

// Topic 1.2 — How Does the Internet Connect the World? (technical concept stage)

const SECTIONS = [
  { id: "intro", n: "01", kicker: "Introduction", title: "From one network to a network of networks" },
  { id: "history", n: "02", kicker: "From ARPANET to today", title: "Four computers in 1969, billions of people today" },
  { id: "networks", n: "03", kicker: "A network of networks", title: "Local roads, highways and meeting points" },
  { id: "ocean", n: "04", kicker: "Across the ocean", title: "Most data crosses continents on the seabed" },
  { id: "security", n: "05", kicker: "Cybersecurity relevance", title: "Your data crosses networks you do not control" },
  { id: "keyterms", n: "06", kicker: "Key terms and misconceptions", title: "The words to remember, and three common mix-ups" },
] as const;

type SecId = (typeof SECTIONS)[number]["id"];
const Head = ({ id }: { id: SecId }) => <SecHead {...SECTIONS.find((x) => x.id === id)!} />;

const PLAYERS = [
  { tone: "blue", d: P.building, t: "ISP", full: "Internet Service Provider", body: "A company that connects your network to the rest of the internet.", ex: "The studio's broadband provider." },
  { tone: "violet", d: P.globe, t: "Backbone", full: "High-capacity links", body: "The very high-capacity links between cities and countries, run by large providers.", ex: "The long-distance link out of Kevin's city." },
  { tone: "teal", d: P.exchange, t: "IXP", full: "Internet Exchange Point", body: "A place where many networks meet and hand traffic directly to each other.", ex: "Where Kevin's ISP can hand traffic to other networks." },
  { tone: "amber", d: P.server, t: "Data centre", full: "Buildings full of servers", body: "A building full of servers where websites, files and apps are stored.", ex: "Where websites and cloud storage live." },
] as const;

const KEVIN_STEPS: readonly JourneyStep[] = [
  { d: P.office, short: "Studio", t: "Kevin's laptop sends the file out through the studio network", detail: "The 50 MB design file is split into pieces and leaves Kevin's laptop over the studio Wi-Fi, through the studio router.", ex: "Like a parcel leaving the front door." },
  { d: P.building, short: "ISP", t: "The studio's ISP carries it onto the internet", detail: "The studio's broadband provider connects the studio network to the rest of the internet and passes the pieces onward.", ex: "The local roads out of the neighbourhood." },
  { d: P.exchange, short: "Backbone", t: "It is handed to a backbone network, often at an IXP", detail: "Kevin's ISP hands the traffic to a long-distance backbone network, either by paying a bigger network to carry it or by swapping traffic directly at an exchange point.", ex: "Joining the highway at a busy interchange." },
  { d: P.globe, short: "Ocean", t: "It crosses the ocean through an undersea cable", detail: "Between countries, the pieces travel as pulses of light through hair-thin glass fibres in a cable laid on the seabed.", ex: "The bridge between continents." },
  { d: P.building, short: "Ashore", t: "It comes ashore at a landing station", detail: "The landing station joins the undersea cable to the other country's national network, and fibre carries the pieces on to the client's city.", ex: "The toll gate at the far end of the bridge." },
  { icon: "ic-flag", short: "Client", t: "The client's ISP delivers it to their network", detail: "The client's ISP passes the pieces to the client's network, where they are put back together into Kevin's design file.", ex: "The parcel arriving at the right door, in one piece." },
];

const KEY_TERMS = [
  ["Internet", "A network of networks run by many organisations", "The web, email and video calls all travel over it"],
  ["ARPANET", "The 1969 research network that the internet grew from", "Four university and research sites in 1969"],
  ["ISP", "Company that connects you to the internet", "Your broadband or mobile provider"],
  ["Backbone", "High-capacity long-distance links", "The highways between cities and countries"],
  ["IXP", "Place where networks meet and swap traffic", "A shared sorting hall for couriers"],
  ["Data centre", "Building full of servers where websites, apps and files are stored", "Where a cloud drive keeps your file"],
  ["Submarine cable", "Fibre-optic cable on the sea bed that carries data as pulses of light", "The cables linking India with Europe"],
  ["Landing station", "Where a submarine cable comes ashore", "The coastal building that joins the cable to the land network"],
] as const;

const MYTHS = [
  { m: "The internet is the web.", f: "The web is one service on the internet." },
  { m: "The internet is wireless.", f: "Wi-Fi is the last hop; the long distances are mostly fibre." },
  { m: "Someone owns the internet.", f: "Many organisations each run their own part." },
] as const;

/** horizontal arrow for the light diagrams */
function Arrow({ x1, x2, y, cls = "arrow" }: { x1: number; x2: number; y: number; cls?: string }) {
  const dir = x2 > x1 ? 1 : -1;
  return (
    <g className={cls}>
      <line x1={x1} y1={y} x2={x2 - dir * 2} y2={y} />
      <path d={`M${x2 - dir * 8},${y - 5} L${x2},${y} L${x2 - dir * 8},${y + 5}`} />
    </g>
  );
}

/** a tiny network: one hub with three devices */
function Cluster({ cx, cy, s = 1, tone = "#1d4ed8" }: { cx: number; cy: number; s?: number; tone?: string }) {
  const o = [[-22, -16], [22, -16], [0, 25]];
  return (
    <g>
      {o.map(([dx, dy], i) => <line key={i} x1={cx} y1={cy} x2={cx + dx * s} y2={cy + dy * s} stroke={tone} strokeOpacity=".35" strokeWidth="1.8" />)}
      {o.map(([dx, dy], i) => <circle key={`n${i}`} cx={cx + dx * s} cy={cy + dy * s} r={6.5 * s} fill="#fff" stroke={tone} strokeWidth="1.6" />)}
      <circle cx={cx} cy={cy} r={11 * s} fill={tone} />
    </g>
  );
}

function HeroArt() {
  const ring = [[210, 52], [340, 120], [300, 262], [120, 262], [80, 120]] as const;
  const tones = ["#1d4ed8", "#6d4fe0", "#0e9384", "#d97706", "#0891b2"];
  return (
    <svg viewBox="0 0 420 320" style={{ width: "100%", height: "auto", display: "block" }} role="img" aria-label="Five networks linked to each other to form the internet">
      <defs>
        <linearGradient id="ihg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#1d4ed8" /><stop offset="1" stopColor="#38bdf8" /></linearGradient>
      </defs>
      <circle cx="210" cy="164" r="140" fill="rgba(56,189,248,.1)" />
      <circle cx="210" cy="164" r="44" fill="url(#ihg)" />
      <g transform="translate(184,138) scale(2.17)"><path d={P.globe} fill="none" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></g>
      {ring.map(([x, y], i) => {
        const [nx, ny] = ring[(i + 1) % ring.length];
        return (
          <g key={i}>
            <line x1={x} y1={y} x2={nx} y2={ny} stroke="#f2b84b" strokeWidth="2.4" strokeDasharray="6 7" style={{ animation: "flow 1.4s linear infinite" }} />
            <line x1={x} y1={y} x2="210" y2="164" stroke="#1d4ed8" strokeOpacity=".25" strokeWidth="2" />
          </g>
        );
      })}
      {ring.map(([x, y], i) => <Cluster key={i} cx={x} cy={y} tone={tones[i]} s={0.95} />)}
      <text x="210" y="228" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#1739a8" letterSpacing=".6">A NETWORK OF NETWORKS</text>
      {[0, 1].map((i) => (
        <circle key={i} r="5" fill="#fbbf24">
          <animateMotion dur={`${3 + i}s`} repeatCount="indefinite" path={i ? "M300,262 L120,262 L80,120" : "M210,52 L340,120 L300,262"} />
        </circle>
      ))}
    </svg>
  );
}

/** Section 1 — Kevin's goal: one file, two countries, a lot in between */
function KevinGoal() {
  return (
    <Figure n={1} title="Kevin's problem: a 50 MB file, two countries, many networks in between">
      <svg viewBox="0 0 640 210" className="tc-d-svg" role="img" aria-label="Kevin's studio in one country and the client in another, with many unknown networks between them">
        <circle className="node" cx="80" cy="92" r="34" /><IconAt x={80} y={92} d={P.office} size={32} />
        <text className="lbl" x="80" y="150" textAnchor="middle" style={{ fontSize: 14.5 }}>Loop &amp; Ink Studio</text>
        <text className="sub" x="80" y="166" textAnchor="middle">Kevin, designer</text>
        <rect className="tag-amber" x="22" y="18" width="116" height="24" rx="12" />
        <text className="tagtxt-amber" x="80" y="34" textAnchor="middle">Design file · 50 MB</text>

        <circle className="node" cx="560" cy="92" r="34" /><IconAt x={560} y={92} d={P.building} size={32} />
        <text className="lbl" x="560" y="150" textAnchor="middle" style={{ fontSize: 14.5 }}>The client</text>
        <text className="sub" x="560" y="166" textAnchor="middle">in another country</text>

        <path className="link live" d="M118,92 C190,30 250,150 320,92 S450,40 522,92" />
        <circle cx="320" cy="92" r="30" fill="#fff" stroke="#9fb6ee" strokeWidth="1.6" strokeDasharray="5 5" />
        <text x="320" y="101" textAnchor="middle" fontSize="26" fontWeight="800" fill="#1d4ed8">?</text>
        {["ISP", "Backbone", "Undersea cable", "Their ISP"].map((t, i) => (
          <g key={t}>
            <rect className="tag" x={86 + i * 120} y="182" width="108" height="22" rx="11" />
            <text className="tagtxt" x={140 + i * 120} y="197" textAnchor="middle" style={{ fontSize: 11.5 }}>{t}</text>
          </g>
        ))}
        <text className="sub" x="320" y="140" textAnchor="middle">No single cable or company</text>
        <text className="sub" x="320" y="155" textAnchor="middle">connects them all</text>
      </svg>
    </Figure>
  );
}

/** Section 2 — four milestones, with the network growing at each one */
function Timeline() {
  const M = [
    { y: "1969", d: P.server, a: "ARPANET links", b: "4 computers", n: 4 },
    { y: "1983", d: P.exchange, a: "ARPANET adopts", b: "TCP/IP", n: 9 },
    { y: "1990s", d: P.home, a: "The Web and home", b: "internet access", n: 16 },
    { y: "Today", d: P.globe, a: "Billions of", b: "people online", n: 30 },
  ];
  return (
    <Figure n={2} title="From ARPANET to today">
      <svg viewBox="0 0 640 236" className="tc-d-svg" role="img" aria-label="Timeline: ARPANET links 4 computers in 1969, adopts TCP/IP in 1983, the Web and home internet in the 1990s, billions online today">
        <defs>
          <linearGradient id="tlg" x1="0" x2="1"><stop offset="0" stopColor="#c7d7f7" /><stop offset="1" stopColor="#1d4ed8" /></linearGradient>
        </defs>
        <line x1="40" y1="78" x2="600" y2="78" stroke="url(#tlg)" strokeWidth="4" strokeLinecap="round" />
        {M.map((m, i) => {
          const x = 90 + i * 153;
          return (
            <g key={m.y}>
              <text className="mono-s" x={x} y="30" textAnchor="middle" style={{ fontSize: 15 }}>{m.y}</text>
              <circle className={i === 3 ? "hub" : "node"} cx={x} cy="78" r="24" />
              <IconAt x={x} y={78} d={m.d} size={22} cls={i === 3 ? "ico ico-w" : "ico"} />
              <text className="lbl" x={x} y="128" textAnchor="middle" style={{ fontSize: 13.5 }}>{m.a}</text>
              <text className="lbl" x={x} y="145" textAnchor="middle" style={{ fontSize: 13.5 }}>{m.b}</text>
              {Array.from({ length: m.n }).map((_, k) => {
                const cols = 6;
                const cx = x - 32 + (k % cols) * 13;
                const cy = 170 + Math.floor(k / cols) * 13;
                return <circle key={k} cx={cx} cy={cy} r="4" fill={i === 3 ? "#1d4ed8" : "#9fb6ee"} />;
              })}
            </g>
          );
        })}
        <text className="sub" x="600" y="232" textAnchor="end">dots: the network keeps growing (illustrative)</text>
      </svg>
    </Figure>
  );
}

/** Section 2 — the first message: "LO" arrived, then the system crashed */
function FirstMessage() {
  const L = ["L", "O", "G", "I", "N"];
  return (
    <Figure n={3} title="October 1969: the first ARPANET message">
      <svg viewBox="0 0 640 170" className="tc-d-svg" role="img" aria-label="UCLA sent LOGIN to Stanford Research Institute; L and O arrived, then the system crashed">
        <circle className="node" cx="70" cy="76" r="30" /><IconAt x={70} y={76} d={P.server} size={28} />
        <text className="lbl" x="70" y="128" textAnchor="middle" style={{ fontSize: 14 }}>UCLA</text>
        <circle className="node" cx="570" cy="76" r="30" /><IconAt x={570} y={76} d={P.server} size={28} />
        <text className="lbl" x="570" y="128" textAnchor="middle" style={{ fontSize: 14 }}>Stanford Research</text>
        <text className="lbl" x="570" y="145" textAnchor="middle" style={{ fontSize: 14 }}>Institute</text>
        <line className="link" x1="102" y1="76" x2="538" y2="76" />
        {L.map((c, i) => {
          const ok = i < 2;
          const x = ok ? 470 + i * 44 : 150 + (i - 2) * 44;
          return (
            <g key={c} opacity={ok ? 1 : 0.4}>
              <rect x={x - 17} y="59" width="34" height="34" rx="8" fill={ok ? "#1d4ed8" : "#fff"} stroke="#1d4ed8" strokeWidth="1.6" strokeDasharray={ok ? undefined : "4 4"} />
              <text x={x} y="82" textAnchor="middle" fontSize="17" fontWeight="800" fill={ok ? "#fff" : "#1d4ed8"} fontFamily="Monaco, Menlo, monospace">{c}</text>
            </g>
          );
        })}
        <g className="clash-badge light">
          <rect x="290" y="62" width="108" height="28" rx="14" />
          <text x="344" y="81" textAnchor="middle">System crash</text>
        </g>
        <text className="sub" x="320" y="128" textAnchor="middle">Only &ldquo;LO&rdquo; arrived, but the idea worked:</text>
        <text className="sub" x="320" y="144" textAnchor="middle">by the end of 1969 four computers were linked</text>
      </svg>
    </Figure>
  );
}

/** Section 2 — the internet is the infrastructure; the web is one service on it */
function InternetVsWeb() {
  const S = [
    { t: "The Web", s: "since about 1990", hi: true },
    { t: "Email", s: "" },
    { t: "Video calls", s: "" },
    { t: "Games", s: "" },
  ];
  return (
    <Figure n={4} title="The internet is the road network; the web is one service that runs on it">
      <svg viewBox="0 0 640 196" className="tc-d-svg" role="img" aria-label="Services such as the Web, email, video calls and games run on top of the internet infrastructure">
        <text className="tagtxt" x="20" y="24">Services</text>
        {S.map((s, i) => {
          const x = 20 + i * 152;
          return (
            <g key={s.t}>
              <rect x={x} y="34" width="140" height="62" rx="12" fill={s.hi ? "#1d4ed8" : "#fff"} stroke="#1d4ed8" strokeWidth="1.5" />
              <text x={x + 70} y={s.s ? 62 : 70} textAnchor="middle" fontSize="15" fontWeight="700" fill={s.hi ? "#fff" : "#12224f"}>{s.t}</text>
              {s.s && <text x={x + 70} y="80" textAnchor="middle" fontSize="12" fill="#cfe0ff">{s.s}</text>}
              <line x1={x + 70} y1="96" x2={x + 70} y2="118" stroke="#9fb6ee" strokeWidth="2" strokeDasharray="3 4" />
            </g>
          );
        })}
        <rect x="20" y="118" width="596" height="52" rx="12" fill="#eef2fd" stroke="rgba(29,78,216,.35)" />
        <text x="318" y="141" textAnchor="middle" fontSize="15" fontWeight="800" fill="#1739a8">The internet</text>
        <text className="sub" x="318" y="159" textAnchor="middle">the network infrastructure: cables, routers, ISPs and the shared rules (TCP/IP)</text>
        <text className="sub" x="20" y="190">All of these services travel over the same internet</text>
      </svg>
    </Figure>
  );
}

/** Section 3 — the five-part chain, with the roads analogy underneath */
function NetworkChain() {
  const C = [
    { t: "Your network", d: P.office },
    { t: "Your ISP", d: P.building },
    { t: "Backbone", d: P.globe, hub: true },
    { t: "Their ISP", d: P.building },
    { t: "Their network", d: P.office },
  ];
  return (
    <Figure n={5} title="A network of networks: how Kevin's network reaches the client's">
      <svg viewBox="0 0 640 200" className="tc-d-svg" role="img" aria-label="Your network connects to your ISP, then a backbone, then their ISP, then their network">
        {C.map((c, i) => {
          const x = 64 + i * 128;
          return (
            <g key={c.t}>
              {i < 4 && <line className={`link ${i === 1 || i === 2 ? "amber" : "live"}`} x1={x + 30} y1="72" x2={x + 98} y2="72" />}
              <circle className={c.hub ? "hub" : "node"} cx={x} cy="72" r="28" />
              <IconAt x={x} y={72} d={c.d} size={26} cls={c.hub ? "ico ico-w" : "ico"} />
              <text className="lbl" x={x} y="122" textAnchor="middle" style={{ fontSize: 14 }}>{c.t}</text>
            </g>
          );
        })}
        <path d="M100,150 H248" stroke="#9fb6ee" strokeWidth="6" strokeLinecap="round" />
        <path d="M262,150 H378" stroke="#1d4ed8" strokeWidth="10" strokeLinecap="round" />
        <path d="M272,150 H368" stroke="#fff" strokeWidth="1.5" strokeDasharray="8 7" />
        <path d="M392,150 H540" stroke="#9fb6ee" strokeWidth="6" strokeLinecap="round" />
        <text className="sub" x="174" y="178" textAnchor="middle">local roads</text>
        <text className="tagtxt" x="320" y="178" textAnchor="middle">highway</text>
        <text className="sub" x="466" y="178" textAnchor="middle">local roads</text>
      </svg>
    </Figure>
  );
}

/** Section 3 — an IXP: many networks meeting in one place to swap traffic */
function ExchangePoint() {
  const N = [
    { x: 90, y: 60, t: "Kevin's ISP", tone: "#1d4ed8" },
    { x: 90, y: 170, t: "Mobile network", tone: "#0891b2" },
    { x: 550, y: 60, t: "Another ISP", tone: "#6d4fe0" },
    { x: 550, y: 170, t: "Content network", tone: "#0e9384" },
  ];
  return (
    <Figure n={6} title="An Internet Exchange Point: a shared sorting hall">
      <svg viewBox="0 0 640 236" className="tc-d-svg" role="img" aria-label="Four networks meet at an internet exchange point and swap traffic directly">
        {N.map((n) => <line key={n.t} className="link amber" x1={n.x} y1={n.y} x2="320" y2="115" />)}
        <rect x="236" y="78" width="168" height="74" rx="14" fill="#0e9384" />
        <IconAt x={320} y={102} d={P.exchange} size={24} cls="ico ico-w" />
        <text x="320" y="128" textAnchor="middle" fontSize="14.5" fontWeight="800" fill="#fff">IXP</text>
        <text x="320" y="143" textAnchor="middle" fontSize="11.5" fill="#d5f3ee">networks swap traffic here</text>
        {N.map((n) => (
          <g key={`c${n.t}`}>
            <Cluster cx={n.x} cy={n.y - 6} tone={n.tone} s={0.9} />
            <text className="sub" x={n.x} y={n.y + 38} textAnchor="middle" style={{ fontWeight: 700, fill: n.tone }}>{n.t}</text>
          </g>
        ))}
        <text className="sub" x="320" y="226" textAnchor="middle">Like couriers meeting in one hall to swap parcels, instead of each driving everywhere</text>
      </svg>
    </Figure>
  );
}

/** Section 3 — the two kinds of agreement between networks */
function Agreements() {
  return (
    <Figure n={7} title="How networks agree to carry each other's traffic">
      <svg viewBox="0 0 640 200" className="tc-d-svg" role="img" aria-label="Left: a small ISP pays a bigger network to carry its traffic. Right: two ISPs swap traffic directly">
        <text className="lbl" x="160" y="24" textAnchor="middle" style={{ fontSize: 14.5 }}>Pay a bigger network</text>
        <circle className="node" cx="70" cy="100" r="26" /><IconAt x={70} y={100} d={P.building} size={24} />
        <circle className="hub" cx="250" cy="100" r="36" /><IconAt x={250} y={100} d={P.globe} size={30} cls="ico ico-w" />
        <line className="link live" x1="98" y1="100" x2="212" y2="100" />
        <circle cx="155" cy="72" r="14" fill="#fff4e5" stroke="#e2a83f" strokeWidth="1.5" />
        <text x="155" y="77" textAnchor="middle" fontSize="14" fontWeight="800" fill="#8a5c0c">$</text>
        <text className="sub" x="70" y="146" textAnchor="middle">Small ISP</text>
        <text className="sub" x="250" y="156" textAnchor="middle">Bigger network</text>
        <text className="sub" x="160" y="184" textAnchor="middle">It carries the traffic onward, for a fee</text>

        <line x1="320" y1="14" x2="320" y2="190" stroke="rgba(29,78,216,.14)" />

        <text className="lbl" x="480" y="24" textAnchor="middle" style={{ fontSize: 14.5 }}>Swap directly</text>
        <circle className="node" cx="400" cy="100" r="26" /><IconAt x={400} y={100} d={P.building} size={24} />
        <circle className="node" cx="560" cy="100" r="26" /><IconAt x={560} y={100} d={P.building} size={24} />
        <Arrow x1={430} x2={528} y={92} cls="arrow amber" />
        <Arrow x1={528} x2={430} y={110} cls="arrow amber" />
        <text className="sub" x="400" y="146" textAnchor="middle">ISP A</text>
        <text className="sub" x="560" y="146" textAnchor="middle">ISP B</text>
        <text className="sub" x="480" y="184" textAnchor="middle">Often at an IXP, with no one in the middle</text>
      </svg>
    </Figure>
  );
}

/** Section 4 — what's inside an undersea cable */
function CableSection() {
  return (
    <Figure n={8} title="Inside an undersea cable">
      <svg viewBox="0 0 640 200" className="tc-d-svg" role="img" aria-label="Cross-section of an undersea cable: protective layers around hair-thin glass fibres carrying light">
        <circle cx="120" cy="100" r="78" fill="#12224f" />
        <circle cx="120" cy="100" r="64" fill="#3a4668" />
        <circle cx="120" cy="100" r="50" fill="#9aa9c9" />
        <circle cx="120" cy="100" r="36" fill="#eef2fd" />
        {[[0, 0], [-14, -8], [14, -8], [-14, 9], [14, 9], [0, -17], [0, 17]].map(([dx, dy], i) => (
          <circle key={i} cx={120 + dx} cy={100 + dy} r="5" fill="#38bdf8" stroke="#1d4ed8" strokeWidth="1" />
        ))}
        <line x1="150" y1="40" x2="250" y2="40" stroke="#9aa9c9" strokeWidth="1.2" />
        <text className="sub" x="256" y="44">Protective outer layers</text>
        <line x1="134" y1="100" x2="250" y2="100" stroke="#9aa9c9" strokeWidth="1.2" />
        <text className="sub" x="256" y="104">Hair-thin glass fibres</text>
        <rect className="tag" x="256" y="140" width="252" height="26" rx="13" />
        <text className="tagtxt" x="382" y="157" textAnchor="middle">Deep water: about as thick as a garden hose</text>

        <line x1="410" y1="80" x2="620" y2="80" stroke="#c7d7f7" strokeWidth="8" strokeLinecap="round" />
        <line className="light-pulse" x1="410" y1="80" x2="620" y2="80" />
        <text className="sub" x="515" y="112" textAnchor="middle">data travels as pulses of light</text>
      </svg>
    </Figure>
  );
}

/** Section 4 — from the seabed to your phone */
function ShoreToDevice() {
  return (
    <Figure n={9} title="From the seabed to your device">
      <svg viewBox="0 0 640 230" className="tc-d-svg" role="img" aria-label="An undersea cable comes ashore at a landing station, fibre runs along land to a city, and Wi-Fi covers the last short hop to a phone">
        <path d="M0,120 Q40,112 80,120 T160,120 T240,120 V230 H0 Z" fill="#dbeafe" />
        <path d="M0,136 Q40,128 80,136 T160,136 T240,136" fill="none" stroke="#bfdbfe" strokeWidth="2" />
        <path d="M240,120 L270,104 H640 V230 H240 Z" fill="#f1f5f3" />
        <path className="cable-run" d="M10,206 C120,206 200,200 288,112" />
        <text className="sub" x="70" y="196" textAnchor="middle">Undersea cable</text>
        <text className="sub" x="70" y="226" textAnchor="middle" style={{ fontSize: 11 }}>on the seabed</text>

        <rect x="266" y="62" width="58" height="46" rx="6" fill="#1d4ed8" />
        <IconAt x={295} y={85} d={P.building} size={24} cls="ico ico-w" />
        <text className="lbl" x="295" y="134" textAnchor="middle" style={{ fontSize: 13.5 }}>Landing station</text>

        <line className="link live" x1="326" y1="85" x2="470" y2="85" style={{ strokeWidth: 3.5 }} />
        <text className="sub" x="398" y="54" textAnchor="middle">Fibre along roads,</text>
        <text className="sub" x="398" y="70" textAnchor="middle">railways, power lines</text>

        <circle className="hub" cx="500" cy="85" r="26" /><IconAt x={500} y={85} d={P.router} size={24} cls="ico ico-w" />
        <text className="sub" x="500" y="130" textAnchor="middle">ISP to home</text>

        {[14, 24, 34].map((r, i) => (
          <path key={r} className="wifi-wave" d={`M${526 + r * 0.5},${85 - r * 0.8} A${r},${r} 0 0 1 ${526 + r * 0.5},${85 + r * 0.8}`} fill="none" stroke="#38bdf8" strokeWidth="2.4" strokeLinecap="round" style={{ animationDelay: `${i * 0.3}s` }} />
        ))}
        <circle className="node" cx="600" cy="85" r="20" /><IconAt x={600} y={85} d={P.phone} size={20} />
        <rect className="tag" x="530" y="150" width="104" height="40" rx="10" />
        <text className="tagtxt" x="582" y="166" textAnchor="middle">Wi-Fi / mobile</text>
        <text className="sub" x="582" y="182" textAnchor="middle" style={{ fontSize: 11 }}>last short hop</text>
      </svg>
    </Figure>
  );
}

/** Section 4 — cables carry most traffic; satellites fill the gaps */
function CablesVsSatellites() {
  return (
    <Figure n={10} title="Cables do the heavy lifting; satellites reach where cables can't">
      <svg viewBox="0 0 640 190" className="tc-d-svg" role="img" aria-label="Undersea cables carry most intercontinental traffic; satellites serve ships, aircraft and remote areas">
        <rect x="14" y="14" width="352" height="162" rx="14" fill="#eef2fd" stroke="rgba(29,78,216,.25)" />
        <text className="lbl" x="34" y="44" style={{ fontSize: 15 }}>Undersea cables</text>
        <text className="sub" x="34" y="64">carry most data between continents</text>
        {[0, 1, 2, 3, 4].map((i) => (
          <line key={i} className="link live" x1="40" y1={92 + i * 14} x2="340" y2={92 + i * 14} />
        ))}

        <rect x="384" y="14" width="242" height="162" rx="14" fill="#fff" stroke="#e1e7f5" />
        <text className="lbl" x="404" y="44" style={{ fontSize: 15 }}>Satellites</text>
        <text className="sub" x="404" y="64">a small share, used where</text>
        <text className="sub" x="404" y="80">cables cannot reach</text>
        {[{ x: 430, d: P.ship, t: "Ships" }, { x: 505, d: P.satellite, t: "Aircraft" }, { x: 580, d: P.home, t: "Remote areas" }].map((s) => (
          <g key={s.t}>
            <circle className="node" cx={s.x} cy="122" r="20" /><IconAt x={s.x} y={122} d={s.d} size={20} />
            <text className="sub" x={s.x} y="160" textAnchor="middle">{s.t}</text>
          </g>
        ))}
      </svg>
    </Figure>
  );
}

const CABLE_MSG = [
  "Every cable is cut. Country B loses its link, apart from a small amount of satellite capacity.",
  "Two cables are cut. All traffic squeezes onto one cable, so the link slows down and may fail.",
  "One cable is cut. Traffic reroutes over the other two, but they are busier.",
  "All three cables are working. Traffic is shared between them.",
];

const CABLE_PATHS = [
  "M150 120 C 240 40, 400 40, 490 120",
  "M150 120 C 260 120, 380 120, 490 120",
  "M150 120 C 240 200, 400 200, 490 120",
];

/** Section 4 — interactive: cut cables and watch traffic reroute */
function CutCableLab() {
  const [on, setOn] = useState([true, true, true]);
  const n = on.filter(Boolean).length;
  const toggle = (i: number) => setOn((o) => o.map((v, k) => (k === i ? !v : v)));
  const tone = n === 3 ? "ok" : n === 0 ? "warn" : "busy";
  return (
    <div className="tc-dark tc-lab">
      <div className="tc-dark-bar">
        <span className="tc-live"><i />Try it · Cut a cable</span>
        <span className="tc-lab-hint">Tap a cable to switch it on or off</span>
      </div>
      <svg className="tc-svg lab-svg" viewBox="0 0 640 240" role="img" aria-label={`${n} of 3 undersea cables working between two countries`}>
        <rect x="14" y="40" width="120" height="160" rx="16" fill="rgba(56,189,248,.08)" stroke="rgba(125,160,255,.35)" />
        <text className="lbl" x="74" y="112" textAnchor="middle">Country A</text>
        <text className="sub" x="74" y="132" textAnchor="middle">landing station</text>
        <rect x="506" y="40" width="120" height="160" rx="16" fill="rgba(56,189,248,.08)" stroke="rgba(125,160,255,.35)" />
        <text className="lbl" x="566" y="112" textAnchor="middle">Country B</text>
        <text className="sub" x="566" y="132" textAnchor="middle">landing station</text>
        <text className="sub" x="320" y="26" textAnchor="middle">Undersea cables</text>
        {CABLE_PATHS.map((d, i) => (
          <g key={i} className={`cab${on[i] ? "" : " cut"}${n === 1 && on[i] ? " strain" : ""}`} onClick={() => toggle(i)} role="button" tabIndex={0} aria-label={`Cable ${i + 1}: ${on[i] ? "working" : "cut"}`} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(i); } }}>
            <path className="cab-hit" d={d} />
            <path className="cab-line" d={d} />
            {on[i] && (
              <circle r="5" className="pk-dot">
                <animateMotion dur={`${n === 1 ? 1 : 2.2}s`} repeatCount="indefinite" path={d} begin={`${i * 0.4}s`} />
              </circle>
            )}
            {!on[i] && <text className="cut-x" x="320" y={[52, 126, 200][i]} textAnchor="middle">✕</text>}
          </g>
        ))}
        <rect x="134" y="112" width="16" height="16" rx="3" fill="#fbbf24" />
        <rect x="490" y="112" width="16" height="16" rx="3" fill="#fbbf24" />
      </svg>
      <div className="tc-lab-ctrl">
        <div className="tc-seg" role="group" aria-label="Cables">
          {on.map((v, i) => (
            <button key={i} className={v ? "on" : ""} aria-pressed={v} onClick={() => toggle(i)}>Cable {i + 1}</button>
          ))}
        </div>
        <span className={`tc-lab-meter ${tone}`}>{n}/3 cables working</span>
      </div>
      <p className={`tc-lab-msg${n === 0 ? " warn" : ""}`} aria-live="polite">{CABLE_MSG[n]}</p>
    </div>
  );
}

/** Section 5 — every hop can see the traffic pass; HTTPS hides the content */
function HopsAndHttps() {
  const H = ["Studio", "ISP", "Backbone", "Landing", "Their ISP", "Client"];
  return (
    <Figure n={11} title="Every hop sees your traffic pass by; HTTPS keeps the content sealed">
      <svg viewBox="0 0 640 262" className="tc-d-svg" role="img" aria-label="Kevin's file passes six hops; middle hops could observe it. With HTTPS, an ISP sees only the site name, not the content">
        <line className="link live" x1="60" y1="70" x2="580" y2="70" />
        {H.map((h, i) => {
          const x = 60 + i * 104;
          const mid = i > 0 && i < H.length - 1;
          return (
            <g key={h}>
              {mid && (
                <g>
                  <circle cx={x} cy="28" r="13" fill="#fff4e5" stroke="#e2a83f" />
                  <IconAt x={x} y={28} d={P.eye} size={16} cls="ico ico-amber" />
                </g>
              )}
              <circle className={mid ? "node" : "hub"} cx={x} cy="70" r="16" />
              <text className="sub" x={x} y="106" textAnchor="middle" style={{ fontWeight: 700 }}>{h}</text>
            </g>
          );
        })}
        <text className="sub" x="320" y="128" textAnchor="middle">Each hop is equipment run by a different organisation</text>

        <rect x="20" y="146" width="290" height="104" rx="14" fill="#fff4e5" stroke="#f0d2a6" />
        <rect x="40" y="168" width="86" height="58" rx="6" fill="#fff" stroke="#e2a83f" strokeWidth="1.5" />
        <path d="M40,168 L83,200 L126,168" fill="none" stroke="#e2a83f" strokeWidth="1.5" />
        <text className="lbl" x="142" y="180" style={{ fontSize: 14 }}>Without encryption</text>
        <text className="sub" x="142" y="200">The site and the content</text>
        <text className="sub" x="142" y="216">could both be read</text>

        <rect x="330" y="146" width="290" height="104" rx="14" fill="#e8f7ee" stroke="#86d3a3" />
        <rect x="350" y="168" width="86" height="58" rx="6" fill="#fff" stroke="#16a34a" strokeWidth="1.5" />
        <IconAt x={393} y={199} d={P.lock} size={26} cls="ico ico-green" />
        <text className="lbl" x="452" y="180" style={{ fontSize: 14 }}>With HTTPS</text>
        <text className="sub" x="452" y="200">The ISP sees which site</text>
        <text className="sub" x="452" y="216">(domain), not the content</text>
      </svg>
    </Figure>
  );
}

export default function InternetConceptScreen({
  topicId = "1-2",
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

      {/* hero */}
      <section className="tc-hero-band">
        <div className="tc-hero">
          <div>
            <div className="tc-pill"><i />Technical concept · Topic 1.2</div>
            <h1 className="disp tc-h1">
              How does the <span className="grad">internet</span> connect the world?
            </h1>
            <p className="tc-lead">
              <b>The internet joins a huge number of networks into one.</b> No single cable or company connects them all. ISPs, backbone networks and undersea cables link them, so a file from your laptop can reach another country.
            </p>
            <ul className="tc-meta">
              <li><Icon name="ic-clock" size={15} />10 min read</li>
              <li><Icon name="ic-list" size={15} />6 sections</li>
              <li><Icon name="ic-layers" size={15} />Beginner</li>
            </ul>
            <div className="tc-quote">
              <img src="/bird-mascot.jpg" alt="CyberThulir mascot" />
              <span>&ldquo;Nobody owns the whole internet. Everyone runs their own piece and agrees to pass the rest along.&rdquo;</span>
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
            {/* 1 — introduction */}
            <section className="tc-sec" id="intro">
              <Head id="intro" />
              <p className="tc-p">
                Previously you saw what a network is: devices linked together so they can share data. The internet joins a huge number of those networks into one.
              </p>
              <p className="tc-p">
                No single cable or company connects them all. Instead, <b className="tc-em">ISPs</b>, large <b className="tc-em">backbone</b> networks and <b className="tc-em">undersea cables</b> link them, so a file sent from your laptop can reach a client in another country. This topic follows that path with Kevin, a designer at Loop &amp; Ink Studio, who needs to send a 50 MB design file to a client in another country.
              </p>
              <KevinGoal />
            </section>

            {/* 2 — history */}
            <section className="tc-sec" id="history">
              <Head id="history" />
              <Timeline />
              <p className="tc-p">
                The internet began as <b className="tc-em">ARPANET</b>, a research network funded by a US defence research agency. Its goal was simple: let computers at different places share work and data. Its first message was sent in October 1969 between computers at UCLA and the Stanford Research Institute. The system crashed after the first two letters of &ldquo;LOGIN&rdquo;, but the idea worked, and by the end of that year four computers were linked.
              </p>
              <FirstMessage />
              <p className="tc-p">
                Other networks existed too, but they could not talk to each other until they shared common rules. <b className="tc-em">TCP/IP</b>, the set of rules that lets different networks join up, was designed in the 1970s (you will meet these rules in Module 2). On 1 January 1983 ARPANET switched to TCP/IP. That joining of networks is where the name <i>inter-net</i> comes from. Through the 1980s, more networks joined, such as the US National Science Foundation&rsquo;s NSFNET, which linked universities and research centres. In the 1990s the World Wide Web and commercial ISPs brought the internet into homes.
              </p>
              <div className="tc-callout">
                <Icon name="ic-bulb" size={18} />
                <p>The <b>internet</b> and the <b>web</b> are not the same thing. The internet is the network infrastructure. The web, invented around 1990, is one service running on it, alongside email, video calls and games.</p>
              </div>
              <InternetVsWeb />
            </section>

            {/* 3 — network of networks */}
            <section className="tc-sec" id="networks">
              <Head id="networks" />
              <NetworkChain />
              <div className="tc-two tc-players" style={{ marginTop: 16 }}>
                {PLAYERS.map((p) => (
                  <div className={`tc-term ${p.tone}`} key={p.t}>
                    <span className="tc-ico"><svg viewBox="0 0 24 24"><path d={p.d} /></svg></span>
                    <div className="disp tc-term-t">{p.t}<span className="tc-term-full">{p.full}</span></div>
                    <p className="tc-term-b">{p.body}</p>
                    <p className="tc-term-ex"><b>In Kevin&rsquo;s story:</b> {p.ex}</p>
                  </div>
                ))}
              </div>
              <p className="tc-p">
                Think of ISPs as local roads, backbones as highways and undersea cables as the bridges between continents. An IXP is a shared sorting hall where different couriers swap parcels.
              </p>
              <ExchangePoint />
              <p className="tc-p">
                ISPs agree to pass each other&rsquo;s traffic, either by paying a bigger network to carry it or by swapping traffic directly with each other, often at an IXP. Because of these agreements, you never need a direct link to the other side of the world.
              </p>
              <Agreements />
              <p className="tc-p">
                So who owns the internet? <b className="tc-em">Nobody owns all of it.</b> Each network owner looks after their own part and agrees to pass other networks&rsquo; data along, which is why a failure in one part usually does not stop the whole internet. Here are some of the organisations involved:
              </p>
              <div className="tc-orgs">
                {[
                  { icon: "ic-globe", t: "ISPs and network operators", b: "Own and run the networks and cables that carry traffic." },
                  { icon: "ic-book", t: "Standards bodies, such as the IETF", b: "Write the standards that protocols follow." },
                  { icon: "ic-hash", t: "ICANN", b: "Coordinates domain names and IP address ranges so they stay unique." },
                ].map((o) => (
                  <div className="tc-org" key={o.t}>
                    <span className="tc-org-ic"><Icon name={o.icon} size={18} /></span>
                    <div className="tc-org-t">{o.t}</div>
                    <p>{o.b}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* 4 — across the ocean */}
            <section className="tc-sec" id="ocean">
              <Head id="ocean" />
              <p className="tc-p">
                Most data that travels between continents goes through <b className="tc-em">undersea cables</b>, not satellites. Each one is a fibre-optic cable laid on the seabed that carries data as pulses of light through hair-thin glass fibres (Topic 3.5 compares cable types). In deep water it is about as thick as a garden hose. Where a cable comes ashore, it reaches a <b className="tc-em">landing station</b>, which connects it to the national network.
              </p>
              <CableSection />
              <ShoreToDevice />
              <p className="tc-p">
                On land, fibre runs along roads, railways and power lines between cities, and Wi-Fi and mobile networks cover only the last short hop to a device. Satellites carry only a small share of intercontinental traffic. They are used where cables cannot reach, such as ships, aircraft and remote areas.
              </p>
              <CablesVsSatellites />
              <p className="tc-p">
                Ship anchors, fishing nets, earthquakes and sabotage can damage cables, and special repair ships go out to fix them. That is why countries are linked by several cables, so traffic can be rerouted if one is cut.
              </p>
              <div className="tc-risk">
                {["Ship anchors", "Fishing nets", "Earthquakes", "Sabotage"].map((r) => (
                  <span key={r}><Icon name="ic-zap" size={14} />{r}</span>
                ))}
              </div>
              <CutCableLab />
              <Journey steps={KEVIN_STEPS} kicker="Follow Kevin's 50 MB file" title={<>Studio <span>→</span> Client, in 6 hops</>} />
            </section>

            {/* 5 — security */}
            <section className="tc-sec" id="security">
              <Head id="security" />
              <HopsAndHttps />
              <PointList
                items={[
                  { icon: "ic-eye", h: "Your data crosses networks you do not control", b: <>Kevin&rsquo;s file passes through many organisations&rsquo; equipment, so he cannot assume the path is private. Every hop (each device the data passes through on its way), from his ISP to the backbone and the cable landing points, is a place where traffic could be observed or interfered with. An ISP can see which sites (domain names) its customers connect to, but with HTTPS it cannot read the pages or content they send. This is why encryption in transit (HTTPS in Topic 8.3, VPNs in Topic 9.2) matters.</> },
                  { icon: "ic-zap", h: "Shared points are single points of failure", b: "A cut cable, a failed exchange or an offline data centre can stop service. Keeping services available is a core security goal, and networks plan for it by keeping several routes." },
                  { icon: "ic-lock", h: "Data centres hold what attackers want", b: "Because so much data is stored in one place, data centres are a common target. They are protected with firewalls (Topic 9.1), monitoring and strict access control." },
                  { icon: "ic-shield", h: "Physical security counts", b: "Cables, landing stations and data centres are real places that can be damaged or tampered with." },
                ]}
              />
            </section>

            {/* 6 — key terms */}
            <section className="tc-sec" id="keyterms">
              <Head id="keyterms" />
              <TermsTable rows={KEY_TERMS} />
              <div className="tc-sub-h">Common misconceptions</div>
              <div className="tc-myths">
                {MYTHS.map((x) => (
                  <div className="tc-myth" key={x.m}>
                    <div className="tc-myth-m"><Icon name="ic-x" size={15} />&ldquo;{x.m}&rdquo;</div>
                    <div className="tc-myth-f"><Icon name="ic-check" size={15} />{x.f}</div>
                  </div>
                ))}
              </div>
            </section>

            <Takeaway>
              The internet is not one network but many, linked by ISPs, backbones and undersea cables, so data can cross the world through networks no single organisation controls.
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
