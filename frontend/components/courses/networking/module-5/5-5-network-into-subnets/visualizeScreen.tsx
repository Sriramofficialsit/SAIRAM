"use client";
import { PlaybackClock, mountSpeedControl } from "../../shared/playbackSpeed";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import "./visualize.css";

// Static, reviewed markup from the supplied simulation; never API/user HTML.
const SIMULATION_MARKUP = "<main class=\"app\">\n <section class=\"left\">\n  <div class=\"heading\"><div class=\"eye\">VISUALIZATION · TOPIC 5.5</div><h1>Split one network into subnets</h1>\n   <p class=\"sub\">Pick how many subnets to make, tap a sender and a receiver, and watch the packet choose its route.</p></div>\n  <div class=\"sim\">\n   <div class=\"top\"><span class=\"network-ready\"><i></i>Ready</span><div class=\"pill\" id=\"cc\"></div><div class=\"top-actions\"><button type=\"button\" class=\"rp\" id=\"rp\">REPLAY</button><button type=\"button\" class=\"continue\" id=\"sd\">SEND</button></div></div>\n   <div class=\"controlbar\"><div class=\"controlgroup\"><span class=\"lb\">SUBNETS</span><div class=\"chips\" id=\"nc\"></div></div><div class=\"controlgroup\"><span class=\"lb\">PREDICT THE ROUTE</span><div class=\"chips\" id=\"pc\"></div></div><div class=\"controlgroup\"><span class=\"lb\">TAP A SENDER, THEN A RECEIVER</span></div></div>\n   <div class=\"mapbox\">\n   <div class=\"netwrap\">\n    <svg id=\"map\" viewBox=\"0 0 960 445\" role=\"group\" aria-label=\"Eight devices on one network. The network can be split into subnets, each behind a switch, all joined by one router.\">\n     <g id=\"zones\"></g><g id=\"links\"></g><g id=\"nodes\"></g><g id=\"mgl\"></g>\n    </svg>\n   </div>\n   </div>\n   <div class=\"legend\" aria-hidden=\"true\"><span><i style=\"background:#fff1bd;border-color:#f3b72e\"></i>Request</span><span><i style=\"background:#d9fbef;border-color:#16b98c\"></i>Reply</span><span><i style=\"background:#eef3ff;border-color:#1764ed;border-style:dashed\"></i>One subnet</span></div>\n   <div class=\"ban\" role=\"status\" aria-live=\"polite\"><i id=\"bi\">✓</i><div><b id=\"bt\"></b><span id=\"bx\"></span></div></div>\n      <div class=\"stepsrow\">\n    <div class=\"st\" id=\"s1\"><div class=\"ck\">✓</div><b>1. Split into 4 subnets</b></div>\n    <div class=\"st\" id=\"s2\"><div class=\"ck\">✓</div><b>2. Inspect a subnet</b></div>\n    <div class=\"st\" id=\"s3\"><div class=\"ck\">✓</div><b>3. Send inside a subnet</b></div>\n    <div class=\"st\" id=\"s4\"><div class=\"ck\">✓</div><b>4. Send across subnets</b></div>\n    <div class=\"st\" id=\"s5\"><div class=\"ck\">✓</div><b>5. Predict the route</b></div>\n   </div>\n   <div class=\"tip\"><b>TIP</b><span id=\"tip\"></span></div>\n  </div>\n </section>\n <aside class=\"right\" aria-label=\"Subnet address details\">\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>ADDRESS INSPECTOR</b><span class=\"hop\" id=\"hp\"></span></div><div class=\"hdr\" id=\"hd\"></div></section>\n </aside>\n \n<p class=\"task-status\" id=\"task-status\" role=\"status\"></p></main>";

// Adapted from Networking_5_5_viz.html. This imperative SVG engine owns only
// its mount subtree; React owns the lesson chrome and server-backed progress.
function mountSimulation(root: HTMLDivElement, onTasksComplete: (complete: boolean) => void = () => {}) {
  const clock = new PlaybackClock();
  mountSpeedControl(root.querySelector(".controlbar")!, clock);
  // Reposition existing elements only; their IDs and simulation handlers stay intact.
  const sidebar = root.querySelector<HTMLElement>(".right")!;
  const details = document.createElement("section");
  details.className = "sidecard simulation-events";
  for (const selector of [".ban", ".tip"]) {
    const element = root.querySelector(selector);
    if (element) details.appendChild(element);
  }
  sidebar.append(details);
  root.querySelector(".sim")!.appendChild(root.querySelector(".task-status")!);
  sidebar.setAttribute("aria-label", "Inspector and simulation details");
  sidebar.tabIndex = 0;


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
const COLS: any = ['#1764ed', '#14a87f', '#ef8a2a', '#b14fd4'];
const ZN: any = { 1: ['Office'], 2: ['Staff + Guests', 'Servers + Cameras'], 4: ['Staff', 'Guests', 'Servers', 'Cameras'] };
const DV: any = [['Laptop 1', 'lap'], ['Laptop 2', 'lap'], ['Phone 1', 'ph'], ['Phone 2', 'ph'], ['Server 1', 'srv'], ['Server 2', 'srv'], ['Camera 1', 'cam'], ['Camera 2', 'cam']];
const R: any = 26, RT: any = 34, RTP: any = [480, 48];
const TIPS: any = ['Pick 4 subnets to split the network.', 'Tap a subnet’s name to see its range.', 'Tap a laptop, then a device in the same subnet.', 'Tap a device, then one in a different subnet.', 'Choose Via the router or Direct at the top, then send a packet.'];
let n: any = 1, src: any = null, tok: any = 0, T0: any = 0, tEnd: any = 0, pred: any = null, last: any = null, cur: any = null, lastH: any = '';
let msgs: any = [], sts: any = [], ms: any = [], msi: any = 0, pks: any = [];
const done: any = [0, 0, 0, 0, 0];
const sz: any = () => 256 / n, per: any = () => 8 / n, zOf: any = (k?: any) => Math.floor(k / per()), lo: any = (z?: any) => z * sz(), ipOf: any = (k?: any) => lo(zOf(k)) + 2 + k % per(), ipS: any = (o?: any) => '192.168.1.' + o, mask: any = () => 256 - sz(), pfx: any = () => 24 + Math.log2(n);
const MK: any = () => '255.255.255.' + mask(), nameOf: any = (k?: any) => DV[k][0];
function sv(t?: any, a?: any, p?: any): any { const e: any = document.createElementNS(NS, t); for (const k in a)
    e.setAttribute(k, a[k]); if (p)
    p.appendChild(e); return e; }
function ban(t?: any, x?: any, k?: any): any { $('bt').textContent = t; $('bx').textContent = x; const i: any = $('bi'); i.textContent = k ? '!' : '✓'; i.style.background = k === 'warn' ? 'linear-gradient(135deg,#e0a21f,#f5c96d)' : ''; }
function geo(): any {
    const W: any = (920 - 18 * (n - 1)) / n, cols: any = n === 1 ? 4 : 2, rows: any = n === 4 ? 1 : 2, zy: any = 112;
    return { W, rows, zy, zh: rows === 2 ? 318 : 206, zx: (z?: any) => 20 + z * (W + 18), hub: (z?: any) => [20 + z * (W + 18) + W / 2, zy],
        dev: (k?: any) => { const z: any = zOf(k), i: any = k % per(), c: any = i % cols, r: any = Math.floor(i / cols); return [20 + z * (W + 18) + (c + .5) * W / cols, zy + 112 + r * 112]; } };
}
const ICO: any = {
    lap: (g?: any) => { sv('rect', { class: 'ic', x: -13, y: -12, width: 26, height: 17, rx: 2 }, g); sv('path', { class: 'ic', d: 'M-18 12h36M-6 5v7M6 5v7' }, g); },
    ph: (g?: any) => { sv('rect', { class: 'ic', x: -9, y: -16, width: 18, height: 32, rx: 4 }, g); sv('path', { class: 'ic', d: 'M-3 10h6' }, g); },
    srv: (g?: any) => [-17, -4, 9].forEach((y?: any) => sv('rect', { class: 'ic', x: -15, y, width: 30, height: 10, rx: 3 }, g)),
    cam: (g?: any) => { sv('rect', { class: 'ic', x: -16, y: -11, width: 32, height: 22, rx: 5 }, g); sv('circle', { class: 'ic', cx: 0, cy: 0, r: 6 }, g); }
};
function lnk(a?: any, b?: any, p?: any): any { const d: any = 'M' + a[0] + ' ' + a[1] + 'L' + b[0] + ' ' + b[1]; sv('path', { class: 'lk', d }, p); sv('path', { class: 'ln', d }, p); }
function draw(chg?: any): any {
    const g: any = geo(), zn: any = $('zones'), lk: any = $('links'), nd: any = $('nodes');
    zn.innerHTML = lk.innerHTML = nd.innerHTML = '';
    for (let z: any = 0; z < n; z++) {
        const zx: any = g.zx(z), h: any = g.hub(z), G: any = sv('g', { class: 'zone', style: '--zc:' + COLS[z] }, zn);
        sv('rect', { class: 'zb', x: zx, y: g.zy, width: g.W, height: g.zh, rx: 18 }, G);
        const H: any = sv('g', { class: 'zh', 'data-zone': z, tabindex: 0, role: 'button', 'aria-label': ZN[n][z] + ' subnet, show its range' }, G);
        sv('rect', { x: zx, y: g.zy, width: g.W, height: 60, fill: 'transparent' }, H);
        sv('text', { class: 'zn', x: zx + 14, y: g.zy + 30 }, H).textContent = ZN[n][z];
        sv('text', { class: 'zc', x: zx + 14, y: g.zy + 48 }, H).textContent = '192.168.1.' + lo(z) + '/' + pfx() + ' · gw .' + (lo(z) + 1);
        lnk(RTP, h, lk);
    }
    for (let k: any = 0; k < 8; k++)
        lnk(g.hub(zOf(k)), g.dev(k), lk);
    for (let z: any = 0; z < n; z++) {
        const h: any = g.hub(z), b: any = sv('g', { 'data-zone': z }, nd);
        sv('rect', { class: 'hb', x: h[0] - 30, y: h[1] - 10, width: 60, height: 20, rx: 10 }, b);
        sv('text', { class: 'ht', x: h[0], y: h[1] }, b).textContent = 'SWITCH';
    }
    /* router */
    const rg: any = sv('g', { class: 'nodeg r rt', id: 'n_r', transform: 'translate(' + RTP[0] + ' ' + RTP[1] + ')' }, nd);
    sv('circle', { class: 'ring', r: 30 }, rg);
    sv('circle', { class: 'body', r: 30 }, rg);
    const ri: any = sv('g', { transform: 'scale(.8)' }, rg);
    sv('circle', { class: 'ic', cx: 0, cy: 0, r: 5 }, ri);
    sv('path', { class: 'ic', d: 'M0 -8v-12M-4 -16l4 -4 4 4M0 8v12M-4 16l4 4 4 -4M-8 0h-12M-16 -4l-4 4 4 4M8 0h12M16 -4l4 4 -4 4' }, ri);
    sv('text', { class: 'nname', x: 44, y: -2 }, rg).textContent = 'Router';
    sv('text', { class: 'stt', id: 'st_r', x: 44, y: 14 }, rg);
    for (let k: any = 0; k < 8; k++) {
        const p: any = g.dev(k), srvr: any = DV[k][1] === 'srv', N: any = sv('g', { class: 'nodeg ' + (srvr ? 'd' : 's'), id: 'n_d' + k, 'data-dev': k, transform: 'translate(' + p[0] + ' ' + p[1] + ')', tabindex: 0, role: 'button', 'aria-label': nameOf(k) + ', ' + ipS(ipOf(k)) }, nd);
        sv('circle', { class: 'ring', r: R }, N);
        sv('circle', { class: 'body', r: R }, N);
        ICO[DV[k][1]](sv('g', { transform: 'scale(.85)' }, N));
        sv('text', { class: 'nname', x: 0, y: R + 16, style: 'text-anchor:middle' }, N).textContent = nameOf(k);
        sv('text', { class: 'nip' + (chg ? ' chg' : ''), x: 0, y: R + 31, style: 'text-anchor:middle' }, N).textContent = ipS(ipOf(k));
        sv('text', { class: 'stt', id: 'st_d' + k, x: 0, y: R + 46, style: 'text-anchor:middle' }, N);
    }
}
/* ---------- path and packets ---------- */
function mkPath(pts?: any): any { const c: any = [0]; for (let i: any = 1; i < pts.length; i++)
    c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, c, L: c[c.length - 1] }; }
function at(P?: any, s?: any): any { let i: any = 1; while (i < P.pts.length - 1 && P.c[i] < s)
    i++; const a: any = P.pts[i - 1], b: any = P.pts[i], t: any = (s - P.c[i - 1]) / (P.c[i] - P.c[i - 1] || 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
function plan(a?: any, b?: any, p?: any): any {
    const g: any = geo(), za: any = zOf(a), zb: any = zOf(b), cross: any = za !== zb, m: any = mask(), na: any = ipOf(a) & m, nb: any = ipOf(b) & m;
    const P: any = mkPath(cross ? [g.dev(a), g.hub(za), RTP, g.hub(zb), g.dev(b)] : [g.dev(a), g.hub(za), g.dev(b)]);
    const d: any = Math.max(1000, (P.L - 2 * RT) * 3.4), t1: any = d + 450, rs: any = cross ? P.c[2] : null;
    msgs = [{ label: 'ping', cls: 'rq', P, t0: 0, d, rev: 0, f: 'd' + a, t: 'd' + b, rs }, { label: 'reply', cls: 'rp', P, t0: t1, d, rev: 1, f: 'd' + b, t: 'd' + a, rs }];
    sts = [{ t: 0, dev: 'd' + a, x: 'waiting…', k: 'info' }, { t: d, dev: 'd' + b, x: 'answering', k: 'info' }, { t: t1, dev: 'd' + b, x: 'answered', k: 'ok' }, { t: t1 + d, dev: 'd' + a, x: 'got reply', k: 'ok' }];
    if (cross)
        sts.push({ t: d * .5, dev: 'r', x: 'forwarding', k: 'info' });
    const A: any = ipS(ipOf(a)), B: any = ipS(ipOf(b)), ex: any = cross ?
        A + ' AND ' + MK() + ' = ' + ipS(na) + ', but ' + B + ' AND ' + MK() + ' = ' + ipS(nb) + '. Different networks, so ' + nameOf(a) + ' sends the packet to its gateway ' + ipS(lo(za) + 1) + ' and the router passes it on.' :
        A + ' AND ' + MK() + ' = ' + ipS(na) + '. ' + B + ' gives the same network, so the switch delivers the packet directly. The router is not used.';
    let tail: any = 'Packets only cross subnets through the router.';
    if (p) {
        tail = ((p === 'r') === cross ? 'You called it. ' : 'Not quite. ') + tail;
    }
    ms = [{ t: 0, ti: 'Sending', x: nameOf(a) + ' compares ' + B + ' with its own subnet using the mask.', dn: [] },
        { t: d * .4, ti: cross ? 'Different subnets: through the router' : 'Same subnet: delivered directly', x: ex, dn: [] },
        { t: t1 + d, ti: 'Reply received', x: tail, dn: [cross ? 3 : 2].concat(p ? [4] : []) }];
    tEnd = t1 + d + 800;
    cur = { t: 'pkt', a, b, cross, na, nb };
}
function build(): any {
    const g: any = $('mgl');
    g.innerHTML = '';
    pks = [];
    msgs.forEach((m?: any) => { const w: any = m.label.length * 7.4 + 20, e: any = sv('g', { class: 'mg ' + m.cls }, g); sv('rect', { x: -w / 2, y: -11, width: w, height: 22, rx: 7 }, e); sv('text', {}, e).textContent = m.label; pks.push(e); });
}
function render(now?: any): any {
    const hot: any = {};
    msgs.forEach((m?: any, k?: any) => {
        const el: any = pks[k], u: any = (now - m.t0) / m.d;
        if (now >= m.t0 && u < 1) {
            const L: any = m.P.L, s: any = m.rev ? L - RT - (L - 2 * RT) * u : RT + (L - 2 * RT) * u, q: any = at(m.P, s);
            let sc: any = 1, o: any = 1;
            if (u < .12) {
                sc = .6 + .4 * u / .12;
                o = .4 + .6 * u / .12;
            }
            else if (u > .88) {
                const z: any = (u - .88) / .12;
                sc = 1 - .45 * z;
                o = 1 - .75 * z;
            }
            el.setAttribute('transform', 'translate(' + q[0].toFixed(1) + ' ' + q[1].toFixed(1) + ') scale(' + sc.toFixed(3) + ')');
            el.style.opacity = o.toFixed(2);
            el.style.display = 'block';
            if (u < .07)
                hot[m.f] = 1;
            if (u > .93)
                hot[m.t] = 1;
            if (m.rs != null && Math.abs(s - m.rs) < 24)
                hot.r = 1;
        }
        else
            el.style.display = 'none';
    });
    ['r'].concat(DV.map((_?: any, k?: any) => 'd' + k)).forEach((id?: any) => {
        let b: any = null;
        sts.forEach((s?: any) => { if (s.dev === id && s.t <= now && (!b || s.t >= b.t))
            b = s; });
        const e: any = $('st_' + id);
        if (e) {
            e.textContent = b ? b.x : '';
            e.setAttribute('class', 'stt ' + (b ? b.k : ''));
        }
    });
    DV.forEach((v?: any, k?: any) => { $('n_d' + k).setAttribute('class', 'nodeg ' + (v[1] === 'srv' ? 'd' : 's') + (src === k ? ' sel' : '') + (hot['d' + k] ? ' hot' : '')); });
    $('n_r').setAttribute('class', 'nodeg r rt' + (hot.r ? ' hot' : ''));
    while (msi < ms.length && now >= ms[msi].t) {
        const m: any = ms[msi++];
        ban(m.ti, m.x);
        m.dn.forEach((j?: any) => { done[j] = 1; });
        if (m.dn.indexOf(4) > -1)
            pred = null;
    }
    insp(now);
    upd();
}
const rr: any = () => render(msgs.length ? Math.min(clock.now() - T0, tEnd + 600) : 0);
function insp(now?: any): any {
    const o: any = cur, hc: any = (a?: any, b?: any, c?: any) => [a, b, c || ''];
    let f: any, tag: any;
    if (!o) {
        tag = 'OVERVIEW';
        f = [hc('Starting network', '192.168.1.0/24'), hc('Now split into', n + (n === 1 ? ' subnet' : ' subnets')), hc('Mask', MK() + ' · /' + pfx()), hc('Usable hosts each', sz() - 2)];
    }
    else if (o.t === 'dev') {
        const k: any = o.k, z: any = zOf(k);
        tag = nameOf(k).toUpperCase();
        f = [hc('Address', ipS(ipOf(k)) + '/' + pfx()), hc('Mask', MK() + ' · ' + (mask() >>> 0).toString(2).padStart(8, '0')), hc('Address AND mask = network', ipS(lo(z))), hc('Gateway', ipS(lo(z) + 1)), hc('Subnet', ZN[n][z])];
    }
    else if (o.t === 'zone') {
        const z: any = o.z;
        tag = ZN[n][z].toUpperCase();
        f = [hc('Prefix', '/' + pfx() + ' · ' + MK()), hc('Network address', ipS(lo(z))), hc('Broadcast address', ipS(lo(z) + sz() - 1)), hc('Usable range', ipS(lo(z) + 1) + ' – ' + ipS(lo(z) + sz() - 2)), hc('Gateway (router port)', ipS(lo(z) + 1)), hc('Devices placed', per())];
    }
    else {
        tag = 'PACKET';
        f = [hc('From', nameOf(o.a) + ' · ' + ipS(ipOf(o.a))), hc('To', nameOf(o.b) + ' · ' + ipS(ipOf(o.b))), hc('From AND mask', ipS(o.na)), hc('To AND mask', ipS(o.nb)), hc('Route', o.cross ? 'Through the router' : 'Direct, same subnet')];
        if (msgs.length) {
            const a: any = now < msgs[0].d ? 'Ping on its way' : now < msgs[1].t0 + msgs[1].d ? 'Reply on its way' : 'Yes';
            f.push(hc('Delivered?', a, a === 'Yes' ? 'ok' : ''));
        }
    }
    const h: any = f.map((q?: any) => '<div class="hc' + (q[2] ? ' ' + q[2] : '') + '"><span>' + q[0] + '</span><b>' + q[1] + '</b></div>').join('');
    if (h !== lastH) {
        lastH = h;
        $('hd').innerHTML = h;
    }
    $('hp').textContent = tag;
}
function upd(): any {
    let all: any = true, first: any = -1;
    for (let i: any = 0; i < 5; i++) {
        $('s' + (i + 1)).classList.toggle('d', !!done[i]);
        if (!done[i]) {
            all = false;
            if (first < 0)
                first = i;
        }
    }
    $('task-status').textContent = done.filter(Boolean).length + ' of 5 exploration tasks completed';
    onTasksComplete(all);
    $('tip').textContent = all ? 'All five tasks done. Continue to the game.' : TIPS[first];
    $('cc').textContent = '192.168.1.0/24  →  /' + pfx() + ' · ' + n + (n === 1 ? ' SUBNET' : ' SUBNETS');
    [].forEach.call($('nc').children, (b?: any) => { const o: any = +b.dataset.n === n; b.classList.toggle('on', o); b.setAttribute('aria-pressed', o); });
    [].forEach.call($('pc').children, (b?: any) => { const o: any = b.dataset.p === pred; b.classList.toggle('on', o); b.setAttribute('aria-pressed', o); });
}
/* ---------- control ---------- */
function loop(t?: any): any { return function f(): any { if (t !== tok)
    return; const now: any = clock.now() - T0; render(now); if (now < tEnd + 600)
    requestAnimationFrame(f); }; }
function start(a?: any, b?: any): any {
    last = [a, b];
    const t: any = ++tok;
    src = null;
    msi = 0;
    plan(a, b, pred);
    build();
    T0 = clock.now();
    requestAnimationFrame(loop(t));
}
function idle(msg?: any, chg?: any): any { tok++; msgs = []; sts = []; ms = []; msi = 0; src = null; pred = null; last = null; cur = null; lastH = ''; draw(chg); build(); render(0); ban(msg ? msg[0] : 'Ready', msg ? msg[1] : 'One /24 network: 192.168.1.0 to 192.168.1.255. Choose a number of subnets to split it.'); }
function split(x?: any): any {
    n = x;
    const b: any = Math.log2(n);
    idle(n === 1 ? ['One network', '254 usable addresses. Every device shares one network.'] : ['Split into ' + n + ' subnets', 'Borrowing ' + b + ' bit' + (b > 1 ? 's' : '') + ' gives ' + n + ' subnets of ' + (sz() - 2) + ' usable hosts, with mask ' + MK() + '. Every device took a new address from its subnet.'], true);
    if (n === 4)
        done[0] = 1;
    upd();
}
function pick(e?: any): any {
    const d: any = e.target.closest && e.target.closest('[data-dev]'), z: any = e.target.closest && e.target.closest('[data-zone]');
    if (d) {
        const k: any = +d.dataset.dev;
        if (src === null) {
            src = k;
            cur = { t: 'dev', k };
            ban('From ' + nameOf(k) + ' · ' + ipS(ipOf(k)), 'Now tap the device it should send to.');
            rr();
        }
        else if (src === k) {
            src = null;
            cur = null;
            ban('Selection cleared', 'Tap a device to start a new packet.');
            rr();
        }
        else
            start(src, k);
    }
    else if (z) {
        const i: any = +z.dataset.zone;
        cur = { t: 'zone', z: i };
        done[1] = 1;
        ban(ZN[n][i] + ' · 192.168.1.' + lo(i) + '/' + pfx(), 'Usable addresses ' + ipS(lo(i) + 1) + ' to ' + ipS(lo(i) + sz() - 2) + '. The first is the router port and the last ' + ipS(lo(i) + sz() - 1) + ' is the broadcast.');
        rr();
    }
}
const key: any = (f?: any) => (e?: any) => { if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    f(e);
} };
$('nodes').onclick = pick;
$('nodes').onkeydown = key(pick);
$('zones').onclick = pick;
$('zones').onkeydown = key(pick);
[1, 2, 4].forEach((x?: any) => { const b: any = document.createElement('button'); b.className = 'chip'; b.dataset.n = x; b.style.setProperty('--c', COLS[0]); b.textContent = x; b.setAttribute('aria-label', x + (x === 1 ? ' subnet' : ' subnets')); b.onclick = () => split(x); $('nc').appendChild(b); });
[['r', 'Via the router', '#a78bfa'], ['d', 'Direct', '#34d399']].forEach((x?: any) => {
    const b: any = document.createElement('button');
    b.className = 'chip';
    b.dataset.p = x[0];
    b.style.setProperty('--c', x[2]);
    b.innerHTML = '<i></i>' + x[1];
    b.onclick = () => { pred = pred === x[0] ? null : x[0]; upd(); ban(pred ? 'Prediction set' : 'Prediction cleared', pred ? 'You predict ' + (pred === 'r' ? 'the packet will go through the router.' : 'the packet will be delivered directly.') + ' Now send a packet.' : 'Choose a route to predict, then send a packet.'); };
    $('pc').appendChild(b);
});
function randPair(): any {
    const a: any = src !== null ? src : Math.floor(Math.random() * 8);
    const c: any = [0, 1, 2, 3, 4, 5, 6, 7].filter((k?: any) => k !== a && (n === 1 || zOf(k) !== zOf(a)));
    return [a, c[Math.floor(Math.random() * c.length)]];
}
$('sd').onclick = () => { const p: any = randPair(); start(p[0], p[1]); };
$('rp').onclick = () => { const p: any = last || randPair(); start(p[0], p[1]); };
idle();
upd();

  return () => {
    disposed = true;
    tok++;
    frames.forEach(id => window.cancelAnimationFrame(id));
    timers.forEach(id => window.clearTimeout(id));
    root.replaceChildren();
  };
}

export default function VisualizeScreen({ topicId = "5-5", continueHref = "/learn/modules/networking/lesson?topic=5-5&stage=game", tracker = { label: "NETWORKING · MODULE 05 · TOPIC 5.5", exitHref: "/learn/modules/networking#module-5", xp: 50 } }: { topicId?: string; continueHref?: string; tracker?: { label: string; exitHref: string; xp: number } }) {
  const [tasksComplete, setTasksComplete] = useState(false);
  const mount = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = mount.current;
    if (!root) return;
    root.innerHTML = SIMULATION_MARKUP;
    return mountSimulation(root, setTasksComplete);
  }, []);
  return <div className="vz55-page">
    <StepTracker current="visualize" topicSlug={topicId} progressPct={40} {...tracker} />
    <div className="vz55-sim" ref={mount} />
    <footer className="vz55-footer">
      <Link className="btn" href={"/learn/modules/networking/lesson?topic=" + topicId + "&stage=concept"}><Icon name="ic-arrow-l" size={14} /> Back to Concept</Link>
      <StageContinue disabled={!tasksComplete} topicId={topicId} stage="visualize" href={continueHref} style={{ background:"linear-gradient(120deg,#1d4ed8,#38bdf8)", color:"#fff" }}>Continue to Game <Icon name="ic-arrow" size={15} /></StageContinue>
    </footer>
  </div>;
}
