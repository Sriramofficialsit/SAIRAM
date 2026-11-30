"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import { DataTable, Figure, IconAt, P, PointList, SecHead, SectionIndex, Takeaway } from "@/components/courses/networking/shared/concept-kit";
import "@/components/courses/networking/shared/concept.css";

// Topic 1.3 — What is Data? (technical concept stage)

const SECTIONS = [
  { id: "intro", n: "01", kicker: "Introduction", title: "Everything a computer handles is data" },
  { id: "binary", n: "02", kicker: "Why 0 and 1", title: "Billions of tiny switches, each on or off" },
  { id: "systems", n: "03", kicker: "Four number systems", title: "Four ways to write the same number" },
  { id: "byte", n: "04", kicker: "Reading a byte", title: "The 128-64-32-16-8-4-2-1 method" },
  { id: "hex", n: "05", kicker: "Hexadecimal", title: "A shorter way to write bits" },
  { id: "media", n: "06", kicker: "Text, images, sound", title: "Text, images and sound are numbers too" },
  { id: "security", n: "07", kicker: "Cybersecurity relevance", title: "Data in transit is just bits" },
] as const;

type SecId = (typeof SECTIONS)[number]["id"];
const Head = ({ id }: { id: SecId }) => <SecHead {...SECTIONS.find((x) => x.id === id)!} />;

const VALS = [128, 64, 32, 16, 8, 4, 2, 1];
const toBits = (n: number) => VALS.map((v) => (n & v ? 1 : 0));
const hex2 = (n: number) => n.toString(16).toUpperCase().padStart(2, "0");
const bin8 = (n: number) => n.toString(2).padStart(8, "0");

const BASES = [
  { tone: "blue", t: "Decimal", b: "Base 10. Digits 0 to 9.", ex: "Everyday counting and arithmetic" },
  { tone: "violet", t: "Binary", b: "Base 2. Digits 0 and 1.", ex: "How computers store and send data" },
  { tone: "teal", t: "Octal", b: "Base 8. Digits 0 to 7.", ex: "Linux file permissions (chmod 755)" },
  { tone: "amber", t: "Hexadecimal", b: "Base 16. Digits 0 to 9 and A to F.", ex: "Packet analysis, byte values" },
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

function DownArrow({ x, y1, y2 }: { x: number; y1: number; y2: number }) {
  return (
    <g className="arrow">
      <line x1={x} y1={y1} x2={x} y2={y2 - 2} />
      <path d={`M${x - 5},${y2 - 8} L${x},${y2} L${x + 5},${y2 - 8}`} />
    </g>
  );
}

function HeroArt() {
  const bits = toBits(65);
  return (
    <svg viewBox="0 0 420 320" style={{ width: "100%", height: "auto", display: "block" }} role="img" aria-label="The letter A is stored as the byte 01000001, which is 64 plus 1, or 65">
      <circle cx="210" cy="160" r="140" fill="rgba(56,189,248,.1)" />
      <rect x="170" y="22" width="80" height="80" rx="18" fill="#fff" stroke="#1d4ed8" strokeWidth="2" />
      <text x="210" y="80" textAnchor="middle" fontSize="46" fontWeight="800" fill="#12224f">A</text>
      <path d="M210,110 V138 M203,130 L210,138 L217,130" fill="none" stroke="#1d4ed8" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      {bits.map((b, i) => {
        const x = 45 + i * 47;
        return (
          <g key={i}>
            {b ? <circle cx={x} cy="172" r="24" fill="rgba(251,191,36,.25)" /> : null}
            <circle cx={x} cy="172" r="18" fill={b ? "#fbbf24" : "#fff"} stroke={b ? "#b87a0a" : "#c7d7f7"} strokeWidth="1.8" />
            <text x={x} y="178" textAnchor="middle" fontSize="16" fontWeight="800" fill={b ? "#3b2600" : "#9aa9c9"} fontFamily="Monaco, Menlo, monospace">{b}</text>
            <text x={x} y="214" textAnchor="middle" fontSize="11.5" fontWeight="700" fill={b ? "#1739a8" : "#9aa9c9"} fontFamily="Monaco, Menlo, monospace">{VALS[i]}</text>
          </g>
        );
      })}
      <text x="210" y="256" textAnchor="middle" fontSize="20" fontWeight="800" fill="#12224f" fontFamily="Monaco, Menlo, monospace">64 + 1 = 65</text>
      <text x="210" y="290" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#1739a8" letterSpacing=".6">ONE BYTE · EIGHT BITS</text>
    </svg>
  );
}

/** Section 1 — every kind of information becomes 0s and 1s */
function EverythingIsBits() {
  const items = [
    { t: "Message", d: P.letter },
    { t: "Photo", d: P.image },
    { t: "Song", d: P.music },
    { t: "Password", d: P.key },
  ];
  return (
    <Figure n={1} title="Messages, photos, songs and passwords all become 0s and 1s">
      <svg viewBox="0 0 700 170" className="tc-d-svg" role="img" aria-label="Messages, photos, songs and passwords all become 0s and 1s inside a computer">
        {items.map((it, i) => {
          const y = 8 + i * 40;
          return (
            <g key={it.t}>
              <line className="link live" x1="140" y1={y + 16} x2="296" y2={70 + i * 10} />
              <rect className="tag" x="10" y={y} width="130" height="32" rx="10" />
              <IconAt x={32} y={y + 16} d={it.d} size={17} />
              <text className="tagtxt" x="50" y={y + 21} style={{ fontSize: 13.5 }}>{it.t}</text>
            </g>
          );
        })}
        <rect className="card-r" x="300" y="44" width="122" height="82" rx="14" />
        <IconAt x={361} y={70} d={P.desktop} size={24} />
        <text className="lbl" x="361" y="102" textAnchor="middle" style={{ fontSize: 14 }}>Computer</text>
        <text className="sub" x="361" y="118" textAnchor="middle" style={{ fontSize: 11 }}>turns it into numbers</text>
        <Arrow x1={426} x2={494} y={85} />
        <text className="sub" x="595" y="52" textAnchor="middle">Only 0s and 1s</text>
        <rect x="500" y="62" width="190" height="46" rx="12" fill="#1d4ed8" />
        <text x="595" y="91" textAnchor="middle" fontSize="15" fontWeight="700" fill="#fff" fontFamily="Monaco, Menlo, monospace">0100 1000 0110 1001</text>
        <text className="sub" x="595" y="130" textAnchor="middle">this is the message &ldquo;Hi&rdquo;</text>
      </svg>
    </Figure>
  );
}

/** Section 1 — one byte, three programs, three meanings */
function SameBytesDifferentMeaning() {
  const R = [
    { y: 30, t: "A text program reads a letter", out: <text x="652" y="37" textAnchor="middle" fontSize="20" fontWeight="800" fill="#12224f">A</text> },
    { y: 95, t: "A calculator reads a number", out: <text x="652" y="102" textAnchor="middle" fontSize="18" fontWeight="800" fill="#12224f" fontFamily="Monaco, Menlo, monospace">65</text> },
    { y: 160, t: "A greyscale image reads a shade", out: <rect x="636" y="146" width="32" height="28" rx="6" fill="rgb(65,65,65)" /> },
  ];
  return (
    <Figure n={2} title="The program reading the bytes decides what they mean">
      <svg viewBox="0 0 700 192" className="tc-d-svg" role="img" aria-label="The byte 01000001 is the letter A to a text program, the number 65 to a calculator, and a dark grey pixel to an image program">
        <rect x="20" y="70" width="180" height="50" rx="12" fill="#eef2fd" stroke="#1d4ed8" strokeWidth="1.5" />
        <text className="mono-s" x="110" y="101" textAnchor="middle" style={{ fontSize: 19 }}>01000001</text>
        <text className="sub" x="110" y="142" textAnchor="middle">the same byte</text>
        {R.map((r) => (
          <g key={r.y}>
            <line className="link live" x1="200" y1="95" x2="336" y2={r.y} />
            <rect className="card-r" x="340" y={r.y - 20} width="350" height="40" rx="10" />
            <text className="lbl" x="358" y={r.y + 5} style={{ fontSize: 14 }}>{r.t}</text>
            {r.out}
          </g>
        ))}
      </svg>
    </Figure>
  );
}

/** Section 2 — a switch open is 0, closed is 1 */
function Circuit() {
  const one = (x: number, on: boolean) => (
    <g transform={`translate(${x},0)`}>
      <path className="wire" d="M40 44V76M40 84V124H300V98M300 62V44H190M130 44H40" />
      <path className="wire" d="M28 76H52M34 84H46" style={{ strokeWidth: 3.5 }} />
      {on ? <path className="wire" d="M130 44L190 44" style={{ stroke: "#1d4ed8", strokeWidth: 3.5 }} /> : <path className="wire" d="M130 44L184 20" />}
      <circle cx="130" cy="44" r="4" fill="#12224f" /><circle cx="190" cy="44" r="4" fill="#12224f" />
      {on && <circle cx="300" cy="80" r="30" fill="rgba(251,191,36,.25)" />}
      <circle cx="300" cy="80" r="18" fill={on ? "#fbbf24" : "#fff"} stroke={on ? "#b87a0a" : "#c7d7f7"} strokeWidth="1.8" />
      {on && <path d="M300 52V46M322 80H328M272 80H266M280 60L276 56M320 60L324 56M280 100L276 104M320 100L324 104" stroke="#f5a524" strokeWidth="2" strokeLinecap="round" />}
      <text className="sub" x="40" y="142" textAnchor="middle">Battery</text>
      <text className="sub" x="160" y="72" textAnchor="middle">Switch</text>
      <text className="sub" x="326" y="118">Bulb</text>
      <text x="170" y="176" textAnchor="middle" fontSize="13.5" fontWeight="700" fill={on ? "#15803d" : "#5b6789"}>
        {on ? "Switch closed: current flows = 1 (on)" : "Switch open: no current = 0 (off)"}
      </text>
    </g>
  );
  return (
    <Figure n={3} title="One switch, two reliable states">
      <svg viewBox="0 0 760 190" className="tc-d-svg" role="img" aria-label="A circuit with the switch open is 0 and with the switch closed is 1">
        {one(0, false)}
        <line x1="378" y1="14" x2="378" y2="180" stroke="rgba(29,78,216,.14)" />
        {one(390, true)}
      </svg>
    </Figure>
  );
}

/** Section 2 — interactive: tap the bulb */
function BulbLab() {
  const [on, setOn] = useState(false);
  return (
    <div className="tc-dark tc-lab">
      <div className="tc-dark-bar">
        <span className="tc-live"><i />Try it · Tap the bulb</span>
        <span className="tc-lab-hint">One switch is one bit</span>
      </div>
      <div className="tc-bulbrow">
        <button className={`tc-bulb${on ? " on" : ""}`} onClick={() => setOn(!on)} aria-pressed={on} aria-label="Toggle bulb">{on ? 1 : 0}</button>
        <div>
          <div className="tc-bulb-state">{on ? "On = 1" : "Off = 0"}</div>
          <p className="tc-bulb-note">{on ? "Current flows, so the computer reads a 1." : "No current, so the computer reads a 0."}</p>
        </div>
      </div>
    </div>
  );
}

/** Section 2 — every extra bit doubles the number of values */
function DoublingLadder() {
  const C = [
    { n: 1, v: "2 values" }, { n: 2, v: "4 values" }, { n: 3, v: "8 values" }, { n: 4, v: "16 values" },
  ];
  return (
    <Figure n={4} title="Each extra bit doubles the possible values">
      <svg viewBox="0 0 700 160" className="tc-d-svg" role="img" aria-label="1 bit has 2 values, 2 bits 4, 3 bits 8, 4 bits 16, and 8 bits (one byte) 256">
        {C.map((c, i) => {
          const cx = 62 + i * 108;
          return (
            <g key={c.n}>
              {Array.from({ length: c.n }).map((_, k) => (
                <rect key={k} x={cx - (c.n * 18) / 2 + k * 18 + 2} y="34" width="14" height="22" rx="3" fill="#fff" stroke="#1d4ed8" strokeWidth="1.5" />
              ))}
              <text className="lbl" x={cx} y="88" textAnchor="middle" style={{ fontSize: 14 }}>{c.n} bit{c.n > 1 ? "s" : ""}</text>
              <text className="sub" x={cx} y="106" textAnchor="middle">{c.v}</text>
            </g>
          );
        })}
        <text x="482" y="54" textAnchor="middle" fontSize="20" fontWeight="800" fill="#9aa9c9">…</text>
        <rect x="514" y="18" width="172" height="104" rx="14" fill="#eef2fd" stroke="#1d4ed8" strokeWidth="1.5" />
        {Array.from({ length: 8 }).map((_, k) => (
          <rect key={k} x={528 + k * 18} y="34" width="14" height="22" rx="3" fill="#1d4ed8" />
        ))}
        <text className="lbl" x="600" y="88" textAnchor="middle" style={{ fontSize: 14 }}>8 bits = 1 byte</text>
        <text className="tagtxt" x="600" y="106" textAnchor="middle">256 values (0 to 255)</text>
        <text className="sub" x="350" y="148" textAnchor="middle">Each bit has 2 values, so n bits give 2 × 2 × … × 2 values</text>
      </svg>
    </Figure>
  );
}

/** Section 3 — 200 written four ways */
function FourBases() {
  const B = [
    { x: 10, w: 140, base: "Decimal · base 10", v: "200", s: "what people use" },
    { x: 190, w: 210, base: "Binary · base 2", v: "11001000", s: "what computers store", hi: true },
    { x: 440, w: 120, base: "Octal · base 8", v: "310", s: "groups of 3 bits" },
    { x: 600, w: 110, base: "Hex · base 16", v: "C8", s: "groups of 4 bits" },
  ];
  return (
    <Figure n={5} title="The number 200, written in four number systems">
      <svg viewBox="0 0 720 150" className="tc-d-svg" role="img" aria-label="The number 200 written in decimal, binary, octal and hexadecimal">
        {B.map((b) => (
          <g key={b.base}>
            <text className="sub" x={b.x} y="22" style={{ fontWeight: 700 }}>{b.base}</text>
            <rect x={b.x} y="30" width={b.w} height="70" rx="12" fill={b.hi ? "#eef2fd" : "#fff"} stroke={b.hi ? "#1d4ed8" : "#d6e0f7"} strokeWidth="1.6" />
            <text className="mono-s" x={b.x + b.w / 2} y="76" textAnchor="middle" style={{ fontSize: 28, fill: "#12224f" }}>{b.v}</text>
            <text className="sub" x={b.x + b.w / 2} y="124" textAnchor="middle">{b.s}</text>
          </g>
        ))}
        {[170, 420, 580].map((x) => <text key={x} x={x} y="76" textAnchor="middle" fontSize="26" fill="#9aa9c9">=</text>)}
      </svg>
    </Figure>
  );
}

/** Section 3 — each system rolls over to "10" when it runs out of digits */
function Rollover() {
  const R = [
    { t: "Decimal", a: "9", s: "after 9" },
    { t: "Binary", a: "1", s: "after 1" },
    { t: "Octal", a: "7", s: "after 7" },
    { t: "Hex", a: "F", s: "after F" },
  ];
  return (
    <Figure n={6} title="Running out of digits: every system rolls over to “10”">
      <svg viewBox="0 0 700 172" className="tc-d-svg" role="img" aria-label="Decimal goes 9 then 10, binary 1 then 10, octal 7 then 10, hex F then 10">
        {R.map((r, i) => {
          const x = 10 + i * 172;
          return (
            <g key={r.t}>
              <rect className="card-r" x={x} y="12" width="162" height="120" rx="14" />
              <text className="lbl" x={x + 81} y="40" textAnchor="middle" style={{ fontSize: 14.5 }}>{r.t}</text>
              <rect x={x + 18} y="58" width="44" height="44" rx="10" fill="#fff4e5" stroke="#e2a83f" />
              <text x={x + 40} y="88" textAnchor="middle" fontSize="22" fontWeight="800" fill="#8a5c0c" fontFamily="Monaco, Menlo, monospace">{r.a}</text>
              <Arrow x1={x + 68} x2={x + 92} y={80} />
              <rect x={x + 98} y="58" width="48" height="44" rx="10" fill="#1d4ed8" />
              <text x={x + 122} y="88" textAnchor="middle" fontSize="22" fontWeight="800" fill="#fff" fontFamily="Monaco, Menlo, monospace">10</text>
              <text className="sub" x={x + 81} y="122" textAnchor="middle">{r.s} comes 10</text>
            </g>
          );
        })}
        <text className="sub" x="350" y="160" textAnchor="middle">&ldquo;10&rdquo; always means &ldquo;one of the base&rdquo;: ten, two, eight or sixteen</text>
      </svg>
    </Figure>
  );
}

/** Section 4 — interactive: eight switches make one byte */
function ByteLab() {
  const [n, setN] = useState(0);
  const bits = toBits(n);
  const set = (v: number) => setN(Math.max(0, Math.min(255, Math.floor(v) || 0)));
  return (
    <div className="tc-dark tc-lab">
      <div className="tc-dark-bar">
        <span className="tc-live"><i />Try it · Tap the switches</span>
        <span className="tc-lab-hint">Each switch set to 1 adds its value</span>
      </div>
      <div className="tc-bytesw">
        {bits.map((b, i) => (
          <div key={i}>
            <div className="tc-bytesw-v">{VALS[i]}</div>
            <button className={b ? "on" : ""} aria-pressed={!!b} aria-label={`Switch for ${VALS[i]}`} onClick={() => setN(n ^ VALS[i])}>{b}</button>
          </div>
        ))}
      </div>
      <div className="tc-byteout">
        <div>Decimal<strong>{n}</strong></div>
        <div>Binary<strong>{bin8(n)}</strong></div>
        <div>Octal<strong>{n.toString(8)}</strong></div>
        <div>Hexadecimal<strong>{hex2(n)}</strong></div>
      </div>
      <div className="tc-lab-ctrl">
        <div className="tc-seg" role="group" aria-label="Examples">
          {[65, 192, 200, 255].map((v) => <button key={v} className={n === v ? "on" : ""} onClick={() => setN(v)}>{v}</button>)}
          <button onClick={() => setN(0)}>Clear</button>
        </div>
        <label className="tc-numin">
          or type 0 to 255:
          <input type="number" min={0} max={255} value={n} onChange={(e) => set(Number(e.target.value))} />
        </label>
      </div>
      <p className="tc-lab-msg">
        {n === 0 ? "All switches are off, so the byte is 0." : `${bits.flatMap((b, i) => (b ? [VALS[i]] : [])).join(" + ")} = ${n}`}
      </p>
    </div>
  );
}

/** Section 4 — 11001000 adds up to 200 */
function ByteSum() {
  const bits = toBits(200);
  return (
    <Figure n={7} title="Reading 11001000: add the values of the switches set to 1">
      <svg viewBox="0 0 700 180" className="tc-d-svg" role="img" aria-label="The byte 11001000 adds 128 plus 64 plus 8 to make 200">
        {bits.map((b, i) => {
          const x = 20 + i * 84;
          return (
            <g key={i}>
              <text className="mono-s" x={x + 38} y="18" textAnchor="middle" style={{ fill: "#5b6789" }}>{VALS[i]}</text>
              <rect x={x} y="26" width="76" height="46" rx="8" fill={b ? "#fbbf24" : "#fff"} stroke={b ? "#b87a0a" : "#d6e0f7"} strokeWidth="1.6" />
              <text x={x + 38} y="58" textAnchor="middle" fontSize="22" fontWeight="800" fill={b ? "#3b2600" : "#9aa9c9"} fontFamily="Monaco, Menlo, monospace">{b}</text>
              <text x={x + 38} y="102" textAnchor="middle" fontSize="15" fontWeight="700" fill={b ? "#12224f" : "#b6c0d8"} fontFamily="Monaco, Menlo, monospace">{b ? VALS[i] : 0}</text>
            </g>
          );
        })}
        <line x1="20" y1="118" x2="680" y2="118" stroke="#d6e0f7" strokeWidth="1.5" />
        <text className="mono-s" x="350" y="152" textAnchor="middle" style={{ fontSize: 20, fill: "#12224f" }}>128 + 64 + 8 = 200</text>
        <text className="sub" x="350" y="172" textAnchor="middle">A switch set to 1 adds its value. A switch set to 0 adds nothing.</text>
      </svg>
    </Figure>
  );
}

/** Section 5 — a byte splits into two hex digits */
function NibbleSplit() {
  return (
    <Figure n={8} title="One byte = two groups of 4 bits = two hex digits">
      <svg viewBox="0 0 700 205" className="tc-d-svg" role="img" aria-label="The byte 11000000 splits into two groups of four bits, 1100 and 0000, which are hex C and 0">
        <rect x="150" y="26" width="190" height="44" rx="10" fill="#eef2fd" stroke="#1d4ed8" strokeWidth="1.5" />
        <text className="mono-s" x="245" y="55" textAnchor="middle" style={{ fontSize: 22 }}>1100</text>
        <rect x="360" y="26" width="190" height="44" rx="10" fill="#eef2fd" stroke="#1d4ed8" strokeWidth="1.5" />
        <text className="mono-s" x="455" y="55" textAnchor="middle" style={{ fontSize: 22 }}>0000</text>
        <text className="sub" x="350" y="16" textAnchor="middle">11000000 (192)</text>
        <DownArrow x={245} y1={76} y2={124} />
        <DownArrow x={455} y1={76} y2={124} />
        <text className="sub" x="256" y="104">1 hex digit</text>
        <text className="sub" x="466" y="104">1 hex digit</text>
        <rect x="213" y="130" width="64" height="44" rx="10" fill="#fbbf24" stroke="#b87a0a" strokeWidth="1.5" />
        <text x="245" y="160" textAnchor="middle" fontSize="24" fontWeight="800" fill="#3b2600" fontFamily="Monaco, Menlo, monospace">C</text>
        <rect x="423" y="130" width="64" height="44" rx="10" fill="#fbbf24" stroke="#b87a0a" strokeWidth="1.5" />
        <text x="455" y="160" textAnchor="middle" fontSize="24" fontWeight="800" fill="#3b2600" fontFamily="Monaco, Menlo, monospace">0</text>
        <text className="sub" x="245" y="196" textAnchor="middle">1100 = 12 = C</text>
        <text className="sub" x="455" y="196" textAnchor="middle">0000 = 0</text>
        <text className="mono-s" x="580" y="160" style={{ fontSize: 26, fill: "#12224f" }}>= C0</text>
        <text className="sub" x="580" y="182">= 192 in decimal</text>
      </svg>
    </Figure>
  );
}

/** Section 5 — all sixteen hex digits with their 4-bit patterns */
function HexChart() {
  return (
    <Figure n={9} title="All 16 hex digits and the 4 bits each one stands for">
      <svg viewBox="0 0 700 150" className="tc-d-svg" role="img" aria-label="Hex digits 0 to F with their four-bit binary patterns and decimal values">
        {Array.from({ length: 16 }).map((_, i) => {
          const x = 14 + (i % 8) * 84;
          const y = 12 + Math.floor(i / 8) * 66;
          const letter = i > 9;
          return (
            <g key={i}>
              <rect x={x} y={y} width="78" height="58" rx="10" fill={letter ? "#fff4e5" : "#fff"} stroke={letter ? "#e2a83f" : "#d6e0f7"} strokeWidth="1.4" />
              <text x={x + 22} y={y + 36} textAnchor="middle" fontSize="22" fontWeight="800" fill={letter ? "#8a5c0c" : "#12224f"} fontFamily="Monaco, Menlo, monospace">{i.toString(16).toUpperCase()}</text>
              <text className="mono-s" x={x + 56} y={y + 26} textAnchor="middle" style={{ fontSize: 11 }}>{i.toString(2).padStart(4, "0")}</text>
              <text className="sub" x={x + 56} y={y + 44} textAnchor="middle" style={{ fontSize: 11 }}>= {i}</text>
            </g>
          );
        })}
      </svg>
    </Figure>
  );
}

/** Section 6 — interactive: a character and its ASCII code */
function AsciiLab() {
  const [c, setC] = useState("A");
  const code = c ? c.codePointAt(0)! : NaN;
  const ascii = !Number.isNaN(code) && code <= 127;
  return (
    <div className="tc-dark tc-lab">
      <div className="tc-dark-bar">
        <span className="tc-live"><i />Try it · Type a character</span>
        <span className="tc-lab-hint">Every character is stored as a number</span>
      </div>
      <div className="tc-ascii">
        <input aria-label="Character" value={c} maxLength={2} onChange={(e) => setC(Array.from(e.target.value).slice(-1).join(""))} />
        <span className="tc-ascii-arrow">→</span>
        <div className="tc-ascii-box"><span>Decimal</span><b>{ascii ? code : "–"}</b></div>
        <span className="tc-ascii-arrow">→</span>
        <div className="tc-ascii-box wide"><span>Binary</span><b>{ascii ? bin8(code) : "–"}</b></div>
        <div className="tc-ascii-box"><span>Hex</span><b>{ascii ? hex2(code) : "–"}</b></div>
      </div>
      <p className="tc-lab-msg">
        {!c ? "Type one character." : ascii ? `“${c}” is stored as ${code}.` : "This character is not in ASCII. Unicode gives it a larger code, and UTF-8 stores it in 2 to 4 bytes."}
      </p>
    </div>
  );
}

/** Section 6 — a letter and a pixel, both as bytes */
function TextAndPixel() {
  return (
    <Figure n={10} title="A letter becomes one byte; a pixel becomes three">
      <svg viewBox="0 0 700 196" className="tc-d-svg" role="img" aria-label="The letter A becomes 65 then 01000001; an orange pixel becomes three numbers for red, green and blue">
        <text className="sub" x="10" y="20" style={{ fontWeight: 700 }}>Text: one character</text>
        <rect className="card-r" x="10" y="28" width="70" height="46" rx="10" />
        <text x="45" y="60" textAnchor="middle" fontSize="24" fontWeight="800" fill="#12224f">A</text>
        <Arrow x1={84} x2={136} y={51} />
        <text className="sub" x="110" y="44" textAnchor="middle">ASCII</text>
        <rect className="card-r" x="140" y="28" width="90" height="46" rx="10" />
        <text className="mono-s" x="185" y="58" textAnchor="middle" style={{ fontSize: 20, fill: "#12224f" }}>65</text>
        <Arrow x1={234} x2={286} y={51} />
        <text className="sub" x="260" y="44" textAnchor="middle">binary</text>
        <rect x="290" y="28" width="170" height="46" rx="10" fill="#eef2fd" stroke="#1d4ed8" strokeWidth="1.5" />
        <text className="mono-s" x="375" y="58" textAnchor="middle" style={{ fontSize: 20 }}>01000001</text>

        <text className="sub" x="10" y="116" style={{ fontWeight: 700 }}>Image: one pixel</text>
        <rect x="10" y="124" width="70" height="46" rx="10" fill="#ff8000" />
        <Arrow x1={84} x2={136} y={147} />
        {[{ x: 140, c: "#ef4444", v: "255" }, { x: 232, c: "#22c55e", v: "128" }, { x: 324, c: "#3b82f6", v: "0" }].map((p) => (
          <g key={p.x}>
            <rect className="card-r" x={p.x} y="124" width="80" height="46" rx="10" />
            <circle cx={p.x + 18} cy="147" r="6" fill={p.c} />
            <text className="mono-s" x={p.x + 30} y="152" style={{ fill: "#12224f", fontSize: 14 }}>{p.v}</text>
          </g>
        ))}
        <Arrow x1={408} x2={466} y={147} />
        <text className="sub" x="437" y="140" textAnchor="middle">3 bytes</text>
        <rect x="470" y="124" width="220" height="46" rx="10" fill="#eef2fd" stroke="#1d4ed8" strokeWidth="1.5" />
        <text className="mono-s" x="580" y="152" textAnchor="middle" style={{ fontSize: 11.5 }}>11111111 10000000 00000000</text>
        <text className="sub" x="272" y="190" textAnchor="middle">red · green · blue, 0 to 255 each</text>
      </svg>
    </Figure>
  );
}

/** Section 6 — sound is measured many times a second */
function SoundSamples() {
  const N = 16;
  const f = (t: number) => 128 + 110 * Math.sin(t * Math.PI * 3);
  const pts = Array.from({ length: N }, (_, i) => {
    const v = Math.round(f(i / (N - 1)));
    return { x: 50 + i * 40, v, y: 150 - v * 0.5 };
  });
  const wave = Array.from({ length: 121 }, (_, k) => {
    const t = k / 120;
    return `${k ? "L" : "M"}${(50 + t * 600).toFixed(1)},${(150 - f(t) * 0.5).toFixed(1)}`;
  }).join(" ");
  return (
    <Figure n={11} title="Sound: measured many times a second, each measurement stored as a number">
      <svg viewBox="0 0 700 200" className="tc-d-svg" role="img" aria-label="A sound wave with regular measurements taken along it, each turned into a number from 0 to 255">
        <line x1="40" y1="150" x2="670" y2="150" stroke="#d6e0f7" strokeWidth="1.5" />
        <path d={wave} fill="none" stroke="#9fb6ee" strokeWidth="2.2" />
        {pts.map((p) => (
          <g key={p.x}>
            <line x1={p.x} y1="150" x2={p.x} y2={p.y} stroke="#1d4ed8" strokeWidth="1.2" strokeDasharray="2 3" />
            <circle cx={p.x} cy={p.y} r="4.5" fill="#1d4ed8" />
            <text className="mono-s" x={p.x} y="172" textAnchor="middle" style={{ fontSize: 10.5 }}>{p.v}</text>
          </g>
        ))}
        <text className="sub" x="350" y="194" textAnchor="middle">Each dot is one measurement. Video is many images per second plus sound.</text>
      </svg>
    </Figure>
  );
}

/** Section 7 — captured bits are readable unless encrypted */
function EncryptedOrNot() {
  const row = (y: number, enc: boolean) => (
    <g>
      <text className="sub" x="10" y={y - 8} style={{ fontWeight: 700 }}>{enc ? "Encrypted" : "Not encrypted"}</text>
      <rect className="card-r" x="10" y={y} width="100" height="44" rx="10" />
      <text className="lbl" x="60" y={y + 27} textAnchor="middle" style={{ fontSize: 14 }}>Sender</text>
      <Arrow x1={114} x2={206} y={y + 22} />
      <rect x="210" y={y} width="280" height="44" rx="10" fill={enc ? "#f1edfd" : "#eef2fd"} stroke={enc ? "#6d4fe0" : "#1d4ed8"} strokeWidth="1.5" />
      <text className="mono-s" x="350" y={y + 27} textAnchor="middle" style={{ fontSize: 13.5, fill: enc ? "#4c2fb0" : "#1739a8" }}>{enc ? "1011 0010 0111 0001" : "0100 1000 0110 1001"}</text>
      {enc && <IconAt x={474} y={y + 22} d={P.lock} size={16} cls="ico ico-violet" />}
      <Arrow x1={494} x2={586} y={y + 22} />
      <rect className="card-r" x="590" y={y} width="100" height="44" rx="10" />
      <text className="lbl" x="640" y={y + 27} textAnchor="middle" style={{ fontSize: 14 }}>Receiver</text>
      <line x1="350" y1={y + 44} x2="350" y2={y + 56} stroke={enc ? "#16a34a" : "#d9531f"} strokeWidth="1.5" strokeDasharray="3 3" />
      <IconAt x={330} y={y + 66} d={P.eye} size={16} cls={enc ? "ico ico-green" : "ico ico-red"} />
      <text x="346" y={y + 71} fontSize="13" fontWeight="700" fill={enc ? "#15803d" : "#b4323a"}>
        {enc ? "A captured copy is unreadable without the key" : "Anyone who captures these bits can read “Hi”"}
      </text>
    </g>
  );
  return (
    <Figure n={12} title="Captured bits: readable, unless they are encrypted">
      <svg viewBox="0 0 700 220" className="tc-d-svg" role="img" aria-label="Unencrypted bits can be read by someone who captures them; encrypted bits look scrambled">
        {row(24, false)}
        {row(132, true)}
      </svg>
    </Figure>
  );
}

/** Section 7 — chmod 755, digit by digit */
function Chmod() {
  const G = [
    { who: "Owner", d: 7, r: [1, 1, 1] },
    { who: "Group", d: 5, r: [1, 0, 1] },
    { who: "Others", d: 5, r: [1, 0, 1] },
  ];
  const L = ["r", "w", "x"];
  return (
    <Figure n={13} title="Octal in the wild: what chmod 755 means">
      <svg viewBox="0 0 700 200" className="tc-d-svg" role="img" aria-label="chmod 755: owner 7 is read write run; group 5 and others 5 are read and run">
        <rect x="14" y="62" width="150" height="56" rx="12" fill="#12224f" />
        <text x="89" y="97" textAnchor="middle" fontSize="18" fontWeight="800" fill="#7dd3fc" fontFamily="Monaco, Menlo, monospace">chmod 755</text>
        {G.map((g, i) => {
          const x = 200 + i * 168;
          return (
            <g key={g.who}>
              <text className="lbl" x={x + 74} y="22" textAnchor="middle" style={{ fontSize: 14 }}>{g.who}</text>
              <rect x={x + 52} y="32" width="44" height="40" rx="10" fill="#fff4e5" stroke="#e2a83f" />
              <text x={x + 74} y="59" textAnchor="middle" fontSize="20" fontWeight="800" fill="#8a5c0c" fontFamily="Monaco, Menlo, monospace">{g.d}</text>
              <text className="mono-s" x={x + 74} y="94" textAnchor="middle" style={{ fontSize: 14 }}>{g.r.join("")}</text>
              {g.r.map((b, k) => (
                <g key={k}>
                  <rect x={x + 14 + k * 42} y="108" width="36" height="36" rx="8" fill={b ? "#1d4ed8" : "#fff"} stroke={b ? "#1d4ed8" : "#d6e0f7"} strokeWidth="1.4" />
                  <text x={x + 32 + k * 42} y="132" textAnchor="middle" fontSize="16" fontWeight="800" fill={b ? "#fff" : "#b6c0d8"} fontFamily="Monaco, Menlo, monospace">{b ? L[k] : "-"}</text>
                </g>
              ))}
              <text className="sub" x={x + 74} y="164" textAnchor="middle">{g.r[1] ? "read, write, run" : "read, run"}</text>
            </g>
          );
        })}
        <text className="sub" x="350" y="192" textAnchor="middle">Each octal digit is 3 bits: read (4) + write (2) + run (1)</text>
      </svg>
    </Figure>
  );
}

export default function DataConceptScreen({
  topicId = "1-3",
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
            <div className="tc-pill"><i />Technical concept · Topic 1.3</div>
            <h1 className="disp tc-h1">
              What is <span className="grad">data</span>?
            </h1>
            <p className="tc-lead">
              <b>How information becomes 0s and 1s, and how to read them.</b> A network does not carry pictures, words or sounds. It carries 0s and 1s, and the computer at the other end turns them back.
            </p>
            <ul className="tc-meta">
              <li><Icon name="ic-clock" size={15} />12 min read</li>
              <li><Icon name="ic-list" size={15} />7 sections</li>
              <li><Icon name="ic-flask" size={15} />3 interactive labs</li>
              <li><Icon name="ic-layers" size={15} />Beginner</li>
            </ul>
            <div className="tc-quote">
              <img src="/bird-mascot.jpg" alt="CyberThulir mascot" />
              <span>&ldquo;To a computer, a photo, a song and your password are all just numbers.&rdquo;</span>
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
                <b className="tc-em">Data</b> is any information a computer stores or sends. The message you type, a photo you take, a song you stream, the password you enter and the web page you open are all data. To a computer, all of it is numbers, written as 0s and 1s.
              </p>
              <p className="tc-p">
                This matters in networking because a network does not carry pictures, words or sounds. It carries 0s and 1s. When Kevin sent his design file across the world in Topic 1.2, what travelled through the cables was a long stream of 0s and 1s, and the computer on the other side turned it back into a design.
              </p>
              <EverythingIsBits />
              <p className="tc-p">
                The 0s and 1s in the diagram are the message &ldquo;Hi&rdquo;: each letter is stored as one group of eight 0s and 1s. The computer does not know by itself whether a group of numbers is a letter, a colour or a piece of a song. The program reading the numbers decides how to treat them, which is why the same 0s and 1s can mean different things in different programs.
              </p>
              <SameBytesDifferentMeaning />
              <p className="tc-p">Here is what this topic covers:</p>
              <PointList
                items={[
                  { icon: "ic-zap", h: "Why 0 and 1", b: "Why computers use only two values, and what a bit and a byte are." },
                  { icon: "ic-hash", h: "Number systems", b: "Decimal, binary, octal and hexadecimal, and how to read a byte as a number from 0 to 255." },
                  { icon: "ic-layers", h: "Text, images and sound", b: "How letters, pictures and audio are stored as numbers." },
                  { icon: "ic-shield", h: "Cybersecurity relevance", b: "Why analysts read data as bits, bytes and hex, and how encryption protects it." },
                ]}
              />
            </section>

            {/* 2 — why 0 and 1 */}
            <section className="tc-sec" id="binary">
              <Head id="binary" />
              <p className="tc-p">
                A computer is built from electronic circuits made of billions of tiny switches called <b className="tc-em">transistors</b>. Each switch has two reliable states: electricity <b>on</b> or <b>off</b> (in practice, a high or low voltage). We write on as <b className="tc-em">1</b> and off as <b className="tc-em">0</b>.
              </p>
              <Circuit />
              <BulbLab />
              <div className="tc-two" style={{ marginTop: 20 }}>
                <div className="tc-term blue">
                  <span className="tc-ico"><Icon name="ic-zap" /></span>
                  <div className="disp tc-term-t">Bit</div>
                  <p className="tc-term-b">A single 0 or 1. The smallest unit of data.</p>
                  <p className="tc-term-ex"><b>e.g.</b> 1 switch, 2 possible values</p>
                </div>
                <div className="tc-term violet">
                  <span className="tc-ico"><Icon name="ic-grid" /></span>
                  <div className="disp tc-term-t">Byte</div>
                  <p className="tc-term-b">A group of 8 bits. It can hold 256 different values, from 0 to 255.</p>
                  <p className="tc-term-ex"><b>e.g.</b> <code>01000001</code> is one byte</p>
                </div>
              </div>
              <DoublingLadder />
            </section>

            {/* 3 — number systems */}
            <section className="tc-sec" id="systems">
              <Head id="systems" />
              <p className="tc-p">
                All four systems write the same number in different ways. Computers use binary, people use decimal, and octal and hex are short ways to write binary.
              </p>
              <FourBases />
              <div className="tc-two tc-players" style={{ marginTop: 16 }}>
                {BASES.map((b) => (
                  <div className={`tc-term ${b.tone}`} key={b.t}>
                    <span className="tc-ico"><Icon name="ic-hash" /></span>
                    <div className="disp tc-term-t">{b.t}</div>
                    <p className="tc-term-b">{b.b}</p>
                    <p className="tc-term-ex"><b>Used for:</b> {b.ex}</p>
                  </div>
                ))}
              </div>
              <DataTable
                head={["Decimal", "Binary", "Octal", "Hex"]}
                mono={[0, 1, 2, 3]}
                rows={[0, 7, 8, 10, 15, 16, 255].map((v) => [String(v), v.toString(2), v.toString(8), v.toString(16).toUpperCase()])}
              />
              <p className="tc-p tc-p-sm">Octal rolls over to a new digit after 7, and hex rolls over after F.</p>
              <Rollover />
            </section>

            {/* 4 — reading a byte */}
            <section className="tc-sec" id="byte">
              <Head id="byte" />
              <p className="tc-p">
                Each of the 8 switches has a value. A switch set to 1 adds its value; a switch set to 0 adds nothing. The number is the total.
              </p>
              <ByteLab />
              <p className="tc-p">
                <b>Decimal to binary.</b> Go left to right and ask &ldquo;does this value fit in what is left?&rdquo; Example: 200.
              </p>
              <ByteSum />
              <DataTable
                head={["Value", "Fits?", "Bit", "Left"]}
                mono={[0, 2, 3]}
                rows={[
                  ["128", "Yes", "1", "72"],
                  ["64", "Yes", "1", "8"],
                  ["32", "No", "0", "8"],
                  ["16", "No", "0", "8"],
                  ["8", "Yes", "1", "0"],
                  ["4 · 2 · 1", "No", "0 0 0", "0"],
                ]}
              />
              <p className="tc-p">
                So 200 = <code className="tc-code">11001000</code>. The biggest value a byte can hold is 255, which is <code className="tc-code">11111111</code>, because all 8 switches are on: 128 + 64 + 32 + 16 + 8 + 4 + 2 + 1.
              </p>
            </section>

            {/* 5 — hex */}
            <section className="tc-sec" id="hex">
              <Head id="hex" />
              <p className="tc-p">
                One hex digit is exactly 4 bits, so a byte is always two hex digits. After 9, hex continues with letters: A = 10, B = 11, C = 12, D = 13, E = 14, F = 15. Take the byte 11000000 (192 in decimal). It is split like this:
              </p>
              <NibbleSplit />
              <DataTable
                head={["Binary", "Hex", "Decimal"]}
                mono={[0, 1, 2]}
                rows={[["11000000", "C0", "192"], ["10101000", "A8", "168"], ["11111111", "FF", "255"]]}
              />
              <HexChart />
            </section>

            {/* 6 — text, images, sound */}
            <section className="tc-sec" id="media">
              <Head id="media" />
              <p className="tc-p">
                As we discussed earlier, everything inside a computer is stored as 0s and 1s. Numbers are stored that way, and so is text. Every character is stored as a number code, so the letter <b>A</b> is stored as <b>65</b>, which is <code className="tc-code">01000001</code> in binary.
              </p>
              <p className="tc-p">
                The standard that gives these codes to English letters, digits and symbols is called <b className="tc-em">ASCII</b>. Other languages and emoji use <b className="tc-em">Unicode</b>, which works the same way with bigger codes. Type a character to see its ASCII code:
              </p>
              <AsciiLab />
              <TextAndPixel />
              <div className="tc-two" style={{ marginTop: 16 }}>
                <div className="tc-term teal">
                  <span className="tc-ico"><svg viewBox="0 0 24 24"><path d={P.image} /></svg></span>
                  <div className="disp tc-term-t">Images</div>
                  <p className="tc-term-b">A grid of pixels. Each pixel&rsquo;s colour is stored as red, green and blue amounts, 0 to 255 each.</p>
                </div>
                <div className="tc-term amber">
                  <span className="tc-ico"><svg viewBox="0 0 24 24"><path d={P.music} /></svg></span>
                  <div className="disp tc-term-t">Sound and video</div>
                  <p className="tc-term-b">Sound is measured many times a second, and each measurement is stored as a number. Video is many images per second plus sound.</p>
                </div>
              </div>
              <SoundSamples />
            </section>

            {/* 7 — security */}
            <section className="tc-sec" id="security">
              <Head id="security" />
              <EncryptedOrNot />
              <PointList
                items={[
                  { icon: "ic-search", h: "Analysts read raw data", b: "Packet captures and other network data are shown in decimal, binary or hex. Reading them is an everyday analyst skill." },
                  { icon: "ic-eye", h: "Data in transit is just bits", b: "Anyone who gets access to the path it travels on and captures it can read it, unless it is encrypted." },
                  { icon: "ic-lock", h: "Encryption scrambles the numbers", b: "Encryption scrambles these same numbers so they are unreadable without the key." },
                  { icon: "ic-term", h: "Octal in Linux permissions", b: <>Linux file permissions are written in octal, such as <code className="tc-code">chmod 755</code>. Reading them tells you who can read, write or run a file.</> },
                ]}
              />
              <Chmod />
            </section>

            <Takeaway>
              Computers turn everything into 0s and 1s. A bit is one digit, a byte is 8 bits, and 128-64-32-16-8-4-2-1 lets you read any byte as 0 to 255. Hex and octal are shorter ways to write the same bits.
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
