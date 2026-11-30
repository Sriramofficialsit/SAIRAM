"use client";

import { SimulationLog } from "../../shared/simulationFeedback";
import { SpeedControl, usePlaybackClock } from "../../shared/playbackSpeed";
import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { stageHref } from "@/lib/learn";
import type { TopicScreenProps } from "@/components/courses/networking/shared/topicScreen";
import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import "./visualize31.css";
import "../../visualize-actions.css";

/* --- The World: Network Map Configuration (Exact HTML match) --- */
interface NodeDef {
  x: number;
  y: number;
  lv: number;
  n: string;
  ic: string;
  k: "p" | "s" | "o" | "v" | "x";
  fw?: number;
  risk?: number;
}

const ND: Record<string, NodeDef> = {
  phone: { x: 225, y: 700, lv: 0, n: "Phone", ic: "phone", k: "p" },
  buds: { x: 95, y: 700, lv: 0, n: "Earbuds", ic: "buds", k: "p" },
  laptop: { x: 160, y: 645, lv: 0, n: "Your laptop", ic: "laptop", k: "p" },
  stranger: { x: 330, y: 690, lv: 0, n: "Unknown device", ic: "phone", k: "x", risk: 1 },
  sw: { x: 300, y: 540, lv: 1, n: "Switch", ic: "switch", k: "s" },
  printer: { x: 405, y: 720, lv: 1, n: "Printer", ic: "printer", k: "s" },
  portal: { x: 140, y: 515, lv: 1, n: "Staff portal", ic: "server", k: "s" },
  intruder: { x: 410, y: 480, lv: 1, n: "Intruder", ic: "laptop", k: "x", risk: 1 },
  router: { x: 480, y: 610, lv: 1, n: "Office router", ic: "router", k: "s", fw: 1 },
  hlap: { x: 110, y: 340, lv: 2, n: "Home laptop", ic: "laptop", k: "p" },
  hrouter: { x: 300, y: 340, lv: 2, n: "Home router", ic: "router", k: "p" },
  isp: { x: 720, y: 530, lv: 2, n: "ISP", ic: "tower", k: "v" },
  srouter: { x: 600, y: 345, lv: 2, n: "Shop router", ic: "router", k: "o" },
  sprinter: { x: 770, y: 370, lv: 2, n: "Shop printer", ic: "printer", k: "o" },
  neta: { x: 1030, y: 160, lv: 3, n: "Network A", ic: "cloud", k: "v" },
  netb: { x: 1260, y: 160, lv: 3, n: "Network B", ic: "cloud", k: "v" },
  telco: { x: 1040, y: 700, lv: 3, n: "Telecom provider", ic: "tower", k: "v" },
  orouter: { x: 1200, y: 620, lv: 3, n: "Branch router", ic: "router", k: "s" },
  oserver: { x: 1330, y: 700, lv: 3, n: "Branch server", ic: "server", k: "s" },
  web: { x: 1500, y: 520, lv: 3, n: "Website server", ic: "server", k: "o" },
  attacker: { x: 1500, y: 120, lv: 3, n: "Attacker", ic: "laptop", k: "x", risk: 1 },
};

const RINGS = [
  { x: 16, y: 226, w: 884, h: 560, o: "v", t: "City · MAN" },
  { x: 930, y: 40, w: 440, h: 240, o: "v", t: "Internet · many networks", r: 110 },
  { x: 1150, y: 420, w: 434, h: 366, o: "n", t: "Another country" },
  { x: 48, y: 262, w: 252, h: 140, o: "p", t: "Home" },
  { x: 600, y: 262, w: 280, h: 168, o: "o", t: "Print shop · LAN" },
  { x: 32, y: 430, w: 448, h: 340, o: "s", t: "Office · LAN" },
  { x: 48, y: 600, w: 222, h: 160, o: "p", t: "Your desk · PAN" },
  { x: 1200, y: 520, w: 230, h: 250, o: "s", t: "Branch office · LAN" },
];

const LINKS: [string, string, number?][] = [
  ["phone", "buds", 1],
  ["laptop", "sw", 1],
  ["sw", "printer"],
  ["sw", "portal"],
  ["sw", "router"],
  ["hlap", "hrouter", 1],
  ["hrouter", "isp"],
  ["router", "isp"],
  ["router", "srouter"],
  ["srouter", "sprinter"],
  ["isp", "neta"],
  ["neta", "netb"],
  ["netb", "web"],
  ["router", "telco"],
  ["telco", "orouter"],
  ["orouter", "oserver"],
  ["stranger", "phone", 1],
  ["intruder", "sw", 1],
  ["attacker", "netb"],
];

const FR = [
  [0, 500, 600, 300],
  [0, 400, 800, 400],
  [0, 200, 1200, 600],
  [0, 0, 1600, 800],
];
const FW = [600, 800, 1200, 1600];

const IC: Record<string, string> = {
  phone: '<rect class="vz31-ic" x="-6" y="-11" width="12" height="22" rx="2.5"/><path class="vz31-ic" d="M-2 7h4"/>',
  buds: '<circle class="vz31-ic" cx="-6" cy="-4" r="4.5"/><circle class="vz31-ic" cx="6" cy="-4" r="4.5"/><path class="vz31-ic" d="M-6 0.5v9M6 0.5v9"/>',
  laptop: '<rect class="vz31-ic" x="-10" y="-9" width="20" height="13" rx="2"/><path class="vz31-ic" d="M-14 8h28"/>',
  switch: '<rect class="vz31-ic" x="-13" y="-7" width="26" height="14" rx="3"/><path class="vz31-ic" d="M-7 0h.1M-2.3 0h.1M2.3 0h.1M7 0h.1"/>',
  router: '<g transform="scale(.72)"><circle class="vz31-ic" r="5"/><path class="vz31-ic" d="M0 -8v-12M-4 -16l4 -4 4 4M0 8v12M-4 16l4 4 4 -4M-8 0h-12M-16 -4l-4 4 4 4M8 0h12M16 -4l4 4 -4 4"/></g>',
  server: '<g transform="scale(.72)"><rect class="vz31-ic" x="-16" y="-20" width="32" height="12" rx="3"/><rect class="vz31-ic" x="-16" y="-4" width="32" height="12" rx="3"/><rect class="vz31-ic" x="-16" y="12" width="32" height="12" rx="3"/><path class="vz31-ic" d="M-9 -14h.1M-9 2h.1M-9 18h.1"/></g>',
  printer: '<rect class="vz31-ic" x="-7" y="-12" width="14" height="7"/><rect class="vz31-ic" x="-12" y="-5" width="24" height="10" rx="2"/><rect class="vz31-ic" x="-7" y="2" width="14" height="9"/>',
  cloud: '<path class="vz31-ic" d="M-9 7a6 6 0 0 1 0-12a8 8 0 0 1 15-1a6 6 0 0 1 3 13z"/>',
  tower: '<circle class="vz31-ic" cy="-6" r="2.5"/><path class="vz31-ic" d="M0 -3L-6 12M0 -3L6 12M-4 6h8M-8 -12a9 9 0 0 0 0 12M8 -12a9 9 0 0 1 0 12"/>',
};

interface Seg {
  net: string;
  link: string;
  own: string;
  d: number;
  dur: number;
  ext?: boolean;
  enc?: boolean;
  pan?: boolean;
}

function S(net: string, link: string, own: string, d: number, dur: number, f: { ext?: boolean; enc?: boolean; pan?: boolean } = {}): Seg {
  return { net, link, own, d, dur, ext: !!f.ext, enc: !!f.enc, pan: !!f.pan };
}

function fd(m: number): string {
  if (m < 1000) return Math.round(m) + " m";
  const k = m / 1000;
  return (k < 10 ? k.toFixed(1).replace(/\.0$/, "") : Math.round(k).toLocaleString("en-US")) + " km";
}

function rtt(m: number): string {
  const ms = m / 1e5;
  return ms < 0.01 ? "under 0.01 ms" : (ms < 1 ? ms.toFixed(2) : ms < 10 ? ms.toFixed(1) : Math.round(ms)) + " ms";
}

function pct(m: number): number {
  return Math.max(0, Math.min(100, (Math.log10(Math.max(1, m)) / 7) * 100));
}

function ease(f: number): number {
  return f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
}

const NS = "http://www.w3.org/2000/svg";
function sv(t: string, a: Record<string, string | number>, p?: SVGElement | null): SVGElement {
  const e = document.createElementNS(NS, t);
  for (const k in a) e.setAttribute(k, String(a[k]));
  if (p) p.appendChild(e);
  return e;
}

export function VisualizeScreen31({ topicId, continueHref, tracker }: TopicScreenProps) {
  const clock = usePlaybackClock();
  const [sc, setSc] = useState<"pan" | "lan" | "man" | "wan" | "intra" | "net">("wan");
  const [acc, setAcc] = useState<"studio" | "vpn" | "none">("studio");
  const [vpn, setVpn] = useState(false);
  const [risk, setRisk] = useState(false);

  // Guided task milestones
  const [done, setDone] = useState<[boolean, boolean, boolean, boolean]>([false, false, false, false]);
  const runsRef = useRef<Record<string, boolean>>({});

  // SVG references
  const svgRef = useRef<SVGSVGElement | null>(null);
  const domRef = useRef<{
    rings: { r: (typeof RINGS)[number]; g: SVGElement; t: SVGElement }[];
    links: { a: string; b: string; w?: number; e: SVGElement; on?: boolean; gh?: boolean }[];
    nodes: Record<string, { n: NodeDef; e: SVGElement; lbl: SVGElement; op?: number }>;
    pks: SVGGElement | null;
    bubs: SVGGElement | null;
    rip: SVGCircleElement[];
  }>({
    rings: [],
    links: [],
    nodes: {},
    pks: null,
    bubs: null,
    rip: [],
  });

  const tokRef = useRef(0);
  const t0Ref = useRef(0);
  const lastTRef = useRef(0);
  const vbRef = useRef<[number, number, number, number]>([0, 0, 1600, 800]);
  const animRef = useRef<number | null>(null);

  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const [simStatus, setSimStatus] = useState<"Ready" | "Sending" | "Arrived" | "Paused">("Ready");
  const togglePause = () => {
    setPaused((p) => {
      const next = !p;
      pausedRef.current = next;
      setSimStatus(next ? "Paused" : "Sending");
      return next;
    });
  };

  // States for UI sidecards and headers
  const [statusPill, setStatusPill] = useState("");
  const [banner, setBanner] = useState<{ title: string; desc: string; kind?: "warn" | "bad" | "ok" }>({
    title: "Preview",
    desc: "Press Send to run the packet and count it toward your tasks.",
    kind: "ok",
  });
  const [tipText, setTipText] = useState("");
  const [reachNote, setReachNote] = useState("");
  const [routeNodes, setRouteNodes] = useState<{ name: string; state: "todo" | "ok" | "cur" | "bad" }[]>([]);
  const [hopBadge, setHopBadge] = useState("HOP 1 OF 1");
  const [hopFields, setHopFields] = useState<{ label: string; val: string; kind?: string; wide?: boolean }[]>([]);
  const [reachVal, setReachVal] = useState("1 m");
  const [reachSub, setReachSub] = useState("so far");
  const [reachMarkerLeft, setReachMarkerLeft] = useState(0);
  const [activeBand, setActiveBand] = useState("");

  const allDone = done[0] && done[1] && done[2] && done[3];

  // Credit completed run
  const credit = useCallback((scenario: string, access: string, isVpn: boolean, isRisk: boolean) => {
    const key = scenario === "intra" ? `intra:${access}` : scenario;
    runsRef.current[key] = true;
    if (scenario === "wan" && isRisk && isVpn) {
      runsRef.current.wan_risk_vpn = true;
    }

    setDone((prev) => {
      const next: [boolean, boolean, boolean, boolean] = [...prev];
      if (runsRef.current.pan && runsRef.current.lan) next[0] = true;
      if (runsRef.current.man && runsRef.current.wan) next[1] = true;
      if (runsRef.current["intra:vpn"] && runsRef.current["intra:none"]) next[2] = true;
      if (runsRef.current.wan_risk_vpn) next[3] = true;
      return next;
    });
  }, []);

  // Parent postMessage & CustomEvent support
  const emit = useCallback((type: "next" | "close") => {
    const m = {
      source: "cyberthulir-viz",
      topic: "3.1",
      type,
      xp: allDone ? 40 : 0,
    };
    try {
      if (typeof window !== "undefined" && window.parent !== window) {
        const o = (window.location.ancestorOrigins && window.location.ancestorOrigins[0]) || (document.referrer ? new URL(document.referrer).origin : "*");
        window.parent.postMessage(m, o);
      }
    } catch {
      // Ignored for origin mismatch
    }
    if (typeof document !== "undefined") {
      document.dispatchEvent(new CustomEvent("viz:" + type, { detail: m }));
    }
  }, [allDone]);

  // Construct Scenario Data (Exact HTML match)
  const getScenario = useCallback(() => {
    const LI = "Your company";
    let path: string[] = [];
    let label = "MSG";
    let dist = 1;
    let type = "PAN";
    let segs: Seg[] = [];
    let ghosts: { path: string[]; durs: number[]; t0: number; label: string; block?: boolean }[] = [];
    let bubs: [string | [number, number], string, "ok" | "warn" | "bad", string | number, number?, number?][] = [];
    let end: [string, string, ("ok" | "warn" | "bad")?] = ["Completed", "Packet arrived."];
    let tip = "";
    let rip: { from: string; t0: number; dur: number } | null = null;
    let start = 500;
    let block = false;
    let minLv: number | undefined;
    let show: string[] | undefined;

    if (sc === "pan") {
      path = ["phone", "buds"];
      label = "SONG";
      dist = 1;
      type = "PAN";
      segs = [S("PAN", "Bluetooth", "You", 1, 1900, { pan: true })];
      bubs.push(["buds", "Song playing, about 1 m away", "ok", "main"]);
      end = ["Stayed on your desk", "Bluetooth carried the song about 1 m. A PAN covers about 10 m around one person.", "ok"];
      if (risk) {
        ghosts.push({ path: ["stranger", "phone"], durs: [1600], t0: 1000, label: "PAIR" });
        bubs.push(["stranger", "Pair request to your phone", "warn", 1000, 1700]);
        end = ["Pairing attempt", "A nearby device tried to pair with your phone. Turn off discoverable mode when you are not pairing.", "warn"];
      }
      tip = "A PAN is named by its reach: devices around one person, about 10 m or less. It is simple and low-power, which suits small battery devices.";
    } else if (sc === "lan") {
      path = ["laptop", "sw", "printer"];
      label = "PRINT";
      dist = 20;
      type = "LAN";
      segs = [S("LAN", "Wi-Fi", LI, 8, 1200), S("LAN", "Ethernet", LI, 20, 1100)];
      bubs.push(["printer", "Printed. It never left the office", "ok", "main"]);
      end = ["Stayed inside the office", "Wi-Fi and Ethernet, one owner, and a round trip under 0.01 ms. The router was never needed.", "ok"];
      if (risk) {
        rip = { from: "laptop", t0: 300, dur: 1500 };
        start = 2000;
        minLv = 1;
        show = ["intruder"];
        bubs.push(["laptop", "Broadcast: where is the printer?", "warn", 300, 1500]);
        bubs.push(["intruder", "Intruder hears the broadcast", "bad", 1250]);
        end = ["Broadcast overheard", "Anyone who gets inside a LAN can see its broadcast traffic. Guard who can join the network.", "bad"];
      }
      tip = "One site, one owner. The switch links devices inside the office. The router is the door to everything outside.";
    } else if (sc === "man") {
      path = ["laptop", "sw", "router", "srouter", "sprinter"];
      label = "PRINT";
      dist = 25000;
      type = "MAN";
      segs = [
        S("LAN", "Wi-Fi", LI, 8, 1100),
        S("LAN", "Ethernet", LI, 15, 1000),
        S("MAN", "City fibre", "City fibre provider", 25000, 2000, { ext: true }),
        S("LAN", "Ethernet", "Print shop", 25010, 1000),
      ];
      bubs.push(["sprinter", "Arrived across town", "ok", "main"]);
      end = ["Crossed the city", "City fibre run by a provider joined two LANs about 25 km apart.", "ok"];
      if (risk) {
        bubs.push([[540, 470], "On fibre the company does not own", "warn", "main:2", 2600]);
        end = ["Left the company’s control", "From the router onwards, the poster crossed fibre that belongs to a provider.", "warn"];
      }
      tip = "A MAN joins several LANs in one city, usually 5 to 50 km across. A provider or city authority often owns the fibre.";
    } else if (sc === "wan") {
      path = ["laptop", "sw", "router", "telco", "orouter", "oserver"];
      label = "SYNC";
      dist = 5000000;
      type = "WAN";
      const lk = vpn ? "VPN over the internet" : "Leased line";
      segs = [
        S("LAN", "Wi-Fi", LI, 8, 1100),
        S("LAN", "Ethernet", LI, 15, 1000),
        S("WAN", lk, "Telecom provider", 2500000, 2400, { ext: true, enc: vpn }),
        S("WAN", lk, "Telecom provider", 5000000, 1800, { ext: true, enc: vpn }),
        S("LAN", "Ethernet", LI, 5000010, 1000),
      ];
      bubs.push(["oserver", "Synced with the branch office", "ok", "main"]);
      end = ["Joined two offices", "A WAN linked the company’s two LANs about 5,000 km apart, over links it does not own.", "ok"];
      if (risk) {
        if (vpn) {
          bubs.push(["telco", "Encrypted: the provider sees scrambled data", "ok", "main:3", 3400]);
          end = ["Protected over the long link", "The VPN encrypted the files before they left the office, so the provider’s links carried only scrambled data.", "ok"];
        } else {
          bubs.push(["telco", "Not encrypted on the provider’s link", "bad", "main:3", 3400]);
          end = ["Sent without encryption", "The files crossed links that belong to another company. Switch the WAN link to VPN.", "warn"];
        }
      }
      tip = "A WAN joins far-apart LANs of one organisation. It is not the internet, though it can run over the internet using a VPN.";
    } else if (sc === "intra") {
      label = "PORTAL";
      type = "Intranet";
      if (acc === "studio") {
        path = ["laptop", "sw", "portal"];
        dist = 15;
        segs = [S("LAN", "Wi-Fi", LI, 8, 1100), S("LAN", "Ethernet", LI, 15, 1100)];
        bubs.push(["portal", "Staff portal opened", "ok", "main"]);
        end = ["Inside the intranet", "The laptop is on the office network, so the staff-only portal opens.", "ok"];
      } else {
        path = ["hlap", "hrouter", "isp", "router"];
        dist = 8000;
        const e = acc === "vpn";
        segs = [
          S("LAN", "Wi-Fi", "You", 5, 1000, { enc: e }),
          S("Internet", "Broadband", "ISP", 3000, 1300, { ext: true, enc: e }),
          S("Internet", "Internet", "ISP and other networks", 8000, 1400, { ext: true, enc: e }),
        ];
        if (e) {
          path = path.concat(["sw", "portal"]);
          segs.push(S("LAN", "Ethernet", LI, 8008, 900), S("LAN", "Ethernet", LI, 8015, 900));
          bubs.push(["router", "VPN login accepted", "ok", "main:3", 1900]);
          bubs.push(["portal", "Staff portal opened", "ok", "main"]);
          end = ["Let in through the VPN", "The same portal, now from across the city. Its size did not change. Only who was let in mattered.", "ok"];
        } else {
          block = true;
          bubs.push(["router", "Blocked: not on the office network", "bad", "main"]);
          end = ["Kept out", "The portal is private. Without the VPN, the office firewall turns the request away at the edge.", "warn"];
        }
      }
      if (risk) {
        ghosts.push({
          path: ["attacker", "netb", "neta", "isp", "router", "sw", "portal"],
          durs: [900, 900, 900, 900, 900, 900],
          t0: 1400,
          label: "REQ",
        });
        bubs.push([[190, 630], "Firewall hole: portal reachable from the internet", "bad", "g0", 0, 1]);
        end = ["Portal exposed", "A firewall mistake let a stranger reach the private portal. An intranet is private only while access is controlled.", "bad"];
      }
      tip = "An intranet is named by who may use it, not by its size. It stays the same portal whether you are at your desk or across the city.";
    } else {
      path = ["laptop", "sw", "router", "isp", "neta", "netb", "web"];
      label = "PAGE";
      dist = 5000000;
      type = "Internet";
      segs = [
        S("LAN", "Wi-Fi", LI, 8, 1100),
        S("LAN", "Ethernet", LI, 15, 1000),
        S("Internet", "Broadband", "ISP", 3000, 1300, { ext: true }),
        S("Internet", "Fibre", "Network A", 1500000, 1400, { ext: true }),
        S("Internet", "Fibre", "Network B", 4000000, 1400, { ext: true }),
        S("Internet", "Fibre", "Website host", 5000000, 1200, { ext: true }),
      ];
      bubs.push(["web", "Page delivered", "ok", "main"]);
      end = ["Crossed many networks", "No single owner. The request passed through networks run by different companies.", "ok"];
      if (risk) {
        ghosts.push({
          path: ["attacker", "netb", "neta", "isp", "router"],
          durs: [900, 900, 900, 900],
          t0: 2200,
          label: "REQ",
          block: true,
        });
        bubs.push(["router", "Firewall drops the uninvited request", "ok", "g0"]);
        end = ["Edge defended", "The internet is open to everyone, attackers included. The office firewall dropped the request at the edge.", "ok"];
      }
      tip = "The internet is the network of networks, and no one owns all of it. The website is one service running on it, like email and video calls.";
    }

    return {
      path,
      label,
      dist,
      type,
      segs,
      ghosts,
      bubs,
      end,
      tip,
      rip,
      start,
      block,
      minLv,
      show,
    };
  }, [sc, acc, vpn, risk]);

  // Draw Static Map Elements Once (Exact HTML match)
  const drawMap = useCallback(() => {
    if (!svgRef.current) return;
    const svg = svgRef.current;

    const gRings = svg.querySelector<SVGGElement>("#vz31-rings");
    const gLinks = svg.querySelector<SVGGElement>("#vz31-links");
    const gNodes = svg.querySelector<SVGGElement>("#vz31-nodes");
    if (!gRings || !gLinks || !gNodes) return;

    gRings.innerHTML = "";
    domRef.current.rings = [];
    RINGS.forEach((r) => {
      const e = sv("g", { class: "vz31-rg " + r.o }, gRings);
      sv("rect", { x: r.x, y: r.y, width: r.w, height: r.h, rx: r.r || 26 }, e);
      const t = sv("text", {}, e);
      t.textContent = r.t;
      domRef.current.rings.push({ r, g: e, t });
    });

    gLinks.innerHTML = "";
    domRef.current.links = [];
    LINKS.forEach((l) => {
      const a = ND[l[0]];
      const b = ND[l[1]];
      const e = sv(
        "line",
        {
          x1: a.x,
          y1: a.y,
          x2: b.x,
          y2: b.y,
          class: "vz31-lk" + (l[2] ? " w" : ""),
          "vector-effect": "non-scaling-stroke",
        },
        gLinks
      );
      domRef.current.links.push({ a: l[0], b: l[1], w: l[2], e });
    });

    gNodes.innerHTML = "";
    domRef.current.nodes = {};
    Object.keys(ND).forEach((id) => {
      const n = ND[id];
      const e = sv("g", { class: "vz31-nd " + n.k }, gNodes);
      e.innerHTML =
        '<circle class="ring" r="22"/><circle class="body" r="22"/>' +
        IC[n.ic] +
        (n.fw
          ? '<g class="vz31-fw" transform="translate(17 -17)"><title>Firewall</title><circle r="8"/><path d="M0-4.5L4-3v2.6c0 2.6-2 4.3-4 5.2c-2-.9-4-2.6-4-5.2V-3z"/></g>'
          : "") +
        '<text class="vz31-nname" y="38"></text>';
      const lbl = e.querySelector<SVGTextElement>("text")!;
      lbl.textContent = n.n;
      domRef.current.nodes[id] = { n, e, lbl };
    });
  }, []);

  // Run Simulation Loop (Exact HTML match)
  const startSimulation = useCallback(
    (isAuto: boolean) => {
      const t = ++tokRef.current;
      lastTRef.current = 0;
      t0Ref.current = clock.now();
      pausedRef.current = false;
      setPaused(false);
      setSimStatus(isAuto ? "Ready" : "Sending");

      const O = getScenario();
      const RM = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      // Build tracks
      let curT = O.start;
      const times = [curT];
      O.segs.forEach((s) => {
        curT += s.dur;
        times.push(curT);
      });

      const tracks: {
        path: string[];
        times: number[];
        label: string;
        block: boolean;
        main?: boolean;
        ghost?: boolean;
        segs: Seg[];
        end: number;
        e?: SVGElement;
      }[] = [
          {
            path: O.path,
            times,
            label: O.label,
            block: O.block,
            main: true,
            segs: O.segs,
            end: times[times.length - 1],
          },
        ];

      O.ghosts.forEach((gh) => {
        let gt = gh.t0;
        const gtimes = [gt];
        gh.durs.forEach((d) => {
          gt += d;
          gtimes.push(gt);
        });
        tracks.push({
          path: gh.path,
          times: gtimes,
          label: gh.label,
          block: !!gh.block,
          ghost: true,
          segs: [],
          end: gtimes[gtimes.length - 1],
        });
      });

      let tEnd = 0;
      tracks.forEach((k) => {
        tEnd = Math.max(tEnd, k.end + (k.block ? 900 : 0));
      });

      // Prepare speech bubbles
      const bubs = O.bubs.map((b) => {
        const w = b[3];
        let bt0 = 0;
        if (w === "main") bt0 = tracks[0].end;
        else if (w === "g0") bt0 = tracks[1]?.end || 0;
        else if (typeof w === "string") bt0 = tracks[0].times[+w.split(":")[1]];
        else bt0 = w;
        return {
          a: b[0],
          txt: b[1],
          kind: b[2],
          t0: bt0,
          t1: b[4] ? bt0 + b[4] : 1e12,
          below: !!b[5],
          e: null as SVGElement | null,
          r: null as SVGElement | null,
          t: null as SVGElement | null,
          w: 0,
        };
      });

      bubs.forEach((b) => {
        if (b.t1 === 1e12) tEnd = Math.max(tEnd, b.t0 + 600);
      });

      // DOM SVG Packets
      const pg = svgRef.current?.querySelector<SVGGElement>("#vz31-pks");
      if (pg) {
        pg.innerHTML = "";
        tracks.forEach((k) => {
          const e = sv("g", { class: "vz31-pk" + (k.ghost ? " gh" : "") }, pg);
          const w = 16 + k.label.length * 7.4;
          sv("rect", { x: -w / 2, y: -12, width: w, height: 24, rx: 8 }, e);
          const tx = sv("text", {}, e);
          tx.textContent = k.label;
          const l = sv("g", { class: "vz31-lock", transform: "translate(" + w / 2 + " -11)" }, e);
          sv("circle", { r: 8 }, l);
          sv("rect", { x: -3.5, y: -1, width: 7, height: 5, rx: 1 }, l);
          sv("path", { d: "M-2-1v-2a2 2 0 0 1 4 0v2" }, l);
          const bdg = sv("g", { class: "vz31-bdg", transform: "translate(" + w / 2 + " -11)" }, e);
          sv("circle", { r: 8 }, bdg);
          const bt = sv("text", { "text-anchor": "middle", "dominant-baseline": "central" }, bdg);
          bt.textContent = "✕";
          e.style.display = "none";
          k.e = e;
        });
      }

      // DOM SVG Active links
      const act: Record<string, string> = {};
      tracks.forEach((k) => {
        k.path.forEach((p) => {
          act[p] = k.ghost ? act[p] || "g" : "m";
        });
      });
      (O.show || []).forEach((p) => {
        act[p] = act[p] || "g";
      });

      domRef.current.links.forEach((l) => {
        let on = false;
        let gh = false;
        tracks.forEach((k) => {
          for (let i = 0; i < k.path.length - 1; i++) {
            const a = k.path[i];
            const b = k.path[i + 1];
            if ((a === l.a && b === l.b) || (a === l.b && b === l.a)) {
              if (k.ghost) gh = true;
              else on = true;
            }
          }
        });
        l.on = on;
        l.gh = gh && !on;
        l.e.setAttribute("class", "vz31-lk" + (l.w ? " w" : "") + (on ? " on" : l.gh ? " gh" : ""));
      });

      // DOM SVG Ripple
      const ripGroup = svgRef.current?.querySelector<SVGGElement>("#vz31-ripple");
      if (ripGroup) {
        ripGroup.innerHTML = "";
        if (O.rip) {
          domRef.current.rip = [
            sv("circle", { class: "vz31-rip", cx: ND[O.rip.from].x, cy: ND[O.rip.from].y, r: 0 }, ripGroup) as SVGCircleElement,
            sv("circle", { class: "vz31-rip", cx: ND[O.rip.from].x, cy: ND[O.rip.from].y, r: 0 }, ripGroup) as SVGCircleElement,
          ];
        } else {
          domRef.current.rip = [];
        }
      }

      // DOM SVG Bubbles
      const bubGroup = svgRef.current?.querySelector<SVGGElement>("#vz31-bubs");
      if (bubGroup) {
        bubGroup.innerHTML = "";
        bubs.forEach((b) => {
          b.e = sv("g", { class: "vz31-bub " + b.kind }, bubGroup);
          b.r = sv("rect", { y: -14, height: 28, rx: 14 }, b.e);
          b.t = sv("text", { y: 1 }, b.e);
          b.t.textContent = b.txt;
          b.w = Math.max(120, b.txt.length * 6.9 + 28);
          b.r.setAttribute("x", String(-b.w / 2));
          b.r.setAttribute("width", String(b.w));
          b.e.style.display = "none";
        });
      }

      // Update state for top bar, banner and tip
      setStatusPill(`${O.type.toUpperCase()} · ABOUT ${fd(O.dist).toUpperCase()} · MIN ROUND TRIP ${rtt(O.dist).toUpperCase()}`);
      setTipText(O.tip);
      setReachNote(
        sc === "intra" || sc === "net"
          ? "Intranet and internet are named by who may use them, not by how far they reach. The bar still shows the distance."
          : "Round trip counts distance only, at about 200 km per millisecond in fibre. Real delay is higher. The animation is slowed down."
      );
      setBanner({
        title: isAuto ? "Preview" : "Sending",
        desc: isAuto ? "Press Send to run it and count it toward your tasks." : "Watch the packet leave your side and cross each network.",
        kind: "ok",
      });

      const where = (k: (typeof tracks)[0], now: number) => {
        const n = k.times.length;
        if (now < k.times[0]) return { st: "wait", i: 0, f: 0 };
        for (let i = 0; i < n - 1; i++) {
          if (now < k.times[i + 1]) {
            return { st: "go", i, f: (now - k.times[i]) / (k.times[i + 1] - k.times[i]) };
          }
        }
        return { st: "end", i: n - 2, f: 1 };
      };

      let ended = false;

      // 60fps render loop
      const render = (now: number, dt: number) => {
        // Camera: zoom out to the widest ring reached
        let lv = O.minLv || 0;
        tracks.forEach((k) => {
          const w = where(k, now);
          if (k.ghost && w.st === "wait") return;
          const last = w.st === "end" ? k.path.length - 1 : w.i + (w.f > 0.3 ? 1 : 0);
          const limit = w.st === "wait" ? 0 : last;
          for (let j = 0; j <= limit; j++) {
            if (ND[k.path[j]]) lv = Math.max(lv, ND[k.path[j]].lv);
          }
        });

        const F = FR[lv];
        const a = RM ? 1 : 1 - Math.exp(-dt / 380);
        for (let j = 0; j < 4; j++) {
          vbRef.current[j] += (F[j] - vbRef.current[j]) * a;
        }

        if (svgRef.current) {
          svgRef.current.setAttribute("viewBox", vbRef.current.map((v) => v.toFixed(1)).join(" "));
        }

        const kk = vbRef.current[2] / 1000;
        let camL: number | undefined;
        for (let j = 0; j < 3; j++) {
          if (vbRef.current[2] <= FW[j + 1]) {
            camL = j + (vbRef.current[2] - FW[j]) / (FW[j + 1] - FW[j]);
            break;
          }
        }
        if (camL === undefined) camL = 3;
        camL = Math.max(0, camL);

        // Rings: font size scaled by kk so text looks natural at any zoom
        domRef.current.rings.forEach((q) => {
          const r = q.r;
          const fs = 13 * kk;
          const show = (r.w * 1000) / vbRef.current[2] >= r.t.length * 7.5 + 20;
          q.t.setAttribute("x", String(r.x + (r.r ? r.w / 2 : 12 * kk)));
          q.t.setAttribute("y", String(r.y + 20 * kk));
          q.t.setAttribute("font-size", String(fs));
          q.t.setAttribute("text-anchor", r.r ? "middle" : "start");
          q.t.style.display = show ? "" : "none";
        });

        // Hot arrival pulse detection
        const hot: Record<string, number> = {};
        tracks.forEach((k) => {
          k.times.forEach((tVal, i) => {
            if (now >= tVal && now < tVal + 420 && i > 0) hot[k.path[i]] = 1;
          });
        });

        // Nodes: scale by kk so they keep the same size on screen whatever the zoom!
        Object.keys(ND).forEach((id) => {
          const item = domRef.current.nodes[id];
          if (!item) return;
          const n = item.n;
          const aFlag = act[id];
          let op = 0;
          if (aFlag) op = 1;
          else if (n.risk) op = 0;
          else op = n.lv >= camL! - 1 ? 1 : Math.max(0, 1 - (camL! - 1 - n.lv) * 2);

          item.e.setAttribute("transform", `translate(${n.x} ${n.y}) scale(${kk.toFixed(3)})`);
          item.e.style.opacity = String(op);
          item.e.style.display = op < 0.02 ? "none" : "";
          item.lbl.style.display = aFlag || op > 0.6 ? "" : "none";
          item.e.setAttribute("class", `vz31-nd ${n.k}${hot[id] ? " hot" : ""}`);
          item.op = op;
        });

        // Links opacity
        domRef.current.links.forEach((l) => {
          const opA = domRef.current.nodes[l.a]?.op ?? 1;
          const opB = domRef.current.nodes[l.b]?.op ?? 1;
          let o = Math.min(opA, opB);
          if (!l.on && !l.gh && (ND[l.a].risk || ND[l.b].risk)) o = 0;
          l.e.style.opacity = String(o);
          l.e.style.display = o < 0.02 ? "none" : "";
        });

        // Broadcast Ripple
        if (O.rip && domRef.current.rip.length) {
          const rf = (now - O.rip.t0) / O.rip.dur;
          domRef.current.rip.forEach((c, idx) => {
            const f = rf - idx * 0.25;
            if (f > 0 && f < 1) {
              c.setAttribute("r", String(f * 480));
              c.style.opacity = String(1 - f);
              c.style.display = "";
            } else {
              c.style.display = "none";
            }
          });
        }

        // Packets
        const cur = where(tracks[0], now);
        tracks.forEach((k) => {
          const w = where(k, now);
          const e = k.e;
          if (!e) return;
          let cl = "vz31-pk" + (k.ghost ? " gh" : "");
          let x = 0;
          let y = 0;
          if (w.st === "wait") {
            if (now < k.times[0] - 350) {
              e.style.display = "none";
              return;
            }
            const p = ND[k.path[0]];
            x = p.x;
            y = p.y;
          } else if (w.st === "go") {
            const A = ND[k.path[w.i]];
            const B = ND[k.path[w.i + 1]];
            const f = ease(w.f);
            x = A.x + (B.x - A.x) * f;
            y = A.y + (B.y - A.y) * f;
            if (k.main && k.segs[w.i]?.enc) cl += " enc";
          } else {
            const Z = ND[k.path[k.path.length - 1]];
            if (k.block && now < k.end + 1500) {
              x = Z.x;
              y = Z.y;
              cl += " dead";
            } else {
              e.style.display = "none";
              return;
            }
          }
          e.setAttribute("transform", `translate(${x.toFixed(1)} ${(y - 30 * kk).toFixed(1)}) scale(${kk.toFixed(3)})`);
          e.setAttribute("class", cl);
          e.style.display = "";
        });

        // Bubbles collision avoidance & placement
        const used: [number, number, number][] = [];
        bubs.forEach((b) => {
          if (!b.e) return;
          if (now < b.t0 || now > b.t1) {
            b.e.style.display = "none";
            return;
          }
          const p = Array.isArray(b.a) ? { x: b.a[0], y: b.a[1] } : ND[b.a];
          const bw = b.w * kk;
          const x = Math.max(vbRef.current[0] + bw / 2 + 6 * kk, Math.min(vbRef.current[0] + vbRef.current[2] - bw / 2 - 6 * kk, p.x));
          let y = p.y + (b.below ? 66 : -70) * kk;
          used.forEach((u) => {
            if (Math.abs(u[0] - x) < (u[2] + bw) / 2 && Math.abs(u[1] - y) < 32 * kk) {
              y = u[1] - 34 * kk;
            }
          });
          y = Math.max(vbRef.current[1] + 18 * kk, y);
          used.push([x, y, bw]);
          b.e.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${kk.toFixed(3)})`);
          b.e.style.display = "";
        });

        // Route strip
        const mt = tracks[0];
        const arrived = cur.st === "wait" ? 0 : cur.st === "end" ? mt.path.length - 1 : cur.i;
        const rNodes = mt.path.map((nodeId, idx) => {
          let st: "todo" | "ok" | "cur" | "bad" = "todo";
          if (idx <= arrived && cur.st !== "wait") st = "ok";
          if (cur.st === "go" && idx === cur.i + 1) st = "cur";
          if (mt.block && cur.st === "end" && idx === mt.path.length - 1) st = "bad";
          if (cur.st === "wait" && idx === 0) st = "ok";
          return { name: ND[nodeId]?.n || nodeId, state: st };
        });
        setRouteNodes(rNodes);

        // Hop Inspector + Reach
        const si = cur.i;
        const seg = mt.segs[si] || mt.segs[0];
        const prev = si > 0 ? mt.segs[si - 1].d : 0;
        const d = cur.st === "wait" ? 0 : cur.st === "end" ? seg.d : prev + (seg.d - prev) * ease(cur.f);
        const aName = ND[mt.path[si]]?.n || "";
        const bName = ND[mt.path[si + 1]]?.n || "";
        const blocked = mt.block && cur.st === "end";

        let trText = "Inside the owner’s own network";
        let trKind = "ok";
        if (blocked) {
          trText = "Blocked at the office firewall";
          trKind = "bad";
        } else if (seg.enc) {
          trText = "Encrypted (VPN)";
          trKind = "ok";
        } else if (seg.ext) {
          trText = "On someone else’s link";
          trKind = "warn";
        } else if (seg.pan) {
          trText = "Between your own devices";
          trKind = "ok";
        }

        setHopBadge(`HOP ${si + 1} OF ${mt.segs.length}`);
        setHopFields([
          { label: "HOP", val: `${aName} → ${bName}`, wide: true },
          { label: "NETWORK", val: seg.net },
          { label: "LINK", val: seg.link },
          { label: "OWNER", val: seg.own, wide: true },
          { label: "DISTANCE SO FAR", val: fd(d) },
          { label: "MIN ROUND TRIP", val: rtt(O.dist) },
          { label: "TRAFFIC", val: trText, kind: trKind, wide: true },
        ]);

        const dispDist = Math.max(d, cur.st === "wait" ? 0 : 1);
        setReachVal(fd(dispDist));
        setReachSub(cur.st === "end" ? "total" : "so far");
        setReachMarkerLeft(pct(dispDist));
        setActiveBand(seg.net);

        // Finish scenario
        if (!ended && now >= tEnd) {
          ended = true;
          setSimStatus("Arrived");
          const E = O.end;
          setBanner({ title: E[0], desc: E[1], kind: E[2] || "ok" });
          if (!isAuto) {
            credit(sc, acc, vpn, risk);
          }
        }

        if (now < tEnd + 2400) {
          animRef.current = clock.frame((ts) => loop(ts));
        } else if (isAuto) {
          setTimeout(() => {
            if (t === tokRef.current) startSimulation(true);
          }, 400);
        }
      };

      const loop = (ts: number) => {
        if (t !== tokRef.current) return;
        if (pausedRef.current) {
          if (lastTRef.current) {
            t0Ref.current += ts - lastTRef.current;
          }
          lastTRef.current = ts;
          animRef.current = clock.frame((ts2) => loop(ts2));
          return;
        }
        const now = clock.now() - t0Ref.current;
        const dt = lastTRef.current ? Math.min(ts - lastTRef.current, 60 * clock.rate) : 16;
        lastTRef.current = ts;
        render(now, dt);
      };

      animRef.current = clock.frame((ts) => loop(ts));
    },
    [getScenario, sc, acc, vpn, risk, credit]
  );

  // Mount: draw map once, then start simulation
  useEffect(() => {
    drawMap();
    startSimulation(true);
    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [drawMap, startSimulation]);

  return (
    <div className="vz31">
      {/* 1. Header with exit, stage breadcrumbs, and XP badge */}
      <StepTracker
        current="visualize"
        label={tracker.label}
        exitHref={tracker.exitHref}
        progressPct={40}
        xp={tracker.xp}
      />

      {/* 2. Main operations console layout */}
      <main className="vz31-app">
        <section className="vz31-left">
          <div className="vz31-heading">
            <div className="vz31-eye">VISUALIZATION · TOPIC 3.1</div>
            <h1>Where does your message go?</h1>
            <p className="vz31-sub">
              Pick what to send from the office. Watch how far it travels, which networks it crosses and who owns each one.
            </p>
          </div>

          <div className="vz31-sim">
            {/* Top Toolbar matching 1.1 / 2.2 */}
            <div className="vz31-canvas-bar">
              <span className="network-ready">
                <i />
                {paused ? "Paused" : simStatus}
              </span>

              <div className="vz31-tools">
                <button className="network-viz-secondary"
                  type="button"
                 
                  onClick={() => startSimulation(false)}
                  aria-label="Replay"
                  title="Replay"
                >Replay</button>
                <button className="network-viz-primary" type="button" onClick={() => startSimulation(false)}>Send</button>
              </div>

              <div className="vz31-pill mono">{statusPill}</div>
            </div>

            <div className="vz31-controlbar">
              <div className="vz31-controlgroup">
                <span className="lb">SEND</span>
                <div className="vz31-chips">
                  {[
                    ["pan", "Song to earbuds", "#ec6fa9"],
                    ["lan", "Print a poster", "#36b8f7"],
                    ["man", "Print shop across town", "#aa8aff"],
                    ["wan", "Sync the branch office", "#1764ed"],
                    ["intra", "Open the staff portal", "#13c99a"],
                    ["net", "Open a public website", "#7383a7"],
                  ].map(([val, label, c]) => (
                    <button
                      key={val}
                      type="button"
                      className={`vz31-chip ${sc === val ? "on" : ""}`}
                      style={{ ["--c" as string]: c }}
                      onClick={() => setSc(val as typeof sc)}
                    >
                      <i></i>
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {sc === "intra" && (
                <div className="vz31-controlgroup">
                  <span className="lb">FROM</span>
                  <div className="vz31-chips">
                    {[
                      ["studio", "At the office", "#36b8f7"],
                      ["vpn", "Home, VPN on", "#34d399"],
                      ["none", "Home, no VPN", "#f87171"],
                    ].map(([val, label, c]) => (
                      <button
                        key={val}
                        type="button"
                        className={`vz31-chip ${acc === val ? "on" : ""}`}
                        style={{ ["--c" as string]: c }}
                        onClick={() => setAcc(val as typeof acc)}
                      >
                        <i></i>
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {sc === "wan" && (
                <div className="vz31-controlgroup">
                  <span className="lb">WAN LINK</span>
                  <div className="vz31-chips">
                    {[
                      [false, "Leased line", "#aa8aff"],
                      [true, "VPN over the internet", "#34d399"],
                    ].map(([isVpn, label, c]) => (
                      <button
                        key={String(isVpn)}
                        type="button"
                        className={`vz31-chip ${vpn === isVpn ? "on" : ""}`}
                        style={{ ["--c" as string]: c as string }}
                        onClick={() => setVpn(isVpn as boolean)}
                      >
                        <i></i>
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="vz31-controlgroup">
                <span className="lb">RISKS</span>
                <div className="vz31-chips">
                  {[
                    [false, "Off", "#94a3b8"],
                    [true, "On", "#f87171"],
                  ].map(([isRisk, label, c]) => (
                    <button
                      key={String(isRisk)}
                      type="button"
                      className={`vz31-chip ${risk === isRisk ? "on" : ""}`}
                      style={{ ["--c" as string]: c as string }}
                      onClick={() => setRisk(isRisk as boolean)}
                    >
                      <i></i>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <SpeedControl clock={clock} />
            </div>

            {/* --- The SVG Map (Exact HTML match) --- */}
            <div className="vz31-netwrap">
              <svg
                ref={svgRef}
                id="vz31-map"
                viewBox="0 0 1600 800"
                role="img"
                aria-label="Map of a desk, an office, a city and the wider world"
              >
                <defs>
                  <clipPath id="clipStudio">
                    <rect x="32" y="430" width="448" height="340" rx="26" />
                  </clipPath>
                </defs>
                <g id="vz31-rings"></g>
                <g id="vz31-links"></g>
                <g id="vz31-ripple" clipPath="url(#clipStudio)"></g>
                <g id="vz31-nodes"></g>
                <g id="vz31-pks"></g>
                <g id="vz31-bubs"></g>
              </svg>
            </div>

            <div className="vz31-legend" aria-label="Who owns each part">
              <span style={{ ["--f" as string]: "#fff0f6", ["--b" as string]: "#ec6fa9" }}>
                <i></i>You
              </span>
              <span style={{ ["--f" as string]: "#e8f5ff", ["--b" as string]: "#36b8f7" }}>
                <i></i>Your company
              </span>
              <span style={{ ["--f" as string]: "#e5fbf4", ["--b" as string]: "#4cdbb0" }}>
                <i></i>Another organisation
              </span>
              <span style={{ ["--f" as string]: "#f0eaff", ["--b" as string]: "#aa8aff" }}>
                <i></i>Provider or other networks
              </span>
              <span style={{ ["--f" as string]: "#fff0f0", ["--b" as string]: "#ed626b" }}>
                <i></i>Unknown or attacker
              </span>
            </div>

            <div className="vz31-conv-wrap">
              <div className="vz31-cap">ROUTE</div>
              <div className="vz31-conv">
                {routeNodes.map((n, i) => (
                  <React.Fragment key={i}>
                    {i > 0 && <span className="vz31-arw">&rarr;</span>}
                    <span className={`vz31-cv ${n.state}`}>{n.name}</span>
                  </React.Fragment>
                ))}
              </div>
            </div>

            <div className="vz31-stepsrow">
              {/* <div className="vz31-ban" role="status" aria-live="polite">
                <i
                  style={{
                    background:
                      banner.kind === "bad"
                        ? "linear-gradient(135deg,#e5484f,#f58a8f)"
                        : banner.kind === "warn"
                          ? "linear-gradient(135deg,#e0a21f,#f5c96d)"
                          : undefined,
                  }}
                >
                  {banner.kind === "bad" || banner.kind === "warn" ? "!" : "✓"}
                </i>
                <div>
                  <b>{banner.title}</b>
                  <span>{banner.desc}</span>
                </div>
              </div> */}

              <div className={`vz31-st ${done[0] ? "d" : ""}`}>
                <span className="vz31-step-ic">
                  <Icon name={done[0] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>1. Stay close</b>
                  <span>Send the song and the poster.</span>
                </div>
              </div>
              <div className={`vz31-st ${done[1] ? "d" : ""}`}>
                <span className="vz31-step-ic">
                  <Icon name={done[1] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>2. Go far</b>
                  <span>Send across town and to the branch office.</span>
                </div>
              </div>
              <div className={`vz31-st ${done[2] ? "d" : ""}`}>
                <span className="vz31-step-ic">
                  <Icon name={done[2] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>3. Test who gets in</b>
                  <span>Open the portal from home, with and without VPN.</span>
                </div>
              </div>
              <div className={`vz31-st ${done[3] ? "d" : ""}`}>
                <span className="vz31-step-ic">
                  <Icon name={done[3] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>4. Protect a long link</b>
                  <span>Turn Risks on and sync the branch office over VPN.</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <aside className="vz31-right">
          <section className="vz31-sidecard">
            <div className="vz31-sidehead">
              <b>HOP INSPECTOR</b>
              <span className="vz31-hop">{hopBadge}</span>
            </div>
            <div className="vz31-hdr">
              {hopFields.map((f, i) => (
                <div key={i} className={`vz31-hc ${f.wide ? "w2" : ""} ${f.kind ? f.kind : ""}`}>
                  <span>{f.label}</span>
                  <b>{f.val}</b>
                </div>
              ))}
            </div>
          </section>

          <section className="vz31-sidecard">
            <div className="vz31-sidehead">
              <b>REACH</b>
            </div>
            <div className="vz31-reachv">
              {reachVal}
              <small>{reachSub}</small>
            </div>
            <div className="vz31-bar">
              <div className={`vz31-band ${activeBand === "PAN" ? "on" : ""}`} style={{ left: 0, width: "14.3%", background: "#ec6fa9" }}>
                PAN
              </div>
              <div className={`vz31-band ${activeBand === "LAN" ? "on" : ""}`} style={{ left: "14.3%", width: "28.6%", background: "#36b8f7" }}>
                LAN
              </div>
              <div className={`vz31-band ${activeBand === "MAN" ? "on" : ""}`} style={{ left: "52.8%", width: "14.3%", background: "#aa8aff" }}>
                MAN
              </div>
              <div className={`vz31-band ${activeBand === "WAN" ? "on" : ""}`} style={{ left: "71.4%", width: "28.6%", background: "#1764ed" }}>
                WAN
              </div>
              <div className="vz31-mk" style={{ left: `${reachMarkerLeft}%` }}></div>
            </div>
            <div className="vz31-ticks">
              <span style={{ left: 0 }}>1 m</span>
              <span style={{ left: "28.6%" }}>100 m</span>
              <span style={{ left: "57.1%" }}>10 km</span>
              <span style={{ left: "100%" }}>10,000 km</span>
            </div>
            <div className="vz31-note">{reachNote}</div>
          </section>

          <section className="vz31-sidecard vz31-tipc">
            <div className="vz31-sidehead">
              <b>TIP</b>
            </div>
            <p>{tipText}</p>
          </section>
          <SimulationLog event={banner.title + " — " + banner.desc} />
        </aside>
      </main>

      {/* 3. Footer Navigation Bar */}
      <footer className="vz31-foot">
        <Link href={stageHref({ id: topicId }, "concept")} className="btn vz31-back">
          <Icon name="ic-arrow-l" size={14} style={{ stroke: "currentColor" }} />
          Back to Concept
        </Link>
        <StageContinue
          topicId={topicId}
          stage="visualize"
          href={continueHref}
          style={{
            background: "linear-gradient(120deg,#1d4ed8,#38bdf8)",
            color: "#fff",
            cursor: "pointer",
          }}
          disabled={!allDone}
        >
          Continue to Game
          <Icon name="ic-arrow" size={15} style={{ stroke: "#fff" }} />
        </StageContinue>
      </footer>
    </div>
  );
}

export default VisualizeScreen31;
