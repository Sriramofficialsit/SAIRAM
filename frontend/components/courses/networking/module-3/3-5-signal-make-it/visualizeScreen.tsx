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
const SIMULATION_MARKUP = "<main class=\"app\">\n <section class=\"left\">\n  <div class=\"heading\"><div class=\"eye\">VISUALIZATION · TOPIC 3.5</div><h1>Will the signal make it?</h1>\n   <p class=\"sub\">Choose a medium, a distance and the surroundings, then send eight bits. Watch the signal fade with distance, meet interference, and reach anyone listening.</p></div>\n  <div class=\"sim\">\n   <div class=\"top\"><span class=\"network-ready\"><i></i>Ready</span><div class=\"pill\" id=\"cc\"></div><div class=\"top-actions\"><button type=\"button\" class=\"rp\" id=\"rp\">REPLAY</button><button type=\"button\" class=\"continue\" id=\"sd\">SEND</button></div></div>\n   <div class=\"controlbar\">\n    <div class=\"controlgroup\"><span class=\"lb\">MEDIUM</span><div class=\"chips\" id=\"c-med\"></div></div>\n    <div class=\"controlgroup\" id=\"g-cat\"><span class=\"lb\">CABLE</span><div class=\"chips\" id=\"c-cat\"></div></div>\n    <div class=\"controlgroup\" id=\"g-sh\"><span class=\"lb\">SHIELD</span><div class=\"chips\" id=\"c-sh\"></div></div>\n    <div class=\"controlgroup\" id=\"g-mode\"><span class=\"lb\">FIBRE</span><div class=\"chips\" id=\"c-mode\"></div></div>\n    <div class=\"controlgroup\" id=\"g-tech\"><span class=\"lb\">RADIO</span><div class=\"chips\" id=\"c-tech\"></div></div>\n    <div class=\"controlgroup\"><span class=\"lb\">DISTANCE</span><div class=\"chips\" id=\"c-dist\"></div></div>\n    <div class=\"controlgroup\"><span class=\"lb\">SURROUNDINGS</span><div class=\"chips\" id=\"c-env\"></div></div>\n    <div class=\"controlgroup\"><span class=\"lb\">RISKS</span><div class=\"chips\" id=\"c-risk\"></div></div>\n    <div class=\"controlgroup\" id=\"g-prot\"><span class=\"lb\">DEFENCE</span><div class=\"chips\" id=\"c-prot\"></div></div>\n   </div>\n   <div class=\"netwrap\">\n    <svg id=\"map\" viewBox=\"0 0 1200 600\" role=\"img\" aria-label=\"A link between two devices and a graph of signal strength\">\n     <g id=\"scene\"></g><g id=\"graph\"></g><g id=\"nodes\"></g><g id=\"pks\"></g><g id=\"bubs\"></g>\n    </svg>\n   </div>\n   <div class=\"legend\" aria-label=\"What each mark means\">\n    <span style=\"--f:#fff1bd;--b:#f3b72e\"><i></i>Bit, readable</span>\n    <span style=\"--f:#fff0f0;--b:#ed626b\"><i></i>Bit corrupted by noise</span>\n    <span style=\"--f:#eef2f9;--b:#cbd5e6\"><i></i>Bit too weak to read</span>\n    <span style=\"--f:#fff0f0;--b:#ed626b\"><i></i>Eavesdropper</span>\n   </div>\n   <div class=\"ban\" role=\"status\" aria-live=\"polite\"><i id=\"bi\">✓</i><div><b id=\"bt\"></b><span id=\"bx\"></span></div></div>\n   <div class=\"cap\">WHAT ARRIVED</div>\n   <div class=\"conv\" id=\"route\"></div>\n   <div class=\"stepsrow\">\n    <div class=\"st\" id=\"s1\"><div class=\"ck\">✓</div><div><b>1. Go the distance</b><span>Link two buildings 5 km apart.</span></div></div>\n    <div class=\"st\" id=\"s2\"><div class=\"ck\">✓</div><div><b>2. Beat the noise</b><span>Send UTP through electrical noise, then send cleanly through it.</span></div></div>\n    <div class=\"st\" id=\"s3\"><div class=\"ck\">✓</div><div><b>3. Range or speed</b><span>Wi-Fi at 40 m: fail on 6 GHz, succeed on 2.4 GHz.</span></div></div>\n    <div class=\"st\" id=\"s4\"><div class=\"ck\">✓</div><div><b>4. Stop the listener</b><span>Eavesdrop on Wi-Fi with monitoring, then stop it with encryption.</span></div></div>\n   </div>\n  </div>\n </section>\n <aside class=\"right\" aria-label=\"Frame details\">\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>LINK INSPECTOR</b><span class=\"hop\" id=\"hp\">READY</span></div><div class=\"hdr\" id=\"hd\"></div></section>\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>SIGNAL AT RECEIVER</b><span class=\"hop\" id=\"sk\"></span></div>\n   <div class=\"mv\" id=\"sv\"></div><div class=\"meter\" id=\"sm\"><i></i></div><div class=\"note\" id=\"sn\"></div></section>\n  <section class=\"sidecard tipc\"><div class=\"sidehead\"><b>TIP</b></div><p id=\"tip\"></p></section>\n </aside>\n \n<p class=\"task-status\" id=\"task-status\" role=\"status\"></p></main>";

// Adapted from Networking_3_5_viz 1.html. This imperative SVG engine owns only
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
  sidebar.setAttribute("aria-label", "Link inspector, signal and event details");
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
var $: any = function (i?: any): any { return root.querySelector("#" + i); }, NS: any = 'http://www.w3.org/2000/svg';
function sv(t?: any, a?: any, p?: any): any { var e: any = document.createElementNS(NS, t), k: any; for (k in a)
    e.setAttribute(k, a[k]); if (p)
    p.appendChild(e); return e; }
var RM: any = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
var K: any = 1.2, THR: any = .2, NB: any = 8, TRAVEL: any = 2600, GAP: any = 200;
var X0: any = 200, X1: any = 1000, Y: any = 180, GX0: any = 200, GX1: any = 1000, GY0: any = 555, GY1: any = 420, MID: any = 600;
var DIST: any = [10, 40, 90, 150, 400, 5000];
/* ---------- state ---------- */
var med: any = 'cu', cat: any = '6a', sh: any = 'utp', mode: any = 'mm', tech: any = '24', di: any = 2, env: any = 'clear', risk: any = false, prot: any = 'none';
var demo: any = true, tok: any = 0, T0: any = 0, M: any, R: any, dom: any = {}, ended: any = false, tEnd: any = 0, tail: any = 2600, runs: any = {}, done: any = [0, 0, 0, 0];
function fd(m?: any): any { return m >= 1000 ? (m / 1000) + ' km' : m + ' m'; }
/* ---------- the model: what the chosen medium can do ---------- */
function model(): any {
    var D: any = DIST[di], m: any = { D: D };
    if (med === 'cu') {
        m.fam = 'Copper';
        m.sig = 'Electricity';
        m.guided = 'Guided (wired)';
        m.shape = 'exp';
        m.over = 'Needs physical access to the cable';
        m.reach = cat === '8' ? 30 : 100;
        m.name = 'Cat ' + cat + ' ' + sh.toUpperCase() + ' twisted pair';
        m.sub = '4 twisted pairs · RJ-45 plug';
        m.speed = ({ '5e': '1 Gbps', '6': D <= 37 ? '10 Gbps' : D <= 55 ? '10 Gbps if crosstalk allows (37–55 m)' : '1 Gbps (10 Gbps only to 37–55 m)', '6a': '10 Gbps', '8': '25 or 40 Gbps' } as any)[cat];
        m.rated = ({ '5e': '100 m at 1 Gbps', '6': '100 m at 1 Gbps', '6a': '100 m at 10 Gbps', '8': '30 m at 25 or 40 Gbps' } as any)[cat];
        m.err = env === 'emi' ? (sh === 'utp' ? .38 : .04) : 0;
        m.intf = env === 'emi' ? (sh === 'utp' ? 'Motor noise reaches the wires. Twisting cancels some, not all' : 'The shield blocks most of the noise (when grounded)') : 'Affected by EMI, if any';
        m.ends = 'RJ-45 port';
    }
    else if (med === 'fi') {
        m.fam = 'Fibre';
        m.sig = 'Light';
        m.guided = 'Guided (wired)';
        m.shape = 'exp';
        m.over = 'Needs physical access, and a bend tap can go unnoticed';
        m.reach = mode === 'mm' ? 400 : 10000;
        m.name = mode === 'mm' ? 'Multimode fibre (OM4)' : 'Single-mode fibre';
        m.sub = mode === 'mm' ? '50 µm core · many light paths' : 'About 9 µm core · one light path';
        m.speed = mode === 'mm' ? '10 Gbps' : '10 Gbps (10GBASE-LR)';
        m.rated = mode === 'mm' ? 'About 400 m at 10 Gbps' : '10 km (LR), 40 km (ER)';
        m.err = 0;
        m.intf = env === 'emi' ? 'None. Light is not electrical, so EMI cannot affect it' : 'Immune to EMI';
        m.ends = 'SFP transceiver';
    }
    else {
        var T: any = ({ bt: ['Bluetooth', 10, 'Low, for small devices', 'About 10 m', .5], '24': ['Wi-Fi 2.4 GHz', 50, 'Lowest of the Wi-Fi bands', 'Longest of the bands', .55], '5': ['Wi-Fi 5 GHz', 35, 'Higher', 'Medium', .45], '6': ['Wi-Fi 6 GHz', 25, 'Highest', 'Shortest of the bands', .35] } as any)[tech];
        m.fam = 'Wireless';
        m.sig = 'Radio waves';
        m.guided = 'Unguided';
        m.shape = 'inv';
        m.over = 'Anyone in range';
        m.name = T[0];
        m.sub = tech === 'bt' ? 'PAN · headphones, watches' : tech === '6' ? 'Needs Wi-Fi 6E or later' : 'LAN · laptops, phones';
        m.reach = T[1];
        m.speed = T[2];
        m.rated = T[3] + ' (illustrative: about ' + T[1] + ' m in the open)';
        if (env === 'walls')
            m.reach = Math.round(T[1] * T[4]);
        var crowd: any = tech === 'bt' || tech === '24';
        m.err = env === 'emi' ? (crowd ? .38 : .04) : 0;
        m.intf = env === 'emi' ? (crowd ? '2.4 GHz is crowded: microwave ovens and other radios disturb it' : 'Little effect: 5 and 6 GHz are less crowded') : env === 'walls' ? 'Walls weaken the signal. Higher bands lose more' : 'Walls and other signals, if any';
        m.ends = 'Radio in the NIC';
    }
    m.wired = med !== 'wl';
    m.ok = D <= m.reach;
    return m;
}
function str(m?: any, d?: any): any { if (m.shape === 'exp')
    return Math.pow(THR, d / m.reach); var d0: any = m.reach / Math.sqrt(1 / THR - 1); return 1 / (1 + Math.pow(d / d0, 2)); }
function sAt(m?: any, x?: any): any { var d: any = (x - X0) / (X1 - X0) * m.D, s: any = str(m, d); if (R && R.tap && med === 'fi' && x > MID)
    s *= .97; return s; }
/* ---------- draw the scene for the current settings ---------- */
function drawScene(): any {
    var g: any = $('scene');
    g.innerHTML = '';
    sv('text', { 'class': 'mlab', x: MID, y: 56 }, g).textContent = M.name;
    sv('text', { 'class': 'msub', x: MID, y: 76 }, g).textContent = M.sub;
    /* surroundings */
    if (env === 'walls') {
        [440, 760].forEach(function (x?: any): any { var w: any = sv('g', { 'class': 'wall' }, g); sv('rect', { x: x - 9, y: 100, width: 18, height: 150, rx: 3 }, w); sv('text', { x: x, y: 268 }, w).textContent = 'Wall'; });
    }
    if (env === 'emi') {
        var lb: any = med === 'wl' ? [[470, 'Microwave'], [730, 'Motor']] : [[470, 'Motor'], [730, 'Motor']];
        lb.forEach(function (q?: any): any {
            var e: any = sv('g', { 'class': 'emi' }, g);
            if (q[1] === 'Motor')
                sv('circle', { cx: q[0], cy: 112, r: 15 }, e);
            else
                sv('rect', { x: q[0] - 20, y: 98, width: 40, height: 28, rx: 4 }, e);
            sv('path', { d: 'M' + (q[0] - 2) + ' 129l-7 9 9 3-7 10' }, e);
            sv('text', { x: q[0] + (q[0] < 600 ? -46 : 46), y: 117 }, e).textContent = q[1];
        });
    }
    /* the medium itself */
    if (med === 'cu') {
        if (sh === 'stp') {
            sv('rect', { 'class': 'sheath', x: X0, y: Y - 17, width: X1 - X0, height: 34, rx: 17 }, g);
            sv('rect', { 'class': 'foil', x: X0 + 3, y: Y - 14, width: X1 - X0 - 6, height: 28, rx: 14 }, g);
        }
        else
            sv('rect', { 'class': 'sheath', x: X0, y: Y - 14, width: X1 - X0, height: 28, rx: 14 }, g);
        var p1: any = '', p2: any = '';
        for (var x: any = X0; x <= X1; x += 4) {
            var a: any = Math.sin((x - X0) / 14);
            p1 += (x === X0 ? 'M' : 'L') + x + ' ' + (Y + a * 7).toFixed(1);
            p2 += (x === X0 ? 'M' : 'L') + x + ' ' + (Y - a * 7).toFixed(1);
        }
        sv('path', { 'class': 'wire1', d: p1 }, g);
        sv('path', { 'class': 'wire2', d: p2 }, g);
    }
    else if (med === 'fi') {
        sv('rect', { 'class': 'clad', x: X0, y: Y - 16, width: X1 - X0, height: 32, rx: 16 }, g);
        var c: any = mode === 'mm' ? 9 : 3;
        sv('rect', { 'class': 'core', x: X0, y: Y - c, width: X1 - X0, height: 2 * c }, g);
        if (mode === 'mm') {
            var z: any = '';
            for (x = X0; x <= X1; x += 5)
                z += (x === X0 ? 'M' : 'L') + x + ' ' + (Y + zig(x)).toFixed(1);
            sv('path', { 'class': 'zz', d: z }, g);
        }
    }
    /* distance */
    var dm: any = sv('g', { 'class': 'dim' }, g);
    sv('line', { x1: X0, y1: Y + 62, x2: X1, y2: Y + 62 }, dm);
    sv('line', { x1: X0, y1: Y + 54, x2: X0, y2: Y + 70 }, dm);
    sv('line', { x1: X1, y1: Y + 54, x2: X1, y2: Y + 70 }, dm);
    sv('text', { x: 350, y: Y + 67 }, dm).textContent = 'Distance ' + fd(M.D);
    /* eavesdropper */
    dom.tapE = null;
    if (risk) {
        if (med === 'cu') {
            sv('line', { 'class': 'tapln', x1: MID, y1: Y, x2: MID, y2: 292 }, g);
            sv('rect', { 'class': 'tapbox', x: MID - 22, y: Y - 20, width: 44, height: 40, rx: 7 }, g);
            sv('text', { 'class': 'slab', x: MID, y: Y + 5 }, g).textContent = 'TAP';
        }
        else if (med === 'fi') {
            sv('line', { 'class': 'tapln', x1: MID, y1: Y + 16, x2: MID, y2: 292 }, g);
            sv('path', { 'class': 'tapbox', d: 'M' + (MID - 30) + ' ' + (Y + 22) + 'q30 22 60 0v10q-30 22-60 0z' }, g);
            dom.tapE = sv('circle', { 'class': 'leak', cx: MID, cy: Y + 30, r: 0 }, g);
        }
    }
    /* the graph */
    var G: any = $('graph');
    G.innerHTML = '';
    sv('line', { 'class': 'gax', x1: GX0, y1: GY0, x2: GX1, y2: GY0 }, G);
    sv('line', { 'class': 'gax', x1: GX0, y1: GY1, x2: GX0, y2: GY0 }, G);
    var ty: any = gy(THR);
    sv('line', { 'class': 'gthr', x1: GX0, y1: ty, x2: GX1, y2: ty }, G);
    sv('text', { 'class': 'gthrt', x: GX0 + 10, y: ty + 16 }, G).textContent = 'Weakest signal the receiver can read';
    sv('text', { 'class': 'gtxt', x: GX0 - 12, y: GY1 + 4, 'text-anchor': 'end' }, G).textContent = '100%';
    sv('text', { 'class': 'gtxt', x: GX0 - 12, y: GY0 + 4, 'text-anchor': 'end' }, G).textContent = '0%';
    sv('text', { 'class': 'gtxt', x: GX0, y: GY0 + 20 }, G).textContent = '0 m';
    sv('text', { 'class': 'gtxt', x: GX1, y: GY0 + 20, 'text-anchor': 'end' }, G).textContent = fd(M.D);
    sv('text', { 'class': 'gtxt', x: GX0 + 8, y: GY1 - 12 }, G).textContent = 'SIGNAL STRENGTH ALONG THE LINK (ILLUSTRATIVE)';
    dom.area = sv('path', { 'class': 'garea' }, G);
    dom.curve = sv('path', { 'class': 'gcurve' }, G);
    dom.head = sv('circle', { 'class': 'ghead', r: 6 }, G);
    /* end devices and the eavesdropper */
    var N: any = $('nodes');
    N.innerHTML = '';
    node(N, 110, Y, M.D >= 1000 ? 'Building A' : 'Sender', M.ends, 's');
    node(N, 1090, Y, M.D >= 1000 ? 'Building B' : 'Receiver', M.ends, 's');
    dom.att = null;
    if (risk) {
        var lbl: any = med === 'wl' ? 'Attacker in the car park' : 'Attacker at the cable';
        dom.att = node(N, MID, 292, lbl, med === 'fi' ? 'Clip-on coupler' : med === 'cu' ? 'In-line tap' : 'Wi-Fi NIC in monitor mode', 'x');
    }
}
function node(par?: any, x?: any, y?: any, n?: any, sub?: any, k?: any): any {
    var e: any = sv('g', { 'class': 'nd ' + k, transform: 'translate(' + x + ' ' + y + ') scale(' + K + ')' }, par);
    var ic: any = k === 'x' ? '<rect class="ic" x="-10" y="-9" width="20" height="13" rx="2"/><path class="ic" d="M-14 8h28"/>' : med === 'wl' ? '<rect class="ic" x="-11" y="-6" width="22" height="13" rx="3"/><path class="ic" d="M-5 -6v-9M5 -6v-9"/>' : '<rect class="ic" x="-13" y="-8" width="26" height="16" rx="3"/><path class="ic" d="M-7 0h.1M-2.3 0h.1M2.3 0h.1M7 0h.1"/>';
    e.innerHTML = '<circle class="ring" r="22"/><circle class="body" r="22"/>' + '<g class="node-icon" transform="scale(0.72)">' + ic + '</g><text class="nname" y="38"></text><text class="naddr" y="52"></text>';
    e.querySelectorAll('text')[0].textContent = n;
    e.querySelectorAll('text')[1].textContent = sub;
    return e;
}
function zig(x?: any): any { if (mode !== 'mm' || med !== 'fi')
    return 0; var p: any = 46, u: any = ((x - X0) % p) / p; return (u < .5 ? u * 4 - 1 : 3 - u * 4) * 7.5; }
function gy(s?: any): any { return GY0 - (GY0 - GY1) * s; }
/* ---------- build a run ---------- */
function build(): any {
    M = model();
    R = { tap: risk };
    drawScene();
    /* which bits get corrupted (spread evenly) and which never arrive */
    var ne: any = Math.round(NB * M.err), errs: any = {};
    for (var i: any = 0; i < ne; i++)
        errs[Math.floor((i + .5) * NB / ne)] = 1;
    R.bits = [];
    var pg: any = $('pks');
    pg.innerHTML = '';
    for (i = 0; i < NB; i++) {
        var e: any = sv('g', { 'class': 'pulse ' + med }, pg);
        if (med === 'cu')
            sv('rect', { x: -9, y: -7, width: 18, height: 14, rx: 2 }, e);
        else
            sv('circle', { r: med === 'fi' ? 6 : 5.5 }, e);
        e.style.display = 'none';
        R.bits.push({ e: e, t0: 600 + i * GAP, err: !!errs[i] });
    }
    R.arcs = [];
    if (med === 'wl')
        for (i = 0; i < 3; i++)
            R.arcs.push({ e: sv('path', { 'class': 'arc' }, pg), t0: 600 + i * 700 });
    R.end = 600 + (NB - 1) * GAP + TRAVEL;
    /* attacker */
    var attS: any = med === 'wl' ? str(M, M.D / 2) : 1;
    R.attHears = risk && attS >= THR;
    /* outcome */
    var rec: any = str(M, M.D) * (risk && med === 'fi' ? .97 : 1);
    R.rec = rec;
    R.nErr = M.ok ? ne : 0;
    R.nOk = M.ok ? NB - ne : 0;
    R.nLost = M.ok ? 0 : NB;
    var o: any;
    if (!M.ok) {
        if (med === 'cu')
            o = ['Past the cable’s reach', 'At ' + fd(M.D) + ' the signal fades below what the receiver can read. ' + (cat === '8' ? 'Cat 8 is rated to only 30 m. ' : 'Copper Ethernet works to about 100 m. ') + 'Add a switch or repeater partway, or use fibre.', 'bad'];
        else if (med === 'fi')
            o = ['Past multimode’s reach', 'Multimode light spreads out over distance and works to about 400 m at 10 Gbps. Between sites, use single-mode fibre.', 'bad'];
        else
            o = ['Out of range', 'At ' + fd(M.D) + ' the radio signal is too weak to read' + (env === 'walls' ? ', and the walls weaken it further' : '') + '. ' + (tech === '6' || tech === '5' ? 'A lower band reaches further, at a lower speed.' : 'Wireless suits short distances and devices on the move.'), 'bad'];
    }
    else if (ne > 1)
        o = ['Bits corrupted by noise', ne + ' of ' + NB + ' bits arrived wrong, so the frame must be resent and the link slows down. ' + (med === 'cu' ? 'Try a shielded (STP) cable, or fibre, which is immune to EMI.' : 'Switch to 5 or 6 GHz, which are less crowded.'), 'warn'];
    else
        o = ['Delivered cleanly', 'All ' + NB + ' bits arrived readable' + (ne ? ' (one needed a resend)' : '') + '. ' + M.fam + ' at ' + fd(M.D) + ': ' + M.speed + '.'];
    if (risk && M.ok) {
        if (!R.attHears)
            o = ['Out of the attacker’s range', 'The attacker is too far from the radio to read it. Range is not a defence you can rely on, though: a better antenna reaches further.'];
        else if (prot === 'enc')
            o = ['Captured, but unreadable', 'The attacker copied the bits, but they were encrypted, so they are scrambled without the key. Encryption protects data on any medium.'];
        else if (prot === 'mon' && med !== 'wl')
            o = ['Tap detected', med === 'fi' ? 'Optical power monitoring spotted the small loss of light at the bend and raised an alert. The attacker still read the bits before anyone acted, so encrypt as well.' : 'Splicing the tap in briefly broke the link, and monitoring raised an alert. The attacker still copied the bits, so encrypt as well.', 'warn'];
        else if (prot === 'mon')
            o = ['Overheard without a trace', 'Listening to radio sends nothing back, so monitoring cannot see a passive eavesdropper. Only encryption protects Wi-Fi traffic, such as WPA2 or WPA3.', 'bad'];
        else
            o = ['Eavesdropper read the data', med === 'wl' ? 'Anyone in range can capture radio waves, with no physical access at all.' : med === 'fi' ? 'Bending the fibre let a little light escape, and the coupler read it without cutting the link.' : 'With physical access, the tap copied every bit on the cable.', 'bad'];
    }
    R.out = o;
    tEnd = R.end + 700;
    /* tip */
    $('tip').textContent = risk ? 'An eavesdropper needs physical access to copper or fibre, but only radio range for wireless. Try each defence on each medium.' :
        med === 'cu' ? 'Every signal weakens with distance (attenuation). Copper’s 100 m covers the whole channel: up to 90 m of fixed cable plus the patch cords at each end.' :
            med === 'fi' ? 'The core is wrapped in cladding glass, so light reflects off the boundary and stays inside. Multimode lets many paths spread out; single-mode keeps one sharp path.' :
                'Radio fades fast and walls make it worse. Each Wi-Fi band trades range for speed: 2.4 GHz reaches furthest, 6 GHz is fastest.';
    $('cc').textContent = (M.fam + ' · ' + M.name + ' · ' + fd(M.D) + ' · ' + ({ clear: 'CLEAR', emi: 'ELECTRICAL NOISE', walls: 'THICK WALLS' } as any)[env] + (risk ? ' · EAVESDROPPER' : '')).toUpperCase();
    $('map').setAttribute('aria-label', M.name + ' over ' + fd(M.D) + '. ' + o[0] + '.');
    /* inspector (fixed for the run) */
    var f: any = [['MEDIUM', M.fam + ': ' + M.name, '', 'w2'], ['SIGNAL', M.sig], ['TYPE', M.guided], ['SPEED', M.speed, '', 'w2'], ['RATED REACH', M.rated, '', 'w2'], ['DISTANCE', fd(M.D), M.ok ? 'ok' : 'bad'], ['IN REACH?', M.ok ? 'Yes' : 'No', M.ok ? 'ok' : 'bad'], ['INTERFERENCE', M.intf, M.err > .1 ? 'bad' : '', 'w2'], ['OVERHEARING', M.over, med === 'wl' ? 'warn' : '', 'w2']], h: any = '';
    f.forEach(function (q?: any): any { h += '<div class="hc' + (q[2] ? ' ' + q[2] : '') + (q[3] ? ' ' + q[3] : '') + '"><span>' + q[0] + '</span><b>' + q[1] + '</b></div>'; });
    $('hd').innerHTML = h;
    /* bubbles */
    R.bubs = [];
    function bub(x?: any, y?: any, txt?: any, kind?: any, t?: any, len?: any): any { R.bubs.push({ x: x, y: y, txt: txt, kind: kind, t0: t, t1: len ? t + len : 1e12 }); }
    var tArr: any = 600 + TRAVEL;
    if (env === 'emi')
        bub(MID, Y - 60, M.err > .1 ? 'Noise flips some bits' : med === 'fi' ? 'Light ignores the EMI' : 'Noise mostly blocked', 'warn', 600 + TRAVEL * .5, 1800);
    if (env === 'walls' && med !== 'wl')
        bub(MID, Y - 60, 'Cable passes through: no effect', 'info', 600 + TRAVEL * .4, 1800);
    if (risk)
        bub(MID + 190, 292, !R.attHears ? 'Too far to hear' : prot === 'enc' ? 'Captured: scrambled' : 'Captured: readable', !R.attHears || prot === 'enc' ? 'ok' : 'bad', 600 + TRAVEL * .5, 0);
    if (risk && prot === 'mon' && med !== 'wl' && M.ok)
        bub(MID, Y - 60, med === 'fi' ? 'Alert: light level dropped' : 'Alert: link dropped briefly', 'warn', 600 + TRAVEL * .5 + 500, 2000);
    bub(1090, Y - 82, M.ok ? (R.nErr > 1 ? 'Errors: resend' : 'Received') : 'Nothing readable', M.ok ? (R.nErr > 1 ? 'warn' : 'ok') : 'bad', R.end, 0);
    $('bubs').innerHTML = '';
    R.bubs.forEach(function (b?: any): any { b.e = sv('g', { 'class': 'bub ' + b.kind }, $('bubs')); b.r = sv('rect', { y: -14, height: 28, rx: 14 }, b.e); sv('text', { y: 1 }, b.e).textContent = b.txt; b.w = Math.max(110, b.txt.length * 6.9 + 28); b.r.setAttribute('x', -b.w / 2); b.r.setAttribute('width', b.w); b.e.style.display = 'none'; });
    dom.strip = '';
}
/* ---------- per-frame render ---------- */
function render(now?: any): any {
    var head: any = 0, nOk: any = 0, nErr: any = 0, nLost: any = 0;
    R.bits.forEach(function (b?: any, i?: any): any {
        var f: any = (now - b.t0) / TRAVEL, e: any = b.e;
        if (f < 0) {
            e.style.display = 'none';
            return;
        }
        var arrived: any = f >= 1;
        f = Math.min(1, f);
        var x: any = X0 + (X1 - X0) * f, y: any = Y + zig(x), s: any = sAt(M, x), cl: any = 'pulse ' + med;
        if (i === 0)
            head = f;
        if (s < THR)
            cl += ' lost';
        else if (b.err && f > .5)
            cl += ' err';
        if (arrived) {
            e.style.display = 'none';
            if (s < THR)
                nLost++;
            else if (b.err)
                nErr++;
            else
                nOk++;
            return;
        }
        e.setAttribute('class', cl);
        e.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')');
        e.style.opacity = Math.max(.25, Math.min(1, .3 + s)).toFixed(2);
        e.style.display = '';
    });
    R.arcs.forEach(function (a?: any): any {
        var f: any = ((now - a.t0) % 2100) / 2100;
        if (now < a.t0 || now > R.end) {
            a.e.style.display = 'none';
            return;
        }
        var r: any = 30 + f * (X1 - X0 + 60), an: any = .5, cx: any = 110, x: any = cx + r, s: any = sAt(M, Math.min(X1, X0 + (x - X0)));
        a.e.setAttribute('d', 'M' + (cx + r * Math.cos(-an)).toFixed(1) + ' ' + (Y + r * Math.sin(-an)).toFixed(1) + 'A' + r + ' ' + r + ' 0 0 1 ' + (cx + r * Math.cos(an)).toFixed(1) + ' ' + (Y + r * Math.sin(an)).toFixed(1));
        a.e.style.opacity = (Math.max(.05, s) * .8).toFixed(2);
        a.e.style.display = '';
    });
    if (dom.tapE) {
        var lk: any = now > 600 + TRAVEL * .45 && now < R.end;
        dom.tapE.setAttribute('r', lk ? 6 + 3 * Math.sin(now / 120) : 0);
    }
    /* graph follows the first bit */
    if (now < 600) {
        dom.curve.setAttribute('d', '');
        dom.area.setAttribute('d', '');
        dom.head.style.display = 'none';
    }
    else {
        var hx: any = X0 + (X1 - X0) * Math.min(1, head), d: any = '', n: any = 0;
        for (var x: any = X0; x <= hx; x += 6) {
            d += (n++ ? 'L' : 'M') + x + ' ' + gy(sAt(M, x)).toFixed(1);
        }
        d += 'L' + hx.toFixed(1) + ' ' + gy(sAt(M, hx)).toFixed(1);
        dom.curve.setAttribute('d', d);
        dom.area.setAttribute('d', d + 'L' + hx.toFixed(1) + ' ' + GY0 + 'L' + X0 + ' ' + GY0 + 'Z');
        dom.head.setAttribute('cx', hx);
        dom.head.setAttribute('cy', gy(sAt(M, hx)));
        dom.head.style.display = '';
    }
    /* bubbles */
    var used: any = [];
    R.bubs.forEach(function (b?: any): any {
        if (now < b.t0 || now > b.t1) {
            b.e.style.display = 'none';
            return;
        }
        var bw: any = b.w * K, bx: any = Math.max(bw / 2 + 8, Math.min(1200 - bw / 2 - 8, b.x)), by: any = b.y;
        used.forEach(function (u?: any): any { if (Math.abs(u[0] - bx) < (u[2] + bw) / 2 && Math.abs(u[1] - by) < 34 * K)
            by = u[1] - 36 * K; });
        used.push([bx, by, bw]);
        b.e.setAttribute('transform', 'translate(' + bx.toFixed(1) + ' ' + by.toFixed(1) + ') scale(' + K + ')');
        b.e.style.display = '';
    });
    /* what arrived */
    var att: any = risk ? (now > 600 + TRAVEL * .5 ? (R.attHears ? (prot === 'enc' ? 'scr' : 'read') : 'none') : 'wait') : null;
    var key: any = nOk + '|' + nErr + '|' + nLost + '|' + att;
    if (key !== dom.strip) {
        dom.strip = key;
        var h: any = '<span class="cv snd">Sent · ' + NB + ' bits</span><span class="arw">→</span>' +
            '<span class="cv' + (nOk ? ' ok' : '') + '">Readable · ' + nOk + '</span><span class="cv' + (nErr ? ' cur' : '') + '">Corrupted · ' + nErr + '</span><span class="cv' + (nLost ? ' bad' : '') + '">Too weak · ' + nLost + '</span>';
        if (att)
            h += '<span class="arw">·</span><span class="cv' + (att === 'read' ? ' bad' : att === 'scr' ? ' ok' : '') + '">Eavesdropper · ' + ({ wait: 'listening', read: 'read the data', scr: 'only scrambled bits', none: 'heard nothing' } as any)[att] + '</span>';
        $('route').innerHTML = h;
    }
    /* signal card */
    var rv: any = Math.round((now >= R.end ? R.rec : Math.max(R.rec, str(M, M.D * Math.min(1, head)))) * 100);
    if (now < 600)
        rv = 100;
    $('sv').innerHTML = rv + '%<small>' + (now >= R.end ? 'at the receiver' : 'so far') + '</small>';
    $('sm').className = 'meter' + (rv < THR * 100 ? ' low' : '');
    $('sm').firstChild.style.width = rv + '%';
    $('sk').textContent = rv >= THR * 100 ? 'READABLE' : 'TOO WEAK';
    $('sn').textContent = 'The receiver needs at least ' + THR * 100 + '% to read a bit. Percentages are illustrative; real links are measured in decibels. The animation is slowed down: real bits arrive in a tiny fraction of a second.';
    $('hp').textContent = now < 600 ? 'READY' : now < R.end ? 'SENDING' : 'DONE';
    if (!ended && now >= tEnd) {
        ended = true;
        ban(R.out[0], R.out[1], R.out[2]);
        if (!demo)
            credit();
    }
}
function ban(t?: any, x?: any, k?: any): any { $('bt').textContent = t; $('bx').textContent = x; var i: any = $('bi'); i.textContent = k ? '!' : '✓'; i.style.background = k === 'bad' ? 'linear-gradient(135deg,#e5484f,#f58a8f)' : k === 'warn' ? 'linear-gradient(135deg,#e0a21f,#f5c96d)' : ''; }
/* ---------- tasks ---------- */
function credit(): any {
    var clean: any = M.ok && R.nErr <= 1;
    if (clean && M.D === 5000)
        done[0] = 1;
    if (med === 'cu' && sh === 'utp' && env === 'emi' && R.nErr > 1)
        runs.noisy = 1;
    if (env === 'emi' && clean && med !== 'wl' && runs.noisy)
        runs.quiet = 1;
    if (runs.noisy && runs.quiet)
        done[1] = 1;
    if (med === 'wl' && M.D === 40 && env === 'clear') {
        if (tech === '6' && !M.ok)
            runs.b6 = 1;
        if (tech === '24' && M.ok)
            runs.b24 = 1;
    }
    if (runs.b6 && runs.b24)
        done[2] = 1;
    if (risk && med === 'wl' && prot === 'mon' && R.attHears)
        runs.mon = 1;
    if (risk && prot === 'enc' && R.attHears && runs.mon)
        runs.enc = 1;
    if (runs.mon && runs.enc)
        done[3] = 1;
    upd();
}
function upd(): any {
    var all: any = true, i: any;
    for (i = 0; i < 4; i++) {
        $('s' + (i + 1)).classList.toggle('d', !!done[i]);
        if (!done[i])
            all = false;
    }
    $('task-status').textContent = done.filter(Boolean).length + ' of 4 exploration tasks completed';
    onTasksComplete(all);
    $('g-cat').hidden = $('g-sh').hidden = med !== 'cu';
    $('g-mode').hidden = med !== 'fi';
    $('g-tech').hidden = med !== 'wl';
    $('g-prot').hidden = !risk;
    var on: any = { 'c-med': med, 'c-cat': cat, 'c-sh': sh, 'c-mode': mode, 'c-tech': tech, 'c-dist': String(di), 'c-env': env, 'c-risk': risk ? 'on' : 'off', 'c-prot': prot };
    Object.keys(on).forEach(function (id?: any): any { [].forEach.call($(id).children, function (b?: any): any { var o: any = b.dataset.t === on[id]; b.classList.toggle('on', o); b.setAttribute('aria-pressed', o ? 'true' : 'false'); }); });
}
/* ---------- run loop ---------- */
function loop(t?: any): any {
    return function f(): any {
        if (t !== tok)
            return;
        var now: any = (clock.now() - T0) * (RM ? 4 : 1);
        render(now);
        if (now < tEnd + tail)
            requestAnimationFrame(f);
        else if (demo)
            setTimeout(function (): any { if (t === tok && demo)
                start(true); }, 400);
    };
}
function start(auto?: any): any {
    var t: any = ++tok;
    demo = !!auto;
    ended = false;
    build();
    upd();
    T0 = clock.now();
    ban(demo ? 'Preview' : 'Sending', demo ? 'Press Send to run it and count it toward your tasks.' : 'Watch the bits fade, meet noise, and reach anyone listening.');
    requestAnimationFrame(loop(t));
}
function idle(): any { start(true); }
function chip(box?: any, t?: any, l?: any, c?: any, fn?: any): any { var b: any = document.createElement('button'); b.className = 'chip'; b.dataset.t = t; b.style.setProperty('--c', c); b.innerHTML = '<i></i>' + l; b.onclick = fn; $(box).appendChild(b); }
[['cu', 'Copper', '#e08a2c'], ['fi', 'Fibre', '#28b8f4'], ['wl', 'Wireless', '#1764ed']].forEach(function (x?: any): any { chip('c-med', x[0], x[1], x[2], function (): any { med = x[0]; idle(); }); });
[['5e', 'Cat 5e', '#e08a2c'], ['6', 'Cat 6', '#e08a2c'], ['6a', 'Cat 6a', '#e08a2c'], ['8', 'Cat 8', '#e08a2c']].forEach(function (x?: any): any { chip('c-cat', x[0], x[1], x[2], function (): any { cat = x[0]; idle(); }); });
[['utp', 'UTP', '#94a3b8'], ['stp', 'STP', '#475569']].forEach(function (x?: any): any { chip('c-sh', x[0], x[1], x[2], function (): any { sh = x[0]; idle(); }); });
[['mm', 'Multimode', '#7fd6f7'], ['sm', 'Single-mode', '#1673b6']].forEach(function (x?: any): any { chip('c-mode', x[0], x[1], x[2], function (): any { mode = x[0]; idle(); }); });
[['bt', 'Bluetooth', '#aa8aff'], ['24', 'Wi-Fi 2.4 GHz', '#36b8f7'], ['5', 'Wi-Fi 5 GHz', '#1764ed'], ['6', 'Wi-Fi 6 GHz', '#0b3fae']].forEach(function (x?: any): any { chip('c-tech', x[0], x[1], x[2], function (): any { tech = x[0]; idle(); }); });
DIST.forEach(function (d?: any, i?: any): any { chip('c-dist', String(i), fd(d), '#7383a7', function (): any { di = i; idle(); }); });
[['clear', 'Clear', '#13c99a'], ['emi', 'Electrical noise', '#f0b84a'], ['walls', 'Thick walls', '#94a3b8']].forEach(function (x?: any): any { chip('c-env', x[0], x[1], x[2], function (): any { env = x[0]; idle(); }); });
[['off', 'Off', '#94a3b8'], ['on', 'Eavesdropper', '#f87171']].forEach(function (x?: any): any { chip('c-risk', x[0], x[1], x[2], function (): any { risk = x[0] === 'on'; idle(); }); });
[['none', 'None', '#f87171'], ['mon', 'Link monitoring', '#f0b84a'], ['enc', 'Encryption', '#34d399']].forEach(function (x?: any): any { chip('c-prot', x[0], x[1], x[2], function (): any { prot = x[0]; idle(); }); });
$('sd').onclick = function (): any { start(false); };
$('rp').onclick = function (): any { start(false); };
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

export default function VisualizeScreen({ topicId = "3-5", continueHref = "/learn/modules/networking/lesson?topic=3-5&stage=game", tracker = { label: "NETWORKING · MODULE 03 · TOPIC 3.5", exitHref: "/learn/modules/networking#module-3", xp: 40 } }: { topicId?: string; continueHref?: string; tracker?: { label: string; exitHref: string; xp: number } }) {
  const [tasksComplete, setTasksComplete] = useState(false);
  const mount = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = mount.current;
    if (!root) return;
    root.innerHTML = SIMULATION_MARKUP;
    return mountSimulation(root, setTasksComplete);
  }, []);
  return <div className="vz35-page">
    <StepTracker current="visualize" topicSlug={topicId} progressPct={40} {...tracker} />
    <div className="vz35-sim" ref={mount} />
    <footer className="vz35-footer">
      <Link className="btn" href={"/learn/modules/networking/lesson?topic=" + topicId + "&stage=concept"}><Icon name="ic-arrow-l" size={14} /> Back to Concept</Link>
      <StageContinue disabled={!tasksComplete} topicId={topicId} stage="visualize" href={continueHref} style={{ background:"linear-gradient(120deg,#1d4ed8,#38bdf8)", color:"#fff" }}>Continue to Game <Icon name="ic-arrow" size={15} /></StageContinue>
    </footer>
  </div>;
}
