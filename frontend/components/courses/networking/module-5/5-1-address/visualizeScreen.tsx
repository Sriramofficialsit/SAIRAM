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
const SIMULATION_MARKUP = "<main class=\"app\">\n <section class=\"left\">\n  <div class=\"heading\"><div class=\"eye\">VISUALIZATION · TOPIC 5.1</div><h1>Which address gets it there?</h1>\n   <p class=\"sub\">Pick a network and a destination, then send a packet from a laptop. Watch ARP find the MAC address it needs, and see which address changes at every router and which one stays the same.</p></div>\n  <div class=\"sim\">\n   <div class=\"top\"><span class=\"network-ready\"><i></i>Ready</span><div class=\"pill\" id=\"cc\"></div><div class=\"top-actions\"><button type=\"button\" class=\"rp\" id=\"rp\">REPLAY</button><button type=\"button\" class=\"continue\" id=\"sd\">SEND</button></div></div>\n   <div class=\"controlbar\">\n    <div class=\"controlgroup\"><span class=\"lb\">NETWORK</span><div class=\"chips\" id=\"c-net\"></div></div>\n    <div class=\"controlgroup\"><span class=\"lb\">LAPTOP MAC</span><div class=\"chips\" id=\"c-mac\"></div></div>\n    <div class=\"controlgroup\"><span class=\"lb\">SEND TO</span><div class=\"chips\" id=\"c-dst\"></div></div>\n    <div class=\"controlgroup\"><span class=\"lb\">RISKS</span><div class=\"chips\" id=\"c-risk\"></div></div>\n    <div class=\"controlgroup\" id=\"g-prot\"><span class=\"lb\">DEFENCE</span><div class=\"chips\" id=\"c-prot\"></div></div>\n   </div>\n   <div class=\"netwrap\">\n    <svg id=\"map\" viewBox=\"0 0 1200 600\" role=\"img\" aria-label=\"A local network, a router and the internet\">\n     <g id=\"rings\"></g><g id=\"links\"></g><g id=\"nodes\"></g><g id=\"pks\"></g><g id=\"bubs\"></g>\n    </svg>\n   </div>\n   <div class=\"legend\" aria-label=\"What each mark means\">\n    <span style=\"--f:#fff1bd;--b:#f3b72e\"><i></i>Data frame</span>\n    <span style=\"--f:#e9fbf4;--b:#26c999\"><i></i>Data frame, encrypted</span>\n    <span style=\"--f:#eef6ff;--b:#8cbaff\"><i></i>ARP question (broadcast)</span>\n    <span style=\"--f:#e5fbf4;--b:#4cdbb0\"><i></i>ARP answer</span>\n    <span style=\"--f:#fff0f0;--b:#ed626b\"><i></i>Fake ARP answer · attacker</span>\n   </div>\n   <div class=\"ban\" role=\"status\" aria-live=\"polite\"><i id=\"bi\">✓</i><div><b id=\"bt\"></b><span id=\"bx\"></span></div></div>\n   <div class=\"cap\">LINK BY LINK</div>\n   <div class=\"conv\" id=\"route\"></div>\n   <div class=\"stepsrow\">\n    <div class=\"st\" id=\"s1\"><div class=\"ck\">✓</div><div><b>1. Ask, then remember</b><span>Send to the same device twice: ARP asks first, then the cache answers.</span></div></div>\n    <div class=\"st\" id=\"s2\"><div class=\"ck\">✓</div><div><b>2. Leave the network</b><span>Send to the web server and catch whose MAC address ARP asks for.</span></div></div>\n    <div class=\"st\" id=\"s3\"><div class=\"ck\">✓</div><div><b>3. Change networks</b><span>At the café, send with a fixed MAC, then with a random MAC.</span></div></div>\n    <div class=\"st\" id=\"s4\"><div class=\"ck\">✓</div><div><b>4. Survive the liar</b><span>Let an ARP spoofer read the traffic, then protect it with encryption.</span></div></div>\n   </div>\n  </div>\n </section>\n <aside class=\"right\" aria-label=\"Frame details\">\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>FRAME INSPECTOR</b><span class=\"hop\" id=\"hp\">READY</span></div><div class=\"hdr\" id=\"hd\"></div><div class=\"note\" id=\"fn\"></div></section>\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>LAPTOP’S ARP CACHE</b><div class=\"hb\"><span class=\"hop\" id=\"ck\">EMPTY</span><button class=\"clr\" id=\"clr\">CLEAR</button></div></div>\n   <div class=\"tbl\" id=\"tb\"></div><div class=\"note\" id=\"cn\"></div></section>\n  <section class=\"sidecard tipc\"><div class=\"sidehead\"><b>TIP</b></div><p id=\"tip\"></p></section>\n </aside>\n \n<p class=\"task-status\" id=\"task-status\" role=\"status\"></p></main>";

// Adapted from Networking_5_1_viz.html. This imperative SVG engine owns only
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
  sidebar.setAttribute("aria-label", "Frame inspector, ARP cache and event details");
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
var K: any = 1.1, V: any = .26, BC: any = 'FF:FF:FF:FF:FF:FF';
/* ---------- the world: positions and addresses ---------- */
var P: any = { lap: [130, 190], sw: [330, 300], pr: [130, 420], ph: [330, 482], att: [475, 150], ra: [560, 300], rb: [785, 300], sv: [1060, 300] };
var NET: any = {
    st: { name: 'Office network', cidr: '192.168.1.0/24', sw: 'Switch', wifi: false,
        lap: '192.168.1.23', ra: { ip: '192.168.1.1', lan: '00:1A:2B:3C:4D:5E', wan: '00:1A:2B:3C:4D:5F' },
        pr: { n: 'Printer', ip: '192.168.1.20', mac: '30:05:5C:8B:12:E4' }, ph: { ip: '192.168.1.42', mac: 'A8:5E:45:17:C2:90' }, att: '192.168.1.66', rnd: '6A:1F:C3:58:0D:92' },
    cf: { name: 'Café Wi-Fi', cidr: '10.0.0.0/24', sw: 'Access point', wifi: true,
        lap: '10.0.0.57', ra: { ip: '10.0.0.1', lan: 'B0:4E:26:5A:11:07', wan: 'B0:4E:26:5A:11:08' },
        pr: { n: 'Café printer', ip: '10.0.0.30', mac: '30:05:5C:44:9D:21' }, ph: { ip: '10.0.0.88', mac: 'A8:5E:45:62:0B:3D' }, att: '10.0.0.66', rnd: 'DA:44:7E:21:B5:3C' }
};
var HW: any = '3C:22:FB:7A:91:0E', ATT: any = '02:BA:D0:0F:13:37', RB: any = { i: '84:D8:1B:20:6C:02', o: '84:D8:1B:20:6C:03' }, SRV: any = { ip: '203.0.113.10', mac: 'F4:8E:38:12:A0:6B' };
var SHORT: any = { lap: 'Laptop', att: 'Attacker', ra: 'Router', rb: 'ISP router', pr: 'Printer', sv: 'Server' };
/* ---------- state ---------- */
var net: any = 'st', macm: any = 'hw', dst: any = 'sv', risk: any = false, prot: any = 'none';
var cache: any = {}, demo: any = true, tok: any = 0, T0: any = 0, R: any, N: any, LM: any, dom: any = {}, ended: any = false, tEnd: any = 0, tail: any = 2600, runs: any = {}, done: any = [0, 0, 0, 0];
function lapMac(): any { return macm === 'hw' ? HW : N.rnd; }
function setBy(m?: any): any { var b: any = parseInt(m.slice(0, 2), 16); return (b & 2) ? 'Software (2nd bit is 1)' : 'Manufacturer (2nd bit is 0)'; }
function len(a?: any, b?: any): any { return Math.hypot(b[0] - a[0], b[1] - a[1]); }
/* ---------- draw the network ---------- */
function node(par?: any, id?: any, n?: any, ip?: any, mac?: any, k?: any, ic?: any): any {
    var p: any = P[id], e: any = sv('g', { 'class': 'nd ' + k, transform: 'translate(' + p[0] + ' ' + p[1] + ') scale(' + K + ')' }, par);
    e.innerHTML = '<circle class="ring" r="22"/><circle class="body" r="22"/>' + '<g class="node-icon" transform="scale(0.72)">' + ic + '</g><text class="nname" y="38"></text><text class="naddr" y="52"></text><text class="nmac" y="65"></text>';
    var t: any = e.querySelectorAll('text');
    t[0].textContent = n;
    t[1].textContent = ip;
    t[2].textContent = mac;
    dom['n_' + id] = e;
    return e;
}
var IC: any = {
    lap: '<rect class="ic" x="-11" y="-9" width="22" height="14" rx="2"/><path class="ic" d="M-15 8h30"/>',
    sw: '<rect class="ic" x="-13" y="-6" width="26" height="12" rx="3"/><path class="ic" d="M-7 0h.1M-2.3 0h.1M2.3 0h.1M7 0h.1"/>',
    ap: '<path class="ic" d="M-10-3a14 14 0 0 1 20 0M-6 2a8 8 0 0 1 12 0M0 7h.1"/>',
    ra: '<circle class="ic" r="10"/><path class="ic" d="M-6-3h12M3-6l3 3-3 3M6 3h-12M-3 0l-3 3 3 3"/>',
    pr: '<path class="ic" d="M-6-3v-7h12v7M-6 7v4h12v-4"/><rect class="ic" x="-11" y="-3" width="22" height="10" rx="2"/>',
    ph: '<rect class="ic" x="-6" y="-11" width="12" height="22" rx="3"/><path class="ic" d="M-2 7h4"/>',
    sv: '<rect class="ic" x="-10" y="-11" width="20" height="9" rx="2"/><rect class="ic" x="-10" y="2" width="20" height="9" rx="2"/><path class="ic" d="M-5-6.5h.1M-5 6.5h.1"/>',
    att: '<rect class="ic" x="-10" y="-9" width="20" height="13" rx="2"/><path class="ic" d="M-14 8h28"/>'
};
function drawNet(): any {
    var g: any = $('rings');
    g.innerHTML = '';
    function ring(cls?: any, x?: any, y?: any, w?: any, h?: any, t?: any): any { var r: any = sv('g', { 'class': 'rg ' + cls }, g); sv('rect', { x: x, y: y, width: w, height: h, rx: 22 }, r); sv('text', { x: x + 20, y: y + 30 }, r).textContent = t; }
    ring(net === 'st' ? 's' : 'v', 28, 58, 507, 512, N.name + '  ·  ' + N.cidr);
    ring('n', 650, 206, 270, 190, 'Internet');
    ring('o', 955, 170, 220, 262, 'Web host');
    var L: any = $('links');
    L.innerHTML = '';
    dom.lk = {};
    function lk(a?: any, b?: any, w?: any): any { var e: any = sv('line', { 'class': 'lk' + (w ? ' w' : ''), x1: P[a][0], y1: P[a][1], x2: P[b][0], y2: P[b][1] }, L); dom.lk[a + '|' + b] = dom.lk[b + '|' + a] = e; e.dataset.w = w ? 1 : 0; }
    lk('lap', 'sw', N.wifi);
    lk('pr', 'sw', false);
    lk('ph', 'sw', N.wifi);
    if (risk)
        lk('att', 'sw', N.wifi);
    lk('sw', 'ra', false);
    lk('ra', 'rb', false);
    lk('rb', 'sv', false);
    var nd: any = $('nodes');
    nd.innerHTML = '';
    node(nd, 'lap', 'Laptop', N.lap, LM, 's', IC.lap);
    node(nd, 'sw', N.sw, 'Layer 2: reads MACs', '', 'n', N.wifi ? IC.ap : IC.sw);
    node(nd, 'pr', N.pr.n, N.pr.ip, N.pr.mac, 'p', IC.pr);
    node(nd, 'ph', 'Phone', N.ph.ip, N.ph.mac, 'p', IC.ph);
    if (risk)
        node(nd, 'att', 'Attacker', N.att, ATT, 'x', IC.att);
    node(nd, 'ra', 'Router (gateway)', N.ra.ip, N.ra.lan, 'o', IC.ra);
    node(nd, 'rb', 'ISP router', 'Layer 3: reads IPs', '', 'v', IC.ra);
    node(nd, 'sv', 'Web server', SRV.ip, SRV.mac, 'o', IC.sv);
    dom.n_sw.querySelector('.body').style.cssText = 'fill:#f7f9fd;stroke:#9fb0cf';
    dom.n_sw.querySelector('.ic').parentNode.querySelectorAll('.ic').forEach(function (i?: any): any { i.style.stroke = '#7d8daf'; });
}
/* ---------- build a run ---------- */
function build(): any {
    N = NET[net];
    LM = lapMac();
    R = { cache: demo ? JSON.parse(JSON.stringify(cache)) : cache, moves: [], ev: [], bubs: [], hops: [], asked: false, hit: false, spoof: risk };
    Object.keys(R.cache).forEach(function (k?: any): any { R.cache[k].fresh = 0; });
    drawNet();
    var pg: any = $('pks');
    pg.innerHTML = '';
    function mv(ids?: any, t0?: any, kind?: any, label?: any, fr?: any): any {
        var pts: any = ids.map(function (i?: any): any { return P[i]; }), L: any = 0, i: any;
        for (i = 1; i < pts.length; i++)
            L += len(pts[i - 1], pts[i]);
        var e: any = sv('g', { 'class': 'pk ' + kind }, pg), w: any = Math.max(46, label.length * 7.4 + 16);
        sv('rect', { x: -w / 2, y: -11, width: w, height: 22, rx: 6 }, e);
        sv('text', { y: 1 }, e).textContent = label;
        e.style.display = 'none';
        var m: any = { ids: ids, pts: pts, L: L, t0: t0, t1: t0 + L / V, e: e, fr: fr };
        R.moves.push(m);
        var last: any = ids[ids.length - 1];
        R.ev.push({ t: m.t1, f: function (): any { hot(last); } });
        return m.t1;
    }
    function bub(id?: any, dy?: any, txt?: any, kind?: any, t?: any, dur?: any): any { R.bubs.push({ x: P[id][0], y: P[id][1] + dy, txt: txt, kind: kind, t0: t, t1: dur ? t + dur : 1e12 }); }
    function ev(t?: any, f?: any): any { R.ev.push({ t: t, f: f }); }
    var local: any = dst === 'pr', nh: any = local ? N.pr.ip : N.ra.ip, own: any = local ? 'pr' : 'ra', ownMac: any = local ? N.pr.mac : N.ra.lan, t: any = 600, tR: any = 0;
    var dip: any = local ? N.pr.ip : SRV.ip;
    R.nh = nh;
    R.local = local;
    R.dip = dip;
    /* 1. ARP: find the MAC for the next hop */
    if (!R.cache[nh]) {
        R.asked = true;
        var fq: any = { kind: 'ARP question', dst: BC, src: LM, q: 'Who has ' + nh + '? Tell ' + N.lap, by: 'lap' };
        bub('lap', -66, 'Who has ' + nh + '?', 'info', t, 2200);
        var t1: any = mv(['lap', 'sw'], t, 'arq', 'ARP ?', fq), tOwn: any = 0, tAtt: any = 0;
        ['pr', 'ph', 'ra'].concat(risk ? ['att'] : []).forEach(function (o?: any): any { var te: any = mv(['sw', o], t1, 'arq', 'ARP ?', fq); if (o === own)
            tOwn = te; if (o === 'att')
            tAtt = te; });
        bub('sw', -66, 'Broadcast: copy to everyone', 'info', t1, 1500);
        var fa: any = { kind: 'ARP answer', dst: LM, src: ownMac, q: nh + ' is at ' + ownMac, by: own };
        bub(own, -66, 'That’s me', 'ok', tOwn, 1600);
        tR = mv([own, 'sw', 'lap'], tOwn + 250, 'arp', 'ARP ✓', fa);
        ev(tR, function (): any { R.cache[nh] = { mac: ownMac, fresh: 1 }; tbl(); });
        t = tR;
    }
    else if (!risk || R.cache[nh].fake) {
        R.hit = true;
        bub('lap', -66, R.cache[nh].fake ? 'Cache says: ' + nh + ' is at …13:37' : 'Found ' + nh + ' in ARP cache', 'ok', t, 1800);
        t += 700;
    }
    else {
        R.hit = true;
        bub('lap', -66, 'Found ' + nh + ' in ARP cache', 'ok', t, 1500);
        t += 300;
    }
    if (risk) {
        var ff: any = { kind: 'Fake ARP answer', dst: LM, src: ATT, q: nh + ' is at ' + ATT + '. This is a lie', by: 'att' };
        var fl: any = (len(P.att, P.sw) + len(P.sw, P.lap)) / V, ts: any = R.asked ? Math.max(tAtt + 150, tR + 350 - fl) : t;
        bub('att', -66, 'I am ' + nh + '!', 'bad', ts, 2000);
        var tf: any = mv(['att', 'sw', 'lap'], ts, 'fake', 'ARP ✗', ff);
        ev(tf, function (): any { R.cache[nh] = { mac: ATT, fake: 1, fresh: 1 }; tbl(); });
        t = Math.max(t, tf);
        R.hit = false;
    }
    t += 450;
    /* 2. data: one frame per link */
    var enc: any = risk && prot === 'enc', lab: any = enc ? '🔒 DATA' : 'DATA', seq: any = [];
    if (risk) {
        seq.push([['lap', 'sw', 'att'], LM, ATT]);
        seq.push([['att', 'sw', own], ATT, ownMac]);
    }
    else
        seq.push([['lap', 'sw', own], LM, ownMac]);
    if (!local) {
        seq.push([['ra', 'rb'], N.ra.wan, RB.i]);
        seq.push([['rb', 'sv'], RB.o, SRV.mac]);
    }
    seq.forEach(function (s?: any, i?: any): any {
        var ids: any = s[0], a: any = ids[0], b: any = ids[ids.length - 1];
        var fr: any = { kind: 'Data frame', dst: s[2], src: s[1], sip: N.lap, dip: dip, by: a, hop: 'LINK ' + (i + 1) + ' OF ' + seq.length, lk: i };
        var t0: any = t;
        t = mv(ids, t0, enc ? 'enc' : '', lab, fr);
        R.hops.push({ t0: t0, t1: t, a: a, b: b });
        if (i === 0)
            bub('sw', -66, 'Switch reads dest MAC, forwards', 'info', t0 + len(P[a], P.sw) / V - 200, 1500);
        if (b === 'att')
            bub('att', -66, enc ? 'Only scrambled data' : 'Reading the data', enc ? 'ok' : 'bad', t, 0);
        if (b === 'ra' && !local)
            bub('ra', -66, 'New frame, new MACs', 'info', t, 1500);
        if (b === 'rb')
            bub('rb', -66, 'New frame again', 'info', t, 1400);
        if (i < seq.length - 1)
            t += 420;
    });
    R.end = t;
    tEnd = t + 600;
    var dn: any = local ? 'pr' : 'sv';
    bub(dn, -66, 'Received', 'ok', R.end, 0);
    if (net === 'cf' && !risk)
        bub('lap', -66, macm === 'hw' ? 'Same MAC as at the office' : 'New MAC for this network', macm === 'hw' ? 'warn' : 'ok', R.end, 0);
    /* outcome */
    var o: any, ipp: any = N.lap + ' → ' + dip;
    if (risk && !enc)
        o = ['The attacker read the traffic', 'ARP believed the last answer it got, so the laptop sent its frames to the attacker’s MAC. The attacker read them and passed them on, so nothing looked wrong (man-in-the-middle).', 'bad'];
    else if (risk)
        o = ['Detoured, but unreadable', 'ARP was still fooled and the traffic still went through the attacker, but it was encrypted, so the attacker saw only scrambled data. Encryption protects the content, not the route.'];
    else if (net === 'cf' && macm === 'hw')
        o = ['Delivered, and recognisable', 'The laptop got a new IP address (' + N.lap + ') on the café network, but its fixed MAC ' + HW + ' is the same one it used at the office, so it can be recognised across places.', 'warn'];
    else if (net === 'cf')
        o = ['Delivered, and harder to track', 'The laptop used a random MAC (' + LM + ') for this network, so it does not match the address seen at the office.'];
    else if (local)
        o = ['Delivered on the local network', 'One frame, ' + LM + ' → ' + N.pr.mac + '. The switch read the destination MAC and forwarded it. No router was needed.'];
    else
        o = ['Delivered across ' + seq.length + ' links', 'The MAC pair changed at every router, because each link gets a new frame. The IP pair stayed ' + ipp + ' the whole way.'];
    R.out = o;
    /* tip */
    $('tip').textContent = risk ? 'ARP cannot check who is answering, so the last answer wins. Encryption does not stop the detour, but it keeps the content unreadable.' :
        net === 'cf' ? 'The IP address changes with every network you join. A fixed MAC stays the same everywhere, which is why phones and laptops can use a random MAC for each Wi-Fi network.' :
            local ? 'A switch forwards frames by MAC address without changing them, so the frame that leaves the laptop is the frame that reaches the printer.' :
                'The laptop never learns the web server’s MAC. It only needs the MAC of the next device on its own link: the router (default gateway).';
    $('cc').textContent = (N.name + ' · ' + (macm === 'hw' ? 'Fixed MAC' : 'Random MAC') + ' · To ' + (local ? N.pr.n : 'web server') + (risk ? ' · ARP spoofer' : '') + (risk && enc ? ' · Encryption' : '')).toUpperCase();
    $('map').setAttribute('aria-label', 'A laptop sends to the ' + (local ? 'printer on the same network' : 'web server on another network') + '. ' + o[0] + '.');
    $('fn').textContent = local ? 'Inside one network, a single frame does the whole job.' : 'Real routers between a private network and the internet also rewrite the source IP (NAT, covered in a later topic). Here the IP pair is kept fixed to show the idea.';
    $('bubs').innerHTML = '';
    R.bubs.forEach(function (b?: any): any { b.e = sv('g', { 'class': 'bub ' + b.kind }, $('bubs')); b.r = sv('rect', { y: -14, height: 28, rx: 14 }, b.e); sv('text', { y: 1 }, b.e).textContent = b.txt; b.w = Math.max(110, b.txt.length * 6.9 + 28); b.r.setAttribute('x', -b.w / 2); b.r.setAttribute('width', b.w); b.e.style.display = 'none'; });
    R.ev.sort(function (a?: any, b?: any): any { return a.t - b.t; });
    dom.strip = '';
    dom.frk = '';
    dom.prev = null;
    dom.chg = {};
    tbl();
}
function hot(id?: any): any { var e: any = dom['n_' + id]; if (!e)
    return; e.classList.remove('hot'); void e.getBoundingClientRect(); e.classList.add('hot'); }
/* ---------- side cards ---------- */
function tbl(): any {
    var ks: any = Object.keys(R.cache), h: any = '<div class="th"><span>IP ADDRESS</span><span>MAC ADDRESS</span><span>STATUS</span></div>';
    if (!ks.length)
        h += '<div class="em">Empty. The laptop will have to ask with ARP before it can build a frame.</div>';
    ks.forEach(function (k?: any): any { var c: any = R.cache[k]; h += '<div class="tr' + (c.fake ? ' fk' : c.fresh ? ' new' : '') + '"><span>' + k + '</span><span>' + c.mac + '</span><span>' + (c.fake ? 'FAKE' : c.fresh ? 'NEW' : 'SAVED') + '</span></div>'; });
    $('tb').innerHTML = h;
    $('ck').textContent = demo ? 'PREVIEW' : ks.length ? ks.length + ' SAVED' : 'EMPTY';
    $('cn').textContent = ks.some(function (k?: any): any { return R.cache[k].fake; }) ? 'The laptop has no way to tell that this entry is a lie.' : 'Entries last a short time. Joining another network starts a fresh cache.';
}
function frame(now?: any): any {
    var cur: any = null;
    R.moves.forEach(function (m?: any): any { if (m.t0 <= now)
        if (!cur || m.t0 >= cur.t0)
            cur = m; });
    if (now >= R.end && R.moves.length)
        cur = R.moves[R.moves.length - 1];
    var fr: any = cur ? cur.fr : null, key: any = fr ? fr.kind + fr.src + fr.dst + (fr.hop || '') : 'idle';
    if (key === dom.frk)
        return;
    dom.frk = key;
    var p: any = dom.prev, chg: any = {};
    if (fr && p) {
        if (p.src !== fr.src)
            chg.src = 1;
        if (p.dst !== fr.dst)
            chg.dst = 1;
    }
    if (fr)
        dom.prev = fr;
    var f: any = [];
    if (!fr) {
        f = [['FRAME', 'Nothing sent yet', '', 'w2'], ['LAPTOP IP', N.lap], ['LAPTOP MAC', LM], ['MAC SET BY', setBy(LM), '', 'w2'], ['WANTS TO REACH', (R.local ? N.pr.n + ' ' : 'Web server ') + R.dip, '', 'w2']];
    }
    else if (fr.kind !== 'Data frame') {
        var bad: any = fr.kind === 'Fake ARP answer';
        f = [['FRAME', fr.kind + (fr.dst === BC ? ' · sent to everyone' : ''), bad ? 'bad' : '', 'w2'], ['DEST MAC', fr.dst + (fr.dst === BC ? ' (broadcast)' : ''), (fr.dst === BC ? 'bc ' : '') + (chg.dst ? 'chg' : ''), 'w2'], ['SOURCE MAC', fr.src, bad ? 'bad' : chg.src ? 'chg' : '', 'w2'], ['IT SAYS', fr.q, bad ? 'bad' : '', 'w2']];
    }
    else {
        var viaA: any = fr.by === 'att' || fr.dst === ATT;
        f = [['FRAME', 'Data frame · sent by ' + SHORT[fr.by].toLowerCase(), viaA ? 'bad' : '', 'w2'], ['DEST MAC', fr.dst + (fr.dst === ATT ? ' (attacker)' : ''), fr.dst === ATT ? 'bad' : chg.dst ? 'chg' : '', 'w2'], ['SOURCE MAC', fr.src, fr.src === ATT ? 'bad' : chg.src ? 'chg' : '', 'w2'], ['SOURCE IP', fr.sip, 'ok'], ['DEST IP', fr.dip, 'ok'], ['MACS', fr.lk ? 'Changed at ' + SHORT[fr.by].toLowerCase() : 'Set by laptop', fr.lk ? 'warn' : ''], ['IPS', 'Unchanged', 'ok']];
    }
    var h: any = '';
    f.forEach(function (q?: any): any { h += '<div class="hc' + (q[2] ? ' ' + q[2] : '') + (q[3] ? ' ' + q[3] : '') + '"><span>' + q[0] + '</span><b>' + q[1] + '</b></div>'; });
    $('hd').innerHTML = h;
    $('hp').textContent = !fr ? 'READY' : fr.hop || 'ARP';
}
/* ---------- per-frame render ---------- */
function pos(m?: any, f?: any): any { var d: any = m.L * f, i: any; for (i = 1; i < m.pts.length; i++) {
    var s: any = len(m.pts[i - 1], m.pts[i]);
    if (d <= s || i === m.pts.length - 1) {
        var u: any = s ? Math.min(1, d / s) : 1, a: any = m.pts[i - 1], b: any = m.pts[i];
        return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, m.ids[i - 1], m.ids[i]];
    }
    d -= s;
} }
function render(now?: any): any {
    while (R.ev.length && R.ev[0].t <= now)
        R.ev.shift().f();
    var on: any = {};
    R.moves.forEach(function (m?: any): any {
        var f: any = (now - m.t0) / (m.t1 - m.t0);
        if (f < 0 || f >= 1) {
            m.e.style.display = 'none';
            return;
        }
        var p: any = pos(m, f);
        m.e.setAttribute('transform', 'translate(' + p[0].toFixed(1) + ' ' + (p[1] - 0).toFixed(1) + ')');
        m.e.style.display = '';
        on[p[2] + '|' + p[3]] = 1;
    });
    Object.keys(dom.lk).forEach(function (k?: any): any { var e: any = dom.lk[k], c: any = 'lk' + (e.dataset.w === '1' ? ' w' : '') + (on[k] ? ' on' : ''); if (e.getAttribute('class') !== c)
        e.setAttribute('class', c); });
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
    /* link by link */
    var st: any = [], key: any = '';
    if (R.asked) {
        var a: any = now >= (R.moves[0] ? R.moves[0].t0 : 0), ok: any = R.cache[R.nh] && !R.cache[R.nh].fake || R.cache[R.nh] && R.cache[R.nh].fake;
        st.push([(ok ? 'ok' : a ? 'cur' : ''), 'ARP: who has ' + R.nh + '?']);
    }
    if (R.hit && !risk)
        st.push(['ok', 'ARP cache: already known']);
    if (risk) {
        var fk: any = R.cache[R.nh] && R.cache[R.nh].fake;
        st.push([fk ? 'bad' : '', 'Fake answer ' + (fk ? 'accepted' : 'on its way')]);
    }
    R.hops.forEach(function (h?: any, i?: any): any { st.push([now >= h.t1 ? 'ok' : now >= h.t0 ? 'cur' : '', 'Link ' + (i + 1) + ': ' + SHORT[h.a] + ' → ' + SHORT[h.b]]); });
    st.forEach(function (s?: any): any { key += s[0] + s[1] + '|'; });
    if (key !== dom.strip) {
        dom.strip = key;
        $('route').innerHTML = st.map(function (s?: any): any { return '<span class="cv' + (s[0] ? ' ' + s[0] : '') + '">' + s[1] + '</span>'; }).join('<span class="arw">→</span>') +
            '<span class="arw">·</span><span class="cv snd">IP ' + N.lap + ' → ' + R.dip + ' on every link</span>';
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
    if (!risk && R.hit)
        done[0] = 1;
    if (!risk && !R.local && R.asked)
        done[1] = 1;
    if (!risk && net === 'cf') {
        if (macm === 'hw')
            runs.fix = 1;
        else
            runs.rnd = 1;
    }
    if (runs.fix && runs.rnd)
        done[2] = 1;
    if (risk) {
        if (prot === 'none')
            runs.read = 1;
        else if (runs.read)
            runs.enc = 1;
    }
    if (runs.read && runs.enc)
        done[3] = 1;
    tbl();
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
    $('g-prot').hidden = !risk;
    var on: any = { 'c-net': net, 'c-mac': macm, 'c-dst': dst, 'c-risk': risk ? 'on' : 'off', 'c-prot': prot };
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
    ban(demo ? 'Preview' : 'Sending', demo ? 'Press Send to run it for real. Only real sends fill the ARP cache and count toward your tasks.' : 'Follow the frames: watch which addresses change on each link.');
    requestAnimationFrame(loop(t));
}
function idle(): any { start(true); }
function chip(box?: any, t?: any, l?: any, c?: any, fn?: any): any { var b: any = document.createElement('button'); b.className = 'chip'; b.dataset.t = t; b.style.setProperty('--c', c); b.innerHTML = '<i></i>' + l; b.onclick = fn; $(box).appendChild(b); }
[['st', 'Office (wired)', '#36b8f7'], ['cf', 'Café Wi-Fi', '#aa8aff']].forEach(function (x?: any): any { chip('c-net', x[0], x[1], x[2], function (): any { if (net !== x[0])
    cache = {}; net = x[0]; idle(); }); });
[['hw', 'Fixed (manufacturer)', '#475569'], ['rnd', 'Random per network', '#13c99a']].forEach(function (x?: any): any { chip('c-mac', x[0], x[1], x[2], function (): any { macm = x[0]; idle(); }); });
[['pr', 'Printer (same network)', '#ec6fa9'], ['sv', 'Web server (another network)', '#19c796']].forEach(function (x?: any): any { chip('c-dst', x[0], x[1], x[2], function (): any { dst = x[0]; idle(); }); });
[['off', 'Off', '#94a3b8'], ['on', 'ARP spoofer', '#f87171']].forEach(function (x?: any): any {
    chip('c-risk', x[0], x[1], x[2], function (): any {
        var r: any = x[0] === 'on';
        if (!r)
            Object.keys(cache).forEach(function (k?: any): any { if (cache[k].fake)
                delete cache[k]; });
        risk = r;
        idle();
    });
});
[['none', 'None', '#f87171'], ['enc', 'Encryption (HTTPS)', '#34d399']].forEach(function (x?: any): any { chip('c-prot', x[0], x[1], x[2], function (): any { prot = x[0]; idle(); }); });
$('sd').onclick = function (): any { start(false); };
$('rp').onclick = function (): any { start(false); };
$('clr').onclick = function (): any { cache = {}; idle(); };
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

export default function VisualizeScreen({ topicId = "5-1", continueHref = "/learn/modules/networking/lesson?topic=5-1&stage=game", tracker = { label: "NETWORKING · MODULE 05 · TOPIC 5.1", exitHref: "/learn/modules/networking#module-5", xp: 40 } }: { topicId?: string; continueHref?: string; tracker?: { label: string; exitHref: string; xp: number } }) {
  const [tasksComplete, setTasksComplete] = useState(false);
  const mount = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = mount.current;
    if (!root) return;
    root.innerHTML = SIMULATION_MARKUP;
    return mountSimulation(root, setTasksComplete);
  }, []);
  return <div className="vz51-page">
    <StepTracker current="visualize" topicSlug={topicId} progressPct={40} {...tracker} />
    <div className="vz51-sim" ref={mount} />
    <footer className="vz51-footer">
      <Link className="btn" href={"/learn/modules/networking/lesson?topic=" + topicId + "&stage=concept"}><Icon name="ic-arrow-l" size={14} /> Back to Concept</Link>
      <StageContinue disabled={!tasksComplete} topicId={topicId} stage="visualize" href={continueHref} style={{ background:"linear-gradient(120deg,#1d4ed8,#38bdf8)", color:"#fff" }}>Continue to Game <Icon name="ic-arrow" size={15} /></StageContinue>
    </footer>
  </div>;
}
