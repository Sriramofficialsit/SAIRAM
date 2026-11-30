"use client";
import { observeSimulationLog } from "../../shared/simulationFeedback";
import { PlaybackClock, mountSpeedControl } from "../../shared/playbackSpeed";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import "./visualize.css";

// Static, reviewed markup from the supplied simulation; never API/user HTML.
const SIMULATION_MARKUP = "<main class=\"app\">\n <section class=\"left\">\n  <div class=\"heading\"><div class=\"eye\">VISUALIZATION · TOPIC 6.1</div><h1>Which program gets the packet?</h1>\n   <p class=\"sub\">One server, one IP address, five programs. Pick a destination port and a transport, send, and watch the server’s operating system read the port to choose the program. Then watch the ports swap on the way back, see what an on-path observer can read, and scan the server for open ports.</p></div>\n  <div class=\"sim\">\n   <div class=\"top\"><span class=\"network-ready\"><i></i>Ready</span><div class=\"pill\" id=\"cc\"></div><div class=\"top-actions\"><button type=\"button\" class=\"rp\" id=\"rp\">REPLAY</button><button type=\"button\" class=\"continue\" id=\"sd\">SEND</button></div></div>\n   <div class=\"controlbar\">\n    <div class=\"controlgroup\"><span class=\"lb\">DESTINATION PORT</span><div class=\"chips\" id=\"c-port\"></div></div>\n    <div class=\"controlgroup\"><span class=\"lb\">TRANSPORT</span><div class=\"chips\" id=\"c-pr\"></div></div>\n    <div class=\"controlgroup\"><span class=\"lb\">FROM</span><div class=\"chips\" id=\"c-win\"></div></div>\n    <div class=\"controlgroup\"><span class=\"lb\">SSH LISTENS ON</span><div class=\"chips\" id=\"c-ssh\"></div></div>\n    <div class=\"controlgroup\"><span class=\"lb\">RECON</span><div class=\"chips\" id=\"c-scan\"></div></div>\n   </div>\n   <div class=\"netwrap\">\n    <svg id=\"map\" viewBox=\"0 0 1200 616\" role=\"group\" aria-label=\"A laptop with two client windows, the internet path with an on-path observer, and a server whose operating system hands packets to five programs by port number. A ruler below shows the three port ranges.\">\n     <g id=\"zones\"></g><g id=\"links\"></g><g id=\"nodes\"></g><g id=\"ruler\"></g><g id=\"pks\"></g><g id=\"bubs\"></g>\n    </svg>\n   </div>\n   <div class=\"legend\" aria-label=\"What each mark means\">\n    <span style=\"--f:#fff1bd;--b:#f3b72e\"><i></i>Request (src port → dst port)</span>\n    <span style=\"--f:#eef6ff;--b:#8cbaff\"><i style=\"border-style:dashed\"></i>Reply, ports swapped</span>\n    <span style=\"--f:#fff0f0;--b:#ed626b\"><i></i>Refused or unreachable</span>\n    <span style=\"--f:#a78bfa;--b:#a78bfa\"><i style=\"border-radius:50%\"></i>Scan probe</span>\n    <span style=\"--f:#f0eaff;--b:#aa8aff\"><i></i>Operating system</span>\n   </div>\n   <div class=\"ban\" role=\"status\" aria-live=\"polite\"><i id=\"bi\">✓</i><div><b id=\"bt\"></b><span id=\"bx\"></span></div></div>\n   <div class=\"cap\">THE PACKET’S JOURNEY</div>\n   <div class=\"conv\" id=\"route\"></div>\n   <div class=\"stepsrow\">\n    <div class=\"st\" id=\"s1\"><div class=\"ck\">✓</div><div><b>1. One address, many programs</b><span>Send to :443, then to :80. Same IP, different program.</span></div></div>\n    <div class=\"st\" id=\"s2\"><div class=\"ck\">✓</div><div><b>2. Two windows, two source ports</b><span>Send to :443 from Window 1, then from Window 2. Compare the rows.</span></div></div>\n    <div class=\"st\" id=\"s3\"><div class=\"ck\">✓</div><div><b>3. TCP and UDP are separate</b><span>Send to :80 over UDP. TCP 80 is open. Is UDP 80?</span></div></div>\n    <div class=\"st\" id=\"s4\"><div class=\"ck\">✓</div><div><b>4. Plain text leaks</b><span>Log in over Telnet, then over SSH. Read what the observer sees.</span></div></div>\n    <div class=\"st\" id=\"s5\"><div class=\"ck\">✓</div><div><b>5. A new port does not hide it</b><span>Move SSH to :2222, then scan all ports.</span></div></div>\n   </div>\n  </div>\n </section>\n <aside class=\"right\" aria-label=\"Packet and NAT details\">\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>PACKET INSPECTOR</b><span class=\"hop\" id=\"hp\">READY</span></div><div class=\"hdr\" id=\"hd\"></div></section>\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>CONNECTIONS</b><div class=\"hb\"><span class=\"hop\" id=\"tk\">EMPTY</span><button class=\"clr\" id=\"clr\">CLEAR</button></div></div>\n   <div class=\"tbl\" id=\"tb\"></div><div class=\"note\" id=\"tn\"></div></section>\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>PORT SCAN</b><span class=\"hop\" id=\"sk\">NOT RUN</span></div>\n   <div class=\"tbl sc\" id=\"sc\"></div><div class=\"note\" id=\"sn\"></div></section>\n </aside>\n \n<p class=\"task-status\" id=\"task-status\" role=\"status\"></p></main>";

// Adapted from Networking_6_1_viz.html. This imperative SVG engine owns only
// its mount subtree; React owns the lesson chrome and server-backed progress.
function mountSimulation(root: HTMLDivElement, onTasksComplete: (complete: boolean) => void = () => {}) {
  const clock = new PlaybackClock();
  mountSpeedControl(root.querySelector(".controlbar")!, clock);
  // Reposition existing elements only; their IDs and simulation handlers stay intact.
  const sidebar = root.querySelector<HTMLElement>(".right")!;
  const details = document.createElement("section");
  details.className = "sidecard simulation-events";
  for (const selector of [".ban", ".cap", ".conv"]) {
    const element = root.querySelector(selector);
    if (element) details.appendChild(element);
  }
  sidebar.append(details);
  root.querySelector(".sim")!.appendChild(root.querySelector(".task-status")!);
  sidebar.setAttribute("aria-label", "Packet inspector, connections and port scan details");
  sidebar.tabIndex = 0;


  const stopLog = observeSimulationLog(sidebar, root.querySelector("#bt")!);
  const frames = new Set<number>();
  const timers = new Set<number>();
  let disposed = false;
  const requestAnimationFrame = (callback: FrameRequestCallback) => {
    const id = clock.frame(time => { frames.delete(id); if (!disposed) callback(time); });
    frames.add(id); return id;
  };
  const setTimeout = (callback: () => void, delay: number) => {
    const id = window.setTimeout(() => { timers.delete(id); if (!disposed) callback(); }, delay / clock.rate);
    timers.add(id); return id;
  };
'use strict';
const $: any = (id?: any) => root.querySelector("#" + id), NS: any = 'http://www.w3.org/2000/svg';
function sv(t?: any, a?: any, p?: any): any { const e: any = document.createElementNS(NS, t); for (const k in a)
    e.setAttribute(k, a[k]); if (p)
    p.appendChild(e); return e; }
const RM: any = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const V: any = RM ? 0.9 : 0.34;
/* ---------- the world ---------- */
const CIP: any = '198.51.100.20', SIP: any = '203.0.113.5';
const WY: any = { 1: 160, 2: 300 }, WX: any = 46, WW: any = 200, GX1: any = 287, EX1: any = 330, LY: any = 240, SX0: any = 840, GX2: any = 875, CX: any = 920, CW: any = 240, OBX: any = 590, OBY: any = 398;
const ROWY: any = { ssh: 112, tel: 184, dns: 256, http: 328, https: 400 };
const SEG: any = [[0, 1023, 60, 330, 'Well-known', '0 – 1023', 'wk'], [1024, 49151, 330, 820, 'Registered', '1024 – 49151', 'rg'], [49152, 65535, 820, 1140, 'Dynamic (ephemeral)', '49152 – 65535', 'dy']];
const PORTS: any = [[22, ':22 SSH'], [23, ':23 Telnet'], [53, ':53 DNS'], [80, ':80 HTTP'], [443, ':443 HTTPS'], [2222, ':2222'], [3389, ':3389 RDP']];
const ANCH: any = { lap: [176, 448], gate: [700, 186], obs: [OBX, 462], srv: [1008, 462] };
/* ---------- state ---------- */
let port: any = 443, proto: any = 'tcp', win: any = 1, sshAt: any = 22;
let conns: any = [], nextEp: any = 51514, scanRes: any = null, scanMoved: any = false;
let tok: any = 0, T0: any = 0, R: any = null, last: any = null, lastH: any = '', lastT: any = '', lastS: any = '', lastJ: any = null;
const got: any = {}, done: any = [0, 0, 0, 0, 0];
function progs(): any {
    return [
        { id: 'ssh', name: 'SSH', what: 'Encrypted remote login', enc: 1, ports: [['tcp', sshAt]] },
        { id: 'tel', name: 'Telnet', what: 'Remote login, outdated', enc: 0, ports: [['tcp', 23]] },
        { id: 'dns', name: 'DNS', what: 'Turns names into addresses', enc: 0, ports: [['udp', 53], ['tcp', 53]] },
        { id: 'http', name: 'HTTP', what: 'Web pages', enc: 0, ports: [['tcp', 80]] },
        { id: 'https', name: 'HTTPS', what: 'Encrypted web, UDP for HTTP/3', enc: 1, ports: [['tcp', 443], ['udp', 443]] }
    ];
}
function owner(pr?: any, p?: any): any { let r: any = null; progs().forEach((g?: any) => g.ports.forEach((q?: any) => { if (q[0] === pr && q[1] === p)
    r = g; })); return r; }
const PR: any = (pr?: any) => pr.toUpperCase(), other: any = (pr?: any) => pr === 'tcp' ? 'udp' : 'tcp';
function svc(p?: any): any { return ({ 22: 'SSH', 23: 'Telnet', 53: 'DNS', 80: 'HTTP', 443: 'HTTPS', 2222: 'SSH on a custom port', 3389: 'Remote Desktop' } as any)[p]; }
function app(p?: any, pr?: any): any { pr = pr || proto; if (pr === 'udp' && p !== 53 && p !== 443)
    return 'UDP test tool'; return (p === 80 || p === 443) ? 'Browser tab' : p === 53 ? 'DNS lookup' : p === 3389 ? 'Remote Desktop' : 'Terminal'; }
function rng(p?: any): any { return p <= 1023 ? 'Well-known' : p <= 49151 ? 'Registered' : 'Dynamic (ephemeral)'; }
function px(p?: any): any { for (const s of SEG)
    if (p <= s[1])
        return s[2] + (p - s[0]) / (s[1] - s[0]) * (s[3] - s[2]); return 1140; }
function portAt(x?: any): any { for (const s of SEG)
    if (x <= s[3])
        return Math.round(s[0] + (x - s[2]) / (s[3] - s[2]) * (s[1] - s[0])); return 65535; }
function findRow(w?: any, pr?: any, p?: any): any { return conns.find((r?: any) => r.w === w && r.pr === pr && r.p === p) || null; }
/* what the client puts on the wire */
function pay(p?: any, pr?: any, open?: any): any {
    if (pr === 'tcp' && !open)
        return { t: 'No data yet, only a request to connect', enc: 0, cred: 0 };
    if (pr === 'udp' && p !== 53 && p !== 443)
        return { t: 'A test datagram', enc: 0, cred: 0 };
    if (p === 443)
        return { t: 'POST /login user=alex pass=Sunflower7', enc: 1, how: pr === 'udp' ? 'QUIC (HTTP/3)' : 'TLS', cred: 1 };
    if (p === 80)
        return { t: 'POST /login user=alex pass=Sunflower7', enc: 0, cred: 1 };
    if (p === 22 || p === 2222)
        return { t: 'login alex, password Sunflower7', enc: 1, how: 'SSH', cred: 1 };
    if (p === 23)
        return { t: 'login: alex  Password: Sunflower7', enc: 0, cred: 1 };
    if (p === 53)
        return { t: 'Query: address of shop.example?', enc: 0, cred: 0 };
    return { t: 'Connection request', enc: 0, cred: 0 };
}
function rpay(g?: any, pr?: any): any {
    return ({
        ssh: { t: 'Welcome, alex', enc: 1, how: 'SSH' },
        tel: { t: 'Welcome, alex. $', enc: 0 },
        dns: { t: 'shop.example is 203.0.113.80', enc: 0 },
        http: { t: '200 OK, Set-Cookie: session=7f3a91', enc: 0, cred: 1 },
        https: { t: '200 OK, Set-Cookie: session=7f3a91', enc: 1, how: pr === 'udp' ? 'QUIC (HTTP/3)' : 'TLS' }
    } as any)[g.id];
}
const SCR: any = '8f2c 91ae 07d4 c3b1 5e60 …';
/* ---------- draw ---------- */
function drawNet(): any {
    const z: any = $('zones');
    z.innerHTML = '';
    function zone(c?: any, x?: any, w?: any, t?: any): any { const g: any = sv('g', { class: 'zn ' + c }, z); sv('rect', { x, y: 30, width: w, height: 456, rx: 22 }, g); sv('text', { x: x + 20, y: 58 }, g).textContent = t; }
    zone('c', 24, 306, 'Laptop · ' + CIP);
    zone('i', 352, 466, 'Internet · the path between');
    zone('s', 840, 336, 'Server · ' + SIP);
    const L: any = $('links');
    L.innerHTML = '';
    const ln: any = (a?: any, b?: any, c?: any) => sv('line', { class: 'lk' + (c ? ' ' + c : ''), x1: a[0], y1: a[1], x2: b[0], y2: b[1] }, L);
    [1, 2].forEach((w?: any) => ln([WX + WW, WY[w]], [GX1 - 15, WY[w]]));
    ln([GX1 + 15, LY], [GX2 - 15, LY], 'main');
    sv('line', { class: 'tap', id: 'tap', x1: OBX, y1: LY, x2: OBX, y2: OBY - 24 }, L);
    progs().forEach((g?: any) => ln([GX2 + 15, ROWY[g.id]], [CX, ROWY[g.id]]));
    const nd: any = $('nodes');
    nd.innerHTML = '';
    function gate(id?: any, x?: any, y0?: any, y1?: any): any {
        const g: any = sv('g', { class: 'gate', id }, nd);
        sv('rect', { x: x - 15, y: y0, width: 30, height: y1 - y0, rx: 11 }, g);
        sv('text', { transform: 'translate(' + x + ' ' + ((y0 + y1) / 2) + ') rotate(-90)' }, g).textContent = 'OPERATING SYSTEM';
    }
    gate('g1', GX1, 100, 380);
    gate('g2', GX2, 80, 436);
    [1, 2].forEach((w?: any) => {
        const y: any = WY[w], y0: any = y - 44, g: any = sv('g', { class: 'win', id: 'w' + w, 'data-win': w, tabindex: 0, role: 'button' }, nd);
        sv('rect', { class: 'wb', x: WX, y: y0, width: WW, height: 88, rx: 12 }, g);
        sv('path', { class: 'wt', d: 'M' + (WX + 1) + ' ' + (y0 + 20) + 'v-8a11 11 0 0 1 11-11h' + (WW - 24) + 'a11 11 0 0 1 11 11v8z' }, g);
        [12, 22, 32].forEach((dx?: any) => sv('circle', { class: 'dot', cx: WX + dx, cy: y0 + 11, r: 3 }, g));
        sv('text', { class: 'wn', x: WX + 14, y: y0 + 40 }, g);
        sv('text', { class: 'ws', x: WX + 14, y: y0 + 58 }, g);
        sv('text', { class: 'wst', x: WX + 14, y: y0 + 76 }, g);
    });
    progs().forEach((gp?: any) => {
        const y: any = ROWY[gp.id], y0: any = y - 29, g: any = sv('g', { class: 'prog', id: 'p_' + gp.id, 'data-prog': gp.id, tabindex: 0, role: 'button' }, nd);
        sv('rect', { class: 'pb', x: CX, y: y0, width: CW, height: 58, rx: 12 }, g);
        sv('text', { class: 'pn', x: CX + 14, y: y - 5 }, g).textContent = gp.name;
        sv('text', { class: 'pp', x: CX + 14, y: y + 14 }, g).textContent = gp.ports.map((q?: any) => PR(q[0]) + ' :' + q[1]).join(' · ');
        sv('text', { class: 'ptag ' + (gp.enc ? 'enc' : 'pl'), x: CX + CW - 12, y: y - 5 }, g).textContent = gp.enc ? 'ENCRYPTED' : 'PLAIN TEXT';
        sv('text', { class: 'pls', x: CX + CW - 12, y: y + 14 }, g);
    });
    const o: any = sv('g', { class: 'obs', id: 'obs', transform: 'translate(' + OBX + ' ' + OBY + ')' }, nd);
    sv('circle', { class: 'ring', r: 22 }, o);
    sv('circle', { class: 'body', r: 22 }, o);
    sv('path', { class: 'ic', d: 'M-12 0c4-6 8-8 12-8s8 2 12 8c-4 6-8 8-12 8s-8-2-12-8z' }, o);
    sv('circle', { class: 'ic', r: 3.5 }, o);
    sv('text', { class: 'on1', x: 32, y: -3 }, o).textContent = 'On-path observer';
    sv('text', { class: 'on2', x: 32, y: 13 }, o).textContent = 'Reads anything not encrypted';
    drawRuler();
    paint();
}
function drawRuler(sweepX?: any): any {
    const g: any = $('ruler');
    g.innerHTML = '';
    SEG.forEach((s?: any) => {
        sv('rect', { class: 'rs ' + s[6], x: s[2], y: 540, width: s[3] - s[2], height: 14, rx: s[6] === 'wk' ? 7 : s[6] === 'dy' ? 7 : 0 }, g);
        sv('text', { class: 'rn', x: (s[2] + s[3]) / 2, y: 574 }, g).textContent = s[4];
        sv('text', { class: 'rr', x: (s[2] + s[3]) / 2, y: 590 }, g).textContent = s[5];
    });
    sv('text', { class: 'rnote', x: 1140, y: 608 }, g).textContent = 'Port numbers 0 – 65535 · widths not to scale';
    if (sweepX != null) {
        (scanRes || []).forEach((r?: any) => { const x: any = px(r.p), m: any = sv('g', { class: 'fm' }, g); sv('circle', { cx: x, cy: 547, r: 6 }, m); });
        const s: any = sv('g', { class: 'sweep' }, g);
        sv('line', { x1: sweepX, y1: 510, x2: sweepX, y2: 562 }, s);
        sv('text', { x: Math.max(90, Math.min(1110, sweepX)), y: 504 }, s).textContent = ':' + portAt(sweepX);
        return;
    }
    const row: any = findRow(win, proto, port), sp: any = row ? row.sp : nextEp;
    pin(px(port), ':' + port + ' dst', 'd', '');
    pin(px(sp), 'src :' + sp + (row ? '' : ' next free'), 's', row ? '' : 'ghost');
    function pin(x?: any, t?: any, c?: any, x2?: any): any { const p: any = sv('g', { class: 'pin ' + c + (x2 ? ' ' + x2 : '') }, g); sv('line', { x1: x, y1: 512, x2: x, y2: 540 }, p); sv('circle', { cx: x, cy: 547, r: 6 }, p); sv('text', { x: Math.max(70, Math.min(1120, x)), y: 506 }, p).textContent = t; }
}
/* update the labels on the canvas without redrawing it */
function paint(): any {
    [1, 2].forEach((w?: any) => {
        const g: any = $('w' + w);
        if (!g)
            return;
        const t: any = g.querySelectorAll('text'), r: any = findRow(w, proto, port);
        g.classList.toggle('sel', w === win);
        g.setAttribute('aria-label', 'Send from ' + app(port) + ' ' + w);
        t[0].textContent = app(port, proto) + ' ' + w;
        t[1].textContent = r && r.show ? 'src :' + r.sp + ' → :' + port : 'no connection to :' + port + ' yet';
        const st: any = r && r.show ? ({ waiting: ['waiting for reply…', 'info'], open: ['connected · got reply', 'ok'], refused: ['refused · no program', 'bad'], unreach: ['port unreachable', 'bad'] } as any)[r.st] : ['', ''];
        t[2].textContent = st[0];
        t[2].setAttribute('class', 'wst ' + st[1]);
    });
    progs().forEach((gp?: any) => {
        const g: any = $('p_' + gp.id);
        if (!g)
            return;
        const lis: any = gp.ports.some((q?: any) => q[0] === proto), tg: any = (owner(proto, port) || {}).id === gp.id;
        g.classList.toggle('off', !lis);
        g.classList.toggle('tgt', tg);
        g.querySelector('.pls').textContent = lis ? 'listening' : 'not on ' + PR(proto);
        g.setAttribute('aria-label', gp.name + ', listening on ' + gp.ports.map((q?: any) => PR(q[0]) + ' ' + q[1]).join(' and ') + '. Set as destination.');
    });
}
function hot(id?: any, ms?: any): any { const e: any = $(id); if (!e)
    return; e.classList.remove('hot'); void e.getBoundingClientRect(); e.classList.add('hot'); setTimeout(() => e.classList.remove('hot'), ms || 650); }
/* ---------- timeline ---------- */
function newRun(): any { R = { mv: [], ev: [], bu: [], jr: [], t: 300, ei: 0, cur: null, sweep: null, end: null }; }
function poly(pts?: any): any { const c: any = [0]; for (let i: any = 1; i < pts.length; i++)
    c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, c, L: c[c.length - 1] }; }
function at(P?: any, s?: any): any { let i: any = 1; while (i < P.pts.length - 1 && P.c[i] < s)
    i++; const a: any = P.pts[i - 1], b: any = P.pts[i], t: any = (s - P.c[i - 1]) / ((P.c[i] - P.c[i - 1]) || 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
function ev(t?: any, f?: any): any { R.ev.push({ t, f, i: R.ev.length }); }
function go(pts?: any, label?: any, cls?: any, fr?: any, o?: any): any {
    o = o || {};
    const P: any = poly(pts), d: any = Math.max(P.L / V, o.min || 350), m: any = { P, t0: R.t, t1: R.t + d, label, cls, hold: o.hold || 0 };
    R.mv.push(m);
    if (fr)
        ev(m.t0, () => { R.cur = fr; insp(); });
    R.t = m.t1;
    return m;
}
function wait(ms?: any): any { R.t += ms; }
function bub(a?: any, txt?: any, k?: any, t?: any, dur?: any): any { const p: any = ANCH[a]; R.bu.forEach((b?: any) => { if (b.a === a && b.t1 > t)
    b.t1 = t; }); R.bu.push({ a, x: p[0], y: p[1], txt, k, t0: t, t1: t + (dur || 2400) }); }
function jr(txt?: any, t0?: any, t1?: any, bad?: any): any { R.jr.push({ txt, t0, t1, bad }); }
function banAt(t?: any, a?: any, b?: any, k?: any): any { ev(t, () => ban(a, b, k)); }
/* ---------- a send ---------- */
function planSend(): any {
    const p: any = port, pr: any = proto, w: any = win, g: any = owner(pr, p), open: any = !!g, name: any = app(p, pr) + ' ' + w;
    let row: any = findRow(w, pr, p);
    const isNew: any = !row;
    if (!row) {
        row = { w, pr, p, sp: nextEp++, st: 'waiting', show: 0 };
        conns.push(row);
    }
    const sp: any = row.sp, req: any = pay(p, pr, open), lab: any = ':' + sp + ' → :' + p, rlab: any = ':' + p + ' → :' + sp;
    newRun();
    last = 'send';
    const W: any = [WX + WW, WY[w]], Wg: any = [GX1, WY[w]], G: any = [GX1, LY], E: any = [EX1, LY], S: any = [SX0, LY], Sg: any = [GX2, LY];
    const frq: any = { dir: 'Request', pr: PR(pr), src: CIP + ':' + sp, dst: SIP + ':' + p, sp, dp: p, pl: req, to: 'Server’s operating system decides' };
    /* out of the window, through the laptop OS */
    let t: any = R.t;
    banAt(t, 'Sending from ' + name, (isNew ? 'The laptop’s OS gives this new connection a free ephemeral source port, :' : 'This window already has a connection here, so it keeps source port :') + sp + '. The destination port :' + p + ' names the service.');
    ev(t, () => { row.show = 1; row.st = 'waiting'; row.hit = 1; R.row = row; tbl(); paint(); drawRuler(); });
    go([W, Wg, G], lab, '', frq);
    bub('lap', isNew ? 'OS picks a free port: :' + sp : 'Same window, same port: :' + sp, 'info', t, 2600);
    ev(R.t, () => hot('g1'));
    jr(name, t, R.t);
    const t2: any = R.t;
    wait(200);
    go([G, E], lab, '', frq);
    crossing(go([E, S], lab, '', frq), req, pr, sp, p);
    jr('Internet', t2, R.t);
    const t3: any = R.t;
    go([S, Sg], lab, '', frq);
    ev(R.t, () => hot('g2'));
    if (open) {
        const Y: any = ROWY[g.id];
        bub('gate', 'OS reads ' + PR(pr) + ' :' + p + ' → ' + g.name, 'info', R.t, 2200);
        banAt(R.t, 'Port ' + p + ' belongs to ' + g.name, 'Every program here shares ' + SIP + '. The server’s OS reads the ' + PR(pr) + ' destination port to pick which one gets the data.');
        wait(350);
        go([Sg, [GX2, Y], [CX, Y]], lab, '', Object.assign({}, frq, { to: g.name + ' program' }));
        jr('Server OS reads :' + p, t3, R.t);
        const t4: any = R.t;
        ev(t4, () => hot('p_' + g.id, 900));
        bub('srv', g.name + ' program receives it', 'ok', t4, 2000);
        jr(g.name, t4, t4 + 500);
        wait(650);
        const rp: any = rpay(g, pr), frp: any = { dir: 'Reply', pr: PR(pr), src: SIP + ':' + p, dst: CIP + ':' + sp, sp: p, dp: sp, pl: rp, to: name };
        const t5: any = R.t;
        banAt(t5, 'The reply swaps the ports', 'Source :' + p + ', destination :' + sp + '. The laptop will use :' + sp + ' to find the window that asked.');
        go([[CX, Y], [GX2, Y], Sg, S], rlab, 'rep', frp);
        crossing(go([S, E], rlab, 'rep', frp), rp, pr, p, sp);
        go([E, G], rlab, 'rep', frp);
        ev(R.t, () => hot('g1'));
        bub('lap', 'OS reads :' + sp + ' → ' + name, 'info', R.t, 2400);
        go([G, Wg, W], rlab, 'rep', frp);
        jr('Reply → ' + name, t5, R.t);
        ev(R.t, () => {
            row.st = 'open';
            hot('w' + w);
            if (g.id === 'https')
                got.d443 = 1;
            if (g.id === 'http')
                got.d80 = 1;
            if (g.id === 'tel')
                got.tel = 1;
            if (g.id === 'ssh')
                got.ssh = 1;
            tbl();
            paint();
            check();
        });
        const leak: any = !req.enc && req.cred;
        R.end = [leak ? 'Delivered, and the password leaked' : 'Reply delivered to ' + name,
            leak ? g.name + ' sends everything as plain text, so the observer read the login on the way. ' + (g.id === 'tel' ? 'SSH on port ' + sshAt + ' does the same job encrypted.' : 'HTTPS on port 443 does the same job encrypted.')
                : 'The observer saw the addresses and ports, ' + (req.enc ? 'but the content was encrypted with ' + req.how + '.' : 'and could read the content too.') + ' Both windows can talk to this server at once, because each has its own source port.', leak ? 'bad' : ''];
    }
    else {
        const oth: any = owner(other(pr), p);
        bub('gate', 'No program on ' + PR(pr) + ' :' + p, 'bad', R.t, 2600);
        banAt(R.t, 'Nothing listens on ' + PR(pr) + ' :' + p, 'The server’s OS checks its list of listening ports and finds no program for ' + PR(pr) + ' ' + p + '.', 'bad');
        go([Sg, [GX2, LY + 1]], lab, 'dead', Object.assign({}, frq, { to: 'Nobody: no program listens on ' + PR(pr) + ' :' + p }), { min: 800 });
        jr('Server OS: nothing on ' + PR(pr) + ' :' + p, t3, R.t, 1);
        const tcp: any = pr === 'tcp', t5: any = R.t;
        const frp: any = { dir: 'Reply', pr: tcp ? 'TCP' : 'ICMP', src: SIP + (tcp ? ':' + p : ''), dst: CIP + (tcp ? ':' + sp : ''), sp: tcp ? p : null, dp: tcp ? sp : null,
            pl: { t: tcp ? 'RST: connection refused' : 'Port unreachable, with a copy of the original header', enc: 0 }, to: name, icmp: !tcp };
        const blab: any = tcp ? 'RST :' + p + ' → :' + sp : 'ICMP unreachable';
        go([Sg, S], blab, 'bad', frp);
        crossing(go([S, E], blab, 'bad', frp), frp.pl, tcp ? 'tcp' : 'icmp', p, sp);
        go([E, G, Wg, W], blab, 'bad', frp);
        jr(tcp ? 'RST → ' + name : 'ICMP → ' + name, t5, R.t, 1);
        ev(R.t, () => { row.st = tcp ? 'refused' : 'unreach'; hot('w' + w); if (oth)
            got.cross = 1; tbl(); paint(); check(); });
        R.end = [tcp ? 'Connection refused' : 'Port unreachable',
            (oth ? 'TCP and UDP keep separate sets of ports. ' + oth.name + ' listens on ' + PR(other(pr)) + ' :' + p + ', but nothing listens on ' + PR(pr) + ' :' + p + '. ' : 'Nothing on this server listens on ' + PR(pr) + ' :' + p + '. ') +
                (tcp ? 'The server’s OS answered with a TCP reset.' : 'UDP has no connection to refuse, so the server’s OS sent an ICMP “port unreachable” message.'), 'bad'];
    }
}
/* the observer bubble, timed to when the packet passes the tap */
function crossing(m?: any, pl?: any, pr?: any, sp?: any, dp?: any): any {
    const tc: any = m.t0 + (OBX - EX1) / (SX0 - EX1) * (m.t1 - m.t0), rev: any = m.P.pts[0][0] > m.P.pts[1][0];
    const tx: any = rev ? m.t0 + (SX0 - OBX) / (SX0 - EX1) * (m.t1 - m.t0) : tc;
    ev(tx, () => { hot('obs'); const e: any = $('tap'); e.classList.add('on'); setTimeout(() => e.classList.remove('on'), 700); });
    let t: any, k: any;
    if (pr === 'icmp') {
        t = 'Reads: ICMP port unreachable';
        k = 'warn';
    }
    else if (pl.enc) {
        t = 'Sees ' + PR(pr) + ' :' + sp + ' → :' + dp + ', content scrambled';
        k = 'ok';
    }
    else {
        t = 'Reads: ' + pl.t;
        k = pl.cred ? 'bad' : 'warn';
    }
    if (!pl.enc && pl.cred)
        banAt(tx, 'The observer can read this', 'No encryption, so anyone on the path sees the content in full, including the password.', 'bad');
    bub('obs', t, k, tx, 2600);
}
/* ---------- a scan ---------- */
function planScan(): any {
    newRun();
    last = 'scan';
    const dur: any = RM ? 1600 : 4400, t0: any = R.t + 400, t1: any = t0 + dur, E: any = [GX1, LY], S: any = [GX2, LY];
    scanRes = [];
    const moved: any = sshAt === 2222;
    R.sweep = { t0, t1 };
    R.cur = { scan: 1 };
    banAt(0, 'Scanning 203.0.113.5', 'A probe goes to every TCP port. Ports with a program listening answer. Only scan systems you have permission to test.');
    bub('lap', 'Scanning every TCP port, with permission', 'scan', 0, t0 + 800);
    for (let t: any = t0; t < t1; t += RM ? 260 : 150) {
        R.mv.push({ P: poly([E, S]), t0: t, t1: t + (RM ? 500 : 820), label: '', cls: 'probe', hold: 0 });
    }
    const found: any = [];
    progs().forEach((g?: any) => g.ports.forEach((q?: any) => { if (q[0] === 'tcp')
        found.push({ p: q[1], g }); }));
    found.sort((a?: any, b?: any) => a.p - b.p);
    found.forEach((f?: any) => {
        const tp: any = t0 + (px(f.p) - 60) / 1080 * dur;
        ev(tp, () => { scanRes.push({ p: f.p, g: f.g }); hot('p_' + f.g.id, 900); $('p_' + f.g.id).classList.add('fd'); stbl(); });
        bub('srv', 'Open: TCP :' + f.p + ' answers as ' + f.g.name, 'scan', tp, f.p === 2222 ? 2400 : 1100);
    });
    jr('Probe 0 – 1023', t0, t0 + 270 / 1080 * dur);
    jr('1024 – 49151', t0 + 270 / 1080 * dur, t0 + 760 / 1080 * dur);
    jr('49152 – 65535', t0 + 760 / 1080 * dur, t1);
    R.t = t1 + (RM ? 600 : 900);
    jr('Report', t1, R.t);
    ev(R.t, () => { if (moved) {
        got.scan = 1;
        scanMoved = true;
    } root.querySelectorAll('.prog.fd').forEach((e?: any) => e.classList.remove('fd')); stbl(); check(); });
    R.end = ['Scan done: ' + found.length + ' open TCP ports',
        moved ? 'SSH answered on :2222. Moving it off :22 did not hide it from a full scan, and service detection still names it SSH from what it sends back.' :
            'Every listening program showed up. Telnet on :23 is a classic audit finding, because it sends passwords as plain text.', ''];
}
/* ---------- run loop ---------- */
function begin(): any {
    const t: any = ++tok;
    R.ev.sort((a?: any, b?: any) => a.t - b.t || a.i - b.i);
    const pg: any = $('pks');
    pg.innerHTML = '';
    R.mv.forEach((m?: any) => {
        const e: any = sv('g', { class: 'pk ' + m.cls }, pg);
        if (m.cls === 'probe')
            sv('circle', { r: 5 }, e);
        else {
            const w: any = Math.max(54, m.label.length * 7.2 + 20);
            sv('rect', { x: -w / 2, y: -11, width: w, height: 22, rx: 6 }, e);
            sv('text', { y: 1 }, e).textContent = m.label;
        }
        e.style.display = 'none';
        m.e = e;
    });
    const bg: any = $('bubs');
    bg.innerHTML = '';
    R.bu.forEach((b?: any) => {
        const w: any = b.txt.length * 6.7 + 22, e: any = sv('g', { class: 'bub ' + b.k, transform: 'translate(' + b.x + ' ' + b.y + ')' }, bg);
        sv('rect', { x: -w / 2, y: -12, width: w, height: 24, rx: 8 }, e);
        sv('text', { y: 1 }, e).textContent = b.txt;
        e.style.display = 'none';
        b.e = e;
    });
    lastJ = '';
    upd();
    T0 = clock.now();
    requestAnimationFrame(function f(): any { if (t !== tok)
        return; const now: any = clock.now() - T0; render(now); if (now < R.t + 400)
        requestAnimationFrame(f);
    else
        finish(); });
}
function render(now?: any): any {
    while (R.ei < R.ev.length && R.ev[R.ei].t <= now)
        R.ev[R.ei++].f();
    R.mv.forEach((m?: any) => {
        const f: any = (now - m.t0) / (m.t1 - m.t0);
        if (f < 0 || f >= 1 + (m.hold || 0)) {
            m.e.style.display = 'none';
            return;
        }
        const q: any = at(m.P, Math.min(1, f) * m.P.L);
        m.e.setAttribute('transform', 'translate(' + q[0].toFixed(1) + ' ' + q[1].toFixed(1) + ')');
        m.e.style.display = '';
    });
    R.bu.forEach((b?: any) => { b.e.style.display = now >= b.t0 && now < b.t1 ? '' : 'none'; });
    if (R.sweep) {
        const u: any = Math.max(0, Math.min(1, (now - R.sweep.t0) / (R.sweep.t1 - R.sweep.t0)));
        drawRuler(60 + u * 1080);
        if (R.cur && R.cur.scan)
            insp(now);
    }
    journey(now);
}
function finish(): any {
    R.done = 1;
    journey(1e12);
    if (R.end)
        ban(R.end[0], R.end[1], R.end[2]);
    conns.forEach((r?: any) => r.hit = 0);
    if (R.row)
        R.row.hit = 1;
    R.sweep = null;
    drawRuler();
    tbl();
    stbl();
    upd();
}
function journey(now?: any): any {
    const st: any = R ? R.jr.map((j?: any) => [now >= j.t1 ? (j.bad ? 'bad' : 'ok') : now >= j.t0 ? 'cur' : '', j.txt]) : [];
    const k: any = st.map((s?: any) => s[0] + s[1]).join('|');
    if (k === lastJ)
        return;
    lastJ = k;
    $('route').innerHTML = st.length ? st.map((s?: any) => '<span class="cv' + (s[0] ? ' ' + s[0] : '') + '">' + s[1] + '</span>').join('<span class="arw">→</span>')
        : '<span class="cv em">Press Send to follow a packet from a window to a program and back.</span>';
}
/* ---------- side panels ---------- */
function ban(t?: any, x?: any, k?: any): any {
    $('bt').textContent = t;
    $('bx').textContent = x;
    const i: any = $('bi');
    i.textContent = k ? '!' : '✓';
    i.style.background = k === 'bad' ? 'linear-gradient(135deg,#e5484f,#f58a8f)' : k === 'warn' ? 'linear-gradient(135deg,#e0a21f,#f5c96d)' : '';
}
function insp(now?: any): any {
    let f: any = [], tag: any;
    const hc: any = (a?: any, b?: any, c?: any, w?: any) => ({ a, b, c, w });
    const o: any = R && R.cur;
    if (o && o.scan) {
        tag = 'SCAN';
        const n: any = (scanRes || []).length, u: any = R.sweep ? Math.max(0, Math.min(1, ((now || 0) - R.sweep.t0) / (R.sweep.t1 - R.sweep.t0))) : 1;
        f = [hc('Target', SIP, '', 1), hc('Scan type', 'TCP, all ports'), hc('Done', Math.round(u * 100) + '%'),
            hc('Probing now', ':' + portAt(60 + u * 1080), '', 0), hc('Open so far', String(n), n ? 'ok' : ''),
            hc('Why it works', 'A program that listens has to answer, or clients could not reach it either.', '', 1)];
    }
    else if (o) {
        tag = o.dir.toUpperCase();
        const pl: any = o.pl, pv: any = pl.enc ? 'Encrypted with ' + pl.how + ': ' + SCR : pl.t;
        f = [hc('Direction', o.dir), hc('Protocol', o.pr),
            hc('Source socket', o.src, '', 1), hc('Destination socket', o.dst, '', 1)];
        if (o.icmp)
            f.push(hc('Ports', 'ICMP has none. It quotes the original header, so the laptop matches it to :' + (R.row ? R.row.sp : ''), '', 1));
        else
            f.push(hc('Source range', rng(o.sp)), hc('Destination range', rng(o.dp)));
        f.push(hc('Content as the observer sees it', pv, pl.enc ? 'ok' : pl.cred ? 'bad' : '', 1), hc('Handed to', o.to, '', 1));
    }
    else {
        tag = 'READY';
        const row: any = findRow(win, proto, port), pl: any = pay(port, proto, true);
        f = [hc('Direction', 'Ready to send'), hc('Protocol', PR(proto)),
            hc('Source socket', CIP + ':' + (row ? row.sp : nextEp + ' (next free)'), '', 1), hc('Destination socket', SIP + ':' + port + ' · ' + svc(port), '', 1),
            hc('Source range', rng(row ? row.sp : nextEp)), hc('Destination range', rng(port)),
            hc('Content to send', pl.enc ? pl.t + ' (will be encrypted with ' + pl.how + ')' : pl.t, '', 1), hc('Handed to', 'The server’s OS decides by port', '', 1)];
    }
    const h: any = f.map((q?: any) => '<div class="hc' + (q.c ? ' ' + q.c : '') + (q.w ? ' w2' : '') + '"><span>' + q.a.toUpperCase() + '</span><b>' + q.b + '</b></div>').join('');
    if (h !== lastH) {
        lastH = h;
        $('hd').innerHTML = h;
    }
    $('hp').textContent = tag;
}
function tbl(): any {
    const rows: any = conns.filter((r?: any) => r.show);
    let h: any = '<div class="th"><span>PROTO</span><span>SOURCE</span><span>DESTINATION</span></div>';
    if (!rows.length)
        h += '<div class="em">Empty. A row appears when a window opens a connection.</div>';
    const old: any = rows.length - 6;
    if (old > 0)
        h += '<div class="em">' + old + ' older ' + (old === 1 ? 'row' : 'rows') + ' not shown</div>';
    rows.slice(-6).forEach((r?: any) => {
        const bad: any = r.st === 'refused' || r.st === 'unreach';
        h += '<div class="tr' + (bad ? ' no' : r.hit ? ' hit' : '') + '"><span>' + PR(r.pr) + '<small>WINDOW ' + r.w + '</small></span><span>:' + r.sp + '<small>' + CIP + '</small></span><span>:' + r.p + '<small>' + SIP + (bad ? ' · ' + (r.st === 'refused' ? 'REFUSED' : 'UNREACHABLE') : r.st === 'waiting' ? ' · WAITING' : '') + '</small></span></div>';
    });
    if (h !== lastT) {
        lastT = h;
        $('tb').innerHTML = h;
    }
    $('tk').textContent = rows.length ? rows.length + (rows.length === 1 ? ' ROW' : ' ROWS') : 'EMPTY';
    $('tn').textContent = rows.length > 1 ? 'The two IP addresses are the same on every row. The protocol and the ports are what keep each conversation apart.' : 'Each row is one 5-tuple: protocol, source IP and port, destination IP and port.';
}
function stbl(): any {
    let h: any, s: any = 'NOT RUN', n: any = '';
    if (!scanRes) {
        h = '<div class="em">Not run yet. A scan probes every TCP port and lists the ones that answer.</div>';
    }
    else {
        h = '<div class="th"><span>PORT</span><span>STATE</span><span>SERVICE</span></div>';
        if (!scanRes.length)
            h += '<div class="em">Scanning…</div>';
        scanRes.forEach((r?: any) => { h += '<div class="tr op"><span>' + r.p + '/tcp</span><span>open</span><span>' + r.g.name.toLowerCase() + (r.p !== 22 && r.g.id === 'ssh' ? '<small>NOT THE DEFAULT PORT</small>' : r.g.id === 'tel' ? '<small>PLAIN TEXT</small>' : '') + '</span></div>'; });
        s = R && R.sweep && !R.done ? 'SCANNING' : scanRes.length + ' OPEN';
        n = 'TCP only. DNS on UDP 53 and HTTP/3 on UDP 443 would need a separate UDP scan.';
    }
    if (h !== lastS) {
        lastS = h;
        $('sc').innerHTML = h;
    }
    $('sk').textContent = s;
    $('sn').textContent = n;
}
/* ---------- tasks ---------- */
function check(): any {
    if (got.d443 && got.d80)
        done[0] = 1;
    const op: any = conns.filter((r?: any) => r.show && r.st === 'open');
    if (op.some((a?: any) => op.some((b?: any) => a !== b && a.pr === b.pr && a.p === b.p && a.w !== b.w)))
        done[1] = 1;
    if (got.cross)
        done[2] = 1;
    if (got.tel && got.ssh)
        done[3] = 1;
    if (got.scan)
        done[4] = 1;
    upd();
}
function upd(): any {
    let all: any = true;
    for (let i: any = 0; i < 5; i++) {
        $('s' + (i + 1)).classList.toggle('d', !!done[i]);
        if (!done[i]) {
            all = false;
        }
    }
    $('task-status').textContent = done.filter(Boolean).length + ' of 5 exploration tasks completed';
    onTasksComplete(all);
    $('cc').textContent = last === 'scan' && R && !R.done ? 'TCP SCAN · ALL 65,536 PORTS' : 'WINDOW ' + win + '  →  ' + PR(proto) + ' :' + port + ' · ' + svc(port).toUpperCase();
    const on: any = { 'c-port': String(port), 'c-pr': proto, 'c-win': String(win), 'c-ssh': String(sshAt) };
    Object.keys(on).forEach((id?: any) => [].forEach.call($(id).children, (b?: any) => { const o: any = b.dataset.v === on[id]; b.classList.toggle('on', o); b.setAttribute('aria-pressed', o ? 'true' : 'false'); }));
}
/* ---------- control ---------- */
function idle(t?: any, x?: any): any {
    tok++;
    R = null;
    lastH = '';
    $('pks').innerHTML = '';
    $('bubs').innerHTML = '';
    conns.forEach((r?: any) => r.hit = 0);
    drawNet();
    insp();
    tbl();
    stbl();
    journey(0);
    upd();
    const g: any = owner(proto, port);
    ban(t || 'Ready', x || app(port) + ' ' + win + ' will send to ' + PR(proto) + ' :' + port + ' (' + svc(port) + '). Press Send.');
}
function chip(box?: any, v?: any, l?: any, c?: any, fn?: any, cls?: any): any { const b: any = document.createElement('button'); b.className = 'chip' + (cls ? ' ' + cls : ''); b.dataset.v = v; b.style.setProperty('--c', c); b.innerHTML = (c ? '<i></i>' : '') + l; b.onclick = fn; $(box).appendChild(b); }
PORTS.forEach((x?: any) => chip('c-port', String(x[0]), x[1], '', () => { port = x[0]; idle(); }));
[['tcp', 'TCP', '#1764ed'], ['udp', 'UDP', '#13c99a']].forEach((x?: any) => chip('c-pr', x[0], x[1], x[2], () => { proto = x[0]; idle(); }));
[1, 2].forEach((w?: any) => chip('c-win', String(w), 'Window ' + w, '#36b8f7', () => { win = w; idle(); }));
[[22, ':22 default'], [2222, ':2222 moved']].forEach((x?: any) => chip('c-ssh', String(x[0]), x[1], '', () => {
    if (sshAt === x[0])
        return;
    sshAt = x[0];
    idle(sshAt === 2222 ? 'SSH now listens on TCP :2222' : 'SSH is back on TCP :22', sshAt === 2222 ? 'Clients must be told the new port. TCP :22 now has no program behind it.' : 'The default port again. TCP :2222 now has no program behind it.');
}));
chip('c-scan', 'scan', '⌕ &nbsp;Scan all TCP ports', '', () => { planScan(); stbl(); begin(); }, 'act');
$('sd').onclick = () => { planSend(); begin(); };
$('rp').onclick = () => { if (last === 'scan') {
    planScan();
    stbl();
    begin();
}
else {
    planSend();
    begin();
} };
$('clr').onclick = () => { conns = []; nextEp = 51514; idle('Connections cleared', 'The next new connection starts again from source port :51514.'); };
function pick(e?: any): any {
    const w: any = e.target.closest && e.target.closest('[data-win]'), p: any = e.target.closest && e.target.closest('[data-prog]');
    if (w) {
        win = +w.dataset.win;
        idle();
    }
    else if (p) {
        const g: any = progs().find((x?: any) => x.id === p.dataset.prog), q: any = g.ports.find((x?: any) => x[0] === proto) || g.ports.find((x?: any) => x[0] === 'tcp');
        proto = q[0];
        port = q[1];
        idle();
    }
}
const key: any = (f?: any) => (e?: any) => { if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    f(e);
} };
$('nodes').onclick = pick;
$('nodes').onkeydown = key(pick);
idle();

  return () => {
    stopLog();
    disposed = true;
    tok++;
    frames.forEach(id => window.cancelAnimationFrame(id));
    timers.forEach(id => window.clearTimeout(id));
    root.replaceChildren();
  };
}

export default function VisualizeScreen({ topicId = "6-1", continueHref = "/learn/modules/networking/lesson?topic=6-1&stage=game", tracker = { label: "NETWORKING · MODULE 06 · TOPIC 6.1", exitHref: "/learn/modules/networking#module-6", xp: 50 } }: { topicId?: string; continueHref?: string; tracker?: { label: string; exitHref: string; xp: number } }) {
  const [tasksComplete, setTasksComplete] = useState(false);
  const mount = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = mount.current;
    if (!root) return;
    root.innerHTML = SIMULATION_MARKUP;
    return mountSimulation(root, setTasksComplete);
  }, []);
  return <div className="vz61-page">
    <StepTracker current="visualize" topicSlug={topicId} progressPct={40} {...tracker} />
    <div className="vz61-sim" ref={mount} />
    <footer className="vz61-footer">
      <Link className="btn" href={"/learn/modules/networking/lesson?topic=" + topicId + "&stage=concept"}><Icon name="ic-arrow-l" size={14} /> Back to Concept</Link>
      <StageContinue disabled={!tasksComplete} topicId={topicId} stage="visualize" href={continueHref} style={{ background:"linear-gradient(120deg,#1d4ed8,#38bdf8)", color:"#fff" }}>Continue to Game <Icon name="ic-arrow" size={15} /></StageContinue>
    </footer>
  </div>;
}
