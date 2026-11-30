"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import { Arrow, DataTable, Figure, IconAt, Lab, P, PointList, SecHead, SectionIndex, Takeaway, TermCard, shuffled } from "@/components/courses/networking/shared/concept-kit";
import "@/components/courses/networking/shared/concept.css";

// Topic 2.2 — Why Networks Need Agreed Rules (Protocols), technical concept stage.
// Content from courses/module-2/Module 2.2/Technical content.html.

const SECTIONS = [
  { id: "intro", n: "01", kicker: "Introduction", title: "A packet is only useful if the receiver can read it" },
  { id: "same", n: "02", kicker: "Why the same rules", title: "Devices that have never met must still understand each other" },
  { id: "defines", n: "03", kicker: "What a protocol defines", title: "Format, order and error handling" },
  { id: "jobs", n: "04", kicker: "Protocols by job", title: "Each protocol has one job, and they work together" },
  { id: "security", n: "05", kicker: "Cybersecurity relevance", title: "Following the rules does not make traffic safe" },
] as const;

type SecId = (typeof SECTIONS)[number]["id"];
const Head = ({ id }: { id: SecId }) => <SecHead {...SECTIONS.find((x) => x.id === id)!} />;

const MONO = "Monaco, Menlo, monospace";

function HeroArt() {
  return (
    <svg viewBox="0 0 420 320" style={{ width: "100%", height: "auto", display: "block" }} role="img" aria-label="A laptop and a web server both follow Rules A, so the request GET /studio.html is answered with 200 OK">
      <circle cx="210" cy="160" r="140" fill="rgba(56,189,248,.1)" />
      {[{ x: 30, d: P.laptop, t: "Laptop" }, { x: 290, d: P.server, t: "Web server" }].map((n) => (
        <g key={n.t}>
          <rect x={n.x} y="110" width="100" height="96" rx="16" fill="#fff" stroke="#1d4ed8" strokeWidth="2" />
          <IconAt x={n.x + 50} y={146} d={n.d} size={34} />
          <text x={n.x + 50} y="188" textAnchor="middle" fontSize="13" fontWeight="800" fill="#12224f">{n.t}</text>
          <rect x={n.x + 14} y="216" width="72" height="26" rx="13" fill="#dcfce7" stroke="#16a34a" />
          <text x={n.x + 50} y="234" textAnchor="middle" fontSize="12" fontWeight="800" fill="#14532d">Rules A</text>
        </g>
      ))}
      <rect x="120" y="44" width="180" height="34" rx="10" fill="#fbbf24" stroke="#b87a0a" strokeWidth="1.5" />
      <text x="210" y="66" textAnchor="middle" fontSize="13" fontWeight="800" fill="#3b2600" fontFamily={MONO}>GET /studio.html</text>
      <path d="M140 140 H272 M264 133 L272 140 L264 147" fill="none" stroke="#1d4ed8" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M280 176 H148 M156 169 L148 176 L156 183" fill="none" stroke="#16a34a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="150" y="262" width="120" height="34" rx="10" fill="#dcfce7" stroke="#16a34a" strokeWidth="1.5" />
      <text x="210" y="284" textAnchor="middle" fontSize="13" fontWeight="800" fill="#14532d" fontFamily={MONO}>200 OK</text>
    </svg>
  );
}

/** Section 1 — people and devices both need manners */
function Manners() {
  const R = [
    { p: "Greet each other", d: "Start the connection" },
    { p: "Take turns", d: "Request, then reply" },
    { p: "Ask again if not heard", d: "Resend a lost message" },
  ];
  return (
    <Figure n={1} title="A conversation needs a shared language and some manners">
      <svg viewBox="0 0 700 190" className="tc-d-svg" role="img" aria-label="People greet, take turns and ask again if they did not hear. Devices start a connection, send a request then a reply, and resend lost messages">
        <text className="lbl" x="160" y="22" textAnchor="middle" style={{ fontSize: 14 }}>Two people</text>
        <text className="lbl" x="540" y="22" textAnchor="middle" style={{ fontSize: 14 }}>Two devices</text>
        {R.map((r, i) => {
          const y = 40 + i * 48;
          return (
            <g key={r.p}>
              <rect className="card-r" x="40" y={y} width="240" height="38" rx="10" />
              <IconAt x={62} y={y + 19} d={P.letter} size={16} />
              <text className="lbl" x="80" y={y + 24} style={{ fontSize: 13.5 }}>{r.p}</text>
              <Arrow x1={290} x2={410} y={y + 19} />
              <rect x="420" y={y} width="240" height="38" rx="10" fill="#eef2fd" stroke="#1d4ed8" strokeWidth="1.4" />
              <IconAt x={442} y={y + 19} d={P.packet} size={16} />
              <text className="lbl" x="460" y={y + 24} style={{ fontSize: 13.5 }}>{r.d}</text>
            </g>
          );
        })}
      </svg>
    </Figure>
  );
}

/** Section 2 — same rules understood, different rules not */
function MatchingRules() {
  const row = (y: number, srv: string, ok: boolean) => (
    <g>
      <rect className="card-r" x="14" y={y} width="130" height="56" rx="12" />
      <IconAt x={40} y={y + 28} d={P.laptop} size={22} />
      <text className="lbl" x="98" y={y + 24} textAnchor="middle" style={{ fontSize: 13 }}>Laptop</text>
      <text className="sub" x="98" y={y + 42} textAnchor="middle">Rules A</text>
      <Arrow x1={150} x2={548} y={y + 28} />
      <text className="mono-s" x="349" y={y + 18} textAnchor="middle" style={{ fontSize: 13 }}>&ldquo;Send me the page&rdquo;</text>
      <text x="349" y={y + 50} textAnchor="middle" fontSize="13" fontWeight="800" fill={ok ? "#15803d" : "#b4323a"}>{ok ? "Understood" : "Not understood: #%&@ ?*~$"}</text>
      <rect x="556" y={y} width="130" height="56" rx="12" fill={ok ? "#fff" : "#fee2e2"} stroke={ok ? "#d6e0f7" : "#dc2626"} strokeWidth="1.4" />
      <IconAt x={582} y={y + 28} d={P.server} size={22} cls={ok ? "ico" : "ico ico-red"} />
      <text className="lbl" x="640" y={y + 24} textAnchor="middle" style={{ fontSize: 13 }}>Server</text>
      <text className="sub" x="640" y={y + 42} textAnchor="middle" style={ok ? undefined : { fill: "#b4323a", fontWeight: 700 }}>{srv}</text>
    </g>
  );
  return (
    <Figure n={2} title="Matching rules: understood. Different rules: noise">
      <svg viewBox="0 0 700 160" className="tc-d-svg" role="img" aria-label="When the laptop and the server both use Rules A the message is understood; when the server uses Rules B it is not">
        {row(10, "Rules A", true)}
        {row(92, "Rules B", false)}
      </svg>
    </Figure>
  );
}

/** Section 2 — one public rulebook lets different makers work together */
function Interop() {
  const D = [
    { x: 90, y: 50, d: P.phone, t: "Android phone" },
    { x: 610, y: 50, d: P.server, t: "Linux server" },
    { x: 90, y: 160, d: P.laptop, t: "Windows laptop" },
    { x: 610, y: 160, d: P.printer, t: "Office printer" },
  ];
  return (
    <Figure n={3} title="Interoperability: different makers, one published rulebook">
      <svg viewBox="0 0 700 214" className="tc-d-svg" role="img" aria-label="An Android phone, a Linux server, a Windows laptop and a printer from different makers all follow the same published standard, so they work together">
        {D.map((n) => <line key={n.t} className="link live" x1={n.x < 350 ? n.x + 70 : n.x - 70} y1={n.y} x2={n.x < 350 ? 270 : 430} y2={105} />)}
        <rect x="270" y="66" width="160" height="78" rx="14" fill="#12224f" />
        <IconAt x={300} y={105} d={P.file} size={24} cls="ico ico-w" />
        <text x="372" y="100" textAnchor="middle" fontSize="13.5" fontWeight="800" fill="#fff">Published</text>
        <text x="372" y="118" textAnchor="middle" fontSize="13.5" fontWeight="800" fill="#7dd3fc">standard</text>
        {D.map((n) => (
          <g key={n.t}>
            <rect className="card-r" x={n.x - 70} y={n.y - 26} width="140" height="52" rx="12" />
            <IconAt x={n.x - 46} y={n.y} d={n.d} size={20} />
            <text className="lbl" x={n.x + 10} y={n.y + 5} textAnchor="middle" style={{ fontSize: 12.5 }}>{n.t}</text>
          </g>
        ))}
        <text className="sub" x="350" y="206" textAnchor="middle">Any maker can build a device that follows the standard.</text>
      </svg>
    </Figure>
  );
}

/** Section 3 — the three things a protocol defines */
function ThreeRules() {
  const C = [
    { x: 14, t: "Format", s: "How a message is laid out", c: "#1d4ed8", bg: "#eef2fd" },
    { x: 246, t: "Order and timing", s: "Who speaks first, who replies", c: "#6d4fe0", bg: "#f1edfd" },
    { x: 478, t: "Error handling", s: "What to do when it goes wrong", c: "#d97706", bg: "#fff4e5" },
  ];
  return (
    <Figure n={4} title="Three things every protocol pins down">
      <svg viewBox="0 0 700 200" className="tc-d-svg" role="img" aria-label="Format: a request is laid out as an action GET and a page. Order: ask, answer, show. Error handling: 404 Not Found when the page does not exist">
        {C.map((c) => (
          <g key={c.t}>
            <rect x={c.x} y="10" width="208" height="180" rx="14" fill={c.bg} stroke={c.c} strokeWidth="1.4" />
            <text x={c.x + 104} y="36" textAnchor="middle" fontSize="15" fontWeight="800" fill={c.c}>{c.t}</text>
            <text className="sub" x={c.x + 104} y="56" textAnchor="middle">{c.s}</text>
          </g>
        ))}
        <rect x="30" y="76" width="64" height="32" rx="7" fill="#fff" stroke="#1d4ed8" />
        <text x="62" y="97" textAnchor="middle" fontSize="13" fontWeight="800" fill="#1739a8" fontFamily={MONO}>GET</text>
        <rect x="98" y="76" width="108" height="32" rx="7" fill="#fff" stroke="#1d4ed8" />
        <text x="152" y="97" textAnchor="middle" fontSize="12" fontWeight="800" fill="#1739a8" fontFamily={MONO}>/studio.html</text>
        <text className="sub" x="62" y="126" textAnchor="middle">action</text>
        <text className="sub" x="152" y="126" textAnchor="middle">page asked for</text>
        <text className="sub" x="118" y="164" textAnchor="middle">Always in this layout</text>
        {["1. Ask", "2. Answer", "3. Show"].map((t, i) => (
          <g key={t}>
            <rect x="290" y={72 + i * 38} width="120" height="30" rx="8" fill="#fff" stroke="#6d4fe0" />
            <text x="350" y={92 + i * 38} textAnchor="middle" fontSize="13" fontWeight="800" fill="#4c2fb0">{t}</text>
          </g>
        ))}
        <rect x="498" y="76" width="168" height="40" rx="9" fill="#fff" stroke="#d97706" />
        <text x="582" y="101" textAnchor="middle" fontSize="13.5" fontWeight="800" fill="#8a5c0c" fontFamily={MONO}>404 Not Found</text>
        <text className="sub" x="582" y="140" textAnchor="middle">tells the browser the page</text>
        <text className="sub" x="582" y="156" textAnchor="middle">does not exist</text>
      </svg>
    </Figure>
  );
}

/** Section 3 — a request-reply timeline */
function RequestTimeline() {
  const M = [
    { y: 82, l: "GET /studio.html", dir: 1, c: "" },
    { y: 122, l: "200 OK + the page", dir: -1, c: "#15803d" },
    { y: 172, l: "GET /old.html", dir: 1, c: "" },
    { y: 212, l: "404 Not Found", dir: -1, c: "#b4323a" },
  ];
  return (
    <Figure n={5} title="Ask, answer, and an error reply when the page is missing">
      <svg viewBox="0 0 700 236" className="tc-d-svg" role="img" aria-label="The browser asks for /studio.html and gets 200 OK with the page, then asks for /old.html and gets 404 Not Found">
        {[{ x: 90, t: "Browser", d: P.laptop }, { x: 610, t: "Web server", d: P.server }].map((n) => (
          <g key={n.t}>
            <rect className="card-r" x={n.x - 70} y="8" width="140" height="42" rx="11" />
            <IconAt x={n.x - 44} y={29} d={n.d} size={18} />
            <text className="lbl" x={n.x + 10} y="34" textAnchor="middle" style={{ fontSize: 13 }}>{n.t}</text>
            <line x1={n.x} y1="52" x2={n.x} y2="228" stroke="#c7d7f7" strokeWidth="1.5" strokeDasharray="4 5" />
          </g>
        ))}
        {M.map((m) => (
          <g key={m.l}>
            <Arrow x1={m.dir > 0 ? 96 : 604} x2={m.dir > 0 ? 604 : 96} y={m.y} />
            <text x="350" y={m.y - 8} textAnchor="middle" fontSize="13" fontWeight="800" fill={m.c || "#12224f"} fontFamily={MONO}>{m.l}</text>
          </g>
        ))}
      </svg>
    </Figure>
  );
}

/** Section 3 — interactive: put the conversation in order */
const STEPS = [
  "Browser sends a request for the page",
  "Server checks the request",
  "Server sends a reply with a status, such as 200 OK",
  "Browser reads the status and shows the page or an error",
];
function OrderLab() {
  const [order, setOrder] = useState([2, 0, 3, 1]);
  const [next, setNext] = useState(0);
  const [msg, setMsg] = useState("");
  const tap = (i: number) => {
    if (i < next) return;
    if (i !== next) return setMsg(`Not yet. Find step ${next + 1} first.`);
    setNext(next + 1);
    setMsg(next + 1 > 3 ? "Conversation complete. Each side waited for its turn." : "");
  };
  const reset = () => { setOrder(shuffled([0, 1, 2, 3])); setNext(0); setMsg(""); };
  return (
    <Lab title="Put the conversation in order" hint="Tap the steps in the order they happen">
      <div className="tc-order">
        {order.map((i) => (
          <button key={i} className={i < next ? "done" : ""} disabled={i < next} onClick={() => tap(i)}>
            {i < next ? `${i + 1}. ` : ""}{STEPS[i]}
          </button>
        ))}
      </div>
      <p className={`tc-lab-msg${msg.startsWith("Not") ? " warn" : ""}`} aria-live="polite">{msg}</p>
      <div className="tc-lab-ctrl"><button className="tc-lab-btn" onClick={reset}>Shuffle again</button></div>
    </Lab>
  );
}

/** Section 4 — five protocols load one page together */
function TeamWork() {
  const S = [
    { t: "DHCP", s: "gives the laptop an address", d: P.key, c: "#0e9384" },
    { t: "DNS", s: "finds the server's address", d: P.globe, c: "#1d4ed8" },
    { t: "TCP", s: "sends reliably, resends losses", d: P.check, c: "#6d4fe0" },
    { t: "IP", s: "gets each packet to the server", d: P.router, c: "#d97706" },
    { t: "HTTPS", s: "asks for the page, protected", d: P.lock, c: "#16a34a" },
  ];
  return (
    <Figure n={6} title="Opening one web page uses several protocols, each doing its own job">
      <svg viewBox="0 0 700 150" className="tc-d-svg" role="img" aria-label="DHCP gives the laptop an address, DNS finds the server's address, TCP sends reliably, IP delivers each packet, and HTTPS asks for the page">
        {S.map((s, i) => {
          const x = 14 + i * 138;
          return (
            <g key={s.t}>
              {i > 0 && <Arrow x1={x - 14} x2={x - 2} y={50} />}
              <rect x={x} y="14" width="122" height="72" rx="12" fill="#fff" stroke={s.c} strokeWidth="1.6" />
              <rect x={x} y="14" width="122" height="6" rx="3" fill={s.c} />
              <IconAt x={x + 26} y={50} d={s.d} size={20} />
              <text x={x + 76} y="56" textAnchor="middle" fontSize="16" fontWeight="800" fill={s.c} fontFamily={MONO}>{s.t}</text>
              <text className="sub" x={x + 61} y="108" textAnchor="middle" style={{ fontSize: 11.5 }}>{s.s.split(" ").slice(0, 3).join(" ")}</text>
              <text className="sub" x={x + 61} y="124" textAnchor="middle" style={{ fontSize: 11.5 }}>{s.s.split(" ").slice(3).join(" ")}</text>
            </g>
          );
        })}
      </svg>
    </Figure>
  );
}

/** Section 4 — the header's Protocol field names the next rules */
function ProtocolField() {
  return (
    <Figure n={7} title="The Protocol field tells the receiver which rules to use next">
      <svg viewBox="0 0 700 150" className="tc-d-svg" role="img" aria-label="The Protocol field in a packet header holds 6 for TCP or 17 for UDP, so the receiver hands the payload to the right software">
        {["From", "To", "TTL"].map((t, i) => (
          <g key={t}>
            <rect x={14 + i * 70} y="50" width="66" height="44" rx="8" fill="#fff" stroke="#d6e0f7" />
            <text x={47 + i * 70} y="77" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#5b6789">{t}</text>
          </g>
        ))}
        <rect x="224" y="44" width="96" height="56" rx="9" fill="#ede9fe" stroke="#6d4fe0" strokeWidth="2" />
        <text x="272" y="66" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#4c2fb0">Protocol</text>
        <text x="272" y="88" textAnchor="middle" fontSize="16" fontWeight="800" fill="#4c2fb0" fontFamily={MONO}>6</text>
        <rect x="324" y="50" width="100" height="44" rx="8" fill="#fbbf24" stroke="#b87a0a" />
        <text x="374" y="77" textAnchor="middle" fontSize="12.5" fontWeight="800" fill="#3b2600">payload</text>
        <path d="M320 72 C 450 72, 450 34, 500 34" fill="none" stroke="#6d4fe0" strokeWidth="2" />
        <path d="M320 72 C 450 72, 450 112, 500 112" fill="none" stroke="#c7d7f7" strokeWidth="2" strokeDasharray="4 4" />
        <rect x="504" y="12" width="182" height="44" rx="10" fill="#f1edfd" stroke="#6d4fe0" strokeWidth="1.5" />
        <text x="595" y="39" textAnchor="middle" fontSize="13" fontWeight="800" fill="#4c2fb0">6 → use TCP rules</text>
        <rect x="504" y="90" width="182" height="44" rx="10" fill="#fff" stroke="#d6e0f7" />
        <text x="595" y="117" textAnchor="middle" fontSize="13" fontWeight="700" fill="#5b6789">17 → use UDP rules</text>
      </svg>
    </Figure>
  );
}

/** Section 4 — interactive: match the protocol to the job */
const JOBS: readonly (readonly [string, string])[] = [
  ["A new laptop joins the Wi-Fi and needs an address.", "DHCP"],
  ["Your browser knows studio.example but needs its address.", "DNS"],
  ["A packet must reach the right device across networks.", "IP"],
  ["Load a web page with protection from eavesdroppers.", "HTTPS"],
  ["Send data in numbered pieces and resend any that are lost.", "TCP"],
];
const ANSWERS = ["IP", "TCP", "DHCP", "DNS", "HTTPS"];
function MatchLab() {
  const [qs, setQs] = useState(JOBS);
  const [qi, setQi] = useState(0);
  const [opts, setOpts] = useState(ANSWERS);
  const [msg, setMsg] = useState("");
  const doneAll = qi >= qs.length;
  const pick = (a: string) => {
    if (doneAll) return;
    if (a !== qs[qi][1]) return setMsg("Not that one. Re-read the job and try again.");
    setQi(qi + 1);
    setOpts(shuffled(ANSWERS));
    setMsg(qi + 1 >= qs.length ? "All five matched. Each protocol has its own job." : "Correct.");
  };
  const reset = () => { setQs(shuffled(JOBS)); setQi(0); setOpts(shuffled(ANSWERS)); setMsg(""); };
  return (
    <Lab title="Match the protocol to the job" hint="One protocol per job">
      <p className="tc-quiz-q">
        <span className="tc-quiz-n">{doneAll ? "Done" : `Job ${qi + 1} of ${qs.length}`}</span>
        {doneAll ? "All jobs matched." : qs[qi][0]}
      </p>
      <div className="tc-lab-ctrl">
        <div className="tc-seg" role="group" aria-label="Protocols">
          {opts.map((a) => <button key={a} disabled={doneAll} onClick={() => pick(a)}>{a}</button>)}
        </div>
      </div>
      <p className={`tc-lab-msg${msg.startsWith("Not") ? " warn" : ""}`} aria-live="polite">{msg}</p>
      {doneAll && <div className="tc-lab-ctrl"><button className="tc-lab-btn" onClick={reset}>Play again</button></div>}
    </Lab>
  );
}

/** Section 5 — plain HTTP can be read on the way; HTTPS cannot */
function PlainVsProtected() {
  const row = (y: number, safe: boolean) => (
    <g>
      <text className="sub" x="14" y={y - 8} style={{ fontWeight: 700 }}>{safe ? "HTTPS" : "Plain HTTP"}</text>
      <rect className="card-r" x="14" y={y} width="100" height="44" rx="10" />
      <text className="lbl" x="64" y={y + 27} textAnchor="middle" style={{ fontSize: 13 }}>Browser</text>
      <Arrow x1={118} x2={196} y={y + 22} />
      <rect x="200" y={y} width="300" height="44" rx="10" fill={safe ? "#f1edfd" : "#fff4e5"} stroke={safe ? "#6d4fe0" : "#d97706"} strokeWidth="1.5" />
      <text className="mono-s" x="350" y={y + 27} textAnchor="middle" style={{ fontSize: 13, fill: safe ? "#4c2fb0" : "#8a5c0c" }}>{safe ? "7c e1 0b 9a 44 d2 …" : "user=kevin&pass=ink2024"}</text>
      {safe && <IconAt x={484} y={y + 22} d={P.lock} size={16} cls="ico ico-violet" />}
      <Arrow x1={504} x2={582} y={y + 22} />
      <rect className="card-r" x="586" y={y} width="100" height="44" rx="10" />
      <text className="lbl" x="636" y={y + 27} textAnchor="middle" style={{ fontSize: 13 }}>Server</text>
      <IconAt x={330} y={y + 64} d={P.eye} size={16} cls={safe ? "ico ico-green" : "ico ico-red"} />
      <text x="346" y={y + 69} fontSize="12.5" fontWeight="700" fill={safe ? "#15803d" : "#b4323a"}>{safe ? "Someone on the path sees only scrambled bytes" : "Anyone on the path can read it"}</text>
    </g>
  );
  return (
    <Figure n={8} title="Same rules, different protection: HTTP versus HTTPS">
      <svg viewBox="0 0 700 216" className="tc-d-svg" role="img" aria-label="Plain HTTP sends a login as readable text that anyone on the path can read; HTTPS sends it scrambled">
        {row(24, false)}
        {row(130, true)}
      </svg>
    </Figure>
  );
}

/** Section 5 — normal pattern versus traffic that does not fit */
function NormalVsOdd() {
  const normal = ["GET", "200", "GET", "200", "GET", "200", "GET", "200"];
  const odd = ["GET", "404", "GET", "404", "GET", "404", "GET", "404"];
  const lane = (y: number, items: string[], t: string, bad: boolean) => (
    <g>
      <text className="lbl" x="14" y={y + 21} style={{ fontSize: 13 }}>{t}</text>
      {items.map((m, i) => {
        const req = m === "GET";
        const fill = req ? "#eef2fd" : bad ? "#fee2e2" : "#dcfce7";
        const st = req ? "#1d4ed8" : bad ? "#dc2626" : "#16a34a";
        return (
          <g key={i}>
            <rect x={170 + i * 62} y={y} width="56" height="32" rx="7" fill={fill} stroke={st} strokeWidth="1.3" />
            <text x={198 + i * 62} y={y + 21} textAnchor="middle" fontSize="12.5" fontWeight="800" fill={st} fontFamily={MONO}>{m}</text>
          </g>
        );
      })}
    </g>
  );
  return (
    <Figure n={9} title="Knowing the normal pattern makes the odd one stand out">
      <svg viewBox="0 0 700 160" className="tc-d-svg" role="img" aria-label="Normal traffic: requests answered with 200 OK. Suspicious traffic: one unknown laptop asking for page after page that does not exist, getting 404 every time">
        {lane(14, normal, "Normal visitor", false)}
        {lane(78, odd, "Unknown laptop", true)}
        <text className="sub" x="170" y="140" style={{ fill: "#b4323a", fontWeight: 700 }}>Every request is well formed, but page after missing page is worth a look.</text>
      </svg>
    </Figure>
  );
}

export default function ProtocolConceptScreen({
  topicId = "2-2",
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
            <div className="tc-pill"><i />Technical concept · Topic 2.2</div>
            <h1 className="disp tc-h1">
              Why networks need <span className="grad">agreed rules</span>
            </h1>
            <p className="tc-lead">
              <b>Protocols: the shared language every device speaks.</b> Being connected means two devices can reach each other. Following the same protocol means they can understand each other.
            </p>
            <ul className="tc-meta">
              <li><Icon name="ic-clock" size={15} />8 min read</li>
              <li><Icon name="ic-list" size={15} />5 sections</li>
              <li><Icon name="ic-flask" size={15} />2 interactive labs</li>
              <li><Icon name="ic-layers" size={15} />Beginner</li>
            </ul>
            <div className="tc-quote">
              <img src="/bird-mascot.jpg" alt="CyberThulir mascot" />
              <span>&ldquo;That set of agreed rules has a name. It&rsquo;s called a protocol.&rdquo;</span>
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
                In the previous topic you saw that data crosses a network as packets, each with a header and a payload. But a packet is only useful if the device that receives it knows how to read it and what to do next.
              </p>
              <p className="tc-p">
                That is the job of a <b className="tc-em">protocol</b>: a set of agreed rules that tells devices how to start, carry out, and end a conversation. Two people need a shared language and some manners to talk: they greet each other, take turns, and ask again if they did not hear. Devices need the same thing. Your browser and a web server follow one protocol (HTTP). Sending email follows another (SMTP).
              </p>
              <Manners />
              <TermCard tone="blue" icon="ic-book" t="Protocol" b="An agreed set of rules for how devices communicate." />
            </section>

            <section className="tc-sec" id="same">
              <Head id="same" />
              <p className="tc-p">
                Devices are built by different makers, run different software and sit in different countries. They have never met, yet they must understand each other every time you open a page.
              </p>
              <PointList
                items={[
                  { icon: "ic-msg", h: "Without shared rules, data is noise", b: "A receiver that does not know the layout of a message sees only a stream of bits it cannot interpret." },
                  { icon: "ic-book", h: "Standards give everyone the same rulebook", b: "Most internet protocols are written down as public standards, so any maker can build a device that follows them." },
                  { icon: "ic-zap", h: "A mismatch breaks the conversation", b: "If one side expects one layout or order and the other sends something different, the connection fails, or the data is garbled." },
                ]}
              />
              <MatchingRules />
              <Interop />
              <div className="tc-two">
                <TermCard tone="violet" icon="ic-book" t="Standard" b="A published rulebook that every maker can follow." />
                <TermCard tone="teal" icon="ic-users" t="Interoperability" b="The ability of different devices to work together because they follow the same standards." ex={<><b>e.g.</b> an Android phone loading a page from a Linux server</>} />
              </div>
            </section>

            <section className="tc-sec" id="defines">
              <Head id="defines" />
              <p className="tc-p">A protocol usually defines three things.</p>
              <ThreeRules />
              <div className="tc-two tc-players">
                <TermCard tone="blue" icon="ic-grid" t="Format" b="How a message is laid out: who it is for, what type it is, and what it contains." ex={<><b>e.g.</b> a web request starts with an action such as <code className="tc-code">GET</code> and the page being asked for</>} />
                <TermCard tone="violet" icon="ic-replay" t="Order and timing" b="Who speaks first, how the other side replies, and how the conversation ends." ex={<><b>e.g.</b> ask, then answer, then show the result</>} />
                <TermCard tone="amber" icon="ic-bug" t="Error handling" b="What to do when something goes wrong, such as a lost message or a missing page." ex={<><b>e.g.</b> <code className="tc-code">404 Not Found</code> tells the browser the page does not exist</>} />
              </div>
              <RequestTimeline />
              <p className="tc-p">The layout of each message is the format, the back-and-forth is the order, and the 404 reply is error handling.</p>
              <OrderLab />
            </section>

            <section className="tc-sec" id="jobs">
              <Head id="jobs" />
              <p className="tc-p">
                No single protocol does everything. Each has one job, and they work together. Here, you only need to recognise the names and what each one is for. The details come in later topics.
              </p>
              <DataTable
                head={["Job", "Protocol", "In one line"]}
                mono={[1]}
                rows={[
                  ["Addressing and delivery", "IP", "Gets packets to the right device"],
                  ["How data is sent", "TCP / UDP", "Reliable delivery, or fast delivery with no guarantee"],
                  ["Handing out addresses", "DHCP", "Gives a new device its address"],
                  ["Names to addresses", "DNS", "Finds the address behind a name"],
                  ["Web pages", "HTTP / HTTPS", "Loads websites, either unprotected or protected"],
                ]}
              />
              <TeamWork />
              <p className="tc-p">
                Remember the <b>Protocol</b> field in the packet header from the previous topic (<code className="tc-code">6</code> = TCP, <code className="tc-code">17</code> = UDP)? That number names the next protocol in line, so the receiver knows which rules to use for the payload.
              </p>
              <ProtocolField />
              <MatchLab />
            </section>

            <section className="tc-sec" id="security">
              <Head id="security" />
              <PointList
                items={[
                  { icon: "ic-shield", h: "Following the rules does not make traffic safe", b: "A protocol defines how to communicate, not whether the other side is honest. Many older protocols were designed when networks were small and trusted, so they believe any request that is correctly formatted." },
                  { icon: "ic-eye", h: "Some protocols send data as plain text", b: "Anyone on the path can read it. Plain HTTP is one example, and HTTPS adds protection. Attackers often work within the rules, so harmful requests can look normal. You will meet common attacks in upcoming topics." },
                  { icon: "ic-search", h: "Normal behaviour makes abnormal behaviour visible", b: "Because every protocol has an expected format and order, analysts can spot traffic that does not fit. You will practise this in an upcoming topic." },
                ]}
              />
              <PlainVsProtected />
              <NormalVsOdd />
            </section>

            <Takeaway>
              A protocol is a shared set of rules for communication. It defines the format of messages, the order of the conversation, and what to do when something goes wrong. Following the rules makes communication possible, but it does not make it safe.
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
