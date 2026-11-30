"use client";

import { SimulationLog } from "../../shared/simulationFeedback";
import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import type { TopicScreenProps } from "@/components/courses/networking/shared/topicScreen";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import { Icon } from "@/components/Icon";
import { stageHref } from "@/lib/learn";
import "./visualize43.css";
import "../../visualize-actions.css";

/* ==========================================================================
   TCP/IP Layers & Network Constants
   ========================================================================== */
const LC: Record<number, string> = {
  4: "#6d5dfc",
  3: "#ef8a2a",
  2: "#c99a05",
  1: "#14a87f",
};

const LN: Record<number, string> = {
  4: "Application",
  3: "Transport",
  2: "Internet",
  1: "Link",
};

const JOB: Record<number, string> = {
  4: "Creates the message (HTTP, DNS). On the receiver, it is the only layer that sees the data with every header gone.",
  3: "Adds a TCP or UDP header: port numbers, plus sequence numbers for TCP. Checks the port on the receiver.",
  2: "Adds the IP header: source and destination IP, TTL. Routers work up to this layer and no higher.",
  1: "Adds the Ethernet header (MAC addresses) and the FCS trailer. Checks the FCS and the destination MAC on the receiver.",
};

const NET = {
  pc: { ip: "198.51.100.20", mac: "3c:52:82:1a:9f:01" },
  r1a: { mac: "00:1b:54:c2:10:01" },
  r1b: { mac: "00:1b:54:c2:10:02" },
  r2a: { mac: "a4:4c:c8:3e:77:01" },
  r2b: { mac: "a4:4c:c8:3e:77:02" },
  srv: { ip: "203.0.113.25", mac: "b8:27:eb:5d:20:19" },
};

const LINKS = [
  { media: "Ethernet cable", short: "Ethernet", rate: 1e9, rt: "1 Gb/s", sig: "electrical signals", src: "pc", dst: "r1a", cls: "eth", c: "#2a86ec" },
  { media: "Fibre", short: "Fibre", rate: 1e10, rt: "10 Gb/s", sig: "pulses of light", src: "r1b", dst: "r2a", cls: "fibre", c: "#ef5b3c" },
  { media: "Ethernet cable", short: "Ethernet", rate: 1e9, rt: "1 Gb/s", sig: "electrical signals", src: "r2b", dst: "srv", cls: "eth", c: "#2a86ec" },
] as const;

const DEV: Record<string, { n: string; ip: string; role: string; k: "s" | "r" | "d"; top: number; sub: string }> = {
  pc: { n: "Laptop", ip: NET.pc.ip, role: "SENDER", k: "s", top: 4, sub: NET.pc.ip },
  r1: { n: "Router 1", ip: "198.51.100.1", role: "LINK + INTERNET", k: "r", top: 2, sub: "reads IP" },
  r2: { n: "Router 2", ip: "203.0.113.1", role: "LINK + INTERNET", k: "r", top: 2, sub: "reads IP" },
  srv: { n: "Server", ip: NET.srv.ip, role: "RECEIVER", k: "d", top: 4, sub: NET.srv.ip },
};

const ORDER = ["pc", "r1", "r2", "srv"] as const;

const MSG = {
  http: { n: "Web page (HTTP)", c: "#6d5dfc", send: "SEND " },
  dns: { n: "Name lookup (DNS)", c: "#14a87f", send: "SEND QUERY" },
  ack: { n: "Bare ACK", c: "#8a97b4", send: "SEND ACK" },
} as const;

const SIT = {
  ok: { n: "All correct", c: "#14a87f" },
  flip: { n: "Bit flipped on link 3", c: "#eab54b" },
  ip: { n: "Not my IP", c: "#c99a05" },
  port: { n: "Port closed", c: "#ef8a2a" },
  ttl: { n: "TTL runs out", c: "#e34b59" },
} as const;

const GUESS: Record<string, string> = {
  r2: "Router 2",
  sl: "Server · Link",
  si: "Server · Internet",
  st: "Server · Transport",
};

const TIPS = [
  "Press Send and let it run to the server.",
  "After a run, open the capture on link 2 and turn on “Compare with link 1”.",
  "Pick a situation other than All correct, then send.",
  "Turn TLS on, send the web page, then select an IP or TCP field in the capture.",
];

const UCOL: Record<string, string> = {
  Data: LC[4],
  Segment: LC[3],
  Datagram: LC[3],
  Packet: LC[2],
  Frame: LC[1],
  Bits: "#2a86ec",
};

const PCOL: Record<string, string> = {
  app: LC[4],
  tls: "#b14fd4",
  l4: LC[3],
  ip: LC[2],
  eth: LC[1],
  fcs: LC[1],
  pad: "#8a97b4",
};

const GRP: Record<string, { n: string; lc: string }> = {
  eth: { n: "ETHERNET II", lc: LC[1] },
  ip: { n: "IPv4", lc: LC[2] },
  l4: { n: "TCP", lc: LC[3] },
  app: { n: "APPLICATION DATA", lc: LC[4] },
  pad: { n: "PADDING", lc: "#8a97b4" },
  fcs: { n: "ETHERNET TRAILER", lc: LC[1] },
};

const HXG: Record<string, string> = {
  eth: "g-eth",
  ip: "g-ip",
  l4: "g-l4",
  app: "g-app",
  pad: "g-pad",
  fcs: "g-fcs",
};

/* ==========================================================================
   Byte, Checksum, and CRC32 Calculations
   ========================================================================== */
const hx = (n: number, w: number) => n.toString(16).padStart(w, "0");
const ipB = (s: string) => s.split(".").map(Number);
const macB = (s: string) => s.split(":").map((h) => parseInt(h, 16));
const u16 = (n: number) => [(n >> 8) & 255, n & 255];
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >> 8) & 255, n & 255];
const asc = (s: string) => Array.from(s, (c) => c.charCodeAt(0));

function csum(a: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i += 2) {
    s += (a[i] << 8) + (a[i + 1] || 0);
  }
  while (s >>> 16) {
    s = (s & 0xffff) + (s >>> 16);
  }
  return ~s & 0xffff;
}

const CRCT = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(a: number[]): number {
  let c = 0xffffffff;
  for (const b of a) {
    c = CRCT[(c ^ b) & 255] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

const HTTP_PAYLOAD = asc("GET /login HTTP/1.1\r\nHost: shop.example\r\nUser-Agent: Mozilla/5.0\r\nAccept: text/html\r\nConnection: keep-alive\r\n\r\n");
const DNS_PAYLOAD = [0x7a, 0x1c, 0x01, 0x00, 0, 1, 0, 0, 0, 0, 0, 0, 4, ...asc("shop"), 7, ...asc("example"), 0, 0, 1, 0, 1];

function tlsRec(p: number[]): number[] {
  const n = p.length + 17;
  let x = 0x2f6b1d;
  const r: number[] = [];
  for (let i = 0; i < n; i++) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    r.push((x >> 16) & 255);
  }
  return [0x17, 3, 3, ...u16(n), ...r];
}

const us = (ns: number) => (ns < 1 ? Math.round(ns * 1000) + " ns" : (ns < 10 ? ns.toFixed(2) : ns.toFixed(1)) + " µs");
const shortMac = (m: string) => "…" + m.slice(-8);

/* ==========================================================================
   Simulation Data Types
   ========================================================================== */
interface FrameData {
  b: number[];
  pad: number;
  crc: number;
  ttl: number;
  link: number;
  flip?: { at: number; was: number; now: number };
  rx?: number;
}

interface SimContext {
  msg: keyof typeof MSG;
  tls: boolean;
  sit: keyof typeof SIT;
  dst: string;
  ttl0: number;
  udp: boolean;
  sport: number;
  dport: number;
  N: number;
  pay: number[];
  P: number;
  H4: number;
  seg: number;
  pkt: number;
  FR: FrameData[];
  IPK: number[];
  pad: number;
  F: number;
}

interface Part {
  k: "app" | "tls" | "l4" | "ip" | "eth" | "pad" | "fcs";
  b: number;
  t: string;
  v: string;
  ttl?: number;
  link?: number;
}

interface Step {
  dev?: string;
  l?: number;
  side?: "L" | "R";
  wire?: number;
  t: string;
  x: string;
  parts: Part[];
  unit: string;
  bub?: string;
  bk?: string;
  k?: "ok" | "bad" | "warn" | "info";
  bits?: boolean;
  cap?: number;
  flip?: boolean;
  chk?: { k: string; ok: number; t: string };
  fail?: boolean;
  end?: boolean;
  where?: string;
  okEnd?: boolean;
  st?: [string, string, string];
  padNow?: boolean;
}

interface FieldItem {
  g: string;
  n: string;
  v: string;
  o: number;
  len: number;
}

/* ==========================================================================
   Build Real Packets and Waypoints
   ========================================================================== */
function makeSimContext(msg: keyof typeof MSG, tlsActive: boolean, sit: keyof typeof SIT): SimContext {
  const isTls = tlsActive && msg === "http";
  const dst = sit === "ip" ? "203.0.113.26" : NET.srv.ip;
  const ttl0 = sit === "ttl" ? 2 : 64;
  const udp = msg === "dns";
  const sport = udp ? 53211 : 51514;
  const dport = udp ? 53 : isTls || msg === "ack" ? 443 : 80;

  const plain = msg === "http" ? HTTP_PAYLOAD : msg === "dns" ? DNS_PAYLOAD : [];
  const N = plain.length;
  const pay = isTls ? tlsRec(plain) : plain.slice();
  const P = pay.length;

  let l4: number[];
  const src = ipB(NET.pc.ip);
  const dstB = ipB(dst);

  if (udp) {
    const len = 8 + pay.length;
    l4 = [...u16(sport), ...u16(dport), ...u16(len), 0, 0, ...pay];
    const ps = [...src, ...dstB, 0, 17, ...u16(len)];
    const k = csum([...ps, ...l4]) || 0xffff;
    l4[6] = k >> 8;
    l4[7] = k & 255;
  } else {
    const flags = msg === "ack" ? 0x10 : 0x18;
    l4 = [...u16(sport), ...u16(dport), ...u32(0x8a3f12c4), ...u32(0x51d0e6a9), 0x50, flags, ...u16(502), 0, 0, 0, 0, ...pay];
    const ps = [...src, ...dstB, 0, 6, ...u16(l4.length)];
    const k = csum([...ps, ...l4]);
    l4[16] = k >> 8;
    l4[17] = k & 255;
  }

  const H4 = udp ? 8 : 20;
  const seg = l4.length;

  const ipPkt = (ttl: number) => {
    const h = [0x45, 0, ...u16(20 + l4.length), ...u16(udp ? 0x9b02 : 0x4c1e), 0x40, 0, ttl, udp ? 17 : 6, 0, 0, ...src, ...dstB];
    const k = csum(h);
    h[10] = k >> 8;
    h[11] = k & 255;
    return { b: [...h, ...l4], ck: k };
  };

  const pkt = 20 + l4.length;
  const FR: FrameData[] = [];
  const IPK: number[] = [];

  for (let i = 0; i < 3; i++) {
    const ttl = ttl0 - i;
    if (ttl < 1) break;
    const p = ipPkt(ttl);
    IPK.push(p.ck);
    const L = LINKS[i];
    const body = [...macB(NET[L.dst].mac), ...macB(NET[L.src].mac), 8, 0, ...p.b];
    const pad = Math.max(0, 60 - body.length);
    for (let j = 0; j < pad; j++) body.push(0);
    const crc = crc32(body);
    const f: FrameData = {
      b: [...body, crc & 255, (crc >>> 8) & 255, (crc >>> 16) & 255, (crc >>> 24) & 255],
      pad,
      crc,
      ttl,
      link: i,
    };
    if (sit === "ttl" && i === 2) break;
    if (sit === "flip" && i === 2) {
      const at = f.b.length - 4 - (pad ? 2 : 9);
      const was = f.b[at];
      f.b[at] ^= 0x04;
      f.flip = { at, was, now: f.b[at] };
      f.rx = crc32(f.b.slice(0, -4));
    }
    FR.push(f);
  }

  const pad = FR[0] ? FR[0].pad : 0;
  const F = FR[0] ? FR[0].b.length : 0;

  return {
    msg,
    tls: isTls,
    sit,
    dst,
    ttl0,
    udp,
    sport,
    dport,
    N,
    pay,
    P,
    H4,
    seg,
    pkt,
    FR,
    IPK,
    pad,
    F,
  };
}

function extractFields(c: SimContext, f: FrameData): FieldItem[] {
  const F: FieldItem[] = [];
  const A = (g: string, n: string, v: string, o: number, len: number) => F.push({ g, n, v, o, len });
  const b = f.b;
  const mac = (o: number) => b.slice(o, o + 6).map((x) => hx(x, 2)).join(":");
  const ip = (o: number) => b.slice(o, o + 4).join(".");
  const w = (o: number) => (b[o] << 8) | b[o + 1];

  A("eth", "Destination MAC", mac(0), 0, 6);
  A("eth", "Source MAC", mac(6), 6, 6);
  A("eth", "Type", "0x0800 (IPv4)", 12, 2);

  A("ip", "Version, header length", "4, 20 bytes", 14, 1);
  A("ip", "DSCP / ECN", "0x00", 15, 1);
  A("ip", "Total length", w(16) + " bytes", 16, 2);
  A("ip", "Identification", "0x" + hx(w(18), 4), 18, 2);
  A("ip", "Flags", "0x40, don't fragment", 20, 2);
  A("ip", "TTL", String(b[22]), 22, 1);
  A("ip", "Protocol", c.udp ? "17 (UDP)" : "6 (TCP)", 23, 1);
  A("ip", "Header checksum", "0x" + hx(w(24), 4), 24, 2);
  A("ip", "Source IP", ip(26), 26, 4);
  A("ip", "Destination IP", ip(30), 30, 4);

  let o = 34;
  if (c.udp) {
    A("l4", "Source port", String(w(34)), 34, 2);
    A("l4", "Destination port", w(36) + " (DNS)", 36, 2);
    A("l4", "Length", w(38) + " bytes", 38, 2);
    A("l4", "Checksum", "0x" + hx(w(40), 4), 40, 2);
    o = 42;
  } else {
    A("l4", "Source port", String(w(34)), 34, 2);
    A("l4", "Destination port", w(36) + (w(36) === 443 ? " (HTTPS)" : " (HTTP)"), 36, 2);
    A("l4", "Sequence number", String(((b[38] << 24) >>> 0) + (b[39] << 16) + (b[40] << 8) + b[41]), 38, 4);
    A("l4", "Ack number", String(((b[42] << 24) >>> 0) + (b[43] << 16) + (b[44] << 8) + b[45]), 42, 4);
    A("l4", "Header length, flags", c.msg === "ack" ? "20 bytes, ACK" : "20 bytes, PSH ACK", 46, 2);
    A("l4", "Window", String(w(48)), 48, 2);
    A("l4", "Checksum", "0x" + hx(w(50), 4), 50, 2);
    A("l4", "Urgent pointer", "0", 52, 2);
    o = 54;
  }

  if (c.P) {
    if (c.tls) {
      A("app", "TLS record header", "application data, length " + (c.P - 5), o, 5);
      A("app", "Encrypted data + tag", (c.P - 5) + " bytes, unreadable", o + 5, c.P - 5);
    } else if (c.udp) {
      A("app", "DNS header", "ID 0x7a1c, standard query", o, 12);
      A("app", "Question", "shop.example, type A", o + 12, c.P - 12);
    } else {
      A("app", "HTTP request", "GET /login HTTP/1.1 …", o, c.P);
    }
  }

  const pe = b.length - 4;
  if (f.pad) A("pad", "Padding", f.pad + " zero bytes", pe - f.pad, f.pad);
  A("fcs", "FCS (CRC-32)", "0x" + hx(f.crc, 8), pe, 4);
  return F;
}

function buildSteps(c: SimContext): Step[] {
  const S: Step[] = [];
  const add = (o: Step) => S.push(o);

  const appP = (): Part[] =>
    c.P
      ? [
        {
          k: c.tls ? "tls" : "app",
          b: c.P,
          t: c.tls ? "TLS" : c.udp ? "DNS" : "HTTP",
          v: c.tls ? "▒▒▒ encrypted ▒▒▒" : c.udp ? "query shop.example A" : "GET /login HTTP/1.1",
        },
      ]
      : [];

  const l4P = (): Part[] => [{ k: "l4", b: c.H4, t: c.udp ? "UDP" : "TCP", v: c.sport + " → " + c.dport }];
  const ipP = (t: number): Part[] => [{ k: "ip", b: 20, t: "IPv4", v: "→ " + c.dst + " · TTL " + t, ttl: t }];
  const ethP = (i: number): Part[] => [{ k: "eth", b: 14, t: "ETH", v: "→ " + NET[LINKS[i].dst].mac, link: i }];
  const tail = (i: number): Part[] => [
    ...((c.FR[i] || c.FR[0]).pad ? [{ k: "pad" as const, b: c.pad, t: "PAD", v: "00 × " + c.pad }] : []),
    { k: "fcs" as const, b: 4, t: "FCS", v: "0x" + hx((c.FR[i] || c.FR[0]).crc, 8), link: i },
  ];

  const seg = (): Part[] => [...l4P(), ...appP()];
  const pkt = (t: number): Part[] => [...ipP(t), ...seg()];
  const frm = (i: number, t: number): Part[] => [...ethP(i), ...pkt(t), ...tail(i)];

  const segN = c.udp ? "Datagram" : "Segment";
  const L4n = c.udp ? "UDP" : "TCP";
  const pr = c.udp ? "17 (UDP)" : "6 (TCP)";
  const portName = c.udp ? "the DNS server" : "the web server";

  /* 1. PC: Going down the layers */
  if (c.msg === "http") {
    add({
      dev: "pc",
      l: 4,
      side: "R",
      t: "PC · Application",
      x: "The browser writes the HTTP request: " + c.N + " bytes of plain text. This is the data every layer below will wrap.",
      parts: [{ k: "app", b: c.N, t: "HTTP", v: "GET /login HTTP/1.1" }],
      unit: "Data",
      bub: "+ data " + c.N + " B",
    });
  }
  if (c.tls) {
    add({
      dev: "pc",
      l: 4,
      side: "R",
      t: "PC · Application (TLS)",
      x: "TLS encrypts the request into one record: a 5-byte record header, " + (c.N + 1) + " bytes of ciphertext and a 16-byte tag that detects tampering. " + c.N + " B became " + c.P + " B.",
      parts: appP(),
      unit: "Data",
      bub: "+ TLS 22 B",
      k: "info",
    });
  }
  if (c.msg === "dns") {
    add({
      dev: "pc",
      l: 4,
      side: "R",
      t: "PC · Application",
      x: "The resolver writes a DNS query asking for the address of shop.example: " + c.N + " bytes in binary DNS format.",
      parts: appP(),
      unit: "Data",
      bub: "+ data " + c.N + " B",
    });
  }
  if (c.msg === "ack") {
    add({
      dev: "pc",
      l: 4,
      side: "R",
      t: "PC · Application",
      x: "The browser has nothing new to send. But TCP must still confirm the bytes it received, so it sends a segment with no data at all.",
      parts: [],
      unit: "Data",
      bub: "no data",
      k: "info",
    });
  }

  add({
    dev: "pc",
    l: 3,
    side: "R",
    t: "PC · Transport",
    x: c.udp
      ? "UDP adds an 8-byte header: ports " + c.sport + " → 53, length and checksum. No handshake and no sequence numbers. Now a datagram: " + c.seg + " B."
      : c.msg === "ack"
        ? "TCP adds a 20-byte header with only the ACK flag set and the number of the next byte it expects. Zero bytes of data, so the segment is just the header: 20 B."
        : "TCP adds a 20-byte header: ports " + c.sport + " → " + c.dport + ", a sequence number, the PSH and ACK flags, and a checksum. Now a segment: " + c.seg + " B.",
    parts: seg(),
    unit: segN,
    bub: "+ " + L4n + " " + c.H4 + " B",
  });

  add({
    dev: "pc",
    l: 2,
    side: "R",
    t: "PC · Internet",
    x: "IP adds a 20-byte header: " + NET.pc.ip + " → " + c.dst + ", TTL " + c.ttl0 + ", protocol " + pr + ". Now a packet: " + c.pkt + " B. The destination is on another network, so it goes to the default gateway, Router 1." + (c.sit === "ip" ? " (The PC is using an out-of-date address for the server. The server’s real address is " + NET.srv.ip + ".)" : ""),
    parts: pkt(c.ttl0),
    unit: "Packet",
    bub: "+ IP 20 B",
  });

  add({
    dev: "pc",
    l: 1,
    side: "R",
    t: "PC · Link",
    x: "Ethernet adds a 14-byte header (destination = Router 1’s MAC, from the ARP cache) and a 4-byte FCS: a CRC-32 over the whole frame." + (c.pad ? " The frame would be " + (c.F - c.pad) + " bytes, under Ethernet’s 64-byte minimum, so " + c.pad + " zero bytes of padding go in before the FCS." : "") + " Now a frame: " + c.F + " B.",
    parts: frm(0, c.ttl0),
    unit: "Frame",
    bub: "+ Ethernet " + (18 + c.pad) + " B",
    padNow: !!c.pad,
    st: ["pc", "frame sent", "ok"],
  });

  /* 2. Wire & Routers */
  const wire = (i: number) => {
    const L = LINKS[i];
    const f = c.FR[i];
    const bits = (f.b.length + 20) * 8;
    const ns = (bits / L.rate) * 1e9;
    const o: Step = {
      wire: i,
      t: (i === 0 ? "PC → Router 1" : i === 1 ? "Router 1 → Router 2" : "Router 2 → Server") + " · Link " + (i + 1),
      x: "The NIC adds an 8-byte preamble in front and leaves a 12-byte gap after, so " + (f.b.length + 20) + " bytes cross the " + L.short.toLowerCase() + " as " + bits.toLocaleString("en") + " bits of " + L.sig + ": " + us(ns / 1000) + " at " + L.rt + ".",
      parts: frm(i, f.ttl),
      unit: "Bits",
      bits: true,
      cap: i,
    };
    if (f.flip) {
      o.x = "On the way, interference flips one bit: byte " + f.flip.at + " changes from 0x" + hx(f.flip.was, 2) + " to 0x" + hx(f.flip.now, 2) + ". Nothing on the cable notices. Only the FCS check at the other end can.";
      o.k = "warn";
      o.bub = "1 bit flipped";
      o.bk = "warn";
      o.flip = true;
    }
    add(o);
  };

  wire(0);

  for (let r = 0; r < 2; r++) {
    const id = r ? "r2" : "r1";
    const nm = DEV[id].n;
    const inL = r;
    const outL = r + 1;
    const ttlIn = c.ttl0 - r;

    add({
      dev: id,
      l: 1,
      side: "L",
      t: nm + " · Link",
      x: "The NIC recomputes the CRC-32 and it matches the FCS. The destination MAC is its own port, so the Ethernet header and FCS" + (c.pad ? " and padding" : "") + " are removed. A packet is left.",
      parts: pkt(ttlIn),
      unit: "Packet",
      bub: "− Ethernet " + (18 + c.pad) + " B",
      bk: "ok",
      chk: { k: "eth", ok: 1, t: "FCS ✓ · MAC is mine" },
    });

    if (ttlIn - 1 < 1) {
      add({
        dev: id,
        l: 2,
        side: "L",
        t: nm + " · Internet: dropped",
        x: "TTL " + ttlIn + " → 0. The packet is dropped here and never reaches the server. " + nm + " sends an ICMP “Time exceeded” message back to " + NET.pc.ip + ". That reply is exactly how traceroute discovers each router on a path.",
        parts: pkt(ttlIn),
        unit: "Packet",
        bub: "TTL 1 → 0 ✕",
        bk: "bad",
        k: "bad",
        fail: true,
        end: true,
        where: "r2",
        chk: { k: "ip", ok: 0, t: "TTL 1 → 0 · dropped" },
        st: [id, "TTL hit 0", "bad"],
      });
      return S;
    }

    add({
      dev: id,
      l: 2,
      side: "R",
      t: nm + " · Internet",
      x: "Destination " + c.dst + " matches route 203.0.113.0/24" + (r ? " (directly connected)" : "") + ". TTL " + ttlIn + " → " + (ttlIn - 1) + ", so the IP header checksum is recalculated: 0x" + hx(c.IPK[r], 4) + " → 0x" + hx(c.IPK[r + 1], 4) + ". The router never opens the " + L4n + " header or the data." + (r ? "" : " (A home router doing NAT would also rewrite the source IP. That is a separate job, covered later.)"),
      parts: pkt(ttlIn - 1),
      unit: "Packet",
      bub: "TTL " + ttlIn + " → " + (ttlIn - 1),
      bk: "info",
      chk: { k: "ip", ok: 1, t: "route found · TTL −1" },
      st: [id, "TTL " + ttlIn + "→" + (ttlIn - 1), "info"],
    });

    add({
      dev: id,
      l: 1,
      side: "R",
      t: nm + " · Link",
      x: nm + " builds a brand-new frame for link " + (outL + 1) + ": source = its own outgoing port, destination = " + (r ? "the server" : "Router 2") + "’s MAC" + (c.sit === "ip" && r ? " (from an ARP cache entry that is out of date)" : "") + ". A new FCS is computed because the bytes changed.",
      parts: frm(outL, ttlIn - 1),
      unit: "Frame",
      bub: "+ new Ethernet " + (18 + c.pad) + " B",
    });

    wire(outL);
  }

  /* 3. Server: Going up the layers */
  const f3 = c.FR[2];
  if (c.sit === "flip") {
    add({
      dev: "srv",
      l: 1,
      side: "L",
      t: "Server · Link: dropped",
      x: "The NIC recomputes the CRC-32 and gets 0x" + hx(f3.rx || 0, 8) + ", but the FCS says 0x" + hx(f3.crc, 8) + ". The frame is dropped silently, no error goes back. " + (c.udp ? "The DNS client will time out and ask again." : c.msg === "ack" ? "The next ACK will confirm the same bytes anyway." : "TCP on the PC will notice the missing ACK and resend the segment."),
      parts: frm(2, f3.ttl),
      unit: "Frame",
      bub: "FCS ✕",
      bk: "bad",
      k: "bad",
      fail: true,
      end: true,
      where: "sl",
      chk: { k: "eth", ok: 0, t: "FCS ✕ · frame dropped" },
      st: ["srv", "dropped · Link", "bad"],
    });
    return S;
  }

  add({
    dev: "srv",
    l: 1,
    side: "L",
    t: "Server · Link",
    x: "The CRC-32 matches the FCS and the destination MAC is its own, so the Ethernet header and FCS" + (c.pad ? " and padding" : "") + " are removed.",
    parts: pkt(f3.ttl),
    unit: "Packet",
    bub: "− Ethernet " + (18 + c.pad) + " B",
    bk: "ok",
    chk: { k: "eth", ok: 1, t: "FCS ✓ · MAC is mine" },
  });

  if (c.sit === "ip") {
    add({
      dev: "srv",
      l: 2,
      side: "L",
      t: "Server · Internet: dropped",
      x: "Destination " + c.dst + " is not its address (" + NET.srv.ip + "). The MAC was right because Router 2’s ARP cache is stale, but a server does not forward packets, so it drops this one at the Internet layer.",
      parts: pkt(f3.ttl),
      unit: "Packet",
      bub: "not my IP ✕",
      bk: "bad",
      k: "bad",
      fail: true,
      end: true,
      where: "si",
      chk: { k: "ip", ok: 0, t: "not my IP · dropped" },
      st: ["srv", "dropped · Internet", "bad"],
    });
    return S;
  }

  add({
    dev: "srv",
    l: 2,
    side: "L",
    t: "Server · Internet",
    x: "Destination " + c.dst + " is its own address and the header checksum is valid. Protocol " + pr + " says which layer gets it next, so the IP header is removed.",
    parts: seg(),
    unit: segN,
    bub: "− IP 20 B",
    bk: "ok",
    chk: { k: "ip", ok: 1, t: "IP is mine · checksum ✓" },
  });

  if (c.sit === "port") {
    add({
      dev: "srv",
      l: 3,
      side: "L",
      t: "Server · Transport: dropped",
      x: c.udp
        ? "Nothing is listening on port 53. The datagram is dropped and an ICMP “Port unreachable” message goes back to the PC."
        : "Nothing is listening on port " + c.dport + ". TCP drops the segment and answers with a RST segment. The browser shows “connection refused”.",
      parts: seg(),
      unit: segN,
      bub: "port " + c.dport + " closed ✕",
      bk: "bad",
      k: "bad",
      fail: true,
      end: true,
      where: "st",
      chk: { k: "l4", ok: 0, t: "port " + c.dport + " closed" },
      st: ["srv", "dropped · Transport", "bad"],
    });
    return S;
  }

  if (c.msg === "ack") {
    add({
      dev: "srv",
      l: 3,
      side: "L",
      t: "Server · Transport",
      x: "Port 443 matches an open connection and the checksum is valid. TCP reads the ACK number, 1,372,645,033: the PC has every byte the server sent before that one, so the server can stop holding them for a resend. There is no data, so nothing goes up to the app.",
      parts: [],
      unit: segN,
      bub: "− TCP 20 B",
      bk: "ok",
      k: "ok",
      end: true,
      okEnd: true,
      st: ["srv", "ACK received", "ok"],
      chk: { k: "l4", ok: 1, t: "ACK read · no data" },
    });
    return S;
  }

  add({
    dev: "srv",
    l: 3,
    side: "L",
    t: "Server · Transport",
    x: "Port " + c.dport + " belongs to " + portName + " and the checksum is valid." + (c.udp ? "" : " TCP checks the sequence number is the one it expects.") + " The " + L4n + " header is removed and " + c.P + " bytes go up.",
    parts: appP(),
    unit: "Data",
    bub: "− " + L4n + " " + c.H4 + " B",
    bk: "ok",
    chk: { k: "l4", ok: 1, t: "port " + c.dport + " open · checksum ✓" },
  });

  add({
    dev: "srv",
    l: 4,
    side: "L",
    t: "Server · Application",
    x: c.tls
      ? "TLS checks the 16-byte tag (a single changed bit would fail it), decrypts the record and hands the " + c.N + "-byte request to the web server. Every header is gone: the app sees only its own data."
      : c.udp
        ? "The DNS server reads a query for the A record of shop.example and prepares the answer. Every header is gone: the app sees only its own data."
        : "The web server reads “GET /login HTTP/1.1”. Every header is gone: the app sees only its own data.",
    parts: [{ k: "app", b: c.N, t: c.udp ? "DNS" : "HTTP", v: c.udp ? "query shop.example A" : "GET /login HTTP/1.1" }],
    unit: "Data",
    bub: c.tls ? "− TLS 22 B" : "delivered",
    bk: "ok",
    chk: { k: "app", ok: 1, t: c.tls ? "tag ✓ · decrypted" : "delivered to the app" },
    k: "ok",
    end: true,
    okEnd: true,
    st: ["srv", "delivered", "ok"],
  });

  return S;
}

/* ==========================================================================
   Main Component: VisualizeScreen43
   ========================================================================== */
export function VisualizeScreen43({
  topicId = "4-3",
  continueHref = "/learn/modules/networking/lesson?topic=4-3&stage=game",
  tracker = {
    label: "NETWORKING · MODULE 04 · TOPIC 4.3",
    exitHref: "/learn/modules/networking#module-4",
    xp: 50,
  },
}: Partial<TopicScreenProps> = {}) {
  /* Simulation State */
  const [msg, setMsg] = useState<keyof typeof MSG>("http");
  const [tls, setTls] = useState<boolean>(false);
  const [sit, setSit] = useState<keyof typeof SIT>("ok");
  const [speed, setSpeed] = useState<number>(2);

  /* Timeline & Stepping */
  const [simContext, setSimContext] = useState<SimContext | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [cur, setCur] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [guess, setGuess] = useState<string | null>(null);
  const [showPred, setShowPred] = useState<boolean>(false);

  /* Packet Capture & Hex State */
  const [capHop, setCapHop] = useState<number | null>(null);
  const [userPickedCap, setUserPickedCap] = useState<boolean>(false);
  const [cmpPrev, setCmpPrev] = useState<boolean>(false);
  const [selectedField, setSelectedField] = useState<{ o: number; len: number; g: string } | null>(null);

  /* Banner & Tasks */
  const [banner, setBanner] = useState<{ title: string; desc: string; kind: "ok" | "bad" | "warn" | "info" }>({
    title: "Ready",
    desc: "Press Send to start. Tap any layer on the left to see its job.",
    kind: "ok",
  });
  const [done, setDone] = useState<boolean[]>([false, false, false, false]);

  /* Responsive route strip state & ref */
  const [isNarrow, setIsNarrow] = useState<boolean>(false);
  const stripRef = useRef<HTMLDivElement | null>(null);

  /* Animation timer ref */
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  /* Handle responsive resize for route strip SVG viewBox across all devices */
  useEffect(() => {
    const el = stripRef.current;
    const checkNarrow = () => {
      const width = el ? el.clientWidth : window.innerWidth;
      setIsNarrow(width <= 640);
    };
    checkNarrow();
    if (typeof ResizeObserver !== "undefined" && el) {
      const ro = new ResizeObserver(() => checkNarrow());
      ro.observe(el);
      return () => ro.disconnect();
    } else {
      window.addEventListener("resize", checkNarrow);
      return () => window.removeEventListener("resize", checkNarrow);
    }
  }, []);

  /* Task marker helper */
  const markTask = useCallback((idx: number, t: string, x: string, quiet?: boolean) => {
    setDone((prev) => {
      if (prev[idx]) return prev;
      const next = [...prev];
      next[idx] = true;
      return next;
    });
    if (quiet) {
      setBanner((b) => ({ ...b, desc: b.desc + `  ✓ Task ${idx + 1} done.` }));
    } else {
      setBanner({ title: t, desc: x, kind: "ok" });
    }
  }, []);

  /* Active available capture hops */
  const capAvailable = useMemo(() => {
    const a = new Set<number>();
    if (!steps.length || cur < 0) return a;
    for (let i = 0; i <= cur; i++) {
      if (steps[i] && steps[i].cap != null) {
        a.add(steps[i].cap!);
      }
    }
    return a;
  }, [steps, cur]);

  /* Keep capture hop updated automatically unless user overrides */
  useEffect(() => {
    if (!userPickedCap) {
      const arr = Array.from(capAvailable);
      const latest = arr.length ? Math.max(...arr) : null;
      if (latest !== capHop) {
        setCapHop(latest);
        setSelectedField(null);
      }
    }
  }, [capAvailable, userPickedCap, capHop]);

  /* Reset to idle */
  const handleReset = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setIsPlaying(false);
    setSimContext(null);
    setSteps([]);
    setCur(-1);
    setGuess(null);
    setShowPred(false);
    setCapHop(null);
    setUserPickedCap(false);
    setCmpPrev(false);
    setSelectedField(null);
    setBanner({
      title: "Ready",
      desc: sit === "ok" ? "Press Send to start. Tap any layer on the left to see its job." : "Press Send. You will be asked where it gets dropped first.",
      kind: "ok",
    });
  }, [sit]);

  /* Whenever options change, reset simulation */
  useEffect(() => {
    handleReset();
  }, [msg, tls, sit, handleReset]);

  /* Step by step forward playback tick */
  const tick = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (!isPlaying || cur < 0 || cur >= steps.length - 1) {
      setIsPlaying(false);
      return;
    }

    const s = steps[cur];
    const delay = (s.wire != null ? 2200 : s.chk ? 2600 : 2000) / speed;

    timerRef.current = setTimeout(() => {
      setCur((prev) => {
        const next = prev + 1;
        if (next >= steps.length - 1) {
          setIsPlaying(false);
        }
        return next;
      });
    }, delay);
  }, [isPlaying, cur, steps, speed]);

  useEffect(() => {
    if (isPlaying) {
      tick();
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [isPlaying, cur, tick]);

  /* Start transmission */
  const handleStart = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    const c = makeSimContext(msg, tls, sit);
    const S = buildSteps(c);
    setSimContext(c);
    setSteps(S);
    setCur(0);
    setGuess(null);
    setCapHop(null);
    setUserPickedCap(false);
    setCmpPrev(false);
    setSelectedField(null);

    if (sit !== "ok") {
      setShowPred(true);
      setIsPlaying(false);
    } else {
      setShowPred(false);
      setIsPlaying(true);
    }
  }, [msg, tls, sit]);

  /* Make guess on prediction */
  const handleGuess = (k: string) => {
    setGuess(k);
    setShowPred(false);
    setIsPlaying(true);
  };

  /* Step jumps */
  const handleJump = (idx: number) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setIsPlaying(false);
    setShowPred(false);
    setCur(Math.max(0, Math.min(steps.length - 1, idx)));
  };

  /* Active step data */
  const activeStep = cur >= 0 && cur < steps.length ? steps[cur] : null;

  /* Outcome & banner update on step change */
  useEffect(() => {
    if (!activeStep) return;

    let desc = activeStep.x;
    if (activeStep.fail && guess) {
      desc += guess === activeStep.where ? " You called it." : ` You guessed ${GUESS[guess]}.`;
    }
    setBanner({
      title: activeStep.t,
      desc,
      kind: activeStep.k || "ok",
    });

    if (activeStep.okEnd) markTask(0, "", "", true);
    if (activeStep.fail) markTask(2, "", "", true);
  }, [activeStep, guess, cur, steps, markTask]);

  /* Task 2: Spot the router rewrites */
  const handleToggleCompare = () => {
    const next = !cmpPrev;
    setCmpPrev(next);
    if (next) {
      markTask(1, "Spot the rewrite", "Only the Ethernet addresses, the TTL, the IP checksum and the FCS changed. Everything the router did not need stayed untouched.");
    }
  };

  /* Task 5: Encrypted inspection */
  const handleFieldSelect = (g: string, item: FieldItem) => {
    setSelectedField({ o: item.o, len: item.len, g });
    if (simContext && simContext.tls && (g === "ip" || g === "l4" || g === "eth")) {
      markTask(3, "Encrypted, but not invisible", `TLS hid the request. The ${g === "eth" ? "MAC addresses" : g === "ip" ? "IP addresses" : "ports"} are still readable by anyone on the link.`);
    }
  };

  /* Task testing click */
  const handleTaskClick = (idx: number) => {
    if (idx === 0) {
      setMsg("http");
      setTls(false);
      setSit("ok");
      handleStart();
    } else if (idx === 1) {
      if (capHop !== 1) setCapHop(1);
      setCmpPrev(true);
      markTask(1, "Spot what a router rewrites", "Only the Ethernet addresses, the TTL, the IP checksum and the FCS changed.");
    } else if (idx === 2) {
      setSit("flip");
      handleStart();
    } else if (idx === 3) {
      setMsg("http");
      setTls(true);
      setSit("ok");
      handleStart();
    }
  };

  const allTasksDone = done.every(Boolean);

  /* Current Tip */
  const firstUnfinished = done.findIndex((d) => !d);
  const currentTip = firstUnfinished === -1 ? "All four tasks done. Continue to the game." : TIPS[firstUnfinished];

  /* Route Strip Coordinates */
  const RW = { x: [70, 360, 630, 910], y: 38, cw: 84, r: 22 };
  const RT = { x: [34, 152, 270, 386], y: 30, cw: 54, r: 16 };
  const R = isNarrow ? RT : RW;

  /* Dynamic Puck X position */
  const puckX = useMemo(() => {
    if (!activeStep) return 0;
    if (activeStep.wire != null) {
      return (R.x[activeStep.wire] + R.x[activeStep.wire + 1]) / 2;
    }
    const idx = ORDER.indexOf(activeStep.dev as (typeof ORDER)[number]);
    return idx >= 0 ? R.x[idx] : 0;
  }, [activeStep, R]);

  /* Active Decoded Frame for Capture */
  const capturedFrame = useMemo(() => {
    if (!simContext || capHop == null || !capAvailable.has(capHop)) return null;
    return simContext.FR[capHop] || null;
  }, [simContext, capHop, capAvailable]);

  const frameFields = useMemo(() => {
    if (!simContext || !capturedFrame) return [];
    return extractFields(simContext, capturedFrame);
  }, [simContext, capturedFrame]);

  /* Previous frame for diff comparison */
  const prevCapturedFrame = useMemo(() => {
    if (!simContext || !cmpPrev || capHop == null || capHop <= 0) return null;
    return simContext.FR[capHop - 1] || null;
  }, [simContext, cmpPrev, capHop]);

  const changedByteIndices = useMemo(() => {
    const s = new Set<number>();
    if (!capturedFrame || !prevCapturedFrame) return s;
    capturedFrame.b.forEach((byteVal, i) => {
      if (prevCapturedFrame.b[i] !== byteVal) s.add(i);
    });
    return s;
  }, [capturedFrame, prevCapturedFrame]);

  /* Device Rail States */
  const railDev = activeStep?.dev || (activeStep?.wire != null ? null : "pc");
  const railDirClass = activeStep?.fail
    ? "bad"
    : !activeStep
      ? "idle"
      : activeStep.wire != null
        ? activeStep.flip
          ? "bad"
          : "wire"
        : activeStep.dev === "pc"
          ? "down"
          : activeStep.dev === "srv"
            ? "up"
            : activeStep.l === 2
              ? "wire"
              : activeStep.side === "L"
                ? "up"
                : "down";

  const railDirText = activeStep?.fail
    ? "✕ DROPPED"
    : !activeStep
      ? "NOT SENT"
      : activeStep.wire != null
        ? activeStep.flip
          ? "⚡ BIT FLIPPED"
          : "⇄ ON THE WIRE"
        : activeStep.dev === "pc"
          ? "↓ WRAPPING"
          : activeStep.dev === "srv"
            ? "↑ UNWRAPPING"
            : activeStep.l === 2
              ? "◆ READING IP"
              : activeStep.side === "L"
                ? "↑ UNWRAPPING"
                : "↓ RE-WRAPPING";

  return (
    <div className="vz43">
      {/* 1. Header with CyberThulir StepTracker */}
      <StepTracker
        topicSlug={topicId}
        current="visualize"
        label={tracker.label}
        exitHref={tracker.exitHref}
        progressPct={40}
        xp={done.filter(Boolean).length * 10}
      />

      {/* 2. Main Two-Column Layout */}
      <main className="vz43-app">
        {/* Left Column: Simulator, Route, Rail, Nested Encapsulation, Envelope & Tasks */}
        <section className="vz43-left">
          <div className="vz43-heading">
            <div className="vz43-eye">VISUALIZATION · TOPIC 4.3</div>
            <h1>Wrapped, shipped, unwrapped</h1>
            <p className="vz43-sub">
              Watch one message get wrapped layer by layer on the PC, re-wrapped at every router, and unwrapped and checked on the server. Every byte is real.
            </p>
          </div>

          <div className="vz43-sim">
            {/* Canvas Bar with Live Indicator & Centered Toolbar (Matches 4.2 Standard) */}
            <div className="vz43-canvas-bar">
              <span className="network-ready">
                <i />
                {isPlaying ? "Ready" : cur >= 0 ? "PAUSED" : "Ready"}
              </span>

              <div className="vz43-tools">
                <button className="network-viz-secondary"
                  type="button"
                 
                  onClick={handleStart}
                  aria-label="Replay simulation"
                  title="Replay simulation"
                >Replay</button>
                <button className="network-viz-primary" type="button" onClick={handleStart}>Send</button>
              </div>

              <div className="vz43-pill mono">
                {(MSG[msg].n.split(" (")[0] + " · " + (msg !== "http" ? "NO TLS" : tls ? "TLS ON" : "TLS OFF") + " · " + SIT[sit].n).toUpperCase()}
              </div>
            </div>

            {/* Control Bar: Message, TLS, Situation, Speed */}
            <div className="vz43-controlbar">
              <div className="vz43-controlgroup">
                <span className="vz43-lb">MESSAGE</span>
                <div className="vz43-chips">
                  {(Object.keys(MSG) as (keyof typeof MSG)[]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      className={`vz43-chip ${msg === k ? "on" : ""}`}
                      onClick={() => setMsg(k)}
                    >
                      <i style={{ "--c": MSG[k].c } as React.CSSProperties} />
                      {MSG[k].n}
                    </button>
                  ))}
                </div>
              </div>

              <div className="vz43-controlgroup">
                <span className="vz43-lb">TLS</span>
                <div className="vz43-chips">
                  <button
                    type="button"
                    className={`vz43-chip ${!tls ? "on" : ""}`}
                    onClick={() => setTls(false)}
                  >
                    <i style={{ "--c": "#e34b59" } as React.CSSProperties} />
                    Off
                  </button>
                  <button
                    type="button"
                    className={`vz43-chip ${tls ? "on" : ""}`}
                    disabled={msg !== "http"}
                    title={msg !== "http" ? "TLS only applies to the web page here" : ""}
                    onClick={() => setTls(true)}
                  >
                    <i style={{ "--c": "#14a87f" } as React.CSSProperties} />
                    On
                  </button>
                </div>
              </div>

              <div className="vz43-controlgroup">
                <span className="vz43-lb">SITUATION</span>
                <div className="vz43-chips">
                  {(Object.keys(SIT) as (keyof typeof SIT)[]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      className={`vz43-chip ${sit === k ? "on" : ""}`}
                      onClick={() => setSit(k)}
                    >
                      <i style={{ "--c": SIT[k].c } as React.CSSProperties} />
                      {SIT[k].n}
                    </button>
                  ))}
                </div>
              </div>

              <div className="vz43-controlgroup">
                <span className="vz43-lb">SPEED</span>
                <div className="vz43-sliderline">
                  <input
                    type="range"
                    min="0.5"
                    max="4"
                    step="0.5"
                    value={speed}
                    onChange={(e) => setSpeed(parseFloat(e.target.value))}
                    aria-label="Animation speed"
                  />
                  <output>{speed}×</output>
                </div>
              </div>
            </div>

            {/* Route Strip */}
            <div ref={stripRef} className="vz43-strip">
              <svg
                id="vz43-route"
                viewBox={isNarrow ? "0 0 420 96" : "0 0 980 120"}
                role="group"
                aria-label="Network route: Laptop, Link 1, Router 1, Link 2, Router 2, Link 3, Server"
              >
                {/* Wires */}
                <g id="rw">
                  {[0, 1, 2].map((i) => {
                    const a = R.x[i];
                    const b = R.x[i + 1];
                    const m = (a + b) / 2;
                    const L = LINKS[i];
                    const isLive = activeStep?.wire === i;
                    return (
                      <React.Fragment key={`wire-${i}`}>
                        <line className="lk" x1={a + R.r + 4} y1={R.y} x2={b - R.r - 4} y2={R.y} />
                        <line className={`hopln ${L.cls}`} x1={a + R.r + 4} y1={R.y} x2={b - R.r - 4} y2={R.y} />
                        <line className={`lkdash ${isLive ? "live" : ""}`} x1={a + R.r + 4} y1={R.y} x2={b - R.r - 4} y2={R.y} />
                        <text className="rlk" x={m} y={R.y - (isNarrow ? 12 : 14)}>
                          {isNarrow ? ["Eth 1G", "Fibre 10G", "Eth 1G"][i] : `${L.short} · ${L.rt}`}
                        </text>
                      </React.Fragment>
                    );
                  })}
                </g>

                {/* Nodes */}
                <g id="rn">
                  {ORDER.map((id, k) => {
                    const d = DEV[id];
                    const x = R.x[k];
                    const isHere = activeStep?.dev === id;
                    const lastSt = steps.slice(0, cur + 1).reverse().find((t) => t.st && t.st[0] === id)?.st;

                    return (
                      <g
                        key={id}
                        className={`nodeg rnode ${d.k} ${isHere ? "here" : ""}`}
                        transform={`translate(${x} ${R.y})`}
                      >
                        <circle className="ring" r={R.r} />
                        <circle className="body" r={R.r} />
                        <g transform={`scale(${(R.r / 36).toFixed(3)})`}>
                          {d.k === "s" && (
                            <>
                              <rect className="ic" x={-17} y={-16} width={34} height={22} rx={3} />
                              <path className="ic" d="M-23 14h46M-8 6v8M8 6v8" />
                            </>
                          )}
                          {d.k === "r" && (
                            <>
                              <circle className="ic" cx={0} cy={0} r={5} />
                              <path className="ic" d="M0 -8v-12M-4 -16l4 -4 4 4M0 8v12M-4 16l4 4 4 -4M-8 0h-12M-16 -4l-4 4 4 4M8 0h12M16 -4l4 4 -4 4" />
                            </>
                          )}
                          {d.k === "d" && (
                            <>
                              <rect className="ic" x={-16} y={-20} width={32} height={12} rx={3} />
                              <rect className="ic" x={-16} y={-4} width={32} height={12} rx={3} />
                              <rect className="ic" x={-16} y={12} width={32} height={12} rx={3} />
                              <path className="ic" d="M-9 -14h.1M-9 2h.1M-9 18h.1" />
                            </>
                          )}
                        </g>
                        <text
                          className="rname"
                          x={0}
                          y={R.r + (isNarrow ? 18 : 20)}
                          textAnchor="middle"
                          style={{ fontSize: isNarrow ? 10 : 13 }}
                        >
                          {d.n}
                        </text>
                        {isNarrow ? (
                          <text
                            className={`rip ${lastSt ? lastSt[2] : ""}`}
                            x={0}
                            y={R.r + 30}
                            textAnchor="middle"
                            style={{ fontSize: 9 }}
                          >
                            {lastSt ? lastSt[1] : d.role}
                          </text>
                        ) : (
                          <>
                            <text
                              className={`rip ${lastSt ? lastSt[2] : ""}`}
                              x={0}
                              y={R.r + 34}
                              textAnchor="middle"
                            >
                              {lastSt ? lastSt[1] : (d.sub || d.ip)}
                            </text>
                            <text
                              className="rrole"
                              x={0}
                              y={R.r + 46}
                              textAnchor="middle"
                            >
                              {d.role}
                            </text>
                          </>
                        )}
                      </g>
                    );
                  })}
                </g>

                {/* Link Capture Markers */}
                <g id="rc">
                  {[0, 1, 2].map((i) => {
                    const a = R.x[i];
                    const b = R.x[i + 1];
                    const m = (a + b) / 2;
                    const isCapOn = capHop === i && capAvailable.has(i);
                    const label = isNarrow ? (isCapOn ? "◉ CAP" : `L${i + 1}`) : isCapOn ? "◉ CAPTURING" : `◉ LINK ${i + 1}`;
                    return (
                      <g
                        key={`cap-${i}`}
                        className={`capm ${isCapOn ? "on" : ""}`}
                        transform={`translate(${m} ${R.y + (isNarrow ? 20 : 25)})`}
                        tabIndex={0}
                        role="button"
                        onClick={() => {
                          setCapHop(i);
                          setUserPickedCap(true);
                          setSelectedField(null);
                        }}
                        aria-label={`Show capture from link ${i + 1}`}
                      >
                        <rect x={-R.cw / 2} y={isNarrow ? -8 : -10} width={R.cw} height={isNarrow ? 16 : 20} rx={isNarrow ? 8 : 10} />
                        <text>{label}</text>
                      </g>
                    );
                  })}
                </g>

                {/* Travelling Bit Puck */}
                {activeStep && (
                  <g className={`puck ${activeStep.fail ? "dead" : ""}`} style={{ transform: `translate(${puckX}px, ${R.y}px)` }}>
                    {activeStep.wire == null ? (
                      <circle r={R.r + 6} />
                    ) : (
                      <g>
                        <rect x={-23} y={-10} width={46} height={20} rx={10} />
                        <text>Bits</text>
                      </g>
                    )}
                  </g>
                )}
              </svg>
            </div>

            {/* Bench: Device Rail + Nested Encapsulation Hero */}
            <div className="vz43-bench">
              {/* Device Rail */}
              <div className="vz43-rail">
                <div className="who">
                  <div className="dn">{activeStep?.wire != null ? `Link ${activeStep.wire + 1}` : railDev ? DEV[railDev].n : "Ready"}</div>
                  <div className="dr">
                    {activeStep?.wire != null
                      ? `${LINKS[activeStep.wire].media.toUpperCase()} · ${LINKS[activeStep.wire].rt}`
                      : railDev
                        ? `${DEV[railDev].role} · ${DEV[railDev].ip}`
                        : "SENDER · " + NET.pc.ip}
                  </div>
                </div>

                <div className={`vz43-dir ${railDirClass}`}>{railDirText}</div>

                {/* Protocol Stack for This Device */}
                <div className="vz43-rstk" role="group" aria-label="Layers on this device">
                  {[4, 3, 2, 1].map((l) => {
                    const devMeta = railDev ? DEV[railDev] : DEV.pc;
                    const isOff = devMeta && l > devMeta.top;
                    const isVis = Boolean(
                      railDev &&
                      steps.slice(0, cur + 1).some((t) => t.dev === railDev && t.l === l)
                    );
                    const isAct = Boolean(activeStep?.dev === railDev && activeStep?.l === l);
                    const isFail = Boolean(isAct && activeStep?.fail);

                    return (
                      <button
                        key={l}
                        type="button"
                        className={`vz43-rrow ${isOff ? "off" : ""} ${isVis ? "vis" : ""} ${isAct ? (isFail ? "fail" : "act") : ""}`}
                        style={{ "--lc": LC[l] } as React.CSSProperties}
                        onClick={() => {
                          setBanner({
                            title: `${LN[l]} layer`,
                            desc: (isOff ? `${devMeta.n} never opens this layer. ` : "") + JOB[l],
                            kind: "info",
                          });
                        }}
                        aria-label={`${devMeta.n}, ${LN[l]} layer`}
                        title={isOff ? `${devMeta.n} never opens this layer` : ""}
                      >
                        <i>{l}</i>
                        <span>{LN[l]}</span>
                      </button>
                    );
                  })}
                </div>

                <div className={`vz43-delta ${activeStep?.fail ? "bad" : activeStep?.bk || "info"}`}>
                  {activeStep?.wire != null && simContext
                    ? `${((simContext.FR[activeStep.wire].b.length + 20) * 8).toLocaleString("en")} bits`
                    : activeStep?.bub || ""}
                </div>
              </div>

              {/* Encapsulation Hero Diagram */}
              <div className="vz43-hero">
                <span className="vz43-hnote">NOT TO SCALE · THE BAR BELOW IS</span>
                <div className="vz43-nestroot">
                  {!activeStep ? (
                    <div className="vz43-hempty">
                      <b>Nothing wrapped yet</b>
                      Press Send. The data starts small in the middle, and every layer on the way down wraps it once more.
                    </div>
                  ) : (
                    (() => {
                      const parts = activeStep.parts;
                      const has = (k: string) => parts.find((p) => p.k === k);
                      const appPart = has("app") || has("tls");
                      const l4Part = has("l4");
                      const ipPart = has("ip");
                      const ethPart = has("eth");
                      const padPart = has("pad");
                      const fcsPart = has("fcs");

                      const totalBytes = parts.reduce((a, x) => a + x.b, 0);
                      const isRouter = activeStep.dev === "r1" || activeStep.dev === "r2";

                      /* Changed fields detection */
                      const prevStep = cur > 0 ? steps[cur - 1] : null;
                      const isTTLChanged = activeStep.dev === "r1" || activeStep.dev === "r2" || activeStep.wire === 1 || activeStep.wire === 2;
                      const isMacChanged = activeStep.dev === "r1" || activeStep.dev === "r2" || activeStep.wire === 1 || activeStep.wire === 2;

                      /* Inner Data Block */
                      const dataElement = (
                        <div
                          className={`vz43-nd ${appPart?.k === "tls" ? "enc" : ""} ${activeStep.fail && activeStep.chk?.k === "app" ? "failed" : ""}`}
                          style={{ "--lc": appPart?.k === "tls" ? "#b14fd4" : LC[4] } as React.CSSProperties}
                        >
                          <span className="vz43-nl">
                            {appPart
                              ? `DATA · ${appPart.k === "tls" ? "TLS RECORD" : simContext?.udp ? "DNS" : "HTTP"} · ${appPart.b} B ${appPart.k === "tls" ? "🔒" : ""}`
                              : "DATA · 0 B"}
                          </span>
                          {activeStep.chk?.k === "app" && (
                            <span className={`vz43-chk ${activeStep.chk.ok ? "" : "bad"}`}>{activeStep.chk.t}</span>
                          )}
                          <pre>
                            {appPart?.k === "tls"
                              ? simContext?.pay.slice(0, 40).map((x) => hx(x, 2)).join(" ").replace(/((?:\S+ ){10})/g, "$1\n") + " …"
                              : simContext?.udp
                                ? "ID 0x7a1c · standard query\nQ: shop.example  A  IN"
                                : msg === "ack"
                                  ? "no data · 0 B"
                                  : "GET /login HTTP/1.1\nHost: shop.example\nUser-Agent: Mozilla/5.0\n…"}
                          </pre>
                          {activeStep.wire === 2 && activeStep.flip && (
                            <span className="vz43-zap">⚡ 1 bit flipped</span>
                          )}
                        </div>
                      );

                      /* Layer 3 Wrap */
                      const l4Wrapped = l4Part ? (
                        <div
                          className={`vz43-nw ${activeStep.fail && activeStep.chk?.k === "l4" ? "failed" : ""} ${isRouter ? "sealed" : ""}`}
                          style={{ "--lc": LC[3] } as React.CSSProperties}
                        >
                          <span className="vz43-nl">
                            {(simContext?.udp ? "DATAGRAM · " : "SEGMENT · ") + (l4Part.b + (appPart?.b || 0)) + " B"}
                          </span>
                          {activeStep.chk?.k === "l4" && (
                            <span className={`vz43-chk ${activeStep.chk.ok ? "" : "bad"}`}>{activeStep.chk.t}</span>
                          )}
                          {isRouter && <span className="vz43-seal">🔒 not opened by the router</span>}
                          <div className="vz43-nr">
                            <div className="vz43-nh">
                              <div className="vz43-ht">{simContext?.udp ? "UDP · 8 B" : "TCP · 20 B"}</div>
                              <div className="vz43-f"><span>ports</span><b>{simContext?.sport}→{simContext?.dport}</b></div>
                              {!simContext?.udp && <div className="vz43-f"><span>flags</span><b>{msg === "ack" ? "ACK" : "PSH ACK"}</b></div>}
                            </div>
                            <div className="vz43-ni">{dataElement}</div>
                          </div>
                        </div>
                      ) : (
                        dataElement
                      );

                      /* Layer 2 Wrap */
                      const ipWrapped = ipPart ? (
                        <div
                          className={`vz43-nw ${activeStep.fail && activeStep.chk?.k === "ip" ? "failed" : ""}`}
                          style={{ "--lc": LC[2] } as React.CSSProperties}
                        >
                          <span className="vz43-nl">
                            {"PACKET · " + (20 + (l4Part ? l4Part.b + (appPart?.b || 0) : 0)) + " B"}
                          </span>
                          {activeStep.chk?.k === "ip" && (
                            <span className={`vz43-chk ${activeStep.chk.ok ? "" : "bad"}`}>{activeStep.chk.t}</span>
                          )}
                          <div className="vz43-nr">
                            <div className="vz43-nh">
                              <div className="vz43-ht">IPv4 · 20 B</div>
                              <div className="vz43-f"><span>src</span><b>{NET.pc.ip}</b></div>
                              <div className="vz43-f"><span>dst</span><b>{simContext?.dst}</b></div>
                              <div className={`vz43-f ${isTTLChanged ? "chg" : ""}`}>
                                <span>TTL</span>
                                <b>{ipPart.ttl}</b>
                              </div>
                            </div>
                            <div className="vz43-ni">{l4Wrapped}</div>
                          </div>
                        </div>
                      ) : (
                        l4Wrapped
                      );

                      /* Layer 1 Wrap */
                      const ethWrapped = ethPart ? (
                        <div
                          className={`vz43-nw ${activeStep.fail && activeStep.chk?.k === "eth" ? "failed" : ""} ${activeStep.bits ? "wire" : ""}`}
                          style={{ "--lc": LC[1] } as React.CSSProperties}
                        >
                          <span className="vz43-nl">{"FRAME · " + totalBytes + " B"}</span>
                          {activeStep.chk?.k === "eth" && (
                            <span className={`vz43-chk ${activeStep.chk.ok ? "" : "bad"}`}>{activeStep.chk.t}</span>
                          )}
                          <div className="vz43-nr">
                            <div className="vz43-nh">
                              <div className="vz43-ht">ETHERNET · 14 B</div>
                              <div className={`vz43-f ${isMacChanged ? "chg" : ""}`}>
                                <span>dst</span>
                                <b title={NET[LINKS[ethPart.link || 0].dst].mac}>
                                  {shortMac(NET[LINKS[ethPart.link || 0].dst].mac)}
                                </b>
                              </div>
                              <div className={`vz43-f ${isMacChanged ? "chg" : ""}`}>
                                <span>src</span>
                                <b title={NET[LINKS[ethPart.link || 0].src].mac}>
                                  {shortMac(NET[LINKS[ethPart.link || 0].src].mac)}
                                </b>
                              </div>
                            </div>
                            <div className="vz43-ni">{ipWrapped}</div>
                            {padPart && (
                              <div className="vz43-np">
                                PAD<br />{padPart.b} B
                              </div>
                            )}
                            {fcsPart && (
                              <div className="vz43-nt">
                                <div className="vz43-ht">FCS · 4 B</div>
                                <div className={`vz43-f ${isMacChanged ? "chg" : ""}`}>
                                  <b>{fcsPart.v.slice(0, 6)}</b>
                                </div>
                                <div className={`vz43-f ${isMacChanged ? "chg" : ""}`}>
                                  <b>{fcsPart.v.slice(6)}</b>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      ) : (
                        ipWrapped
                      );

                      return ethWrapped;
                    })()
                  )}
                </div>
              </div>
            </div>

            {/* Prediction Prompt Card */}
            {showPred && (
              <div className="vz43-pred">
                <b>Before it goes: where will it be dropped?</b>
                <div className="vz43-chips">
                  {Object.entries(GUESS).map(([k, name]) => (
                    <button
                      key={k}
                      type="button"
                      className="vz43-chip"
                      onClick={() => handleGuess(k)}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* To-Scale Envelope Bar & Sizing */}
            <div className="vz43-envhead">
              <div className="vz43-cap">TO SCALE · {activeStep ? activeStep.unit.toUpperCase() : ""}</div>
              <div className="vz43-units">
                {["Data", simContext?.udp ? "Datagram" : "Segment", "Packet", "Frame", "Bits"].map((u) => (
                  <span
                    key={u}
                    style={{ "--uc": UCOL[u] } as React.CSSProperties}
                    className={activeStep?.unit === u ? "on" : ""}
                  >
                    {u}
                  </span>
                ))}
              </div>
            </div>

            <div className="vz43-sizes">
              {activeStep ? (
                (() => {
                  const tot = activeStep.parts.reduce((a, p) => a + p.b, 0);
                  const isF = activeStep.parts[0]?.k === "eth";
                  const use = simContext?.N || 0;
                  const hdr = tot - (activeStep.parts.some((p) => p.k === "app" || p.k === "tls") ? simContext?.P || 0 : 0) - (isF ? simContext?.pad || 0 : 0);

                  return (
                    <span>
                      <em>{tot} B</em>
                      {isF && (
                        <>
                          {" "}· headers + FCS {hdr} B
                          {simContext?.pad ? ` · padding ${simContext.pad} B` : ""}
                          {" "}· useful data{" "}
                          <span className={Math.round((use / tot) * 100) < 50 ? "warn" : "ok"}>
                            {use} B ({Math.round((use / tot) * 100)}%)
                          </span>
                          {activeStep.bits && " · +20 B preamble and gap on the wire"}
                        </>
                      )}
                      {!isF && activeStep.parts.length > 1 && (
                        <> · headers {tot - (simContext?.P || 0)} B</>
                      )}
                      {simContext?.tls && activeStep.parts.some((p) => p.k === "tls") && (
                        <> · TLS adds 22 B</>
                      )}
                    </span>
                  );
                })()
              ) : (
                ""
              )}
            </div>

            <div className={`vz43-env ${activeStep?.bits ? "bits" : ""} ${activeStep?.fail ? "dead" : ""}`}>
              {activeStep?.parts.map((p, idx) => (
                <button
                  key={`${p.k}-${idx}`}
                  type="button"
                  className={`seg ${p.k === "pad" ? "pad" : ""} ${p.k === "tls" ? "enc" : ""}`}
                  style={{
                    "--lc": PCOL[p.k],
                    "--g": Math.max(p.b, 6),
                  } as React.CSSProperties}
                  title={`${p.t}: ${p.b} bytes`}
                  onClick={() => {
                    const l = p.k === "app" || p.k === "tls" ? 4 : p.k === "l4" ? 3 : p.k === "ip" ? 2 : 1;
                    setBanner({
                      title: `${LN[l]} layer`,
                      desc: JOB[l],
                      kind: "info",
                    });
                  }}
                >
                  <b>{p.t} <span className="by">{p.b} B</span></b>
                  <span>{p.v}</span>
                </button>
              ))}
            </div>

            {/* Milestone Steps Row (Exact Match to 4.1 & 4.2 UI) */}
            <div className="vz43-stepsrow">
              <div
                className={`vz43-st ${done[0] ? "d" : ""}`}
                onClick={() => handleTaskClick(0)}
                title="Click to test Task 1"
              >
                <span className="vz43-step-ic">
                  <Icon name={done[0] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>1. Deliver it end to end</b>
                  <span>PC to server delivery.</span>
                </div>
              </div>

              <div
                className={`vz43-st ${done[1] ? "d" : ""}`}
                onClick={() => handleTaskClick(1)}
                title="Click to test Task 2"
              >
                <span className="vz43-step-ic">
                  <Icon name={done[1] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>2. Spot what a router rewrites</b>
                  <span>Compare Hop 1 and Hop 2.</span>
                </div>
              </div>

              <div
                className={`vz43-st ${done[2] ? "d" : ""}`}
                onClick={() => handleTaskClick(2)}
                title="Click to test Task 3"
              >
                <span className="vz43-step-ic">
                  <Icon name={done[2] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>3. Make it fail at a layer</b>
                  <span>Test bit corruption or bad IP.</span>
                </div>
              </div>

<div
                className={`vz43-st ${done[3] ? "d" : ""}`}
                onClick={() => handleTaskClick(3)}
                title="Click to test Task 4"
              >
                <span className="vz43-step-ic">
                  <Icon name={done[3] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>4. Encrypt it, read the headers</b>
                  <span>TLS protects payload, not IP.</span>
                </div>
              </div>
            </div>

            <div className="vz43-tip">
              <b>NEXT STEP</b>
              <span>{currentTip}</span>
            </div>
          </div>
        </section>

        {/* Right Column: Wireshark Packet Capture Panel */}
        <aside className="vz43-right">
          <section className="vz43-sidecard vz43-capcard">
            <div className="vz43-sidehead">
              <b>PACKET CAPTURE</b>
              <span className="vz43-hop">
                {capHop != null ? `LINK ${capHop + 1} · ${LINKS[capHop].short.toUpperCase()}` : simContext ? "WAITING" : "NOTHING YET"}
              </span>
            </div>

            {/* Hop selector chips */}
            <div className="vz43-chips" role="group" aria-label="Capture on">
              {[0, 1, 2].map((i) => (
                <button
                  key={i}
                  type="button"
                  className={`vz43-chip ${capHop === i ? "on" : ""}`}
                  disabled={!capAvailable.has(i)}
                  onClick={() => {
                    setCapHop(i);
                    setUserPickedCap(true);
                    setSelectedField(null);
                  }}
                >
                  <i style={{ "--c": LINKS[i].c } as React.CSSProperties} />
                  Link {i + 1}
                </button>
              ))}
            </div>

            {/* Capture Content */}
            {!capturedFrame ? (
              <div className="vz43-empty">
                {simContext
                  ? `No frame has crossed ${capHop == null ? "a link" : `link ${capHop + 1}`} yet. A capture appears once the bits are on the wire.`
                  : "Send a request. Each frame is captured as it crosses a link, byte for byte, the way Wireshark shows it."}
              </div>
            ) : (
              <>
                <div className="vz43-cmeta">
                  <b>{capturedFrame.b.length} B frame</b> · {((capturedFrame.b.length + 20) * 8).toLocaleString("en")} bits on the wire ·{" "}
                  {us(((capturedFrame.b.length + 20) * 8) / (LINKS[capHop || 0].rate * 1e-6))} at {LINKS[capHop || 0].rt}
                  {capturedFrame.flip && (
                    <>
                      <br />
                      <b style={{ color: "#a46b08" }}>⚡ byte {capturedFrame.flip.at} arrived damaged</b>
                    </>
                  )}
                </div>

                {capHop != null && capHop > 0 && (
                  <button
                    type="button"
                    className={`vz43-btn vz43-cmpb ${cmpPrev ? "on" : ""}`}
                    onClick={handleToggleCompare}
                  >
                    <i>{cmpPrev ? "✓" : ""}</i>
                    Compare with link {capHop}
                  </button>
                )}

                {/* Protocol Field Tree */}
                <div className="vz43-tree">
                  {(() => {
                    let lastGroup = "";
                    return frameFields.map((field, idx) => {
                      const gg = field.g === "l4" ? { n: simContext?.udp ? "UDP" : "TCP", lc: LC[3] } : GRP[field.g];
                      const isNewGroup = field.g !== lastGroup;
                      if (isNewGroup) lastGroup = field.g;

                      const groupSize = frameFields.filter((y) => y.g === field.g).reduce((a, y) => a + y.len, 0);

                      let isFieldChanged = false;
                      for (let bIdx = field.o; bIdx < field.o + field.len; bIdx++) {
                        if (changedByteIndices.has(bIdx)) isFieldChanged = true;
                      }

                      const isSelected = selectedField?.o === field.o && selectedField?.len === field.len;
                      const isFcsBad = capturedFrame.flip && field.g === "fcs";

                      return (
                        <React.Fragment key={`${field.n}-${idx}`}>
                          {isNewGroup && (
                            <div className="vz43-tg" style={{ "--lc": gg.lc } as React.CSSProperties}>
                              {gg.n}
                              <s>{groupSize} B</s>
                            </div>
                          )}
                          <button
                            type="button"
                            className={`vz43-tf ${isSelected ? "on" : ""} ${isFieldChanged ? "chg" : ""} ${isFcsBad ? "bad" : ""}`}
                            style={{ "--lc": gg.lc } as React.CSSProperties}
                            onClick={() => handleFieldSelect(field.g, field)}
                          >
                            <span>{field.n}</span>
                            <b>
                              {field.v}
                              {isFcsBad && ` ✕ (recomputed 0x${hx(capturedFrame.rx || 0, 8)})`}
                            </b>
                          </button>
                        </React.Fragment>
                      );
                    });
                  })()}
                </div>

                {/* Hex + ASCII Dump (8 bytes per row) */}
                <div className="vz43-hexwrap">
                  <div className="vz43-hexhead">
                    <span>OFFSET &nbsp;HEX</span>
                    <span>ASCII</span>
                  </div>
                  <div className="vz43-hx">
                    {(() => {
                      const rows: React.ReactNode[] = [];
                      const b = capturedFrame.b;

                      for (let r = 0; r < b.length; r += 8) {
                        const hexSpans: React.ReactNode[] = [];
                        const ascSpans: React.ReactNode[] = [];

                        for (let i = r; i < r + 8; i++) {
                          if (i >= b.length) {
                            hexSpans.push(<span key={`empty-${i}`}>{"   "}</span>);
                            continue;
                          }

                          const fieldMatch = frameFields.find((f) => i >= f.o && i < f.o + f.len);
                          const gName = fieldMatch?.g || "eth";
                          const isSel = selectedField && i >= selectedField.o && i < selectedField.o + selectedField.len;
                          const isChg = changedByteIndices.has(i);
                          const isFlp = capturedFrame.flip && i === capturedFrame.flip.at;

                          const byteVal = b[i];
                          const asciiChar = byteVal >= 32 && byteVal < 127 ? String.fromCharCode(byteVal) : "·";

                          hexSpans.push(
                            <span
                              key={`hex-${i}`}
                              className={`b ${HXG[gName]} ${isSel ? "sel" : ""} ${isChg ? "chg" : ""} ${isFlp ? "flp" : ""}`}
                              onClick={() => {
                                if (fieldMatch) handleFieldSelect(fieldMatch.g, fieldMatch);
                              }}
                            >
                              {hx(byteVal, 2)}
                            </span>
                          );
                          if (i % 8 === 3) hexSpans.push("  ");
                          else hexSpans.push(" ");

                          ascSpans.push(
                            <span
                              key={`asc-${i}`}
                              className={`a ${HXG[gName]} ${isSel ? "sel" : ""}`}
                            >
                              {asciiChar}
                            </span>
                          );
                        }

                        rows.push(
                          <div key={`row-${r}`}>
                            <span className="off">{hx(r, 4)}</span>
                            {hexSpans}
                            <span className="asc">{ascSpans}</span>
                          </div>
                        );
                      }
                      return rows;
                    })()}
                  </div>
                </div>

                <div className="vz43-capnote">
                  {cmpPrev ? (
                    <>
                      <b>{changedByteIndices.size} of {capturedFrame.b.length} bytes changed:</b>{" "}
                      {Array.from(
                        new Set(
                          frameFields
                            .filter((x) => {
                              for (let i = x.o; i < x.o + x.len; i++) {
                                if (changedByteIndices.has(i)) return true;
                              }
                              return false;
                            })
                            .map((x) => x.n)
                        )
                      ).join(", ")}
                      . {capturedFrame.flip ? "One of those is the damaged byte. Apart from it, the" : "The"} IP addresses, ports and data are byte-for-byte the same.
                    </>
                  ) : simContext?.tls ? (
                    "The payload is unreadable, but look at the headers: MAC addresses, IP addresses and ports are all in plain view. Select one."
                  ) : msg === "http" ? (
                    "No TLS: the request is readable in the ASCII column. Anyone capturing this link can read it."
                  ) : (
                    "Select a field to see its bytes. Colours match the layer that wrote them."
                  )}
                </div>
              </>
            )}
          </section>
          <section className="vz43-capcard" aria-label="Tip">
            <div className="vz43-sidehead"><b>TIP</b></div>
            <p className="vz43-tip">Each device reads the headers it needs, then adds or removes its own layer as the data travels across the network.</p>
          </section>
          <SimulationLog event={banner.title + " — " + banner.desc} />
        </aside>
      </main>

      {/* 3. Footer Bar with Back and Continue (Exact Match to 4.2 Standard) */}
      <footer className="vz43-foot">
        <Link href={stageHref({ id: topicId }, "concept")} className="btn vz43-back">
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
          disabled={!allTasksDone}
        >
          Continue to Game
          <Icon name="ic-arrow" size={15} style={{ stroke: "#fff" }} />
        </StageContinue>
      </footer>
    </div>
  );
}

export default VisualizeScreen43;
