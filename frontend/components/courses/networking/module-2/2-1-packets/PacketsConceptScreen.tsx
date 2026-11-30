"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import { Arrow, DataTable, DownArrow, Figure, IconAt, Lab, P, PointList, SecHead, SectionIndex, Takeaway, TermCard, shuffled } from "@/components/courses/networking/shared/concept-kit";
import "@/components/courses/networking/shared/concept.css";

// Topic 2.1 — Data, Bits and Packets (technical concept stage).
// Content from courses/module-2/Module 2.1/Technical.html.

const SECTIONS = [
  { id: "intro", n: "01", kicker: "Introduction", title: "Data crosses a network in packets" },
  { id: "why", n: "02", kicker: "Why packets", title: "Why not send one big block?" },
  { id: "anatomy", n: "03", kicker: "Packet anatomy", title: "A header the network reads, a payload it carries" },
  { id: "split", n: "04", kicker: "Split and rebuild", title: "Segmentation and reassembly" },
  { id: "travel", n: "05", kicker: "Independent travel", title: "Every packet finds its own way" },
  { id: "wrong", n: "06", kicker: "When things go wrong", title: "Loss, disorder, damage and delay" },
  { id: "security", n: "07", kicker: "Cybersecurity relevance", title: "What headers reveal, and what they can hide" },
] as const;

type SecId = (typeof SECTIONS)[number]["id"];
const Head = ({ id }: { id: SecId }) => <SecHead {...SECTIONS.find((x) => x.id === id)!} />;

const MONO = "Monaco, Menlo, monospace";
const PK_FILL = "#fbbf24", PK_STROKE = "#b87a0a", PK_INK = "#3b2600";

/** a small numbered packet tile for the light diagrams */
function Pk({ x, y, n, w = 40, h = 32, tone = "amber" }: { x: number; y: number; n: string | number; w?: number; h?: number; tone?: "amber" | "green" | "red" | "ghost" | "blue" }) {
  const T = {
    amber: [PK_FILL, PK_STROKE, PK_INK],
    green: ["#bbf7d0", "#16a34a", "#14532d"],
    red: ["#fee2e2", "#dc2626", "#991b1b"],
    ghost: ["#fff", "#c7d7f7", "#9aa9c9"],
    blue: ["#dbeafe", "#1d4ed8", "#1739a8"],
  }[tone];
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="8" fill={T[0]} stroke={T[1]} strokeWidth="1.6" strokeDasharray={tone === "ghost" || tone === "red" ? "4 3" : undefined} />
      <text x={x + w / 2} y={y + h / 2 + 5} textAnchor="middle" fontSize="14" fontWeight="800" fill={T[2]} fontFamily={MONO}>{n}</text>
    </g>
  );
}

function HeroArt() {
  return (
    <svg viewBox="0 0 420 320" style={{ width: "100%", height: "auto", display: "block" }} role="img" aria-label="A photo is cut into numbered packets; each packet has a header with from, to and piece number, and a payload slice">
      <circle cx="210" cy="160" r="140" fill="rgba(56,189,248,.1)" />
      <rect x="40" y="40" width="120" height="90" rx="12" fill="#fff" stroke="#1d4ed8" strokeWidth="2" />
      <path d="M52 118 L86 80 L108 102 L124 88 L150 118 Z" fill="#bfdbfe" />
      <circle cx="132" cy="62" r="9" fill="#fbbf24" />
      <text x="100" y="152" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#1739a8">photo.jpg</text>
      <path d="M170 85 H214 M206 78 L214 85 L206 92" fill="none" stroke="#1d4ed8" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const x = 226 + (i % 3) * 56, y = 46 + Math.floor(i / 3) * 52;
        return <Pk key={i} x={x} y={y} n={i + 1} w={46} h={40} />;
      })}
      <rect x="40" y="200" width="340" height="70" rx="14" fill="#fff" stroke="#c7d7f7" strokeWidth="1.5" />
      {["From", "To", "Piece 3"].map((t, i) => (
        <g key={t}>
          <rect x={52 + i * 66} y="214" width="60" height="42" rx="8" fill="#eef2fd" stroke="#1d4ed8" strokeWidth="1.3" />
          <text x={82 + i * 66} y="240" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#1739a8">{t}</text>
        </g>
      ))}
      <rect x="254" y="214" width="114" height="42" rx="8" fill={PK_FILL} stroke={PK_STROKE} strokeWidth="1.3" />
      <text x="311" y="240" textAnchor="middle" fontSize="11.5" fontWeight="800" fill={PK_INK}>slice of photo</text>
      <text x="151" y="290" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#1739a8" letterSpacing=".6">HEADER</text>
      <text x="311" y="290" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#8a5c0c" letterSpacing=".6">PAYLOAD</text>
    </svg>
  );
}

/** Section 1 — one file becomes many numbered packets */
function FileToPackets() {
  return (
    <Figure n={1} title="One file becomes many numbered packets" note="Shown as 6. A real 50 MB file becomes tens of thousands.">
      <svg viewBox="0 0 700 120" className="tc-d-svg" role="img" aria-label="A 50 MB file named report.pdf is cut into six numbered packets">
        <rect className="card-r" x="14" y="26" width="128" height="68" rx="12" />
        <IconAt x={46} y={60} d={P.file} size={26} />
        <text className="lbl" x="98" y="56" textAnchor="middle" style={{ fontSize: 13.5 }}>report.pdf</text>
        <text className="sub" x="98" y="76" textAnchor="middle">50 MB</text>
        <Arrow x1={148} x2={212} y={60} />
        {[1, 2, 3, 4, 5, 6].map((n, i) => <Pk key={n} x={224 + i * 78} y={40} n={n} w={62} h={40} />)}
      </svg>
    </Figure>
  );
}

/** Section 2 — one big block hogs the link; packets interleave */
function SharedLink() {
  const lane = (y: number, label: string, cells: { c: string; w: number }[]) => {
    let x = 160;
    return (
      <g>
        <text className="lbl" x="14" y={y + 21} style={{ fontSize: 13 }}>{label}</text>
        <rect x="156" y={y - 4} width="530" height="40" rx="10" fill="#f6f8fe" stroke="#d6e0f7" />
        {cells.map((c, i) => {
          const r = <rect key={i} x={x} y={y} width={c.w - 4} height="32" rx="6" fill={c.c} />;
          x += c.w;
          return r;
        })}
      </g>
    );
  };
  const A = "#38bdf8", B = "#a78bfa", C = "#34d399";
  return (
    <Figure n={2} title="One big block hogs the cable; small packets share it">
      <svg viewBox="0 0 700 168" className="tc-d-svg" role="img" aria-label="Top: one user's whole file fills the cable while others wait. Bottom: packets from three users take turns, so everyone makes progress">
        {lane(20, "One big block", [{ c: A, w: 420 }, { c: B, w: 60 }, { c: C, w: 40 }])}
        <text className="sub" x="372" y="40" textAnchor="middle" style={{ fill: "#fff", fontWeight: 700 }}>User A&rsquo;s whole file</text>
        <text className="sub" x="160" y="74" style={{ fill: "#b4323a", fontWeight: 700 }}>B and C wait until A is finished</text>
        {lane(100, "Packets", Array.from({ length: 13 }, (_, i) => ({ c: [A, B, C][i % 3], w: 40 })))}
        <text className="sub" x="160" y="154" style={{ fill: "#15803d", fontWeight: 700 }}>A, B and C take turns, so all three make progress</text>
        {[["A", A], ["B", B], ["C", C]].map(([t, c], i) => (
          <g key={t}>
            <rect x={560 + i * 44} y="142" width="12" height="12" rx="3" fill={c} />
            <text className="sub" x={576 + i * 44} y="153">{t}</text>
          </g>
        ))}
      </svg>
    </Figure>
  );
}

/** Section 2 — an error costs one packet, not the whole file */
function ResendCost() {
  return (
    <Figure n={3} title="One damaged bit: resend everything, or resend one packet">
      <svg viewBox="0 0 700 150" className="tc-d-svg" role="img" aria-label="As one block, a single damaged bit means sending all 50 MB again. As packets, only the damaged packet is sent again">
        <text className="lbl" x="14" y="28" style={{ fontSize: 13 }}>One block</text>
        <rect x="150" y="10" width="300" height="30" rx="8" fill="#fee2e2" stroke="#dc2626" strokeWidth="1.4" />
        <IconAt x={300} y={25} d={P.alert} size={16} cls="ico ico-red" />
        <Arrow x1={458} x2={500} y={25} />
        <text x="512" y="30" fontSize="13" fontWeight="700" fill="#b4323a">send all 50 MB again</text>
        <text className="lbl" x="14" y="98" style={{ fontSize: 13 }}>Packets</text>
        {[1, 2, 3, 4, 5, 6].map((n) => <Pk key={n} x={150 + (n - 1) * 50} y={82} n={n} w={44} h={30} tone={n === 4 ? "red" : "green"} />)}
        <Arrow x1={458} x2={500} y={97} />
        <Pk x={512} y={82} n={4} w={44} h={30} tone="blue" />
        <text x="566" y="102" fontSize="13" fontWeight="700" fill="#15803d">resend packet 4 only</text>
        <text className="sub" x="150" y="138">Every other packet arrived fine and is kept.</text>
      </svg>
    </Figure>
  );
}

const FIELDS = [
  { t: "From", c: "#dbeafe", s: "#1d4ed8" },
  { t: "To", c: "#dbeafe", s: "#1d4ed8" },
  { t: "TTL", c: "#ede9fe", s: "#6d4fe0" },
  { t: "Protocol", c: "#ede9fe", s: "#6d4fe0" },
  { t: "Seq no.", c: "#dcfce7", s: "#16a34a" },
  { t: "Checksum", c: "#ffedd5", s: "#d97706" },
];

/** Section 3 — packet layout */
function PacketLayout() {
  return (
    <Figure n={4} title="Packet layout: header fields, then the payload" note="Simplified: the sequence number really sits in a separate TCP header, explained below.">
      <svg viewBox="0 0 700 140" className="tc-d-svg" role="img" aria-label="A packet: a header with six fields (from, to, TTL, protocol, sequence number, checksum) followed by the payload, a slice of the file">
        <text x="228" y="24" textAnchor="middle" fontSize="12.5" fontWeight="800" fill="#1739a8" letterSpacing=".8">HEADER</text>
        <text x="568" y="24" textAnchor="middle" fontSize="12.5" fontWeight="800" fill="#8a5c0c" letterSpacing=".8">PAYLOAD</text>
        <path d="M14 34 H442" stroke="#1d4ed8" strokeWidth="1.5" /><path d="M454 34 H686" stroke="#b87a0a" strokeWidth="1.5" />
        {FIELDS.map((f, i) => (
          <g key={f.t}>
            <rect x={14 + i * 72} y="44" width="68" height="56" rx="8" fill={f.c} stroke={f.s} strokeWidth="1.4" />
            <text x={48 + i * 72} y="77" textAnchor="middle" fontSize="12.5" fontWeight="800" fill="#12224f">{f.t}</text>
          </g>
        ))}
        <rect x="454" y="44" width="232" height="56" rx="8" fill={PK_FILL} stroke={PK_STROKE} strokeWidth="1.4" />
        <text x="570" y="77" textAnchor="middle" fontSize="13.5" fontWeight="800" fill={PK_INK}>slice of the file</text>
        <text className="sub" x="228" y="124" textAnchor="middle">Added by the sender. Routers read this.</text>
        <text className="sub" x="570" y="124" textAnchor="middle">Up to about 1,460 bytes of your data</text>
      </svg>
    </Figure>
  );
}

/** Section 3 — a real 20-byte IP header, colour-coded by field */
function HexHeader() {
  const B = "45 00 00 3C 1C 46 40 00 40 06 20 AA C0 A8 01 0A CB 00 71 19".split(" ");
  const tone = (i: number) =>
    i === 0 ? ["#f1f5f9", "#64748b"] : i <= 3 && i >= 2 ? ["#f1f5f9", "#64748b"] : i === 8 || i === 9 ? ["#ede9fe", "#6d4fe0"] : i === 10 || i === 11 ? ["#ffedd5", "#d97706"] : i >= 12 ? ["#dbeafe", "#1d4ed8"] : ["#fff", "#d6e0f7"];
  const lab = [
    { a: 0, z: 0, t: "Version + length" },
    { a: 2, z: 3, t: "60 bytes" },
    { a: 8, z: 8, t: "TTL 64" },
    { a: 9, z: 9, t: "TCP" },
    { a: 10, z: 11, t: "Checksum" },
    { a: 12, z: 15, t: "From 192.168.1.10" },
    { a: 16, z: 19, t: "To 203.0.113.25" },
  ];
  const X = (i: number) => 14 + i * 34;
  return (
    <Figure n={5} title="A real 20-byte IP header, byte by byte" note="Grey-white bytes are fields we skip for now.">
      <svg viewBox="0 0 700 150" className="tc-d-svg" role="img" aria-label="The bytes 45 00 00 3C 1C 46 40 00 40 06 20 AA C0 A8 01 0A CB 00 71 19, colour-coded: TTL 40 is 64, protocol 06 is TCP, 20 AA is the checksum, C0 A8 01 0A is the sender 192.168.1.10 and CB 00 71 19 is the receiver 203.0.113.25">
        {B.map((b, i) => {
          const [f, s] = tone(i);
          return (
            <g key={i}>
              <rect x={X(i)} y="20" width="30" height="34" rx="6" fill={f} stroke={s} strokeWidth="1.3" />
              <text x={X(i) + 15} y="42" textAnchor="middle" fontSize="12.5" fontWeight="800" fill="#12224f" fontFamily={MONO}>{b}</text>
            </g>
          );
        })}
        {lab.map((l, k) => {
          const x1 = X(l.a), x2 = X(l.z) + 30, mid = (x1 + x2) / 2, y = k % 2 ? 110 : 80;
          return (
            <g key={l.t}>
              <path d={`M${x1} 60 V64 H${x2} V60 M${mid} 64 V${y - 12}`} fill="none" stroke="#9fb3dd" strokeWidth="1.2" />
              <text className="sub" x={Math.min(Math.max(mid, 40), 640)} y={y} textAnchor="middle" style={{ fontWeight: 700, fill: "#12224f" }}>{l.t}</text>
            </g>
          );
        })}
      </svg>
    </Figure>
  );
}

/** Section 4 — the sender cuts and labels; the receiver orders and joins */
function SegmentReassemble() {
  return (
    <Figure n={6} title="Segmentation at the sender, reassembly at the receiver">
      <svg viewBox="0 0 700 200" className="tc-d-svg" role="img" aria-label="The sender cuts the data, numbers each slice and adds a header. The receiver sorts the slices by number and joins them back into the file">
        <text className="lbl" x="170" y="20" textAnchor="middle" style={{ fontSize: 14 }}>Sender: segmentation</text>
        <text className="lbl" x="530" y="20" textAnchor="middle" style={{ fontSize: 14 }}>Receiver: reassembly</text>
        <line x1="350" y1="10" x2="350" y2="192" stroke="rgba(29,78,216,.14)" />
        <rect x="70" y="36" width="200" height="30" rx="8" fill={PK_FILL} stroke={PK_STROKE} />
        <text x="170" y="56" textAnchor="middle" fontSize="12.5" fontWeight="800" fill={PK_INK}>the data</text>
        <DownArrow x={170} y1={70} y2={92} />
        {[0, 1, 2].map((i) => (
          <g key={i}>
            <rect x={70 + i * 68} y="98" width="64" height="30" rx="7" fill={PK_FILL} stroke={PK_STROKE} />
            <text x={102 + i * 68} y="118" textAnchor="middle" fontSize="12" fontWeight="800" fill={PK_INK}>slice</text>
          </g>
        ))}
        <DownArrow x={170} y1={132} y2={150} />
        {[0, 1, 2].map((i) => (
          <g key={i}>
            <rect x={70 + i * 68} y="156" width="22" height="30" rx="5" fill="#dbeafe" stroke="#1d4ed8" />
            <text x={81 + i * 68} y="176" textAnchor="middle" fontSize="12" fontWeight="800" fill="#1739a8" fontFamily={MONO}>{i + 1}</text>
            <rect x={94 + i * 68} y="156" width="40" height="30" rx="5" fill={PK_FILL} stroke={PK_STROKE} />
          </g>
        ))}
        <text className="sub" x="296" y="176">+ header</text>
        {[3, 1, 2].map((n, i) => (
          <g key={i}>
            <rect x={430 + i * 68} y="36" width="22" height="30" rx="5" fill="#dbeafe" stroke="#1d4ed8" />
            <text x={441 + i * 68} y="56" textAnchor="middle" fontSize="12" fontWeight="800" fill="#1739a8" fontFamily={MONO}>{n}</text>
            <rect x={454 + i * 68} y="36" width="40" height="30" rx="5" fill={PK_FILL} stroke={PK_STROKE} />
          </g>
        ))}
        <text className="sub" x="530" y="84" textAnchor="middle">arrive in any order</text>
        <DownArrow x={530} y1={90} y2={110} />
        {[1, 2, 3].map((n, i) => (
          <g key={n}>
            <rect x={430 + i * 68} y="116" width="64" height="30" rx="7" fill={PK_FILL} stroke={PK_STROKE} />
            <text x={462 + i * 68} y="136" textAnchor="middle" fontSize="12" fontWeight="800" fill={PK_INK} fontFamily={MONO}>{n}</text>
          </g>
        ))}
        <DownArrow x={530} y1={150} y2={160} />
        <rect x="430" y="164" width="200" height="28" rx="8" fill="#dcfce7" stroke="#16a34a" />
        <text x="530" y="183" textAnchor="middle" fontSize="12.5" fontWeight="800" fill="#14532d">the data, rebuilt</text>
      </svg>
    </Figure>
  );
}

const FILES = [{ k: 8, t: "8 KB" }, { k: 1024, t: "1 MB" }, { k: 51200, t: "50 MB" }];
const PAYLOADS = [500, 1000, 1460];
const fmtBytes = (b: number) => (b >= 1048576 ? (b / 1048576).toFixed(1) + " MB" : b >= 1024 ? (b / 1024).toFixed(1) + " KB" : b + " B");

/** Section 4 — interactive: split a file */
function SplitLab() {
  const [kb, setKb] = useState(8);
  const [pay, setPay] = useState(1460);
  const n = Math.ceil((kb * 1024) / pay), oh = n * 40, pct = (oh / (kb * 1024)) * 100;
  return (
    <Lab title="Split a file" hint="40 bytes of header per packet (20 IP + 20 TCP)">
      <div className="tc-lab-ctrl" style={{ marginTop: 14 }}>
        <div className="tc-seg" role="group" aria-label="File size">
          {FILES.map((f) => <button key={f.k} className={kb === f.k ? "on" : ""} aria-pressed={kb === f.k} onClick={() => setKb(f.k)}>{f.t}</button>)}
        </div>
        <div className="tc-seg" role="group" aria-label="Payload per packet">
          {PAYLOADS.map((p) => <button key={p} className={pay === p ? "on" : ""} aria-pressed={pay === p} onClick={() => setPay(p)}>{p.toLocaleString()} B</button>)}
        </div>
      </div>
      <div className="tc-byteout three">
        <div>Packets<strong>{n.toLocaleString()}</strong></div>
        <div>Header bytes added<strong>{fmtBytes(oh)}</strong></div>
        <div>Overhead<strong>{pct.toFixed(1)}%</strong></div>
      </div>
      <div className="tc-pks">
        {Array.from({ length: Math.min(n, 18) }, (_, i) => <span key={i} className="tc-pk">{i + 1}</span>)}
        {n > 18 && <span className="tc-pk more">+{(n - 18).toLocaleString()}</span>}
      </div>
    </Lab>
  );
}

/** Section 5 — three routes, one destination */
function ThreeRoutes() {
  return (
    <Figure n={7} title="Packets from one file can take different routes">
      <svg viewBox="0 0 700 200" className="tc-d-svg" role="img" aria-label="Packets 1 and 5 take the top route, 2 and 4 the middle route, and 3 and 6 the bottom route, all from the sender to the receiver">
        <path className="link live" d="M110 92 L250 36 L450 36 L590 92" fill="none" />
        <path className="link live" d="M110 100 H590" fill="none" />
        <path className="link live" d="M110 108 L250 164 L450 164 L590 108" fill="none" />
        <rect className="card-r" x="14" y="70" width="96" height="60" rx="12" />
        <IconAt x={62} y={92} d={P.laptop} size={22} />
        <text className="lbl" x="62" y="120" textAnchor="middle" style={{ fontSize: 13 }}>Sender</text>
        <rect className="card-r" x="590" y="70" width="96" height="60" rx="12" />
        <IconAt x={638} y={92} d={P.server} size={22} />
        <text className="lbl" x="638" y="120" textAnchor="middle" style={{ fontSize: 13 }}>Receiver</text>
        {[[250, 36], [450, 36], [350, 100], [250, 164], [450, 164]].map(([x, y]) => (
          <g key={`${x}-${y}`}>
            <circle cx={x} cy={y} r="16" fill="#f1edfd" stroke="#6d4fe0" strokeWidth="1.6" />
            <IconAt x={x} y={y} d={P.router} size={16} cls="ico ico-violet" />
          </g>
        ))}
        <Pk x={322} y={20} n="1 · 5" w={56} h={30} />
        <Pk x={190} y={85} n="2 · 4" w={56} h={30} />
        <Pk x={322} y={148} n="3 · 6" w={56} h={30} />
      </svg>
    </Figure>
  );
}

/** Section 5 — TTL counts down at each router */
function TtlCountdown() {
  const hops = [64, 63, 62, 61];
  return (
    <Figure n={8} title="Each router lowers the TTL by 1; at 0 the packet is thrown away">
      <svg viewBox="0 0 700 150" className="tc-d-svg" role="img" aria-label="A packet leaves with TTL 64; each of three routers lowers it to 63, 62 and 61. A packet stuck in a loop eventually reaches 0 and is discarded">
        {hops.map((t, i) => {
          const x = 30 + i * 170;
          return (
            <g key={t}>
              {i > 0 && (
                <g>
                  <circle cx={x - 60} cy="50" r="18" fill="#f1edfd" stroke="#6d4fe0" strokeWidth="1.6" />
                  <IconAt x={x - 60} y={50} d={P.router} size={18} cls="ico ico-violet" />
                  <text className="sub" x={x - 60} y="88" textAnchor="middle">router {i}</text>
                </g>
              )}
              {i < hops.length - 1 && <Arrow x1={x + 74} x2={x + 128} y={50} />}
              <rect x={x} y="30" width="72" height="40" rx="9" fill={PK_FILL} stroke={PK_STROKE} strokeWidth="1.5" />
              <text x={x + 36} y="55" textAnchor="middle" fontSize="13" fontWeight="800" fill={PK_INK} fontFamily={MONO}>TTL {t}</text>
            </g>
          );
        })}
        <rect x="160" y="108" width="380" height="32" rx="10" fill="#fff4e5" stroke="#e2a83f" />
        <text x="350" y="129" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#8a5c0c">Stuck in a loop? TTL keeps falling until 0, then the packet is dropped</text>
      </svg>
    </Figure>
  );
}

/** Section 5 — interactive: rebuild the file in order */
const START_ORDER = [4, 1, 6, 3, 5, 2];
function RebuildLab() {
  const [tray, setTray] = useState<number[]>(START_ORDER);
  const [next, setNext] = useState(1);
  const [msg, setMsg] = useState("");
  const tap = (n: number) => {
    if (n !== next) return setMsg(`Packet ${n} is not next. Look for packet ${next}.`);
    setTray((t) => t.filter((x) => x !== n));
    setNext(next + 1);
    setMsg(next + 1 > 6 ? "File rebuilt in the right order." : "");
  };
  const reset = () => { setTray(shuffled([1, 2, 3, 4, 5, 6])); setNext(1); setMsg(""); };
  return (
    <Lab title="Rebuild the file" hint="Tap the packets in sequence order, starting with 1">
      <div className="tc-pk-cap">Arrived out of order</div>
      <div className="tc-pks">
        {tray.map((n) => <button key={n} className="tc-pk" aria-label={`Packet ${n}`} onClick={() => tap(n)}>{n}</button>)}
        {!tray.length && <span className="tc-lab-note">All packets placed</span>}
      </div>
      <div className="tc-pk-cap">Rebuilt file</div>
      <div className="tc-pks">
        {[1, 2, 3, 4, 5, 6].map((n) => <span key={n} className={`tc-pk${n < next ? "" : " empty"}`}>{n}</span>)}
      </div>
      <p className={`tc-lab-msg${msg.startsWith("Packet") ? " warn" : ""}`} aria-live="polite">{msg}</p>
      <div className="tc-lab-ctrl"><button className="tc-lab-btn" onClick={reset}>Shuffle again</button></div>
    </Lab>
  );
}

/** Section 6 — checksum: recalculate and compare */
function ChecksumCheck() {
  const row = (y: number, ok: boolean) => (
    <g>
      <rect x="14" y={y} width="150" height="44" rx="10" fill={PK_FILL} stroke={PK_STROKE} />
      <text x="89" y={y + 20} textAnchor="middle" fontSize="12" fontWeight="800" fill={PK_INK}>packet arrives</text>
      <text x="89" y={y + 36} textAnchor="middle" fontSize="11.5" fontWeight="700" fill={PK_INK} fontFamily={MONO}>says: 20 AA</text>
      <Arrow x1={170} x2={226} y={y + 22} />
      <rect className="card-r" x="232" y={y} width="190" height="44" rx="10" />
      <text className="lbl" x="327" y={y + 20} textAnchor="middle" style={{ fontSize: 12.5 }}>receiver recalculates</text>
      <text className="mono-s" x="327" y={y + 36} textAnchor="middle" style={{ fontSize: 12 }}>gets: {ok ? "20 AA" : "7F 13"}</text>
      <Arrow x1={428} x2={484} y={y + 22} />
      <rect x="490" y={y} width="196" height="44" rx="10" fill={ok ? "#dcfce7" : "#fee2e2"} stroke={ok ? "#16a34a" : "#dc2626"} />
      <IconAt x={512} y={y + 22} d={ok ? P.check : P.alert} size={18} cls={ok ? "ico ico-green" : "ico ico-red"} />
      <text x="530" y={y + 27} fontSize="12.5" fontWeight="800" fill={ok ? "#14532d" : "#991b1b"}>{ok ? "Match: keep it" : "Mismatch: discard, resend"}</text>
    </g>
  );
  return (
    <Figure n={9} title="The checksum catches bits flipped in transit">
      <svg viewBox="0 0 700 124" className="tc-d-svg" role="img" aria-label="If the checksum the receiver recalculates matches the one in the header, the packet is kept; if it differs, the packet was damaged and is discarded and sent again">
        {row(8, true)}
        {row(70, false)}
      </svg>
    </Figure>
  );
}

/** Section 6 — interactive: lose a packet and ask for it again */
function LoseLab() {
  const [got, setGot] = useState(0); // packets delivered so far
  const [lost, setLost] = useState(0);
  const [fixed, setFixed] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);
  const send = () => {
    if (timer.current) clearInterval(timer.current);
    setLost(2 + Math.floor(Math.random() * 4));
    setFixed(false);
    setGot(0);
    let k = 0;
    timer.current = setInterval(() => {
      k++;
      setGot(k);
      if (k >= 6 && timer.current) clearInterval(timer.current);
    }, 400);
  };
  const doneSending = got >= 6;
  const msg = !lost ? "Press Send the file." : !doneSending ? "Sending…" : fixed ? `Packet ${lost} re-sent. All 6 packets received, file complete.` : `Packet ${lost} never arrived. The receiver spots the gap in the numbers.`;
  return (
    <Lab title="Lose a packet" hint="The receiver checks the sequence numbers">
      <div className="tc-pk-cap">Receiver</div>
      <div className="tc-pks">
        {[1, 2, 3, 4, 5, 6].map((n) => {
          const cls = n > got ? " empty" : n === lost ? (fixed ? " resent" : " lost") : "";
          return <span key={n} className={`tc-pk${cls}`}>{n <= got && n === lost && !fixed ? "?" : n}</span>;
        })}
      </div>
      <p className={`tc-lab-msg${doneSending && !fixed ? " warn" : ""}`} aria-live="polite">{msg}</p>
      <div className="tc-lab-ctrl">
        <button className="tc-lab-btn go" onClick={send}>Send the file</button>
        <button className="tc-lab-btn" disabled={!doneSending || fixed} onClick={() => setFixed(true)}>Request missing packet</button>
      </div>
    </Lab>
  );
}

/** Section 7 — encryption hides the payload, not the header */
function HeaderInTheClear() {
  return (
    <Figure n={10} title="With HTTPS, the payload is locked but the header stays readable">
      <svg viewBox="0 0 700 150" className="tc-d-svg" role="img" aria-label="An HTTPS packet: the header (from, to, protocol) is readable by routers and analysts; the payload is encrypted">
        {["From 192.168.1.10", "To 203.0.113.25", "TCP"].map((t, i) => (
          <g key={t}>
            <rect x={14 + i * 132} y="30" width="126" height="50" rx="8" fill="#dbeafe" stroke="#1d4ed8" strokeWidth="1.4" />
            <text x={77 + i * 132} y="60" textAnchor="middle" fontSize="12" fontWeight="800" fill="#1739a8" fontFamily={MONO}>{t}</text>
          </g>
        ))}
        <rect x="414" y="30" width="272" height="50" rx="8" fill="#ede9fe" stroke="#6d4fe0" strokeWidth="1.4" />
        <IconAt x={440} y={55} d={P.lock} size={18} cls="ico ico-violet" />
        <text x="566" y="60" textAnchor="middle" fontSize="12.5" fontWeight="800" fill="#4c2fb0" fontFamily={MONO}>9f 3a c1 07 e2 5b …</text>
        <IconAt x={200} y={108} d={P.eye} size={18} cls="ico ico-amber" />
        <text x="216" y="113" fontSize="12.5" fontWeight="700" fill="#8a5c0c">Readable: who talked to whom, using which protocol</text>
        <text x="550" y="113" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#4c2fb0">Unreadable without the key</text>
        <text className="sub" x="350" y="140" textAnchor="middle">Routers need the header in the clear to forward the packet.</text>
      </svg>
    </Figure>
  );
}

/** Section 7 — the sender writes the From field, so it can lie */
function Spoofing() {
  return (
    <Figure n={11} title="Spoofing: the From address is a claim, not proof">
      <svg viewBox="0 0 700 160" className="tc-d-svg" role="img" aria-label="An attacker sends a packet whose From field says 192.168.1.10, the address of a trusted laptop. The receiver cannot tell from the header alone that it is fake">
        <rect className="card-r" x="14" y="14" width="140" height="54" rx="12" />
        <IconAt x={42} y={41} d={P.laptop} size={22} />
        <text className="lbl" x="104" y="38" textAnchor="middle" style={{ fontSize: 13 }}>Kevin</text>
        <text className="sub" x="104" y="56" textAnchor="middle">192.168.1.10</text>
        <rect x="14" y="92" width="140" height="54" rx="12" fill="#fee2e2" stroke="#dc2626" strokeWidth="1.4" />
        <IconAt x={42} y={119} d={P.alert} size={22} cls="ico ico-red" />
        <text x="104" y="116" textAnchor="middle" fontSize="13" fontWeight="800" fill="#991b1b">Attacker</text>
        <text x="104" y="134" textAnchor="middle" fontSize="11.5" fill="#991b1b">198.51.100.66</text>
        <path className="link live" d="M158 41 C 300 41, 330 70, 470 74" fill="none" />
        <path d="M158 119 C 300 119, 330 92, 470 86" fill="none" stroke="#dc2626" strokeWidth="2" strokeDasharray="5 5" />
        <rect x="250" y="96" width="168" height="34" rx="8" fill={PK_FILL} stroke="#dc2626" strokeWidth="1.6" />
        <text x="334" y="118" textAnchor="middle" fontSize="12" fontWeight="800" fill={PK_INK} fontFamily={MONO}>From 192.168.1.10</text>
        <rect className="card-r" x="476" y="52" width="210" height="56" rx="12" />
        <IconAt x={504} y={80} d={P.server} size={22} />
        <text className="lbl" x="600" y="76" textAnchor="middle" style={{ fontSize: 13 }}>Receiver</text>
        <text className="sub" x="600" y="94" textAnchor="middle">sees two packets &ldquo;from Kevin&rdquo;</text>
      </svg>
    </Figure>
  );
}

export default function PacketsConceptScreen({
  topicId = "2-1",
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
            <div className="tc-pill"><i />Technical concept · Topic 2.1</div>
            <h1 className="disp tc-h1">
              Data, bits and <span className="grad">packets</span>
            </h1>
            <p className="tc-lead">
              <b>How a file is cut up, labelled and rebuilt.</b> Nothing crosses a network in one piece. It travels as small numbered packets, and the receiver puts them back together.
            </p>
            <ul className="tc-meta">
              <li><Icon name="ic-clock" size={15} />10 min read</li>
              <li><Icon name="ic-list" size={15} />7 sections</li>
              <li><Icon name="ic-flask" size={15} />3 interactive labs</li>
              <li><Icon name="ic-layers" size={15} />Beginner</li>
            </ul>
            <div className="tc-quote">
              <img src="/bird-mascot.jpg" alt="CyberThulir mascot" />
              <span>&ldquo;Cut, numbered, checked, rebuilt. Every photo you have ever sent.&rdquo;</span>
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
                In the previous topic you saw that all data consists of bits, which are grouped into bytes. To cross a network, those bits are not sent as one big block. They are divided into small pieces called <b className="tc-em">packets</b>, and each packet is sent independently.
              </p>
              <p className="tc-p">
                A packet is a small chunk of data with a label at the front indicating where it came from, where it is going, and which piece it is. This idea, called <b className="tc-em">packet switching</b>, is how every file, web page and video call crosses the internet.
              </p>
              <FileToPackets />
            </section>

            <section className="tc-sec" id="why">
              <Head id="why" />
              <p className="tc-p">Imagine uploading a 50 MB file as a single unbroken block. Three problems arise straight away.</p>
              <PointList
                items={[
                  { icon: "ic-users", h: "One sender would hog the link", b: "Everyone else sharing the cable would have to wait until the whole file had been transmitted." },
                  { icon: "ic-replay", h: "One error means starting again", b: "If a single bit is damaged, the entire 50 MB file would have to be sent again. With packets, only the damaged packet needs to be resent." },
                  { icon: "ic-layers", h: "Many conversations must share one path", b: "Small packets from different users are interleaved on the same cable, allowing everyone to make progress at once." },
                ]}
              />
              <SharedLink />
              <ResendCost />
            </section>

            <section className="tc-sec" id="anatomy">
              <Head id="anatomy" />
              <p className="tc-p">
                Every packet has two main parts: a <b className="tc-em">header</b> that the network reads, and a <b className="tc-em">payload</b> that carries a slice of your data. The header is a set of small fields, and each one provides information the network needs to deliver the packet correctly.
              </p>
              <PacketLayout />
              <p className="tc-p">Here is what each part does and why the network cannot work without it.</p>
              <div className="tc-two tc-players">
                <TermCard tone="blue" icon="ic-pin" t="From (sender's address)" b="The address of the device that sent the packet." ex={<><b>e.g.</b> <code className="tc-code">192.168.1.10</code></>} />
                <TermCard tone="blue" icon="ic-target" t="To (receiver's address)" b="The address of the device the packet is meant for." ex={<><b>e.g.</b> <code className="tc-code">203.0.113.25</code></>} />
                <TermCard tone="violet" icon="ic-clock" t="TTL (time to live)" b="A counter that starts at a set number, such as 64. Every router that forwards the packet subtracts 1. When it reaches 0, the router throws the packet away." ex={<><b>e.g.</b> <code className="tc-code">64</code> (hex <code className="tc-code">40</code>)</>} />
                <TermCard tone="violet" icon="ic-book" t="Protocol" b="A number that says what kind of data is inside the payload and which software should handle it." ex={<><b>e.g.</b> <code className="tc-code">6</code> = TCP, <code className="tc-code">17</code> = UDP, <code className="tc-code">1</code> = ICMP (ping)</>} />
                <TermCard tone="teal" icon="ic-list" t="Sequence number" b="A number showing where this piece fits in the data." ex={<><b>e.g.</b> piece 3 comes after piece 2</>} />
                <TermCard tone="amber" icon="ic-check" t="Checksum" b="A small value worked out from the packet's contents. The receiver works it out again and compares. If the two differ, the packet was damaged." ex={<><b>e.g.</b> <code className="tc-code">20 AA</code> in the header below</>} />
              </div>
              <p className="tc-p tc-p-sm">
                The <b>payload</b> is the actual data being carried, such as one slice of a file.
              </p>
              <p className="tc-p">
                <b>Reading a real header.</b> This is the 20-byte IP header of a packet, written in hexadecimal, as you saw in the previous topic. Each pair of hex digits is one byte.
              </p>
              <HexHeader />
              <DataTable
                head={["Bytes (hex)", "Field", "Decimal meaning"]}
                mono={[0]}
                rows={[
                  ["45", "Version and header length", "IP version 4, header of 5 four-byte words (20 bytes)"],
                  ["00 3C", "Total length", "60 bytes"],
                  ["40", "TTL", "64 hops left"],
                  ["06", "Protocol", "6 = TCP"],
                  ["20 AA", "Header checksum", "Value the receiver recalculates and compares"],
                  ["C0 A8 01 0A", "Sender's address (From)", "192.168.1.10"],
                  ["CB 00 71 19", "Receiver's address (To)", "203.0.113.25"],
                ]}
              />
              <p className="tc-p">
                The sequence number is not here. It sits in the next header along (the TCP header), covered in the Ports and Protocols module. The remaining bytes hold fields we skip for now.
              </p>
            </section>

            <section className="tc-sec" id="split">
              <Head id="split" />
              <p className="tc-p">
                The sender performs <b className="tc-em">segmentation</b>: it cuts the data into slices, numbers them, and adds a header to each slice. The receiver performs <b className="tc-em">reassembly</b>: it uses the numbers to put the slices back in order and reconstruct the original file.
              </p>
              <SegmentReassemble />
              <SplitLab />
              <p className="tc-p" style={{ marginTop: 18 }}>
                Smaller packets recover from errors more cheaply but add more header overhead. On Ethernet and Wi-Fi, 1,460 bytes is the usual maximum payload.
              </p>
              <div className="tc-two">
                <TermCard tone="blue" icon="ic-grid" t="Segmentation" b="Cutting data into numbered pieces and adding a header to each." />
                <TermCard tone="teal" icon="ic-layers" t="Reassembly" b="Putting the pieces back in the right order at the destination." />
              </div>
            </section>

            <section className="tc-sec" id="travel">
              <Head id="travel" />
              <p className="tc-p">
                Once packets leave the sender, each one is handled independently. A <b className="tc-em">router</b> reads only the header, checks the destination address and forwards the packet to the next router. It also lowers the TTL by 1, so a packet stuck in a loop is eventually discarded.
              </p>
              <ThreeRoutes />
              <TtlCountdown />
              <p className="tc-p">
                Packets can take different routes, so they sometimes arrive out of order. That is expected, which is why every packet carries a sequence number.
              </p>
              <RebuildLab />
              <div style={{ marginTop: 18 }}>
                <TermCard tone="violet" icon="ic-map" t="Packet switching" b="Sending data as independent packets that share links, instead of reserving one dedicated path for the whole conversation." />
              </div>
            </section>

            <section className="tc-sec" id="wrong">
              <Head id="wrong" />
              <p className="tc-p">Networks only do their best to deliver packets, so a protocol on top (such as TCP) detects and fixes problems.</p>
              <DataTable
                head={["Problem", "What happens", "How it is handled"]}
                rows={[
                  ["Packet loss", "A packet is dropped by an overloaded router or a bad link", "The receiver sees a gap in the sequence and asks for that packet again"],
                  ["Out of order", "Packets took different routes", "Sequence numbers let the receiver reorder them"],
                  ["Corruption", "Bits are flipped in transit", "The checksum does not match, so the packet is discarded and later re-sent"],
                  ["Delay (latency)", "Distance and queues add waiting time", "It cannot be removed; it can only be reduced by using shorter or less busy routes"],
                ]}
              />
              <ChecksumCheck />
              <LoseLab />
              <p className="tc-p" style={{ marginTop: 18 }}>
                Some apps, such as live video calls, skip the resending step because a late packet is useless. You will see how this works in the Ports and Protocols module.
              </p>
            </section>

            <section className="tc-sec" id="security">
              <Head id="security" />
              <PointList
                items={[
                  { icon: "ic-search", h: "Analysts read headers", b: "In a packet capture, the header shows who talked to whom, using which protocol, even when the payload is encrypted. Routers need headers in the clear to forward packets, so ordinary encryption (such as HTTPS) protects the payload, not the addressing." },
                  { icon: "ic-fp", h: "Source addresses can be forged", b: "The sender writes the \"From\" field, so an attacker can put a false address there. This is called spoofing, and it is why an address in a header is a claim, not proof." },
                  { icon: "ic-bug", h: "Floods of packets overwhelm targets", b: "A denial-of-service attack sends so many packets that a server cannot answer real ones. Defenders filter the attack traffic, often by its header fields." },
                ]}
              />
              <HeaderInTheClear />
              <Spoofing />
            </section>

            <Takeaway>
              Data is cut into numbered packets, each with a header (who, where, which piece) and a payload (a slice of the data). Packets travel separately and may arrive out of order or go missing, and the receiver uses sequence numbers and checksums to rebuild the file.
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
