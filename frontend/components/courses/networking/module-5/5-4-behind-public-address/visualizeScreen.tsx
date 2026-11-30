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
const SIMULATION_MARKUP = "<main class=\"app\">\n <section class=\"left\">\n  <div class=\"heading\"><div class=\"eye\">VISUALIZATION · TOPIC 5.4</div><h1>Who is behind one public address?</h1>\n   <p class=\"sub\">Send traffic out of a home network and back in. Watch the router rewrite addresses and ports, fill its NAT table, and use it to route replies, then see what NAT does with traffic that starts on the internet.</p></div>\n  <div class=\"sim\">\n   <div class=\"top\"><span class=\"network-ready\"><i></i>Ready</span><div class=\"pill\" id=\"cc\"></div><div class=\"top-actions\"><button type=\"button\" class=\"rp\" id=\"rp\">REPLAY</button><button type=\"button\" class=\"continue\" id=\"sd\">SEND</button></div></div>\n   <div class=\"controlbar\">\n    <div class=\"controlgroup\"><span class=\"lb\">TRAFFIC</span><div class=\"chips\" id=\"c-tr\"></div></div>\n    <div class=\"controlgroup\"><span class=\"lb\">ROUTER NAT</span><div class=\"chips\" id=\"c-nat\"></div></div>\n    <div class=\"controlgroup\"><span class=\"lb\">ISP</span><div class=\"chips\" id=\"c-isp\"></div></div>\n    <div class=\"controlgroup\"><span class=\"lb\">FORWARD PORT 8080</span><div class=\"chips\" id=\"c-fw\"></div></div>\n   </div>\n   <div class=\"netwrap\">\n    <svg id=\"map\" viewBox=\"0 0 1200 600\" role=\"img\" aria-label=\"A home network, an ISP and the internet\">\n     <g id=\"rings\"></g><g id=\"links\"></g><g id=\"nodes\"></g><g id=\"pks\"></g><g id=\"bubs\"></g>\n    </svg>\n   </div>\n   <div class=\"legend\" aria-label=\"What each mark means\">\n    <span style=\"--f:#fff1bd;--b:#f3b72e\"><i></i>Request going out</span>\n    <span style=\"--f:#eef6ff;--b:#8cbaff\"><i style=\"border-style:dashed\"></i>Reply coming back</span>\n    <span style=\"--f:#fff0f0;--b:#ed626b\"><i></i>From the internet, or malware</span>\n    <span style=\"--f:#fff0f0;--b:#ed626b\"><i></i>✕ Dropped</span>\n   </div>\n   <div class=\"ban\" role=\"status\" aria-live=\"polite\"><i id=\"bi\">✓</i><div><b id=\"bt\"></b><span id=\"bx\"></span></div></div>\n   <div class=\"cap\">THE PACKET’S JOURNEY</div>\n   <div class=\"conv\" id=\"route\"></div>\n   <div class=\"stepsrow\">\n    <div class=\"st\" id=\"s1\"><div class=\"ck\">✓</div><div><b>1. Share one address</b><span>Open the website from the laptop and the phone. Compare their table rows.</span></div></div>\n    <div class=\"st\" id=\"s2\"><div class=\"ck\">✓</div><div><b>2. Knock from outside</b><span>Send to port 8080 from the internet without a forward rule, then with one.</span></div></div>\n    <div class=\"st\" id=\"s3\"><div class=\"ck\">✓</div><div><b>3. Behind the carrier</b><span>Switch to CGNAT and try port 8080 again, with the rule still on.</span></div></div>\n    <div class=\"st\" id=\"s4\"><div class=\"ck\">✓</div><div><b>4. NAT is not a firewall</b><span>Let malware on the camera call its controller, and watch the answer get back in.</span></div></div>\n   </div>\n  </div>\n </section>\n <aside class=\"right\" aria-label=\"Packet and NAT details\">\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>PACKET INSPECTOR</b><span class=\"hop\" id=\"hp\">READY</span></div><div class=\"hdr\" id=\"hd\"></div></section>\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>ROUTER’S NAT TABLE</b><div class=\"hb\"><span class=\"hop\" id=\"tk\">EMPTY</span><button class=\"clr\" id=\"clr\">CLEAR</button></div></div>\n   <div class=\"tbl\" id=\"tb\"></div><div class=\"note\" id=\"tn\"></div></section>\n  <section class=\"sidecard tipc\"><div class=\"sidehead\"><b>TIP</b></div><p id=\"tip\"></p></section>\n </aside>\n \n<p class=\"task-status\" id=\"task-status\" role=\"status\"></p></main>";

// Adapted from Networking_5_4_viz.html. This imperative SVG engine owns only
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
var P: any = { lap: [125, 165], ph: [125, 305], cam: [125, 452], hr: [360, 305], isp: [575, 305], core: [815, 305], sv: [1035, 175], att: [1035, 452] };
var A: any = { lap: '192.168.1.10', ph: '192.168.1.23', cam: '192.168.1.50', lan: '192.168.1.1', wan: '198.51.100.4', cg: '100.64.0.7', cgp: '198.51.100.200', sv: '203.0.113.25', att: '192.0.2.66' };
var SP: any = { lap: 51234, ph: 49152, cam: 50505 };
var NAME: any = { lap: 'Laptop', ph: 'Phone', cam: 'Camera', hr: 'Home router', isp: 'ISP', core: 'Internet router', sv: 'Website', att: 'Outsider' };
/* ---------- state ---------- */
var tr: any = 'lap', nat: any = 'pat', isp: any = 'own', fwd: any = false;
var tab: any = { rows: [], next: 40001, cgn: 62001 }, demo: any = true, tok: any = 0, T0: any = 0, R: any, dom: any = {}, ended: any = false, tEnd: any = 0, tail: any = 2600, runs: any = {}, done: any = [0, 0, 0, 0];
function wan(): any { return isp === 'cg' ? A.cg : A.wan; }
function pub(): any { return isp === 'cg' ? A.cgp : A.wan; }
function kind(ip?: any): any { var o: any = ip.split('.').map(Number); if (o[0] === 10 || (o[0] === 172 && o[1] >= 16 && o[1] <= 31) || (o[0] === 192 && o[1] === 168))
    return 'Private'; if (o[0] === 100 && o[1] >= 64 && o[1] <= 127)
    return 'ISP-shared (CGNAT)'; return 'Public'; }
function len(a?: any, b?: any): any { return Math.hypot(b[0] - a[0], b[1] - a[1]); }
/* ---------- draw ---------- */
var IC: any = {
    lap: '<rect class="ic" x="-11" y="-9" width="22" height="14" rx="2"/><path class="ic" d="M-15 8h30"/>',
    ph: '<rect class="ic" x="-6" y="-11" width="12" height="22" rx="3"/><path class="ic" d="M-2 7h4"/>',
    cam: '<rect class="ic" x="-11" y="-7" width="16" height="13" rx="3"/><path class="ic" d="M5-2l7-4v12l-7-4"/><path class="ic" d="M-3-.5h.1"/>',
    ra: '<circle class="ic" r="10"/><path class="ic" d="M-6-3h12M3-6l3 3-3 3M6 3h-12M-3 0l-3 3 3 3"/>',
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
    ring('s', 28, 58, 392, 512, 'Home · 192.168.1.x · private');
    ring(isp === 'cg' ? 'g' : 'n', 455, 58, 240, 512, isp === 'cg' ? 'ISP · CGNAT' : 'ISP');
    ring('o', 730, 58, 445, 512, 'Internet · public');
    var L: any = $('links');
    L.innerHTML = '';
    dom.lk = {};
    function lk(a?: any, c?: any): any { var e: any = sv('line', { 'class': 'lk', x1: P[a][0], y1: P[a][1], x2: P[c][0], y2: P[c][1] }, L); dom.lk[a + '|' + c] = dom.lk[c + '|' + a] = e; }
    lk('lap', 'hr');
    lk('ph', 'hr');
    lk('cam', 'hr');
    lk('hr', 'isp');
    lk('isp', 'core');
    lk('core', 'sv');
    lk('core', 'att');
    var nd: any = $('nodes');
    nd.innerHTML = '';
    node(nd, 'lap', 'Laptop', A.lap, '', 's', IC.lap);
    node(nd, 'ph', 'Phone', A.ph, '', 's', IC.ph);
    node(nd, 'cam', 'Camera', A.cam, 'Web view on :8080', 'p', IC.cam);
    node(nd, 'hr', 'Home router', 'LAN ' + A.lan, 'WAN ' + wan(), 'o', IC.ra);
    node(nd, 'isp', isp === 'cg' ? 'ISP CGNAT' : 'ISP router', isp === 'cg' ? 'Public ' + A.cgp : 'Passes it on', isp === 'cg' ? 'Shared by many homes' : '', 'v', IC.ra);
    node(nd, 'core', 'Internet router', 'Drops private sources', '', 'n', IC.ra);
    node(nd, 'sv', 'Website', A.sv + ':443', '', 'o', IC.sv);
    node(nd, 'att', 'Outsider', A.att, 'Scanner, or malware controller', 'x', IC.att);
}
/* ---------- build a run ---------- */
function build(): any {
    R = { tab: demo ? JSON.parse(JSON.stringify(tab)) : tab, moves: [], ev: [], bubs: [], jr: [], t: 600, hit: -1 };
    R.tab.rows.forEach(function (r?: any): any { r.fresh = 0; });
    drawNet();
    var pg: any = $('pks');
    pg.innerHTML = '';
    function pk(lab?: any, cls?: any): any {
        var e: any = sv('g', { 'class': 'pk ' + cls }, pg), w: any = Math.max(56, lab.length * 7.3 + 22);
        sv('rect', { x: -w / 2, y: -11, width: w, height: 22, rx: 6 }, e);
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
        var m: any = { ids: o.pts ? null : ids, pts: pts, L: L, t0: R.t, t1: R.t + Math.max(L / V, o.min || 0), e: pk(fr.dst, cls), fr: fr, hold: o.hold, cls: cls };
        R.moves.push(m);
        R.jr.push({ t0: m.t0, t1: m.t1, txt: label, bad: o.hold || o.bad || cls === 'mal' });
        var last: any = ids[ids.length - 1];
        R.ev.push({ t: m.t1, f: function (): any { hot(last); } });
        R.t = m.t1;
        return m;
    }
    function drop(at?: any, fr?: any, label?: any, dx?: any, dy?: any): any { return go([at], fr, fr.cls || '', label, { pts: [P[at], [P[at][0] + (dx || 0), P[at][1] + (dy == null ? 92 : dy)]], hold: 1, min: 900 }); }
    function bub(id?: any, dy?: any, txt?: any, kind?: any, t?: any, dur?: any): any { R.bubs.push({ x: P[id][0], y: P[id][1] + dy, txt: txt, kind: kind, t0: t, t1: dur ? t + dur : 1e12 }); }
    function wait(ms?: any): any { R.t += ms; }
    function ev(t?: any, f?: any): any { R.ev.push({ t: t, f: f }); }
    var o: any, sc: any = '';
    function fr(src?: any, dst?: any, at?: any, dec?: any, x?: any): any { var f: any = { src: src, dst: dst, at: at, dec: dec }; for (var k in x)
        f[k] = x[k]; return f; }
    /* outbound request + reply, used by the laptop, the phone and the malware */
    function outbound(dev?: any, dip?: any, dport?: any, mal?: any): any {
        var cls: any = mal ? 'mal' : '', s: any = A[dev] + ':' + SP[dev], d: any = dip + ':' + dport, toId: any = mal ? 'att' : 'sv';
        if (mal)
            bub('cam', -62, 'Malware: call the controller', 'bad', R.t, 1800);
        go([dev, 'hr'], fr(s, d, dev, mal ? 'Malware on the camera opens a connection out, like any app would' : 'A request from a private address and a random source port', { dir: 'Outbound' }), cls, NAME[dev] + ' → Home router');
        if (nat === 'off') {
            bub('hr', -62, 'NAT off: sent unchanged', 'warn', R.t, 1600);
            wait(350);
            go(['hr', 'isp', 'core'], fr(s, d, 'hr', 'No translation, so the private source address goes out as it is', { dir: 'Outbound' }), cls, 'Home router → Internet');
            bub('core', -62, 'Private source: not routed', 'bad', R.t, 0);
            drop('core', fr(s, d, 'core', 'Private addresses are not routed on the internet, so the packet is dropped', { dead: 1, dir: 'Outbound', cls: cls }), 'Internet router: dropped');
            return false;
        }
        /* PAT at the home router */
        var row: any = null, idx: any = -1;
        R.tab.rows.forEach(function (r?: any, i?: any): any { if (r.dev === dev && r.dst === d) {
            row = r;
            idx = i;
        } });
        var isNew: any = !row;
        R.newRow = isNew;
        if (isNew) {
            row = { dev: dev, priv: s, pub: wan() + ':' + R.tab.next++, dst: d };
        }
        var ps: any = row.pub;
        bub('hr', -62, isNew ? 'PAT: ' + s.split(':')[0] + ' → ' + ps + ' (new row)' : 'PAT: reuse row → ' + ps, 'info', R.t, 1900);
        ev(R.t, function (): any { if (isNew) {
            row.fresh = 1;
            R.tab.rows.push(row);
        } R.hit = R.tab.rows.indexOf(row); dom.tbk = ''; tbl(); });
        wait(450);
        go(['hr', 'isp'], fr(ps, d, 'hr', 'Source rewritten to the router’s ' + (isp === 'cg' ? 'outside (ISP-shared)' : 'public') + ' address, with a new port that marks this connection', { dir: 'Outbound', chg: 1 }), cls, 'Home router → ISP');
        var seen: any = ps;
        if (isp === 'cg') {
            var cp: any = A.cgp + ':' + (R.tab.cgn++);
            seen = cp;
            bub('isp', -62, 'CGNAT: ' + ps + ' → ' + cp, 'warn', R.t, 1900);
            wait(450);
            go(['isp', 'core', toId], fr(cp, d, 'isp', 'The ISP translates again: many customers share ' + A.cgp, { dir: 'Outbound', chg: 1 }), cls, 'ISP CGNAT → ' + NAME[toId]);
        }
        else {
            bub('isp', -62, 'Public source: pass it on', 'info', R.t, 1300);
            wait(250);
            go(['isp', 'core', toId], fr(ps, d, 'isp', 'A public source address is routed normally', { dir: 'Outbound' }), cls, 'ISP → ' + NAME[toId]);
        }
        R.seen = seen.split(':')[0];
        bub(toId, -62, mal ? 'Controller: send commands' : 'Sees ' + seen, mal ? 'bad' : 'info', R.t, 1800);
        wait(500);
        /* reply */
        var rc: any = mal ? 'mal' : 'rep';
        if (isp === 'cg') {
            go([toId, 'core', 'isp'], fr(d, seen, toId, 'The reply swaps the addresses: it goes to the shared public address', { dir: 'Reply', rep: 1 }), rc, 'Reply → ISP CGNAT');
            bub('isp', -62, 'CGNAT table: back to ' + ps, 'warn', R.t, 1600);
            wait(400);
            go(['isp', 'hr'], fr(d, ps, 'isp', 'The ISP’s own table sends it on to this customer’s router', { dir: 'Reply', rep: 1, chg: 1 }), rc, 'Reply → Home router');
        }
        else
            go([toId, 'core', 'isp', 'hr'], fr(d, ps, toId, 'The reply swaps the addresses: it goes to the router’s public address and port', { dir: 'Reply', rep: 1 }), rc, 'Reply → Home router');
        bub('hr', -62, 'Table: port ' + ps.split(':')[1] + ' → ' + NAME[dev].toLowerCase(), mal ? 'bad' : 'info', R.t, 1700);
        ev(R.t, function (): any { R.hit = R.tab.rows.indexOf(row); dom.tbk = ''; tbl(); });
        wait(450);
        go(['hr', dev], fr(d, s, 'hr', 'The NAT table matched the port, so the router rewrites the destination back to the private address', { dir: 'Reply', rep: 1, chg: 1 }), rc, 'Reply → ' + NAME[dev]);
        bub(dev, -62, mal ? 'Commands received' : 'Page loaded', mal ? 'bad' : 'ok', R.t, 0);
        return true;
    }
    if (tr === 'lap' || tr === 'ph') {
        sc = nat === 'off' ? 'off' : tr;
        var ok: any = outbound(tr, A.sv, 443);
        if (!ok)
            o = ['Dropped: private source', 'With NAT off, the packet left with 192.168.1.x as its source. Internet routers do not route private addresses, so it never reached the website.', 'bad'];
        else {
            var n: any = R.tab.rows.length + (R.newRow ? 1 : 0);
            o = isp === 'cg' ? ['Delivered through two NATs', 'Your router translated to ' + A.cg + ', then the ISP translated again to ' + A.cgp + ', an address shared with many other customers. The website saw only ' + A.cgp + '.'] :
                ['Delivered, as ' + A.wan, 'The website saw ' + A.wan + ', never ' + A[tr] + '. ' + (n > 1 ? 'The NAT table now holds ' + n + ' rows on the same public address, told apart only by port.' : 'Now send from the other device and compare the rows.')];
        }
    }
    else if (tr === 'mal') {
        sc = nat === 'off' ? 'off' : 'mal';
        var ok2: any = outbound('cam', A.att, 443, true);
        o = ok2 ? ['Malware got out, and its orders got in', 'The connection started inside, so NAT made a table row for it and let the controller’s answer straight back to the camera. NAT does not inspect traffic: a stateful firewall is the real control.', 'bad'] :
            ['Dropped: private source', 'With NAT off, the malware’s packet carried a private source, so the internet dropped it. Turning NAT off is not a fix, though: nothing reaches the internet that way.', 'bad'];
    }
    else {
        sc = 'in';
        var dpub: any = pub() + ':8080', src: any = A.att + ':55000';
        bub('att', -62, 'Knock on ' + dpub, 'bad', R.t, 1800);
        go(['att', 'core', 'isp'], fr(src, dpub, 'att', 'A packet that starts on the internet, aimed at the home’s public address', { dir: 'Inbound', atk: 1 }), 'atk', 'Outsider → ' + (isp === 'cg' ? 'ISP CGNAT' : 'ISP'));
        if (isp === 'cg') {
            sc = 'cgin';
            bub('isp', -62, 'No CGNAT entry: dropped', 'bad', R.t, 0);
            drop('isp', fr(src, dpub, 'isp', 'The ISP’s NAT has no entry for port 8080, and the home router’s rule sits behind it, out of reach', { dead: 1, dir: 'Inbound', atk: 1, cls: 'atk' }), 'ISP CGNAT: dropped');
            o = ['Stopped at the carrier', fwd ? 'Your forward rule exists, but the packet never reaches your router: the ISP’s CGNAT sits in front of it with no entry for port 8080. Port forwarding at home does not work under CGNAT.' : 'The ISP’s CGNAT has no entry for port 8080, so the packet is dropped before it reaches your router. Turn the forward rule on to see that it does not help.', 'bad'];
        }
        else {
            go(['isp', 'hr'], fr(src, dpub, 'isp', 'A public destination, so the ISP passes it to the home router', { dir: 'Inbound', atk: 1 }), 'atk', 'ISP → Home router');
            if (fwd) {
                sc = 'in1';
                bub('hr', -62, 'Rule: 8080 → ' + A.cam, 'warn', R.t, 1700);
                ev(R.t, function (): any { R.hit = 'rule'; dom.tbk = ''; tbl(); });
                wait(450);
                go(['hr', 'cam'], fr(src, A.cam + ':8080', 'hr', 'The forward rule rewrites the destination to the camera, for anyone who asks', { dir: 'Inbound', atk: 1, chg: 1 }), 'atk', 'Home router → Camera', { bad: 1 });
                bub('cam', -62, 'Exposed to the internet', 'bad', R.t, 0);
                o = ['Reached the camera', 'The forward rule is a permanent door: any packet to port 8080 now goes to the camera, including scanners. Review forwarded ports and switch off UPnP when it is not needed.', 'warn'];
            }
            else {
                sc = 'in0';
                bub('hr', -62, 'No table row for 8080: dropped', 'ok', R.t, 0);
                drop('hr', fr(src, dpub, 'hr', 'No device inside started this connection, so there is no table row and nowhere to send it', { dead: 1, dir: 'Inbound', atk: 1, cls: 'atk' }), 'Home router: dropped', 0, -92);
                o = ['Dropped at the router', 'Nothing inside asked for this packet, so the NAT table has no row for it and the router does not know where to send it. That is a side effect of NAT, not a security check.'];
            }
        }
    }
    R.sc = sc;
    R.end = R.t;
    tEnd = R.t + 600;
    R.out = o;
    $('tip').textContent = tr === 'in' ? (isp === 'cg' ? 'Under CGNAT your router does not even have a public address: ' + A.cg + ' is from the ISP’s shared range 100.64.0.0/10.' : 'NAT only creates a row when a device inside sends first. Port forwarding adds a row by hand, and it stays open.') :
        tr === 'mal' ? 'Malware does not need an open port: it simply connects out, like a browser, and NAT keeps the path open for the reply.' :
            nat === 'off' ? 'A private address only works inside its own network. NAT is what lets it reach the internet at all.' :
                isp === 'cg' ? 'A website or log under CGNAT sees one address for many customers, so blocking it can block innocent users.' :
                    'Every device inside shares one public address. The port number in each row is what tells the replies apart (PAT).';
    $('cc').textContent = (({ lap: 'Laptop → website', ph: 'Phone → website', in: 'Outsider → port 8080', mal: 'Camera malware → controller' } as any)[tr] + ' · NAT ' + (nat === 'pat' ? 'PAT' : 'off') + ' · ' + (isp === 'cg' ? 'CGNAT' : 'own public address') + ' · forward ' + (fwd ? 'on' : 'off')).toUpperCase();
    $('map').setAttribute('aria-label', o[0] + '. ' + o[1]);
    $('bubs').innerHTML = '';
    R.bubs.forEach(function (b?: any): any { b.e = sv('g', { 'class': 'bub ' + b.kind }, $('bubs')); b.r = sv('rect', { y: -14, height: 28, rx: 14 }, b.e); sv('text', { y: 1 }, b.e).textContent = b.txt; b.w = Math.max(110, b.txt.length * 6.9 + 28); b.r.setAttribute('x', -b.w / 2); b.r.setAttribute('width', b.w); b.e.style.display = 'none'; });
    R.ev.sort(function (a?: any, b?: any): any { return a.t - b.t; });
    dom.strip = '';
    dom.frk = '';
    dom.tbk = '';
    tbl();
}
function hot(id?: any): any { var e: any = dom['n_' + id]; if (!e)
    return; e.classList.remove('hot'); void e.getBoundingClientRect(); e.classList.add('hot'); }
/* ---------- side cards ---------- */
function tbl(): any {
    var key: any = JSON.stringify(R.tab.rows) + R.hit + fwd + demo;
    if (key === dom.tbk)
        return;
    dom.tbk = key;
    var h: any = '<div class="th2"><span>INSIDE (PRIVATE)</span><span>OUTSIDE</span></div>';
    if (fwd)
        h += '<div class="tr rule' + (R.hit === 'rule' ? ' hit' : '') + '"><span>' + A.cam + ':8080<small>CAMERA · FORWARD RULE</small></span><span>' + (isp === 'cg' ? A.cg : A.wan) + ':8080<small>PERMANENT</small></span></div>';
    if (!R.tab.rows.length && !fwd)
        h += '<div class="em">Empty. A row appears only when a device inside sends something out.</div>';
    R.tab.rows.forEach(function (r?: any, i?: any): any { h += '<div class="tr' + (R.hit === i ? ' hit' : r.dev === 'cam' ? ' fk' : r.fresh ? ' new' : '') + '"><span>' + r.priv + '<small>' + NAME[r.dev].toUpperCase() + (r.dev === 'cam' ? ' · MALWARE' : '') + '</small></span><span>' + r.pub + '<small>TO ' + r.dst + '</small></span></div>'; });
    $('tb').innerHTML = h;
    var n: any = R.tab.rows.length;
    $('tk').textContent = demo ? 'PREVIEW' : n ? n + (n === 1 ? ' ROW' : ' ROWS') : 'EMPTY';
    $('tn').textContent = isp === 'cg' ? 'Under CGNAT the router’s outside address is ' + A.cg + ', and the ISP keeps a second table of its own.' : 'Every row shares ' + A.wan + '. Only the port tells the replies apart. Rows expire after a while.';
}
function frame(now?: any): any {
    var cur: any = null;
    R.moves.forEach(function (m?: any): any { if (m.t0 <= now && (!cur || m.t0 >= cur.t0))
        cur = m; });
    var fr: any = cur ? cur.fr : null, key: any = fr ? fr.src + fr.dst + fr.at + fr.dec : 'idle';
    if (key === dom.frk)
        return;
    dom.frk = key;
    var f: any, p: any = dom.prev;
    if (fr)
        dom.prev = fr;
    if (!fr)
        f = [['TRAFFIC', ({ lap: 'Laptop opens the website', ph: 'Phone opens the website', in: 'Outsider knocks on port 8080', mal: 'Camera malware calls its controller' } as any)[tr], '', 'w2'], ['ROUTER OUTSIDE', wan(), '', 'w2'], ['SEEN ON THE INTERNET AS', pub(), '', 'w2'], ['DECISION', 'Press Send', '', 'w2']];
    else {
        var sip: any = fr.src.split(':')[0];
        f = [['SOURCE', fr.src, fr.atk ? 'bad' : p && p.src !== fr.src ? 'chg' : '', 'w2'], ['DESTINATION', fr.dst, p && p.dst !== fr.dst ? 'chg' : '', 'w2'], ['SOURCE KIND', kind(sip), kind(sip) === 'Private' && fr.at === 'core' ? 'bad' : ''], ['DIRECTION', fr.dir, fr.atk ? 'bad' : fr.rep ? 'ok' : ''],
            ['AT ' + NAME[fr.at].toUpperCase(), fr.dec, fr.dead ? 'bad' : fr.atk ? 'warn' : fr.chg ? 'warn' : fr.rep ? 'ok' : '', 'w2']];
    }
    var h: any = '';
    f.forEach(function (q?: any): any { h += '<div class="hc' + (q[2] ? ' ' + q[2] : '') + (q[3] ? ' ' + q[3] : '') + '"><span>' + q[0] + '</span><b>' + q[1] + '</b></div>'; });
    $('hd').innerHTML = h;
    $('hp').textContent = !fr ? 'READY' : fr.dead ? 'DROPPED' : fr.dir.toUpperCase();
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
    if (s === 'lap')
        runs.l = 1;
    if (s === 'ph')
        runs.p = 1;
    if (runs.l && runs.p)
        done[0] = 1;
    if (s === 'in0')
        runs.i0 = 1;
    if (s === 'in1')
        runs.i1 = 1;
    if (runs.i0 && runs.i1)
        done[1] = 1;
    if (s === 'cgin' && fwd)
        done[2] = 1;
    if (s === 'mal')
        done[3] = 1;
    dom.tbk = '';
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
    var on: any = { 'c-tr': tr, 'c-nat': nat, 'c-isp': isp, 'c-fw': fwd ? 'on' : 'off' };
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
    ban(demo ? 'Preview' : 'Sending', demo ? 'Press Send to run it for real. Only real sends fill the NAT table and count toward your tasks.' : 'Watch the router rewrite the addresses and ports.');
    requestAnimationFrame(loop(t));
}
function idle(): any { start(true); }
function chip(box?: any, t?: any, l?: any, c?: any, fn?: any): any { var b: any = document.createElement('button'); b.className = 'chip'; b.dataset.t = t; b.style.setProperty('--c', c); b.innerHTML = '<i></i>' + l; b.onclick = fn; $(box).appendChild(b); }
[['lap', 'Laptop → website', '#36b8f7'], ['ph', 'Phone → website', '#1764ed'], ['in', 'Outsider → port 8080', '#f87171'], ['mal', 'Camera malware calls out', '#c83d48']].forEach(function (x?: any): any { chip('c-tr', x[0], x[1], x[2], function (): any { tr = x[0]; idle(); }); });
[['pat', 'PAT (many to one)', '#13c99a'], ['off', 'Off', '#94a3b8']].forEach(function (x?: any): any { chip('c-nat', x[0], x[1], x[2], function (): any { nat = x[0]; idle(); }); });
[['own', 'Own public address', '#7383a7'], ['cg', 'CGNAT (shared)', '#f0b84a']].forEach(function (x?: any): any { chip('c-isp', x[0], x[1], x[2], function (): any { if (isp !== x[0])
    tab = { rows: [], next: 40001, cgn: 62001 }; isp = x[0]; idle(); }); });
[['off', 'Off', '#94a3b8'], ['on', 'On → camera', '#f0b84a']].forEach(function (x?: any): any { chip('c-fw', x[0], x[1], x[2], function (): any { fwd = x[0] === 'on'; idle(); }); });
$('sd').onclick = function (): any { start(false); };
$('rp').onclick = function (): any { start(false); };
$('clr').onclick = function (): any { tab = { rows: [], next: 40001, cgn: 62001 }; idle(); };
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

export default function VisualizeScreen({ topicId = "5-4", continueHref = "/learn/modules/networking/lesson?topic=5-4&stage=game", tracker = { label: "NETWORKING · MODULE 05 · TOPIC 5.4", exitHref: "/learn/modules/networking#module-5", xp: 40 } }: { topicId?: string; continueHref?: string; tracker?: { label: string; exitHref: string; xp: number } }) {
  const [tasksComplete, setTasksComplete] = useState(false);
  const mount = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = mount.current;
    if (!root) return;
    root.innerHTML = SIMULATION_MARKUP;
    return mountSimulation(root, setTasksComplete);
  }, []);
  return <div className="vz54-page">
    <StepTracker current="visualize" topicSlug={topicId} progressPct={40} {...tracker} />
    <div className="vz54-sim" ref={mount} />
    <footer className="vz54-footer">
      <Link className="btn" href={"/learn/modules/networking/lesson?topic=" + topicId + "&stage=concept"}><Icon name="ic-arrow-l" size={14} /> Back to Concept</Link>
      <StageContinue disabled={!tasksComplete} topicId={topicId} stage="visualize" href={continueHref} style={{ background:"linear-gradient(120deg,#1d4ed8,#38bdf8)", color:"#fff" }}>Continue to Game <Icon name="ic-arrow" size={15} /></StageContinue>
    </footer>
  </div>;
}
