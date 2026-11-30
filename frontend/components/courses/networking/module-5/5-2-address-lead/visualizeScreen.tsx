"use client";
import { PlaybackClock, mountSpeedControl } from "../../shared/playbackSpeed";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import "./visualize.css";

// Static, reviewed markup from the supplied simulation; never API/user HTML.
const SIMULATION_MARKUP = "<main class=\"app\">\n <section class=\"left\">\n  <div class=\"heading\"><div class=\"eye\">VISUALIZATION · TOPIC 5.2</div><h1>Where does this address lead?</h1>\n   <p class=\"sub\">Pick a destination address and send a packet. Watch each device read the network part to decide where it goes next, see the reply swap the addresses, and find out what a forged source address does to a server’s log.</p></div>\n  <div class=\"sim\">\n   <div class=\"top\"><span class=\"network-ready\"><i></i>Ready</span><div class=\"pill\" id=\"cc\"></div><div class=\"top-actions\"><button type=\"button\" class=\"rp\" id=\"rp\">REPLAY</button><button type=\"button\" class=\"continue\" id=\"sd\">SEND</button></div></div>\n   <div class=\"controlbar\">\n    <div class=\"controlgroup\" id=\"g-lap\"><span class=\"lb\">LAPTOP ADDRESS</span><div class=\"chips\" id=\"c-lap\"></div></div>\n    <div class=\"controlgroup\" id=\"g-dst\"><span class=\"lb\">SEND TO</span><div class=\"chips\" id=\"c-dst\"></div></div>\n    <div class=\"controlgroup\"><span class=\"lb\">RISKS</span><div class=\"chips\" id=\"c-risk\"></div></div>\n    <div class=\"controlgroup\" id=\"g-src\"><span class=\"lb\">SOURCE FIELD</span><div class=\"chips\" id=\"c-src\"></div></div>\n   </div>\n   <div class=\"netwrap\">\n    <svg id=\"map\" viewBox=\"0 0 1200 600\" role=\"img\" aria-label=\"A home network, the internet, a web host and an office network\">\n     <g id=\"rings\"></g><g id=\"links\"></g><g id=\"nodes\"></g><g id=\"pks\"></g><g id=\"bubs\"></g>\n    </svg>\n   </div>\n   <div class=\"legend\" aria-label=\"What each mark means\">\n    <span style=\"--f:#e6f6fa;--b:#0891b2\"><i></i>Network part</span>\n    <span style=\"--f:#fff4e0;--b:#f5a524\"><i></i>Host part</span>\n    <span style=\"--f:#fff1bd;--b:#f3b72e\"><i></i>Packet</span>\n    <span style=\"--f:#eef6ff;--b:#8cbaff\"><i></i>Reply</span>\n    <span style=\"--f:#fff0f0;--b:#ed626b\"><i></i>Dropped, or forged source</span>\n   </div>\n   <div class=\"ban\" role=\"status\" aria-live=\"polite\"><i id=\"bi\">✓</i><div><b id=\"bt\"></b><span id=\"bx\"></span></div></div>\n   <div class=\"cap\">THE PACKET’S JOURNEY</div>\n   <div class=\"conv\" id=\"route\"></div>\n   <div class=\"stepsrow\">\n    <div class=\"st\" id=\"s1\"><div class=\"ck\">✓</div><div><b>1. Next door</b><span>Send to the printer: same network part, so no router is needed.</span></div></div>\n    <div class=\"st\" id=\"s2\"><div class=\"ck\">✓</div><div><b>2. There and back</b><span>Send to the web server and watch the reply swap the two addresses.</span></div></div>\n    <div class=\"st\" id=\"s3\"><div class=\"ck\">✓</div><div><b>3. Two dead ends</b><span>Send to the office PC’s private address, then send with a self-assigned address.</span></div></div>\n    <div class=\"st\" id=\"s4\"><div class=\"ck\">✓</div><div><b>4. Forge the source</b><span>As the attacker, send honestly, then with a forged source. Check the log.</span></div></div>\n   </div>\n  </div>\n </section>\n <aside class=\"right\" aria-label=\"Frame details\">\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>PACKET INSPECTOR</b><span class=\"hop\" id=\"hp\">READY</span></div><div class=\"hdr\" id=\"hd\"></div>\n   <div class=\"note\">This view treats the first three numbers as the network part. The subnet mask sets the real split, covered in a later topic.</div></section>\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>WEB SERVER LOG</b><div class=\"hb\"><span class=\"hop\" id=\"lk\">EMPTY</span><button class=\"clr\" id=\"clr\">CLEAR</button></div></div>\n   <div class=\"tbl\" id=\"tb\"></div><div class=\"note\">The server only ever sees the source IP. The middle column is what really happened.</div></section>\n  <section class=\"sidecard tipc\"><div class=\"sidehead\"><b>TIP</b></div><p id=\"tip\"></p></section>\n </aside>\n \n<p class=\"task-status\" id=\"task-status\" role=\"status\"></p></main>";

// Adapted from Networking_5_2_viz.html. This imperative SVG engine owns only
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
/* ---------- the world: positions and addresses ---------- */
var P: any = { lap: [120, 170], pr: [120, 440], ph: [300, 482], sw: [300, 300], hr: [530, 300], isp: [730, 300], att: [730, 128], oth: [730, 478], sv: [1045, 176], or: [968, 444], pc: [1092, 444] };
var A: any = { lap: '192.168.1.10', ll: '169.254.12.7', pr: '192.168.1.20', ph: '192.168.1.31', hrIn: '192.168.1.1', hrOut: '198.51.100.20', sv: '203.0.113.10', pc: '10.20.0.5', or: '198.51.100.150', att: '192.0.2.66', oth: '198.51.100.77', lo: '127.0.0.1' };
var NAME: any = { lap: 'Laptop', pr: 'Printer', sw: 'Switch', hr: 'Home router', isp: 'ISP router', sv: 'Web server', pc: 'Office PC', or: 'Office router', att: 'Attacker', oth: 'Another home' };
var DST: any = { pr: A.pr, sv: A.sv, pc: A.pc, lo: A.lo };
/* ---------- state ---------- */
var lapm: any = 'lease', dst: any = 'pr', risk: any = false, srcm: any = 'real';
var log: any = [], demo: any = true, tok: any = 0, T0: any = 0, R: any, dom: any = {}, ended: any = false, tEnd: any = 0, tail: any = 2600, runs: any = {}, done: any = [0, 0, 0, 0];
function oct(ip?: any): any { return ip.split('.').map(Number); }
function n3(ip?: any): any { return ip.split('.').slice(0, 3).join('.'); }
function kind(ip?: any): any {
    var o: any = oct(ip);
    if (o[0] === 127)
        return 'Loopback';
    if (o[0] === 169 && o[1] === 254)
        return 'Link-local';
    if (o[0] === 10 || (o[0] === 172 && o[1] >= 16 && o[1] <= 31) || (o[0] === 192 && o[1] === 168))
        return 'Private';
    return 'Public';
}
function split(ip?: any): any { var s: any = ip.split('.'); return '<span class="np">' + s.slice(0, 3).join('.') + '</span>.<span class="hp2">' + s[3] + '</span>'; }
function len(a?: any, b?: any): any { return Math.hypot(b[0] - a[0], b[1] - a[1]); }
/* ---------- draw the network ---------- */
var IC: any = {
    lap: '<rect class="ic" x="-11" y="-9" width="22" height="14" rx="2"/><path class="ic" d="M-15 8h30"/>',
    sw: '<rect class="ic" x="-13" y="-6" width="26" height="12" rx="3"/><path class="ic" d="M-7 0h.1M-2.3 0h.1M2.3 0h.1M7 0h.1"/>',
    ra: '<circle class="ic" r="10"/><path class="ic" d="M-6-3h12M3-6l3 3-3 3M6 3h-12M-3 0l-3 3 3 3"/>',
    pr: '<path class="ic" d="M-6-3v-7h12v7M-6 7v4h12v-4"/><rect class="ic" x="-11" y="-3" width="22" height="10" rx="2"/>',
    ph: '<rect class="ic" x="-6" y="-11" width="12" height="22" rx="3"/><path class="ic" d="M-2 7h4"/>',
    sv: '<rect class="ic" x="-10" y="-11" width="20" height="9" rx="2"/><rect class="ic" x="-10" y="2" width="20" height="9" rx="2"/><path class="ic" d="M-5-6.5h.1M-5 6.5h.1"/>',
    pc: '<rect class="ic" x="-11" y="-10" width="22" height="15" rx="2"/><path class="ic" d="M-5 10h10M0 5v5"/>',
    hm: '<path class="ic" d="M-11-1l11-9 11 9M-8-3v12h16v-12"/>'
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
    ring('s', 28, 58, 442, 512, 'Home · 192.168.1.x · private');
    ring('n', 590, 58, 290, 512, 'Internet · public');
    ring('o', 915, 58, 260, 236, 'Web host · 203.0.113.x');
    ring('v', 915, 318, 260, 252, 'Office · 10.20.0.x · private');
    var L: any = $('links');
    L.innerHTML = '';
    dom.lk = {};
    function lk(a?: any, b?: any): any { var e: any = sv('line', { 'class': 'lk', x1: P[a][0], y1: P[a][1], x2: P[b][0], y2: P[b][1] }, L); dom.lk[a + '|' + b] = dom.lk[b + '|' + a] = e; }
    lk('lap', 'sw');
    lk('pr', 'sw');
    lk('ph', 'sw');
    lk('sw', 'hr');
    lk('hr', 'isp');
    lk('isp', 'sv');
    lk('isp', 'or');
    lk('or', 'pc');
    if (risk) {
        lk('att', 'isp');
        lk('oth', 'isp');
    }
    var nd: any = $('nodes');
    nd.innerHTML = '';
    node(nd, 'lap', 'Laptop', lapm === 'll' ? A.ll : A.lap, lapm === 'll' ? 'Self-assigned' : 'Leased by the router', 's', IC.lap);
    node(nd, 'sw', 'Switch', 'Inside the home', '', 'n', IC.sw);
    node(nd, 'pr', 'Printer', A.pr, 'Static', 'p', IC.pr);
    node(nd, 'ph', 'Phone', A.ph, '', 'p', IC.ph);
    node(nd, 'hr', 'Home router', 'In ' + A.hrIn, 'Out ' + A.hrOut, 'o', IC.ra);
    node(nd, 'isp', 'ISP router', 'Reads network parts', '', 'v', IC.ra);
    node(nd, 'sv', 'Web server', A.sv, 'Public', 'o', IC.sv);
    node(nd, 'or', 'Office router', A.or, '', 'v', IC.ra);
    node(nd, 'pc', 'Office PC', A.pc, 'Private', 'v', IC.pc);
    if (risk) {
        node(nd, 'att', 'Attacker', A.att, '', 'x', IC.lap);
        node(nd, 'oth', 'Another home', A.oth, '', 'p', IC.hm);
    }
}
/* ---------- build a run ---------- */
function build(): any {
    R = { log: demo ? JSON.parse(JSON.stringify(log)) : log, moves: [], ev: [], bubs: [], jr: [], t: 600 };
    drawNet();
    var pg: any = $('pks');
    pg.innerHTML = '';
    function pk(ip?: any, cls?: any): any {
        var e: any = sv('g', { 'class': 'pk ' + cls }, pg), w: any = Math.max(56, ip.length * 7.6 + 26);
        sv('rect', { x: -w / 2, y: -11, width: w, height: 22, rx: 6 }, e);
        var t: any = sv('text', { y: 1 }, e), s: any = ip.split('.');
        sv('tspan', { 'class': 'tn' }, t).textContent = s.slice(0, 3).join('.') + '.';
        sv('tspan', { 'class': 'th' }, t).textContent = s[3];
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
        var m: any = { ids: o.pts ? null : ids, pts: pts, L: L, t0: R.t, t1: R.t + Math.max(L / V, o.min || 0), e: pk(fr.dst, cls), fr: fr, hold: o.hold, cls: cls };
        R.moves.push(m);
        R.jr.push({ t0: m.t0, t1: m.t1, txt: label, bad: o.hold });
        var last: any = ids[ids.length - 1];
        R.ev.push({ t: m.t1, f: function (): any { hot(last); } });
        R.t = m.t1;
        return m;
    }
    function bub(id?: any, dy?: any, txt?: any, kind?: any, t?: any, dur?: any): any { R.bubs.push({ x: P[id][0], y: P[id][1] + dy, txt: txt, kind: kind, t0: t, t1: dur ? t + dur : 1e12 }); }
    function wait(ms?: any): any { R.t += ms; }
    function logit(ip?: any, who?: any, ok?: any): any { R.ev.push({ t: R.t, f: function (): any { R.log.unshift({ ip: ip, who: who, ok: ok, fresh: 1 }); if (R.log.length > 6)
            R.log.pop(); tbl(); } }); }
    var o: any, D: any = DST[dst];
    R.sc = '';
    R.log.forEach(function (l?: any): any { l.fresh = 0; });
    if (risk) {
        var forged: any = srcm === 'forge', src: any = forged ? A.oth : A.att;
        R.sc = forged ? 'forge' : 'honest';
        bub('att', 92, forged ? 'Source: ' + A.oth + ' (not mine)' : 'Source: my real address', forged ? 'bad' : 'info', R.t, 2200);
        go(['att', 'isp'], { src: src, dst: A.sv, at: 'att', dec: forged ? 'The sender filled in someone else’s address' : 'The sender filled in its own address', forged: forged }, forged ? 'fake' : '', 'Attacker → ISP router');
        bub('isp', -62, 'Reads 203.0.113 → web host', 'info', R.t, 1600);
        wait(350);
        go(['isp', 'sv'], { src: src, dst: A.sv, at: 'isp', dec: 'Only the network part 203.0.113 is needed to find the web host', forged: forged }, forged ? 'fake' : '', 'ISP router → Web server');
        logit(src, forged ? 'Attacker (' + A.att + ')' : 'Attacker', !forged);
        bub('sv', -62, 'Logged: ' + src, forged ? 'warn' : 'info', R.t, 1800);
        wait(450);
        var to: any = forged ? 'oth' : 'att';
        go(['sv', 'isp', to], { src: A.sv, dst: src, at: 'sv', dec: 'The reply swaps the two addresses, so it goes to whatever the source said', rep: 1 }, 'rep', 'Reply → ' + NAME[to]);
        if (forged) {
            bub('oth', -62, 'A reply it never asked for', 'warn', R.t, 0);
            bub('att', 92, 'No reply, and no trace of me', 'bad', R.t, 0);
            o = ['The log blames someone else', 'The attacker wrote ' + A.oth + ' as the source. The server logged that address and sent its reply there. An IP address alone is not proof of who sent a packet.', 'bad'];
        }
        else {
            bub('att', 92, 'Reply received', 'ok', R.t, 0);
            o = ['Logged correctly', 'The attacker filled in its real address, so the server logged ' + A.att + ' and the reply came straight back. Now try forging the source field.'];
        }
    }
    else if (dst === 'lo') {
        R.sc = 'lo';
        var c: any = P.lap, pts: any = [c, [c[0] + 62, c[1] - 48], [c[0] + 110, c[1]], [c[0] + 62, c[1] + 48], c];
        bub('lap', -62, '127.0.0.1 means “this device”', 'info', R.t, 2600);
        go(['lap'], { src: A.lo, dst: A.lo, at: 'lap', dec: 'Loopback: the packet goes back up inside the laptop and never reaches the cable' }, '', 'Laptop → itself', { pts: pts, min: 2600 });
        bub('lap', -62, 'Answered by itself', 'ok', R.t, 0);
        o = ['The laptop talked to itself', '127.0.0.1 is the loopback address. The packet never left the laptop, which is why it works even with no network at all.'];
    }
    else if (lapm === 'll') {
        R.sc = 'll';
        bub('lap', -62, 'No address was given to me', 'bad', R.t, 2400);
        go(['lap'], { src: A.ll, dst: D, at: 'lap', dec: '169.254 is self-assigned: no router to use, so the packet has nowhere to go', dead: 1 }, 'dead', 'Laptop: nowhere to send', { pts: [P.lap, [P.lap[0] + 70, P.lap[1] + 38]], hold: 1, min: 900 });
        o = ['Stuck: self-assigned address', '169.254.12.7 means the laptop asked for an address and got no answer, so it picked one itself. It has no router, so it cannot reach ' + D + ' or anything beyond its own cable. An address like this is worth investigating.', 'bad'];
    }
    else {
        var local: any = n3(D) === n3(A.lap);
        bub('lap', -62, local ? n3(D) + ' = mine: send directly' : n3(D) + ' ≠ 192.168.1: to the router', local ? 'ok' : 'info', R.t, 2000);
        if (local) {
            R.sc = 'local';
            go(['lap', 'sw', 'pr'], { src: A.lap, dst: D, at: 'lap', dec: 'Same network part as the laptop, so it is delivered directly. The host part .20 picks the printer' }, '', 'Laptop → Printer');
            bub('pr', -62, 'Received', 'ok', R.t, 1500);
            wait(450);
            go(['pr', 'sw', 'lap'], { src: D, dst: A.lap, at: 'pr', dec: 'The reply swaps the two addresses: the sender is now the destination', rep: 1 }, 'rep', 'Reply → Laptop');
            o = ['Delivered next door', 'The network part 192.168.1 matched the laptop’s own, so the packet went straight to 192.168.1.20 without a router. The reply swapped the two addresses.'];
        }
        else {
            go(['lap', 'sw', 'hr'], { src: A.lap, dst: D, at: 'lap', dec: 'Not the laptop’s network, so it goes to the default router' }, '', 'Laptop → Home router');
            bub('hr', -62, 'Out to the internet, as ' + A.hrOut, 'info', R.t, 1900);
            wait(450);
            go(['hr', 'isp'], { src: A.hrOut, dst: D, at: 'hr', dec: 'Private addresses stay home, so the router writes in its public address (NAT, a later topic)', nat: 1 }, '', 'Home router → ISP router');
            if (dst === 'pc') {
                R.sc = 'pc';
                bub('isp', -62, '10.20.0.5 is private: not routed', 'bad', R.t, 0);
                go(['isp'], { src: A.hrOut, dst: D, at: 'isp', dec: 'Private ranges are not routed on the internet, so the packet is dropped', dead: 1 }, 'dead', 'ISP router: dropped', { pts: [P.isp, [P.isp[0], P.isp[1] + 92]], hold: 1, min: 900 });
                o = ['Dropped: private address', '10.20.0.5 is private. Millions of networks reuse the 10.x.x.x range, so the internet has no single place to send it, and it is dropped. Only the office router’s public address, ' + A.or + ', is reachable.', 'bad'];
            }
            else {
                R.sc = 'sv';
                bub('isp', -62, 'Reads 203.0.113 → web host', 'info', R.t, 1600);
                wait(350);
                go(['isp', 'sv'], { src: A.hrOut, dst: D, at: 'isp', dec: 'Routers read only the network part 203.0.113 to find the right network' }, '', 'ISP router → Web server');
                logit(A.hrOut, 'Laptop, via the home router', true);
                bub('sv', -62, 'Logged: ' + A.hrOut, 'info', R.t, 1700);
                wait(450);
                go(['sv', 'isp', 'hr'], { src: D, dst: A.hrOut, at: 'sv', dec: 'The reply swaps the two addresses', rep: 1 }, 'rep', 'Reply → Home router');
                bub('hr', -62, 'Hand back to 192.168.1.10', 'info', R.t, 1500);
                wait(350);
                go(['hr', 'sw', 'lap'], { src: D, dst: A.lap, at: 'hr', dec: 'The home router hands the reply back to the laptop’s private address', rep: 1 }, 'rep', 'Reply → Laptop');
                o = ['There and back', 'Routers read only the network part to find the web host, and the reply swapped source and destination. The server logged ' + A.hrOut + ': the home router’s public address, which every device in the home shares.'];
            }
        }
    }
    R.end = R.t;
    tEnd = R.t + 600;
    R.out = o;
    /* tip */
    $('tip').textContent = risk ? 'The sender writes the source address itself, so nothing stops it from writing a false one. That is IP spoofing, and it is why an address in a log is a clue, not proof.' :
        dst === 'lo' ? '127.0.0.1 always means the device you are on. It is useful for testing a program without touching the network.' :
            lapm === 'll' ? 'A 169.254 address usually means the device could not get an address from the network. Try switching back to a leased address.' :
                dst === 'pc' ? 'The office PC really is at 10.20.0.5, but only inside the office. Private addresses only mean something within their own network.' :
                    dst === 'sv' ? 'An address belongs to a connection, not a person: the server cannot tell which device in the home sent the request.' :
                        'The host part picks the device. Every device on this network shares the network part 192.168.1.';
    $('cc').textContent = (risk ? 'Attacker · to web server · ' + (srcm === 'forge' ? 'forged source' : 'real source') : (lapm === 'll' ? 'Self-assigned' : 'Leased') + ' address · to ' + DST[dst]).toUpperCase();
    $('map').setAttribute('aria-label', o[0] + '. ' + o[1]);
    $('bubs').innerHTML = '';
    R.bubs.forEach(function (b?: any): any { b.e = sv('g', { 'class': 'bub ' + b.kind }, $('bubs')); b.r = sv('rect', { y: -14, height: 28, rx: 14 }, b.e); sv('text', { y: 1 }, b.e).textContent = b.txt; b.w = Math.max(110, b.txt.length * 6.9 + 28); b.r.setAttribute('x', -b.w / 2); b.r.setAttribute('width', b.w); b.e.style.display = 'none'; });
    R.ev.sort(function (a?: any, b?: any): any { return a.t - b.t; });
    dom.strip = '';
    dom.frk = '';
    dom.prev = null;
    tbl();
}
function hot(id?: any): any { var e: any = dom['n_' + id]; if (!e)
    return; e.classList.remove('hot'); void e.getBoundingClientRect(); e.classList.add('hot'); }
/* ---------- side cards ---------- */
function tbl(): any {
    var h: any = '<div class="th2"><span>SOURCE IP</span><span>REALLY SENT BY</span><span>MATCH</span></div>';
    if (!R.log.length)
        h += '<div class="em">No requests yet. Send a packet to the web server to see what gets written down.</div>';
    R.log.forEach(function (l?: any): any { h += '<div class="tr' + (!l.ok ? ' fk' : l.fresh ? ' new' : '') + '"><span>' + l.ip + '</span><span>' + l.who + '</span><span>' + (l.ok ? 'YES' : 'NO') + '</span></div>'; });
    $('tb').innerHTML = h;
    $('lk').textContent = demo ? 'PREVIEW' : R.log.length ? R.log.length + (R.log.length === 1 ? ' ENTRY' : ' ENTRIES') : 'EMPTY';
}
function frame(now?: any): any {
    var cur: any = null;
    R.moves.forEach(function (m?: any): any { if (m.t0 <= now && (!cur || m.t0 >= cur.t0))
        cur = m; });
    var fr: any = cur ? cur.fr : null, key: any = fr ? fr.src + fr.dst + fr.at + fr.dec : 'idle';
    if (key === dom.frk)
        return;
    dom.frk = key;
    var p: any = dom.prev, f: any;
    if (fr)
        dom.prev = fr;
    if (!fr) {
        var me: any = risk ? A.att : lapm === 'll' ? A.ll : A.lap, d: any = risk ? A.sv : DST[dst];
        f = [['SENDER', (risk ? 'Attacker ' : 'Laptop ') + me, '', 'w2'], ['SENDER KIND', kind(me)], ['DEST KIND', kind(d)], ['DEST IP', split(d), '', 'w2'], ['DECISION', 'Press Send', '', 'w2']];
    }
    else {
        var d2: any = fr.dst.split('.');
        f = [['SOURCE IP', fr.src + (fr.forged ? ' (forged)' : ''), fr.forged ? 'bad' : p && p.src !== fr.src ? 'chg' : '', 'w2'],
            ['DEST IP', split(fr.dst), p && p.dst !== fr.dst ? 'chg' : '', 'w2'],
            ['NETWORK PART', '<span class="np">' + d2.slice(0, 3).join('.') + '</span>'], ['HOST PART', '<span class="hp2">' + d2[3] + '</span>'],
            ['SOURCE KIND', kind(fr.src)], ['DEST KIND', kind(fr.dst), kind(fr.dst) === 'Private' && fr.at === 'isp' ? 'bad' : ''],
            ['AT ' + NAME[fr.at].toUpperCase(), fr.dec, fr.dead || fr.forged ? 'bad' : fr.rep ? 'ok' : fr.nat ? 'warn' : '', 'w2']];
    }
    var h: any = '';
    f.forEach(function (q?: any): any { h += '<div class="hc' + (q[2] ? ' ' + q[2] : '') + (q[3] ? ' ' + q[3] : '') + '"><span>' + q[0] + '</span><b>' + q[1] + '</b></div>'; });
    $('hd').innerHTML = h;
    $('hp').textContent = !fr ? 'READY' : fr.dead ? 'DROPPED' : fr.rep ? 'REPLY' : 'OUTBOUND';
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
        m.e.setAttribute('class', 'pk ' + (m.hold && f >= .6 ? 'dead' : m.cls));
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
    if (R.sc === 'local')
        done[0] = 1;
    if (R.sc === 'sv')
        done[1] = 1;
    if (R.sc === 'pc')
        runs.pc = 1;
    if (R.sc === 'll')
        runs.ll = 1;
    if (runs.pc && runs.ll)
        done[2] = 1;
    if (R.sc === 'honest')
        runs.hon = 1;
    if (R.sc === 'forge' && runs.hon)
        runs.fg = 1;
    if (runs.hon && runs.fg)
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
    $('g-lap').hidden = $('g-dst').hidden = risk;
    $('g-src').hidden = !risk;
    var on: any = { 'c-lap': lapm, 'c-dst': dst, 'c-risk': risk ? 'on' : 'off', 'c-src': srcm };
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
    ban(demo ? 'Preview' : 'Sending', demo ? 'Press Send to run it for real. Only real sends are written to the log and count toward your tasks.' : 'Watch each device read the network part of the destination.');
    requestAnimationFrame(loop(t));
}
function idle(): any { start(true); }
function chip(box?: any, t?: any, l?: any, c?: any, fn?: any): any { var b: any = document.createElement('button'); b.className = 'chip'; b.dataset.t = t; b.style.setProperty('--c', c); b.innerHTML = '<i></i>' + l; b.onclick = fn; $(box).appendChild(b); }
[['lease', 'Leased · 192.168.1.10', '#1764ed'], ['ll', 'Self-assigned · 169.254.12.7', '#f0b84a']].forEach(function (x?: any): any { chip('c-lap', x[0], x[1], x[2], function (): any { lapm = x[0]; idle(); }); });
[['pr', 'Printer · 192.168.1.20', '#ec6fa9'], ['sv', 'Web server · 203.0.113.10', '#19c796'], ['pc', 'Office PC · 10.20.0.5', '#9671f4'], ['lo', 'Itself · 127.0.0.1', '#94a3b8']].forEach(function (x?: any): any { chip('c-dst', x[0], x[1], x[2], function (): any { dst = x[0]; idle(); }); });
[['off', 'Off', '#94a3b8'], ['on', 'IP spoofing', '#f87171']].forEach(function (x?: any): any { chip('c-risk', x[0], x[1], x[2], function (): any { risk = x[0] === 'on'; idle(); }); });
[['real', 'Real address', '#13c99a'], ['forge', 'Forged address', '#f87171']].forEach(function (x?: any): any { chip('c-src', x[0], x[1], x[2], function (): any { srcm = x[0]; idle(); }); });
$('sd').onclick = function (): any { start(false); };
$('rp').onclick = function (): any { start(false); };
$('clr').onclick = function (): any { log.length = 0; idle(); };
idle();

  return () => {
    disposed = true;
    tok++;
    frames.forEach(id => window.cancelAnimationFrame(id));
    timers.forEach(id => window.clearTimeout(id));
    root.replaceChildren();
  };
}

export default function VisualizeScreen({ topicId = "5-2", continueHref = "/learn/modules/networking/lesson?topic=5-2&stage=game", tracker = { label: "NETWORKING · MODULE 05 · TOPIC 5.2", exitHref: "/learn/modules/networking#module-5", xp: 40 } }: { topicId?: string; continueHref?: string; tracker?: { label: string; exitHref: string; xp: number } }) {
  const [tasksComplete, setTasksComplete] = useState(false);
  const mount = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = mount.current;
    if (!root) return;
    root.innerHTML = SIMULATION_MARKUP;
    return mountSimulation(root, setTasksComplete);
  }, []);
  return <div className="vz52-page">
    <StepTracker current="visualize" topicSlug={topicId} progressPct={40} {...tracker} />
    <div className="vz52-sim" ref={mount} />
    <footer className="vz52-footer">
      <Link className="btn" href={"/learn/modules/networking/lesson?topic=" + topicId + "&stage=concept"}><Icon name="ic-arrow-l" size={14} /> Back to Concept</Link>
      <StageContinue disabled={!tasksComplete} topicId={topicId} stage="visualize" href={continueHref} style={{ background:"linear-gradient(120deg,#1d4ed8,#38bdf8)", color:"#fff" }}>Continue to Game <Icon name="ic-arrow" size={15} /></StageContinue>
    </footer>
  </div>;
}
