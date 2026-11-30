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
const SIMULATION_MARKUP = "<main class=\"app\">\n <section class=\"left\">\n  <div class=\"heading\"><div class=\"eye\">VISUALIZATION · TOPIC 6.2</div><h1>Reliable or fast? Send the same six messages</h1>\n   <p class=\"sub\">Choose TCP or UDP, decide what the network does, and watch what the program on the server receives. Then see how the TCP handshake can be attacked.</p></div>\n  <div class=\"sim\">\n   <div class=\"top\"><span class=\"network-ready\"><i></i>Ready</span><div class=\"pill\" id=\"cc\"></div><div class=\"top-actions\"><button type=\"button\" class=\"rp\" id=\"rp\">REPLAY</button><button type=\"button\" class=\"continue\" id=\"sd\">SEND</button></div></div>\n   <div class=\"controlbar\">\n    <div class=\"controlgroup\"><span class=\"lb\">TRAFFIC</span><div class=\"chips\" id=\"c-t\"></div></div>\n    <div class=\"controlgroup\" id=\"g-p\"><span class=\"lb\">PROTOCOL</span><div class=\"chips\" id=\"c-p\"></div></div>\n    <div class=\"controlgroup\" id=\"g-n\"><span class=\"lb\">NETWORK</span><div class=\"chips\" id=\"c-n\"></div></div>\n    <div class=\"controlgroup\" id=\"g-k\" hidden><span class=\"lb\">SYN COOKIES</span><div class=\"chips\" id=\"c-k\"></div></div>\n   </div>\n   <div class=\"netwrap\">\n    <svg id=\"map\" viewBox=\"0 0 960 440\" role=\"img\" aria-label=\"A client, an attacker and a server joined by network links, with the server's receiving side shown below it\">\n     <g id=\"links\"></g><g id=\"nodes\"></g><g id=\"slots\"></g><g id=\"xs\"></g><g id=\"pks\"></g>\n    </svg>\n   </div>\n   <div class=\"legend\" aria-hidden=\"true\">\n    <span><i style=\"background:#fff1bd;border-color:#f3b72e\"></i>Message or request</span>\n    <span><i style=\"background:#eef6ff;border-color:#8cbaff;border-style:dashed\"></i>Acknowledgement</span>\n    <span><i style=\"background:#d9fbef;border-color:#16b98c\"></i>Resent</span>\n    <span><i style=\"background:#fff0f0;border-color:#ed626b\"></i>Forged, or ✕ lost / dropped</span>\n   </div>\n   <div class=\"ban\" role=\"status\" aria-live=\"polite\"><i id=\"bi\">✓</i><div><b id=\"bt\"></b><span id=\"bx\"></span></div></div>\n   <div class=\"stepsrow\">\n    <div class=\"st\" id=\"s1\"><div class=\"ck\">✓</div><div><b>1. Connect, then send</b><span>TCP on a clean network. The handshake comes first.</span></div></div>\n    <div class=\"st\" id=\"s2\"><div class=\"ck\">✓</div><div><b>2. Lose one on TCP</b><span>See 4, 5 and 6 wait for the resend of 3.</span></div></div>\n    <div class=\"st\" id=\"s3\"><div class=\"ck\">✓</div><div><b>3. Lose one on UDP</b><span>Compare what the program gets, and when.</span></div></div>\n    <div class=\"st\" id=\"s4\"><div class=\"ck\">✓</div><div><b>4. Flood the handshake</b><span>Run a SYN flood with cookies off, then on.</span></div></div>\n   </div>\n  </div>\n </section>\n <aside class=\"right\" aria-label=\"Packet and NAT details\">\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>PACKET INSPECTOR</b><span class=\"hop\" id=\"hp\">READY</span></div><div class=\"hdr\" id=\"hd\"></div></section>\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>SCOREBOARD</b></div><div class=\"hdr\">\n   <div class=\"hc\"><span id=\"l0\"></span><b id=\"k0\">–</b></div><div class=\"hc\"><span id=\"l1\"></span><b id=\"k1\">–</b></div>\n   <div class=\"hc\"><span id=\"l2\"></span><b id=\"k2\">–</b></div><div class=\"hc\"><span id=\"l3\"></span><b id=\"k3\">–</b></div></div></section>\n  <section class=\"sidecard tipc\"><div class=\"sidehead\"><b>TIP</b></div><p id=\"tip\"></p></section>\n </aside>\n \n<p class=\"task-status\" id=\"task-status\" role=\"status\"></p></main>";

// Adapted from Networking_6_2_viz.html. This imperative SVG engine owns only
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
  sidebar.setAttribute("aria-label", "Packet inspector, scoreboard and simulation details");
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
var $: any = function (i?: any): any { return root.querySelector("#" + i); }, NS: any = 'http://www.w3.org/2000/svg';
function sv(t?: any, a?: any, p?: any): any { var e: any = document.createElementNS(NS, t), k: any; for (k in a)
    e.setAttribute(k, a[k]); if (p)
    p.appendChild(e); return e; }
var RM: any = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
var P: any = { c: [110, 100], a: [110, 330], s: [790, 200] }, D: any = 1300, GAP: any = 450;
/* playback speed: 1 = original, lower = slower */
var SPEED: any = 0.6;
var proto: any = 'tcp', net: any = 'clean', tf: any = 'msgs', ck: any = false, demo: any = true, tok: any = 0, T0: any = 0, tEnd: any = 0, R: any, ended: any = false, fin: any = false, runs: any = {}, done: any = [0, 0, 0, 0], dom: any = {};
var TIPS: any = ['Send six messages over TCP on a clean network. Watch the handshake before any data moves.', 'Now make the network lose message 3 on TCP. Watch what happens to 4, 5 and 6.', 'Switch to UDP and lose message 3 again. Compare when the program gets its data.', 'Set Traffic to SYN flood. Run it with cookies off, then switch them on.'];
var IC: any = { c: '<rect class="ic" x="-11" y="-9" width="22" height="14" rx="2"/><path class="ic" d="M-15 8h30"/>',
    s: '<rect class="ic" x="-10" y="-11" width="20" height="9" rx="2"/><rect class="ic" x="-10" y="2" width="20" height="9" rx="2"/><path class="ic" d="M-5-6.5h.1M-5 6.5h.1"/>' };
function ban(t?: any, x?: any, k?: any): any { $('bt').textContent = t; $('bx').textContent = x; var i: any = $('bi'); i.textContent = k ? '!' : '✓'; i.style.background = k ? 'linear-gradient(135deg,#e5484f,#f58a8f)' : ''; }
function st(id?: any, t?: any): any { dom['st' + id].textContent = t; }
function S(i?: any, v?: any): any { $('k' + i).textContent = v; }
function secs(ms?: any): any { return (ms / 1000).toFixed(1) + ' s'; }
function F(p?: any, f?: any, h?: any, d?: any): any { return { p: p, f: f, h: h, d: d }; }
function node(id?: any, name?: any, addr?: any, k?: any, ic?: any): any {
    var p: any = P[id], e: any = sv('g', { 'class': 'nd ' + k + (id === 'a' && tf !== 'flood' ? ' idle' : ''), transform: 'translate(' + p[0] + ' ' + p[1] + ') scale(1.2)' }, $('nodes'));
    e.innerHTML = '<circle class="body" r="22"/>' + '<g class="node-icon" transform="scale(0.72)">' + ic + '</g><text class="nname" y="40"></text><text class="naddr" y="54"></text><text class="nst" y="68"></text>';
    var t: any = e.querySelectorAll('text');
    t[0].textContent = name;
    t[1].textContent = addr;
    dom['st' + id] = t[2];
}
function slots(n?: any, title?: any, w?: any, gap?: any, flood?: any): any {
    var g: any = $('slots'), tw: any = n * (w + gap) - gap, x0: any = Math.max(20, Math.min(P.s[0] - tw / 2, 944 - tw)), y: any = 322;
    g.innerHTML = '';
    sv('text', { 'class': 'stt', x: x0 + tw / 2, y: y - 12 }, g).textContent = title;
    R.sl = [];
    for (var i: any = 0; i < n; i++) {
        var x: any = x0 + i * (w + gap), e: any = sv('g', { 'class': 'sl' }, g);
        sv('rect', { x: x, y: y, width: w, height: 36, rx: 8 }, e);
        sv('text', { x: x + w / 2, y: y + 19 }, e).textContent = flood ? '' : i + 1;
        sv('text', { 'class': 'sb', x: x + w / 2, y: y + 52 }, e);
        R.sl.push(e);
    }
}
function sl(i?: any, c?: any, sub?: any, num?: any): any { var e: any = R.sl[i], t: any = e.querySelectorAll('text'); e.setAttribute('class', 'sl ' + c); if (num != null)
    t[0].textContent = num; t[1].textContent = sub || ''; }
function mv(a?: any, b?: any, lab?: any, cls?: any, t0?: any, o?: any): any {
    o = o || {};
    var A: any = P[a], B: any = P[b], dx: any = B[0] - A[0], dy: any = B[1] - A[1], L: any = Math.hypot(dx, dy), nx: any = -dy / L * 11, ny: any = dx / L * 11, w: any = Math.max(34, lab.length * 7.2 + 16), e: any = sv('g', { 'class': 'pk ' + cls }, $('pks'));
    sv('rect', { x: -w / 2, y: -11, width: w, height: 22, rx: 6 }, e);
    sv('text', { y: 1 }, e).textContent = lab;
    e.style.display = 'none';
    var lim: any = o.lost ? (o.lf || .5) : 1, m: any = { x0: A[0] + nx, y0: A[1] + ny, x1: B[0] + nx, y1: B[1] + ny, t0: t0, t1: t0 + D, e: e, lim: lim, lost: !!o.lost, fr: o.fr, cls: cls, k: (a === 'a' || b === 'a') ? 'as' : 'cs' };
    if (o.lost) {
        m.x = sv('text', { 'class': 'xm', x: m.x0 + (m.x1 - m.x0) * lim, y: m.y0 + (m.y1 - m.y0) * lim }, $('xs'));
        m.x.textContent = '✕';
        m.x.style.display = 'none';
    }
    R.moves.push(m);
    return m;
}
function ev(t?: any, f?: any): any { R.ev.push({ t: t, f: f }); }
function build(): any {
    R = { moves: [], ev: [], sl: [], out: null, sc: '' };
    dom.fk = '';
    dom.lk = {};
    var L: any = $('links');
    L.innerHTML = '';
    $('nodes').innerHTML = '';
    $('xs').innerHTML = '';
    $('pks').innerHTML = '';
    dom.lk.cs = sv('line', { 'class': 'lk', x1: P.c[0], y1: P.c[1], x2: P.s[0], y2: P.s[1] }, L);
    dom.lk.as = sv('line', { 'class': 'lk', x1: P.a[0], y1: P.a[1], x2: P.s[0], y2: P.s[1] }, L);
    node('c', 'Client', '192.168.1.10', 's', IC.c);
    node('a', 'Attacker', '192.0.2.66', 'x', IC.c);
    node('s', 'Server', '203.0.113.25:443', 'o', IC.s);
    var flood: any = tf === 'flood', lose: any = net === 'lose', tcp: any = proto === 'tcp', i: any, t: any, ds: any = 2 * D + 250;
    var lab: any = flood ? ['SLOTS USED', 'REAL CLIENT', 'SYN COOKIES', 'FORGED SYNS'] : ['FIRST MESSAGE', 'ALL DELIVERED', 'RESENT', 'HELD BACK'];
    lab.forEach(function (x?: any, k?: any): any { $('l' + k).textContent = x; S(k, '–'); });
    if (flood) {
        R.sc = ck ? 'fon' : 'foff';
        slots(8, ck ? 'SYN COOKIES ON · NOTHING STORED' : 'HALF-OPEN TABLE · 8 SLOTS', 34, 6, true);
        for (i = 0; i < 8; i++)
            sl(i, '', '');
        S(0, '0 of 8');
        S(2, ck ? 'On' : 'Off');
        ev(0, function (): any { ban('Forged SYNs', 'The attacker sends SYNs from addresses that do not exist. The server answers each one and waits for an ACK that never comes.', 'bad'); });
        for (i = 0; i < 8; i++)
            (function (i?: any): any {
                var t: any = i * 330;
                mv('a', 's', 'SYN', 'atk', t, { fr: F('SYN (forged)', 'flag SYN · source address is fake', 'TCP · 20 bytes', ck ? 'The server stores nothing and answers with a cookie' : 'The server stores a half-open entry and answers SYN-ACK') });
                mv('s', 'a', 'SYN-ACK', 'atk', t + D, { lost: true, lf: .45, fr: F('SYN-ACK', 'sent to the forged address', 'TCP · 20 bytes', 'Nobody answers, so the entry just waits') });
                ev(t + D, function (): any { if (!ck) {
                    sl(i, 'ho', 'SYN', '!');
                    S(0, (i + 1) + ' of 8');
                } S(3, (i + 1) + ' sent'); });
            })(i);
        t = 2800;
        mv('c', 's', 'SYN', '', t, { lost: !ck, lf: .88, fr: F('SYN (real client)', 'flag SYN · real source address', 'TCP · 20 bytes', ck ? 'No table needed, so the server can still answer' : 'No free slot, so the server drops the SYN without answering') });
        if (ck) {
            mv('s', 'c', 'SYN-ACK', 'ack', t + D, { fr: F('SYN-ACK + cookie', 'the cookie is hidden in the sequence number', 'TCP · 20 bytes', 'Client replies with ACK, which proves the address is real') });
            mv('c', 's', 'ACK', 'ack', t + 2 * D, { fr: F('ACK', 'ack = cookie + 1', 'TCP · 20 bytes', 'Server checks the cookie and opens the connection') });
            ev(t + D, function (): any { ban('Cookie in the SYN-ACK', 'The server answers without storing anything, so the real client is not waiting behind the forged SYNs.'); });
            ev(t + 3 * D, function (): any { S(1, 'Connected'); st('c', 'Connected'); st('s', 'Connected'); });
            tEnd = t + 3 * D + 500;
            R.out = ['SYN cookies keep the door open', 'The server stored nothing for the forged SYNs, so the real client still connected. The state is rebuilt from the cookie only when a genuine ACK arrives.'];
        }
        else {
            ev(t + D, function (): any { S(1, 'No answer'); st('c', 'No answer'); ban('Table full', 'All 8 slots are held by half-open entries, so the real client’s SYN is dropped. It will retry, but the slots stay full while the flood goes on.', 'bad'); });
            tEnd = t + D + 900;
            R.out = ['Server full: the real user cannot connect', 'The forged SYNs filled every half-open slot and the handshakes were never finished. A genuine client could not even start a connection.', 'bad'];
        }
    }
    else if (tcp) {
        R.sc = 'tcp' + (lose ? 'l' : 'c');
        slots(6, 'PROGRAM ON THE SERVER GETS', 42, 6);
        for (i = 0; i < 6; i++)
            sl(i, '', '');
        var ts: any = function (i?: any): any { return ds + GAP * i; }, ta: any = function (i?: any): any { return ts(i) + D; }, held: any = 0, seq: any = function (i?: any): any { return 1001 + 500 * i; };
        mv('c', 's', 'SYN', '', 0, { fr: F('SYN', 'flag SYN · seq=1000 (random start)', 'TCP · 20 bytes', 'Server notes the request and answers SYN-ACK') });
        mv('s', 'c', 'SYN-ACK', 'ack', D, { fr: F('SYN-ACK', 'flags SYN+ACK · seq=5000 · ack=1001', 'TCP · 20 bytes', 'Client confirms with a final ACK') });
        mv('c', 's', 'ACK', 'ack', 2 * D, { fr: F('ACK', 'flag ACK · seq=1001 · ack=5001', 'TCP · 20 bytes', 'Connection open. Data may now flow') });
        ev(0, function (): any { st('c', 'SYN sent'); ban('Handshake first', 'TCP sends SYN: “can we talk?” No data moves until the connection is set up.'); });
        ev(D, function (): any { st('s', 'SYN received'); });
        ev(2 * D, function (): any { st('c', 'Connected'); ban('Connection open', 'One round trip was spent before any data. Now the six messages go.'); });
        ev(3 * D, function (): any { st('s', 'Connected'); });
        for (i = 0; i < 6; i++)
            (function (i?: any): any {
                var gone: any = lose && i === 2, n: any = i + 1;
                mv('c', 's', '' + n, '', ts(i), { lost: gone, fr: F('Message ' + n, 'seq=' + seq(i) + ' · 500 bytes', 'TCP · 20 bytes', gone ? 'Dropped by the network. The sender does not know yet' : (lose && i > 2 ? 'Out of order: held back, still waiting for byte 2001' : 'Acknowledged and passed to the program')) });
                if (gone) {
                    ev(ts(i) + D / 2, function (): any { ban('Message 3 lost', 'The network dropped it. The sender does not know yet.', 'bad'); });
                    return;
                }
                var dup: any = lose && i > 2;
                mv('s', 'c', 'ACK ' + (dup ? 2001 : seq(i) + 500), 'ack', ta(i), { fr: F(dup ? 'ACK (duplicate)' : 'ACK', 'ack=' + (dup ? 2001 : seq(i) + 500) + ' · “send byte ' + (dup ? 2001 : seq(i) + 500) + ' next”', 'TCP · 20 bytes', dup ? 'Still asking for message 3' : 'Sender knows this arrived') });
                ev(ta(i), function (): any { if (dup) {
                    held++;
                    sl(i, 'hd', 'held');
                    S(3, held + (held === 1 ? ' message' : ' messages'));
                    if (i === 3)
                        ban('Out of order', 'Message 4 arrived but 3 is missing. TCP holds 4 back and keeps asking for 3.', 'bad');
                }
                else
                    sl(i, 'dl', 'got'); if (i === 0)
                    S(0, secs(ta(0))); });
            })(i);
        if (lose) {
            var tR: any = ta(5) + D, rt: any = tR + D;
            mv('c', 's', '3', 'rtx', tR, { fr: F('Message 3 (resent)', 'seq=2001 · 500 bytes', 'TCP · 20 bytes', 'Fills the gap. Now 3, 4, 5 and 6 go to the program together') });
            mv('s', 'c', 'ACK 4001', 'ack', rt, { fr: F('ACK', 'ack=4001 · “send byte 4001 next”', 'TCP · 20 bytes', 'Everything up to byte 4000 has arrived') });
            ev(tR, function (): any { ban('Three duplicate ACKs: fast retransmit', 'After the first “ACK 2001”, three more identical ones arrived, one each for 4, 5 and 6. That tells the client 2001 is missing, so it resends message 3 now instead of waiting for its timer.'); });
            ev(rt, function (): any { for (var j: any = 2; j < 6; j++)
                sl(j, 'dl', j === 2 ? 'resent' : 'got'); S(1, secs(rt)); S(2, '1 (message 3)'); S(3, '3, then freed'); });
            tEnd = rt + D + 300;
            R.out = ['Complete and in order, but late', 'Message 3 was lost. Messages 4, 5 and 6 arrived but were held back until 3 was resent. That wait is head-of-line blocking.'];
        }
        else {
            ev(ta(5), function (): any { S(1, secs(ta(5))); S(2, '0'); S(3, '0'); });
            tEnd = ta(5) + D + 300;
            R.out = ['Connected first, then delivered', 'TCP spent one round trip on the handshake before any data moved. Every message was acknowledged and handed over in order.'];
        }
    }
    else {
        R.sc = 'udp' + (lose ? 'l' : 'c');
        slots(6, 'PROGRAM ON THE SERVER GETS', 42, 6);
        for (i = 0; i < 6; i++)
            sl(i, '', '');
        ev(0, function (): any { ban('No handshake', 'UDP just sends. There is no setup and no reply to wait for.'); });
        for (i = 0; i < 6; i++)
            (function (i?: any): any {
                var gone: any = lose && i === 2, t: any = GAP * i, n: any = i + 1;
                mv('c', 's', '' + n, '', t, { lost: gone, fr: F('Datagram ' + n, 'source port · destination port · length · checksum', 'UDP · 8 bytes', gone ? 'Dropped by the network. Nobody is told' : 'Handed to the program as soon as it arrives') });
                ev(t + (gone ? D / 2 : D), function (): any { if (gone)
                    ban('Message 3 lost', 'No acknowledgement was expected, so nothing notices.', 'bad');
                else {
                    sl(i, 'dl', 'got');
                    if (i === 0)
                        S(0, secs(t + D));
                } });
            })(i);
        ev(GAP * 5 + D, function (): any { if (lose) {
            sl(2, 'ms', 'missing');
            S(1, '5 of 6');
            S(2, '0');
            S(3, '0');
        }
        else {
            S(1, secs(GAP * 5 + D));
            S(2, '0');
            S(3, '0');
        } });
        tEnd = GAP * 5 + D + 500;
        R.out = lose ? ['Fast, but message 3 is gone', 'The program got the other five straight away. Nobody resent 3, because UDP never knew it was lost. The program must cope.', 'bad'] : ['Fast, with nothing checking', 'No handshake and no acknowledgements. All six arrived this time, but UDP would not have noticed if one had not.'];
    }
    R.ev.sort(function (a?: any, b?: any): any { return a.t - b.t; });
    $('map').setAttribute('aria-label', R.out[0] + '. ' + R.out[1]);
}
function frame(cur?: any): any {
    var f: any = cur && cur.fr, k: any = f ? f.p + f.f + f.d : 'idle';
    if (k === dom.fk)
        return;
    dom.fk = k;
    var q: any = f ? [['PACKET', f.p, 'w2'], ['HEADER', f.h, ''], ['FROM', cur.x0 > cur.x1 ? 'Server' : cur.k === 'as' ? 'Attacker' : 'Client', ''], ['FIELDS', f.f, 'w2'], ['WHAT HAPPENS', f.d, 'w2']] : [['TRAFFIC', 'Press Send to run it for real', 'w2'], ['TCP HEADER', '20 bytes', ''], ['UDP HEADER', '8 bytes', '']], h: any = '';
    q.forEach(function (r?: any): any { h += '<div class="hc' + (r[2] ? ' ' + r[2] : '') + (f && cur.cls === 'atk' && r[0] === 'WHAT HAPPENS' ? ' bad' : '') + '"><span>' + r[0] + '</span><b>' + r[1] + '</b></div>'; });
    $('hd').innerHTML = h;
    $('hp').textContent = f ? f.p.replace(/\s*\(.*\)/, '').toUpperCase() : 'READY';
}
function render(now?: any): any {
    while (R.ev.length && R.ev[0].t <= now)
        R.ev.shift().f();
    var on: any = {}, cur: any = null;
    R.moves.forEach(function (m?: any): any {
        var f: any = (now - m.t0) / (m.t1 - m.t0);
        if (f < 0) {
            m.e.style.display = 'none';
            if (m.x)
                m.x.style.display = 'none';
            return;
        }
        if (!cur || m.t0 >= cur.t0)
            cur = m;
        if (f >= m.lim) {
            m.e.style.display = 'none';
            if (m.x)
                m.x.style.display = '';
            return;
        }
        m.e.setAttribute('transform', 'translate(' + (m.x0 + (m.x1 - m.x0) * f).toFixed(1) + ' ' + (m.y0 + (m.y1 - m.y0) * f).toFixed(1) + ')');
        m.e.style.display = '';
        on[m.k] = 1;
    });
    ['cs', 'as'].forEach(function (k?: any): any { var c: any = 'lk' + (on[k] ? ' on' : ''); if (dom.lk[k].getAttribute('class') !== c)
        dom.lk[k].setAttribute('class', c); });
    frame(cur);
    if (!ended && now >= tEnd) {
        ended = true;
        ban(R.out[0], R.out[1], R.out[2]);
        if (!demo)
            credit();
    }
}
function credit(): any {
    var s: any = R.sc;
    if (s === 'tcpc')
        done[0] = 1;
    if (s === 'tcpl')
        done[1] = 1;
    if (s === 'udpl')
        done[2] = 1;
    if (s === 'foff')
        runs.f0 = 1;
    if (s === 'fon')
        runs.f1 = 1;
    if (runs.f0 && runs.f1)
        done[3] = 1;
    upd();
}
function upd(): any {
    var all: any = true, first: any = -1, i: any;
    for (i = 0; i < 4; i++) {
        $('s' + (i + 1)).classList.toggle('d', !!done[i]);
        if (!done[i]) {
            all = false;
            if (first < 0)
                first = i;
        }
    }
    $('task-status').textContent = done.filter(Boolean).length + ' of 4 exploration tasks completed';
    onTasksComplete(all);
    $('tip').textContent = all ? 'All four tasks done. Continue to the game.' : TIPS[first];
    $('g-p').hidden = $('g-n').hidden = tf === 'flood';
    $('g-k').hidden = tf !== 'flood';
    var cur: any = { 'c-t': tf, 'c-p': proto, 'c-n': net, 'c-k': ck ? 'on' : 'off' };
    Object.keys(cur).forEach(function (id?: any): any { [].forEach.call($(id).children, function (b?: any): any { var o: any = b.dataset.t === cur[id]; b.classList.toggle('on', o); b.setAttribute('aria-pressed', o ? 'true' : 'false'); }); });
    $('cc').textContent = (tf === 'flood' ? 'SYN FLOOD · COOKIES ' + (ck ? 'ON' : 'OFF') : proto.toUpperCase() + ' · ' + (net === 'lose' ? 'MESSAGE 3 IS LOST' : 'CLEAN NETWORK'));
}
function loop(t?: any): any {
    return function f(): any {
        if (t !== tok)
            return;
        var now: any = (clock.now() - T0) * (RM ? 3 : 1) * SPEED;
        render(now);
        if (now < tEnd + 2200)
            requestAnimationFrame(f);
        else if (demo)
            setTimeout(function (): any { if (t === tok && demo)
                start(true); }, 300);
    };
}
function start(auto?: any): any {
    var t: any = ++tok;
    demo = !!auto;
    ended = false;
    build();
    upd();
    T0 = clock.now();
    ban(demo ? 'Preview' : 'Sending', demo ? 'Press Send to run it for real. Only real sends count toward your tasks.' : 'Watch what the program on the server receives.');
    requestAnimationFrame(loop(t));
}
function chip(box?: any, t?: any, l?: any, c?: any, fn?: any): any { var b: any = document.createElement('button'); b.className = 'chip'; b.dataset.t = t; b.style.setProperty('--c', c); b.innerHTML = '<i></i>' + l; b.onclick = fn; $(box).appendChild(b); }
[['msgs', 'Send six messages', '#36b8f7'], ['flood', 'SYN flood', '#c83d48']].forEach(function (x?: any): any { chip('c-t', x[0], x[1], x[2], function (): any { tf = x[0]; start(true); }); });
[['tcp', 'TCP · reliable', '#1764ed'], ['udp', 'UDP · fast', '#f0b84a']].forEach(function (x?: any): any { chip('c-p', x[0], x[1], x[2], function (): any { proto = x[0]; start(true); }); });
[['clean', 'Clean', '#13c99a'], ['lose', 'Message 3 is lost', '#f87171']].forEach(function (x?: any): any { chip('c-n', x[0], x[1], x[2], function (): any { net = x[0]; start(true); }); });
[['off', 'Off', '#94a3b8'], ['on', 'On', '#13c99a']].forEach(function (x?: any): any { chip('c-k', x[0], x[1], x[2], function (): any { ck = x[0] === 'on'; start(true); }); });
$('sd').onclick = function (): any { start(false); };
$('rp').onclick = function (): any { start(false); };
start(true);

  return () => {
    stopLog();
    disposed = true;
    tok++;
    frames.forEach(id => window.cancelAnimationFrame(id));
    timers.forEach(id => window.clearTimeout(id));
    root.replaceChildren();
  };
}

export default function VisualizeScreen({ topicId = "6-2", continueHref = "/learn/modules/networking/lesson?topic=6-2&stage=game", tracker = { label: "NETWORKING · MODULE 06 · TOPIC 6.2", exitHref: "/learn/modules/networking#module-6", xp: 40 } }: { topicId?: string; continueHref?: string; tracker?: { label: string; exitHref: string; xp: number } }) {
  const [tasksComplete, setTasksComplete] = useState(false);
  const mount = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = mount.current;
    if (!root) return;
    root.innerHTML = SIMULATION_MARKUP;
    return mountSimulation(root, setTasksComplete);
  }, []);
  return <div className="vz62-page">
    <StepTracker current="visualize" topicSlug={topicId} progressPct={40} {...tracker} />
    <div className="vz62-sim" ref={mount} />
    <footer className="vz62-footer">
      <Link className="btn" href={"/learn/modules/networking/lesson?topic=" + topicId + "&stage=concept"}><Icon name="ic-arrow-l" size={14} /> Back to Concept</Link>
      <StageContinue disabled={!tasksComplete} topicId={topicId} stage="visualize" href={continueHref} style={{ background:"linear-gradient(120deg,#1d4ed8,#38bdf8)", color:"#fff" }}>Continue to Game <Icon name="ic-arrow" size={15} /></StageContinue>
    </footer>
  </div>;
}
