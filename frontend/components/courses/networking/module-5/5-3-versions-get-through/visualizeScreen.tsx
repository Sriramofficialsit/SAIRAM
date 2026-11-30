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
const SIMULATION_MARKUP = "<main class=\"app\">\n <section class=\"left\">\n  <div class=\"heading\"><div class=\"eye\">VISUALIZATION · TOPIC 5.3</div><h1>Which version gets through?</h1>\n   <p class=\"sub\">Choose what the laptop and the website speak and what lies between them, then send. Watch IPv4 and IPv6 packets find a way, fail, fall back, or get wrapped and translated, and see why a dual-stack network must guard both versions.</p></div>\n  <div class=\"sim\">\n   <div class=\"top\"><span class=\"network-ready\"><i></i>Ready</span><div class=\"pill\" id=\"cc\"></div><div class=\"top-actions\"><button type=\"button\" class=\"rp\" id=\"rp\">REPLAY</button><button type=\"button\" class=\"continue\" id=\"sd\">SEND</button></div></div>\n   <div class=\"controlbar\">\n    <div class=\"controlgroup\"><span class=\"lb\">LAPTOP</span><div class=\"chips\" id=\"c-dev\"></div></div>\n    <div class=\"controlgroup\" id=\"g-site\"><span class=\"lb\">WEBSITE</span><div class=\"chips\" id=\"c-site\"></div></div>\n    <div class=\"controlgroup\" id=\"g-mid\"><span class=\"lb\">IN BETWEEN</span><div class=\"chips\" id=\"c-mid\"></div></div>\n    <div class=\"controlgroup\" id=\"g-br\"><span class=\"lb\">HELPER</span><div class=\"chips\" id=\"c-br\"></div></div>\n    <div class=\"controlgroup\"><span class=\"lb\">RISKS</span><div class=\"chips\" id=\"c-risk\"></div></div>\n    <div class=\"controlgroup\" id=\"g-fw\"><span class=\"lb\">FIREWALL RULES</span><div class=\"chips\" id=\"c-fw\"></div></div>\n   </div>\n   <div class=\"netwrap\">\n    <svg id=\"map\" viewBox=\"0 0 1200 600\" role=\"img\" aria-label=\"A home network, the internet and a website\">\n     <g id=\"rings\"></g><g id=\"links\"></g><g id=\"nodes\"></g><g id=\"pks\"></g><g id=\"bubs\"></g>\n    </svg>\n   </div>\n   <div class=\"legend\" aria-label=\"What each mark means\">\n    <span style=\"--f:#e6f6fa;--b:#0891b2\"><i></i>IPv4 packet</span>\n    <span style=\"--f:#fff4e0;--b:#f5a524\"><i></i>IPv6 packet</span>\n    <span style=\"--f:#e6f6fa;--b:#f5a524\"><i></i>IPv6 wrapped in IPv4 (tunnel)</span>\n    <span style=\"--f:#fff;--b:#7d8daf\"><i style=\"border-style:dashed\"></i>Reply (dashed outline)</span>\n    <span style=\"--f:#fff0f0;--b:#ed626b\"><i></i>Dropped, or attacker</span>\n   </div>\n   <div class=\"ban\" role=\"status\" aria-live=\"polite\"><i id=\"bi\">✓</i><div><b id=\"bt\"></b><span id=\"bx\"></span></div></div>\n   <div class=\"cap\">THE PACKET’S JOURNEY</div>\n   <div class=\"conv\" id=\"route\"></div>\n   <div class=\"stepsrow\">\n    <div class=\"st\" id=\"s1\"><div class=\"ck\">✓</div><div><b>1. Both work, one wins</b><span>Dual stack to a site with both: see IPv6 chosen, then block IPv6 and watch it fall back.</span></div></div>\n    <div class=\"st\" id=\"s2\"><div class=\"ck\">✓</div><div><b>2. No common language</b><span>Send from IPv6 only to an IPv4-only site, then fix it with translation.</span></div></div>\n    <div class=\"st\" id=\"s3\"><div class=\"ck\">✓</div><div><b>3. Cross the IPv4 island</b><span>Send IPv6 across an IPv4-only network, then carry it with a tunnel.</span></div></div>\n    <div class=\"st\" id=\"s4\"><div class=\"ck\">✓</div><div><b>4. Mind the blind spot</b><span>Let an attacker in over IPv6 past IPv4-only rules, then cover both versions.</span></div></div>\n   </div>\n  </div>\n </section>\n <aside class=\"right\" aria-label=\"Frame details\">\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>PACKET INSPECTOR</b><span class=\"hop\" id=\"hp\">READY</span></div><div class=\"hdr\" id=\"hd\"></div></section>\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>LAPTOP’S ADDRESSES</b><span class=\"hop\" id=\"ak\"></span></div>\n   <div class=\"tbl\" id=\"tb\"></div><div class=\"note\" id=\"an\"></div></section>\n  <section class=\"sidecard tipc\"><div class=\"sidehead\"><b>TIP</b></div><p id=\"tip\"></p></section>\n </aside>\n \n<p class=\"task-status\" id=\"task-status\" role=\"status\"></p></main>";

// Adapted from Networking_5_3_viz.html. This imperative SVG engine owns only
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
  sidebar.setAttribute("aria-label", "Inspector and simulation details");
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
var K: any = 1.1, V: any = .26;
/* ---------- the world ---------- */
var P: any = { lap: [135, 200], hr: [330, 300], r1: [505, 300], gw: [505, 478], r2: [770, 300], sv: [1028, 228], att: [660, 128] };
var A: any = { lap4: '192.168.1.10', lap6: '2001:db8:a::10', ll6: 'fe80::1c4f:9e2a:7b3d:61a8', hr4: '198.51.100.20', r14: '198.51.100.1', r24: '198.51.100.2',
    sv4: '203.0.113.10', sv6: '2001:db8:c::80', nat64: '64:ff9b::cb00:710a', gw4: '198.51.100.64', gw46: '198.51.100.80', gw6: '2001:db8:f::46', att4: '192.0.2.66', att6: '2001:db8:bad::66' };
var NAME: any = { lap: 'Laptop', hr: 'Home router', r1: 'ISP router A', r2: 'ISP router B', gw: 'Translation gateway', sv: 'Website', att: 'Attacker' };
/* ---------- state ---------- */
var dev: any = 'd', site: any = 'b', mid: any = 'both', br: any = 'none', risk: any = false, fw: any = 'v4';
var demo: any = true, tok: any = 0, T0: any = 0, R: any, dom: any = {}, ended: any = false, tEnd: any = 0, tail: any = 2600, runs: any = {}, done: any = [0, 0, 0, 0];
function has4(): any { return dev !== '6'; }
function has6(): any { return dev !== '4'; }
function len(a?: any, b?: any): any { return Math.hypot(b[0] - a[0], b[1] - a[1]); }
function isV6(a?: any): any { return a.indexOf(':') >= 0; }
function full(a?: any): any {
    if (!isV6(a))
        return a;
    var h: any = a.split('::'), l: any = h[0] ? h[0].split(':') : [], r: any = h.length > 1 && h[1] ? h[1].split(':') : [], z: any = [];
    for (var i: any = 0; i < 8 - l.length - r.length; i++)
        z.push('0');
    return l.concat(h.length > 1 ? z : [], r).map(function (g?: any): any { return ('0000' + g).slice(-4); }).join(':');
}
/* ---------- draw ---------- */
var IC: any = {
    lap: '<rect class="ic" x="-11" y="-9" width="22" height="14" rx="2"/><path class="ic" d="M-15 8h30"/>',
    ra: '<circle class="ic" r="10"/><path class="ic" d="M-6-3h12M3-6l3 3-3 3M6 3h-12M-3 0l-3 3 3 3"/>',
    gw: '<rect class="ic" x="-11" y="-9" width="22" height="18" rx="3"/><path class="ic" d="M-6-3h10l-3-3M6 3h-10l3 3"/>',
    sv: '<rect class="ic" x="-10" y="-11" width="20" height="9" rx="2"/><rect class="ic" x="-10" y="2" width="20" height="9" rx="2"/><path class="ic" d="M-5-6.5h.1M-5 6.5h.1"/>',
    att: '<rect class="ic" x="-10" y="-9" width="20" height="13" rx="2"/><path class="ic" d="M-14 8h28"/>'
};
function node(par?: any, id?: any, n?: any, l1?: any, l2?: any, k?: any, ic?: any): any {
    var p: any = P[id], e: any = sv('g', { 'class': 'nd ' + k, transform: 'translate(' + p[0] + ' ' + p[1] + ') scale(' + K + ')' }, par);
    e.innerHTML = '<circle class="ring" r="22"/><circle class="body" r="22"/>' + '<g class="node-icon" transform="scale(0.72)">' + ic + '</g><text class="nname" y="38"></text><text class="naddr" y="52"></text><text class="nmac" y="65"></text>';
    var t: any = e.querySelectorAll('text');
    t[0].textContent = n;
    t[1].textContent = l1;
    t[2].textContent = l2 || '';
    dom['n_' + id] = e;
    return e;
}
function drawNet(): any {
    var g: any = $('rings');
    g.innerHTML = '';
    function ring(cls?: any, x?: any, y?: any, w?: any, h?: any, t?: any): any { var r: any = sv('g', { 'class': 'rg ' + cls }, g); sv('rect', { x: x, y: y, width: w, height: h, rx: 22 }, r); sv('text', { x: x + 20, y: y + 30 }, r).textContent = t; }
    ring('s', 28, 58, 365, 512, 'Home · ' + ({ d: 'dual stack', '4': 'IPv4 only', '6': 'IPv6 only' } as any)[dev]);
    ring('n', 423, 58, 440, 512, 'Internet');
    ring('o', 893, 58, 282, 380, 'Website · ' + ({ b: 'IPv4 and IPv6', '4': 'IPv4 only', '6': 'IPv6 only' } as any)[site]);
    if (mid === 'v4' && !risk) {
        var b: any = sv('g', { 'class': 'band' }, g);
        sv('rect', { x: 560, y: 240, width: 155, height: 120, rx: 16 }, b);
        sv('text', { x: 637, y: 350 }, b).textContent = 'IPv4-only network';
    }
    var L: any = $('links');
    L.innerHTML = '';
    dom.lk = {};
    function lk(a?: any, c?: any): any { var e: any = sv('line', { 'class': 'lk', x1: P[a][0], y1: P[a][1], x2: P[c][0], y2: P[c][1] }, L); dom.lk[a + '|' + c] = dom.lk[c + '|' + a] = e; }
    lk('lap', 'hr');
    lk('hr', 'r1');
    lk('r1', 'r2');
    lk('r2', 'sv');
    if (br === 'tr' && !risk)
        lk('r1', 'gw');
    if (risk)
        lk('att', 'r2');
    var nd: any = $('nodes');
    nd.innerHTML = '';
    node(nd, 'lap', 'Laptop', has4() ? A.lap4 : 'No IPv4', has6() ? A.lap6 : 'No IPv6', 's', IC.lap);
    node(nd, 'hr', 'Home router', has4() ? 'NAT for IPv4' : 'No NAT needed', risk ? 'Firewall: ' + (fw === 'v4' ? 'IPv4 rules only' : 'IPv4 + IPv6') : '', 'o', IC.ra);
    node(nd, 'r1', 'ISP router A', '', '', 'v', IC.ra);
    node(nd, 'r2', 'ISP router B', '', '', 'v', IC.ra);
    if (br === 'tr' && !risk)
        node(nd, 'gw', 'Translation gateway', 'IPv4 ⇄ IPv6', '', 'n', IC.gw);
    node(nd, 'sv', 'Website', site !== '6' ? A.sv4 : 'No IPv4', site !== '4' ? A.sv6 : 'No IPv6', 'o' + (risk ? ' idle' : ''), IC.sv);
    if (risk)
        node(nd, 'att', 'Attacker', A.att4, A.att6, 'x', IC.att);
    if (dom.n_gw) {
        dom.n_gw.querySelector('.body').style.cssText = 'fill:#f7f9fd;stroke:#9fb0cf';
        dom.n_gw.querySelectorAll('.ic').forEach(function (i?: any): any { i.style.stroke = '#7d8daf'; });
    }
}
/* ---------- build a run ---------- */
function build(): any {
    R = { moves: [], ev: [], bubs: [], jr: [], t: 600, use: {}, lv: 0 };
    drawNet();
    var pg: any = $('pks');
    pg.innerHTML = '';
    function pk(lab?: any, cls?: any): any {
        var e: any = sv('g', { 'class': 'pk ' + cls }, pg), w: any = Math.max(56, lab.length * 7.3 + 22);
        if (cls.indexOf('tun') === 0) {
            sv('rect', { 'class': 'o', x: -w / 2 - 9, y: -17, width: w + 18, height: 34, rx: 9 }, e);
            sv('rect', { 'class': 'i', x: -w / 2, y: -11, width: w, height: 22, rx: 6 }, e);
        }
        else
            sv('rect', { 'class': 'i', x: -w / 2, y: -11, width: w, height: 22, rx: 6 }, e);
        sv('text', { y: 1 }, e).textContent = lab;
        var b: any = sv('g', { 'class': 'bdg', transform: 'translate(' + (w / 2) + ' -11)' }, e);
        sv('circle', { r: 8 }, b);
        sv('text', { y: 1 }, b).textContent = '×';
        e.style.display = 'none';
        return e;
    }
    function go(ids?: any, fr?: any, cls?: any, label?: any, o?: any): any {
        o = o || {};
        var pts: any = o.pts || ids.map(function (i?: any): any { return P[i]; }), L: any = 0, i: any;
        for (i = 1; i < pts.length; i++)
            L += len(pts[i - 1], pts[i]);
        if (fr.lv == null)
            fr.lv = R.lv;
        var m: any = { ids: o.pts ? null : ids, pts: pts, L: L, t0: R.t, t1: R.t + Math.max(L / V, o.min || 0), e: pk(fr.v === 't' ? fr.idst : fr.dst, cls), fr: fr, hold: o.hold, cls: cls };
        R.moves.push(m);
        R.jr.push({ t0: m.t0, t1: m.t1, txt: label, bad: o.hold || o.bad });
        var last: any = ids[ids.length - 1];
        R.ev.push({ t: m.t1, f: function (): any { hot(last); } });
        R.t = m.t1;
        return m;
    }
    function drop(at?: any, fr?: any, label?: any, dx?: any, dy?: any): any { return go([at], fr, 'v' + (isV6(fr.dst) ? 6 : 4), label, { pts: [P[at], [P[at][0] + (dx || 0), P[at][1] + (dy || 92)]], hold: 1, min: 900 }); }
    function bub(id?: any, dy?: any, txt?: any, kind?: any, t?: any, dur?: any): any { R.bubs.push({ x: P[id][0], y: P[id][1] + dy, txt: txt, kind: kind, t0: t, t1: dur ? t + dur : 1e12 }); }
    function wait(ms?: any): any { R.t += ms; }
    var o: any, sc: any = '';
    /* send over one version along the normal path; returns true if it reached the website */
    function send(v?: any, opt?: any): any {
        opt = opt || {};
        var six: any = v === 6, cls: any = six ? 'v6' : 'v4', src: any = six ? A.lap6 : A.lap4, dst: any = opt.dst || (six ? A.sv6 : A.sv4);
        R.use[v] = 1;
        R.lv = v;
        go(['lap', 'hr'], { v: v, src: src, dst: dst, at: 'lap', dec: six ? 'Sends with its own public IPv6 address' : 'Sends with its private IPv4 address' }, cls, 'Laptop → Home router (' + (six ? 'IPv6' : 'IPv4') + ')');
        if (six) {
            bub('hr', -62, 'IPv6: no NAT, same address', 'info', R.t, 1500);
        }
        else {
            bub('hr', -62, 'NAT: source → ' + A.hr4, 'info', R.t, 1500);
            src = A.hr4;
        }
        wait(380);
        go(['hr', 'r1'], { v: v, src: src, dst: dst, at: 'hr', dec: six ? 'Every device has its own public IPv6 address, so nothing is rewritten' : 'Private IPv4 stays home: the router swaps in its public address (NAT)', nat: !six }, cls, 'Home router → ISP router A');
        if (opt.trans) { /* via the translation gateway */
            bub('r1', -62, 'Send to the gateway', 'info', R.t, 1300);
            wait(250);
            go(['r1', 'gw'], { v: v, src: src, dst: dst, at: 'r1', dec: six ? '64:ff9b:: addresses belong to the gateway, which stands in for IPv4-only sites' : 'The gateway gives the IPv6-only site an IPv4 address to reach it by' }, cls, 'ISP router A → Gateway');
            bub('gw', -62, six ? 'Rewrite as IPv4' : 'Rewrite as IPv6', 'warn', R.t, 1700);
            wait(500);
            v = six ? 4 : 6;
            six = !six;
            cls = six ? 'v6' : 'v4';
            src = six ? A.gw6 : A.gw4;
            dst = six ? A.sv6 : A.sv4;
            go(['gw', 'r1'], { v: v, src: src, dst: dst, at: 'gw', dec: 'Translated: a new ' + (six ? 'IPv6' : 'IPv4') + ' header carries the same data', chg: 1 }, cls, 'Gateway → ISP router A (' + (six ? 'IPv6' : 'IPv4') + ')');
        }
        if (six && mid === 'v4') {
            if (br !== 'tun') {
                bub('r1', -62, 'IPv4-only ahead: can’t forward IPv6', 'bad', R.t, opt.fb ? 2000 : 0);
                drop('r1', { v: 6, src: src, dst: dst, at: 'r1', dec: 'The network ahead only understands IPv4, so the IPv6 packet is dropped', dead: 1 }, 'ISP router A: IPv6 dropped');
                return false;
            }
            bub('r1', -62, 'Wrap IPv6 inside IPv4', 'warn', R.t, 1700);
            wait(450);
            go(['r1', 'r2'], { v: 't', src: A.r14, dst: A.r24, isrc: src, idst: dst, at: 'r1', dec: 'Tunnel: the IPv6 packet rides inside an IPv4 packet across the IPv4-only network' }, 'tun', 'Tunnel A → B (IPv6 in IPv4)');
            R.tun = 1;
            bub('r2', -62, 'Unwrap: IPv6 again', 'warn', R.t, 1600);
            wait(450);
            go(['r2', 'sv'], { v: 6, src: src, dst: dst, at: 'r2', dec: 'Outer IPv4 header removed, the original IPv6 packet carries on' }, cls, 'ISP router B → Website');
        }
        else {
            go(['r1', 'r2', 'sv'], { v: v, src: src, dst: dst, at: 'r1', dec: 'Routers forward by the network part (' + (six ? 'the first 64 bits' : 'the network numbers') + ')' }, cls, 'Internet → Website (' + (six ? 'IPv6' : 'IPv4') + ')');
        }
        bub('sv', -62, 'Request received', 'ok', R.t, 1400);
        wait(500);
        /* the reply: swap the addresses and retrace the path */
        var lv: any = R.lv, rs: any = dst, rd: any = src, rc: any = six ? 'v6' : 'v4', rv: any = six ? 6 : 4;
        R.rep = 1;
        bub('sv', -62, 'Reply: ' + rs + ' → ' + rd, 'info', R.t, 1700);
        if (six && mid === 'v4' && br === 'tun') {
            go(['sv', 'r2'], { v: 6, src: rs, dst: rd, at: 'sv', dec: 'The reply swaps the two addresses: the website is now the source', rep: 1 }, 'v6 rp', 'Reply: Website → ISP router B');
            bub('r2', -62, 'Wrap the reply inside IPv4', 'warn', R.t, 1600);
            wait(450);
            go(['r2', 'r1'], { v: 't', src: A.r24, dst: A.r14, isrc: rs, idst: rd, at: 'r2', dec: 'The tunnel works both ways: the IPv6 reply rides inside IPv4 back to router A', rep: 1 }, 'tun rp', 'Reply tunnel B → A');
            bub('r1', -62, 'Unwrap: IPv6 again', 'warn', R.t, 1500);
            wait(450);
            go(['r1', 'hr'], { v: 6, src: rs, dst: rd, at: 'r1', dec: 'Outer IPv4 header removed, the IPv6 reply carries on home', rep: 1 }, 'v6 rp', 'Reply: ISP router A → Home router');
        }
        else if (opt.trans) {
            go(['sv', 'r2', 'r1', 'gw'], { v: rv, src: rs, dst: rd, at: 'sv', dec: 'The website replies to the gateway, which it thinks is the sender', rep: 1 }, rc + ' rp', 'Reply: Website → Gateway');
            bub('gw', -62, lv === 6 ? 'Rewrite the reply as IPv6' : 'Rewrite the reply as IPv4', 'warn', R.t, 1700);
            wait(500);
            rv = lv;
            rc = lv === 6 ? 'v6' : 'v4';
            rs = opt.dst;
            rd = lv === 6 ? A.lap6 : A.hr4;
            go(['gw', 'r1', 'hr'], { v: rv, src: rs, dst: rd, at: 'gw', dec: 'Translated back, so the laptop gets the reply in the version it speaks', rep: 1, chg: 1 }, rc + ' rp', 'Reply: Gateway → Home router (' + (lv === 6 ? 'IPv6' : 'IPv4') + ')');
        }
        else {
            go(['sv', 'r2', 'r1', 'hr'], { v: rv, src: rs, dst: rd, at: 'sv', dec: 'The reply swaps the two addresses: the website is now the source', rep: 1 }, rc + ' rp', 'Reply: Website → Home router');
        }
        if (lv === 4) {
            bub('hr', -62, 'NAT: back to ' + A.lap4, 'info', R.t, 1500);
            wait(380);
            rd = A.lap4;
        }
        else {
            bub('hr', -62, 'IPv6: deliver as addressed', 'info', R.t, 1300);
            wait(300);
        }
        go(['hr', 'lap'], { v: rv, src: rs, dst: rd, at: 'hr', dec: lv === 4 ? 'The router looks up its NAT table and hands the reply to the private address' : 'No NAT to undo: the reply already carries the laptop’s own address', rep: 1, nat: lv === 4 }, rc + ' rp', 'Reply → Laptop');
        bub('lap', -62, 'Page loaded over ' + (lv === 6 ? 'IPv6' : 'IPv4'), 'ok', R.t, 0);
        return true;
    }
    if (risk) {
        sc = 'atk';
        var tries: any = [];
        if (has4())
            tries.push(4);
        if (has6())
            tries.push(6);
        var inside: any = false;
        tries.forEach(function (v?: any, i?: any): any {
            var six: any = v === 6, dst: any = six ? A.lap6 : A.hr4, src: any = six ? A.att6 : A.att4, cls: any = 'atk';
            if (i)
                wait(400);
            bub('att', 92, six ? 'Try IPv6: ' + A.lap6 : 'Try IPv4: ' + A.hr4, 'bad', R.t, 1600);
            go(['att', 'r2', 'r1', 'hr'], { v: v, src: src, dst: dst, at: 'att', dec: six ? 'The laptop’s IPv6 address is public, so the attacker can aim straight at it' : 'Only the router’s public IPv4 address is visible from outside', atk: 1 }, cls, 'Attacker → Home router (' + (six ? 'IPv6' : 'IPv4') + ')');
            var pass: any = six && fw === 'v4';
            if (pass) {
                bub('hr', -62, 'No IPv6 rule: let through', 'bad', R.t, 1600);
                wait(300);
                go(['hr', 'lap'], { v: 6, src: src, dst: dst, at: 'hr', dec: 'The firewall only has IPv4 rules, so IPv6 traffic passes unchecked', atk: 1 }, cls, 'Home router → Laptop: got in', { bad: 1 });
                inside = true;
                bub('lap', -62, 'Reached over IPv6', 'bad', R.t, 0);
            }
            else {
                bub('hr', -62, six ? 'IPv6 rule: blocked' : 'Blocked: no one asked for this', 'ok', R.t, six ? 0 : 1500);
                drop('hr', { v: v, src: src, dst: dst, at: 'hr', dec: six ? 'The firewall checks IPv6 as well, so the unrequested connection is blocked' : 'Unrequested inbound IPv4 is blocked at the router', dead: 1 }, 'Home router: blocked', 0, -92);
            }
        });
        R.inside = inside;
        if (inside)
            o = ['Slipped in over IPv6', 'The IPv4 attempt was blocked, but the laptop also has a public IPv6 address, and the firewall had no IPv6 rules. Without NAT in the way, only a firewall decides what comes in.', 'bad'];
        else if (has6())
            o = ['Blocked on both versions', 'The firewall covers IPv4 and IPv6, so the attacker found no way in. A dual-stack network needs rules, logs and monitoring for both.'];
        else
            o = ['Blocked', 'This laptop has no IPv6 address, so the attacker could only try IPv4, and the firewall blocked it. Try a laptop with IPv6 switched on.'];
    }
    else {
        var s4: any = site !== '6', s6: any = site !== '4', c6: any = has6() && s6, c4: any = has4() && s4, v6path: any = mid !== 'v4' || br === 'tun';
        if (c6 && v6path) {
            sc = dev === 'd' && site === 'b' ? 'pref' : 'v6';
            bub('lap', -62, dev === 'd' && site === 'b' ? 'Both work: prefer IPv6' : 'Only IPv6 in common', 'info', R.t, 1700);
            wait(500);
            send(6);
            o = R.tun ? ['Delivered through a tunnel', 'The IPv4-only network could not carry IPv6, so router A wrapped the IPv6 packet inside an IPv4 one and router B unwrapped it. Both ends still spoke IPv6.'] :
                dev === 'd' && site === 'b' ? ['Delivered over IPv6', 'Both the laptop and the website speak both versions, so the laptop chose IPv6, as most systems do. Its own address went all the way, with no NAT.'] :
                    ['Delivered over IPv6', 'IPv6 is the version both sides share, and every device on the way carried it.'];
        }
        else if (c6 && c4) {
            sc = 'fb';
            bub('lap', -62, 'Try IPv6 first', 'info', R.t, 1500);
            wait(400);
            send(6, { fb: 1 });
            wait(700);
            bub('lap', -62, 'IPv6 failed: fall back to IPv4', 'warn', R.t, 1800);
            wait(500);
            send(4);
            o = ['Fell back to IPv4', 'IPv6 could not cross the IPv4-only network, so the dual-stack laptop tried again over IPv4 and got through. This is why most networks run both: whichever works, wins.', 'warn'];
        }
        else if (c6) {
            sc = 'island';
            send(6);
            o = ['Stuck at the IPv4 island', 'Both ends speak only IPv6, but the network between them only understands IPv4, so router A had to drop the packet. A tunnel can carry IPv6 inside IPv4 across it.', 'bad'];
        }
        else if (c4) {
            sc = 'v4';
            bub('lap', -62, has6() ? 'Site has no IPv6: use IPv4' : 'Only IPv4 in common', 'info', R.t, 1700);
            wait(500);
            send(4);
            o = ['Delivered over IPv4', 'IPv4 is the version both sides share. The private address stayed home, and the router’s public address went out in its place (NAT).'];
        }
        else if (br === 'tr') {
            sc = 'tr';
            var six: any = has6();
            bub('lap', -62, six ? 'Reach it at ' + A.nat64 : 'Reach it at ' + A.gw46, 'info', R.t, 1900);
            wait(500);
            var ok: any = send(six ? 6 : 4, { trans: 1, dst: six ? A.nat64 : A.gw46 });
            if (!ok) {
                sc = 'trfail';
                o = ['Translated, then stuck', 'The gateway turned the IPv4 packet into IPv6, but the IPv4-only network ahead cannot carry IPv6. This path would need a tunnel as well.', 'bad'];
            }
            else
                o = ['Delivered by translation', 'The laptop and the website share no version, so the gateway rewrote the packet from ' + (six ? 'IPv6 to IPv4' : 'IPv4 to IPv6') + '. Neither end had to change.'];
        }
        else {
            sc = 'none';
            var six2: any = has6();
            bub('lap', -62, six2 ? 'Website has no IPv6 address' : 'Website has no IPv4 address', 'bad', R.t, 0);
            go(['lap'], { v: six2 ? 6 : 4, src: six2 ? A.lap6 : A.lap4, dst: six2 ? A.sv4 : A.sv6, at: 'lap', dec: 'The laptop has no address of the website’s version to write in the packet, so nothing can be sent', dead: 1 }, six2 ? 'v6' : 'v4', 'Laptop: no common version', { pts: [P.lap, [P.lap[0] + 70, P.lap[1] + 40]], hold: 1, min: 900 });
            o = ['No common language', 'The laptop speaks only ' + (six2 ? 'IPv6' : 'IPv4') + ' and the website only ' + (six2 ? 'IPv4' : 'IPv6') + '. The two versions cannot talk to each other directly. A translation gateway can convert between them.', 'bad'];
        }
    }
    if (R.rep && o && o[2] !== 'bad')
        o = [o[0], o[1] + ' The reply came back the same way with the two addresses swapped' + (R.tun ? ', through the tunnel again.' : '.'), o[2]];
    R.sc = sc;
    R.end = R.t;
    tEnd = R.t + 600;
    R.out = o;
    $('tip').textContent = risk ? 'Many devices have IPv6 switched on without anyone planning for it. If the rules only cover IPv4, IPv6 is an open side door.' :
        sc === 'pref' ? 'With both available, the laptop prefers IPv6. Now set the middle to an IPv4-only network to see what a dual-stack device does when IPv6 fails.' :
            sc === 'island' || R.tun ? 'A tunnel does not translate anything: the IPv6 packet arrives unchanged. It just rides inside IPv4 for part of the trip.' :
                sc === 'tr' || sc === 'trfail' || sc === 'none' ? 'Translation rewrites the header, so the two ends never need to share a version. Most networks avoid needing it by running dual stack.' :
                    'IPv6 addresses are 128 bits, four times as long as IPv4. Only one run of zero groups can be replaced by :: in an address.';
    $('cc').textContent = (risk ? 'Laptop ' + ({ d: 'dual stack', '4': 'IPv4 only', '6': 'IPv6 only' } as any)[dev] + ' · attacker · firewall ' + (fw === 'v4' ? 'IPv4 only' : 'both') :
        'Laptop ' + ({ d: 'dual stack', '4': 'IPv4 only', '6': 'IPv6 only' } as any)[dev] + ' · site ' + ({ b: 'both', '4': 'IPv4 only', '6': 'IPv6 only' } as any)[site] + ' · ' + (mid === 'v4' ? 'IPv4-only middle' : 'both in middle') + (br !== 'none' ? ' · ' + (br === 'tun' ? 'tunnel' : 'translation') : '')).toUpperCase();
    $('map').setAttribute('aria-label', o[0] + '. ' + o[1]);
    $('bubs').innerHTML = '';
    R.bubs.forEach(function (b?: any): any { b.e = sv('g', { 'class': 'bub ' + b.kind }, $('bubs')); b.r = sv('rect', { y: -14, height: 28, rx: 14 }, b.e); sv('text', { y: 1 }, b.e).textContent = b.txt; b.w = Math.max(110, b.txt.length * 6.9 + 28); b.r.setAttribute('x', -b.w / 2); b.r.setAttribute('width', b.w); b.e.style.display = 'none'; });
    R.ev.sort(function (a?: any, b?: any): any { return a.t - b.t; });
    dom.strip = '';
    dom.frk = '';
    dom.inuse = '';
}
function hot(id?: any): any { var e: any = dom['n_' + id]; if (!e)
    return; e.classList.remove('hot'); void e.getBoundingClientRect(); e.classList.add('hot'); }
/* ---------- side cards ---------- */
function tbl(v?: any): any {
    var key: any = dev + '|' + v;
    if (key === dom.inuse)
        return;
    dom.inuse = key;
    var rows: any = [['IPv4', has4() ? A.lap4 : 'None', has4() ? 'Private, NAT' : '—', 4, !has4()], ['IPv6', has6() ? A.lap6 : 'None', has6() ? 'Public' : '—', 6, !has6()], ['IPv6 link', has6() ? A.ll6 : 'None', has6() ? 'This link only' : '—', 0, !has6()]];
    var h: any = '<div class="th2"><span>KIND</span><span>ADDRESS</span><span>REACH</span></div>';
    rows.forEach(function (r?: any): any { h += '<div class="tr' + (r[4] ? ' off' : r[3] && r[3] === v ? ' new' : '') + '"><span>' + r[0] + '</span><span>' + r[1] + '</span><span>' + r[2] + '</span></div>'; });
    $('tb').innerHTML = h;
    $('ak').textContent = v === 4 ? 'USING IPV4' : v === 6 ? 'USING IPV6' : ({ d: 'DUAL STACK', '4': 'IPV4 ONLY', '6': 'IPV6 ONLY' } as any)[dev];
    $('an').textContent = has6() ? 'Every IPv6 interface also gets a link-local fe80:: address. Modern systems choose random interface IDs, so the MAC address is not exposed.' : 'With IPv4 only, the laptop shares one public address with the whole home through NAT.';
}
function frame(now?: any): any {
    var cur: any = null;
    R.moves.forEach(function (m?: any): any { if (m.t0 <= now && (!cur || m.t0 >= cur.t0))
        cur = m; });
    var fr: any = cur ? cur.fr : null, key: any = fr ? fr.src + fr.dst + fr.at + fr.dec : 'idle';
    tbl(fr && !fr.atk ? fr.lv : 0);
    if (key === dom.frk)
        return;
    dom.frk = key;
    var f: any;
    if (!fr)
        f = [['LAPTOP SPEAKS', ({ d: 'IPv4 and IPv6', '4': 'IPv4 only', '6': 'IPv6 only' } as any)[dev], '', 'w2'], ['WEBSITE SPEAKS', risk ? 'Not used in this run' : ({ b: 'IPv4 and IPv6', '4': 'IPv4 only', '6': 'IPv6 only' } as any)[site], '', 'w2'], ['DECISION', 'Press Send', '', 'w2']];
    else if (fr.v === 't')
        f = [['VERSION', 'IPv6 inside IPv4 (tunnel)', 'v4', 'w2'], ['OUTER SOURCE', fr.src, 'v4'], ['OUTER DEST', fr.dst, 'v4'], ['INNER SOURCE', fr.isrc, 'v6', 'w2'], ['INNER DEST', fr.idst, 'v6', 'w2'], ['AT ' + NAME[fr.at].toUpperCase(), fr.dec, 'warn', 'w2']];
    else {
        var six: any = fr.v === 6, fl: any = full(fr.dst);
        f = [['VERSION', six ? 'IPv6 · 128-bit' : 'IPv4 · 32-bit', (six ? 'v6' : 'v4') + (fr.chg ? ' chg' : ''), 'w2'], ['SOURCE', fr.src, fr.atk ? 'bad' : fr.nat ? 'chg' : '', 'w2'], ['DEST', fr.dst, fr.atk ? 'bad' : '', 'w2']];
        if (six)
            f.push(['NETWORK PREFIX (64 BITS)', fl.slice(0, 19), '', 'w2'], ['INTERFACE ID (64 BITS)', fl.slice(20), '', 'w2']);
        f.push(['AT ' + NAME[fr.at].toUpperCase(), fr.dec, fr.dead ? 'bad' : fr.atk ? 'bad' : fr.chg ? 'warn' : fr.rep ? 'ok' : '', 'w2']);
    }
    var h: any = '';
    f.forEach(function (q?: any): any { h += '<div class="hc' + (q[2] ? ' ' + q[2] : '') + (q[3] ? ' ' + q[3] : '') + '"><span>' + q[0] + '</span><b>' + q[1] + '</b></div>'; });
    $('hd').innerHTML = h;
    $('hp').textContent = !fr ? 'READY' : fr.dead ? 'DROPPED' : (fr.rep ? 'REPLY · ' : '') + (fr.v === 't' ? 'TUNNEL' : fr.v === 6 ? 'IPV6' : 'IPV4');
}
/* ---------- per-frame render ---------- */
function pos(m?: any, f?: any): any { var d: any = m.L * f, i: any; for (i = 1; i < m.pts.length; i++) {
    var s: any = len(m.pts[i - 1], m.pts[i]);
    if (d <= s || i === m.pts.length - 1) {
        var u: any = s ? Math.min(1, d / s) : 1, a: any = m.pts[i - 1], b: any = m.pts[i];
        return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, m.ids ? m.ids[i - 1] : null, m.ids ? m.ids[i] : null];
    }
    d -= s;
} }
function render(now?: any): any {
    while (R.ev.length && R.ev[0].t <= now)
        R.ev.shift().f();
    var on: any = {};
    R.moves.forEach(function (m?: any): any {
        var f: any = (now - m.t0) / (m.t1 - m.t0);
        if (f < 0 || (f >= 1 && !m.hold)) {
            m.e.style.display = 'none';
            return;
        }
        var p: any = pos(m, Math.min(1, f));
        m.e.setAttribute('transform', 'translate(' + p[0].toFixed(1) + ' ' + p[1].toFixed(1) + ')');
        m.e.setAttribute('class', 'pk ' + m.cls + (m.hold && f >= .6 ? ' dead' : ''));
        m.e.style.display = '';
        if (p[2] && f < 1)
            on[p[2] + '|' + p[3]] = 1;
    });
    Object.keys(dom.lk).forEach(function (k?: any): any { var e: any = dom.lk[k], c: any = 'lk' + (on[k] ? ' on' : ''); if (e.getAttribute('class') !== c)
        e.setAttribute('class', c); });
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
    var st: any = R.jr.map(function (j?: any): any { return [now >= j.t1 ? (j.bad ? 'bad' : 'ok') : now >= j.t0 ? 'cur' : '', j.txt]; }), key: any = st.map(function (s?: any): any { return s[0] + s[1]; }).join('|');
    if (key !== dom.strip) {
        dom.strip = key;
        $('route').innerHTML = st.map(function (s?: any): any { return '<span class="cv' + (s[0] ? ' ' + s[0] : '') + '">' + s[1] + '</span>'; }).join('<span class="arw">→</span>');
    }
    frame(now);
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
    var s: any = R.sc;
    if (s === 'pref' && !R.tun)
        runs.pref = 1;
    if (s === 'fb')
        runs.fb = 1;
    if (runs.pref && runs.fb)
        done[0] = 1;
    if (s === 'none' && has6())
        runs.none = 1;
    if (s === 'tr' && has6())
        runs.tr = 1;
    if (runs.none && runs.tr)
        done[1] = 1;
    if (s === 'island')
        runs.isl = 1;
    if (R.tun)
        runs.tun = 1;
    if (runs.isl && runs.tun)
        done[2] = 1;
    if (s === 'atk') {
        if (R.inside)
            runs.blind = 1;
        else if (has6() && fw === 'both')
            runs.block = 1;
    }
    if (runs.blind && runs.block)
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
    $('g-site').hidden = $('g-mid').hidden = $('g-br').hidden = risk;
    $('g-fw').hidden = !risk;
    var on: any = { 'c-dev': dev, 'c-site': site, 'c-mid': mid, 'c-br': br, 'c-risk': risk ? 'on' : 'off', 'c-fw': fw };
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
    ban(demo ? 'Preview' : 'Sending', demo ? 'Press Send to run it for real and count it toward your tasks.' : 'Watch which version each packet travels as.');
    requestAnimationFrame(loop(t));
}
function idle(): any { start(true); }
function chip(box?: any, t?: any, l?: any, c?: any, fn?: any): any { var b: any = document.createElement('button'); b.className = 'chip'; b.dataset.t = t; b.style.setProperty('--c', c); b.innerHTML = '<i></i>' + l; b.onclick = fn; $(box).appendChild(b); }
[['4', 'IPv4 only', '#0891b2'], ['6', 'IPv6 only', '#f5a524'], ['d', 'Dual stack', '#1764ed']].forEach(function (x?: any): any { chip('c-dev', x[0], x[1], x[2], function (): any { dev = x[0]; idle(); }); });
[['4', 'IPv4 only', '#0891b2'], ['6', 'IPv6 only', '#f5a524'], ['b', 'Both', '#1764ed']].forEach(function (x?: any): any { chip('c-site', x[0], x[1], x[2], function (): any { site = x[0]; idle(); }); });
[['both', 'Carries both', '#13c99a'], ['v4', 'IPv4-only network', '#0891b2']].forEach(function (x?: any): any { chip('c-mid', x[0], x[1], x[2], function (): any { mid = x[0]; idle(); }); });
[['none', 'None', '#94a3b8'], ['tun', 'Tunnel', '#f5a524'], ['tr', 'Translation gateway', '#7d8daf']].forEach(function (x?: any): any { chip('c-br', x[0], x[1], x[2], function (): any { br = x[0]; idle(); }); });
[['off', 'Off', '#94a3b8'], ['on', 'Inbound attacker', '#f87171']].forEach(function (x?: any): any { chip('c-risk', x[0], x[1], x[2], function (): any { risk = x[0] === 'on'; idle(); }); });
[['v4', 'IPv4 rules only', '#f0b84a'], ['both', 'IPv4 + IPv6 rules', '#34d399']].forEach(function (x?: any): any { chip('c-fw', x[0], x[1], x[2], function (): any { fw = x[0]; idle(); }); });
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

export default function VisualizeScreen({ topicId = "5-3", continueHref = "/learn/modules/networking/lesson?topic=5-3&stage=game", tracker = { label: "NETWORKING · MODULE 05 · TOPIC 5.3", exitHref: "/learn/modules/networking#module-5", xp: 40 } }: { topicId?: string; continueHref?: string; tracker?: { label: string; exitHref: string; xp: number } }) {
  const [tasksComplete, setTasksComplete] = useState(false);
  const mount = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = mount.current;
    if (!root) return;
    root.innerHTML = SIMULATION_MARKUP;
    return mountSimulation(root, setTasksComplete);
  }, []);
  return <div className="vz53-page">
    <StepTracker current="visualize" topicSlug={topicId} progressPct={40} {...tracker} />
    <div className="vz53-sim" ref={mount} />
    <footer className="vz53-footer">
      <Link className="btn" href={"/learn/modules/networking/lesson?topic=" + topicId + "&stage=concept"}><Icon name="ic-arrow-l" size={14} /> Back to Concept</Link>
      <StageContinue disabled={!tasksComplete} topicId={topicId} stage="visualize" href={continueHref} style={{ background:"linear-gradient(120deg,#1d4ed8,#38bdf8)", color:"#fff" }}>Continue to Game <Icon name="ic-arrow" size={15} /></StageContinue>
    </footer>
  </div>;
}
