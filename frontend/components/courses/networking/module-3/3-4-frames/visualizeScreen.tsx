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
const SIMULATION_MARKUP = "<main class=\"app\">\n <section class=\"left\">\n  <div class=\"heading\"><div class=\"eye\">VISUALIZATION · TOPIC 3.4</div><h1>Who gets the frame?</h1>\n   <p class=\"sub\">Pick the device in the middle and send a frame between PCs. Watch where it goes, which NICs keep it, and how a switch learns its table.</p></div>\n  <div class=\"sim\">\n   <div class=\"top\"><span class=\"network-ready\"><i></i>Ready</span><div class=\"pill\" id=\"cc\"></div><div class=\"top-actions\"><button type=\"button\" class=\"rp\" id=\"rp\">REPLAY</button><button type=\"button\" class=\"continue\" id=\"sd\">SEND</button></div></div>\n   <div class=\"controlbar\">\n    <div class=\"controlgroup\"><span class=\"lb\">DEVICE</span><div class=\"chips\" id=\"c-dev\"></div></div>\n    <div class=\"controlgroup\"><span class=\"lb\">SEND</span><div class=\"chips\" id=\"c-send\"></div></div>\n    <div class=\"controlgroup\" id=\"g-risk\"><span class=\"lb\">RISKS</span><div class=\"chips\" id=\"c-risk\"></div></div>\n    <div class=\"controlgroup\" id=\"g-sec\"><span class=\"lb\">PORT SECURITY</span><div class=\"chips\" id=\"c-sec\"></div></div>\n   </div>\n   <div class=\"netwrap\">\n    <svg id=\"map\" viewBox=\"0 0 1200 600\" role=\"img\" aria-label=\"Map of PCs joined by a network device\">\n     <g id=\"rings\"></g><g id=\"deco\"></g><g id=\"links\"></g><g id=\"nodes\"></g><g id=\"pks\"></g><g id=\"bubs\"></g>\n    </svg>\n   </div>\n   <div class=\"legend\" aria-label=\"What each colour means\">\n    <span style=\"--f:#fff0f6;--b:#ec6fa9\"><i></i>Computers (each has a NIC)</span>\n    <span style=\"--f:#e8f5ff;--b:#36b8f7\"><i></i>Network devices</span>\n    <span style=\"--f:#fff0f0;--b:#ed626b\"><i></i>Attacker</span>\n    <span style=\"--f:#fff1bd;--b:#f3b72e\"><i></i>Frame, labelled sender→receiver</span>\n   </div>\n   <div class=\"ban\" role=\"status\" aria-live=\"polite\"><i id=\"bi\">✓</i><div><b id=\"bt\"></b><span id=\"bx\"></span></div></div>\n   <div class=\"cap\" id=\"wcap\">WHO SAW THE FRAME</div>\n   <div class=\"conv\" id=\"route\"></div>\n   <div class=\"stepsrow\">\n    <div class=\"st\" id=\"s1\"><div class=\"ck\">✓</div><div><b>1. Try every device</b><span>Send once with the repeater, hub, bridge and switch.</span></div></div>\n    <div class=\"st\" id=\"s2\"><div class=\"ck\">✓</div><div><b>2. Teach the switch</b><span>Fill the switch’s table with all four PCs.</span></div></div>\n    <div class=\"st\" id=\"s3\"><div class=\"ck\">✓</div><div><b>3. Two at once</b><span>Send two at once on the hub, then on the switch.</span></div></div>\n    <div class=\"st\" id=\"s4\"><div class=\"ck\">✓</div><div><b>4. Defend the table</b><span>Run MAC flooding with port security off, then on.</span></div></div>\n   </div>\n  </div>\n </section>\n <aside class=\"right\" aria-label=\"Frame details\">\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>FRAME INSPECTOR</b><span class=\"hop\" id=\"hp\">READY</span></div><div class=\"hdr\" id=\"hd\"></div></section>\n  <section class=\"sidecard\"><div class=\"sidehead\"><b id=\"th\">MAC TABLE</b><span class=\"hb\"><span class=\"hop\" id=\"tk\"></span><button class=\"clr\" id=\"clr\">CLEAR</button></span></div><div id=\"tb\"></div><div class=\"note\" id=\"tn\"></div></section>\n  <section class=\"sidecard tipc\"><div class=\"sidehead\"><b>TIP</b></div><p id=\"tip\"></p></section>\n </aside>\n \n<p class=\"task-status\" id=\"task-status\" role=\"status\"></p></main>";

// Adapted from Networking_3_4_viz.html. This imperative SVG engine owns only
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
  sidebar.setAttribute("aria-label", "Frame inspector, table and event details");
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
var K: any = 1.2, H: any = 1000, CAP: any = 8;
/* ---------- addresses (shortened, as on the concept page) ---------- */
var MAC: any = { A: 'AA:01', B: 'AA:02', C: 'AA:03', D: 'AA:04', E: 'AA:66' };
var FAKES: any = ['3E:9A', 'C1:07', '5B:E2', '90:4D', 'D8:13', '7F:A6', '24:CB', 'E5:58'];
var NAME: any = { A: 'PC A', B: 'PC B', C: 'PC C', D: 'PC D', E: 'Attacker', X: '', H1: 'Hub 1', H2: 'Hub 2', R: 'Repeater' };
var DEVN: any = { rep: 'Repeater', hub: 'Hub', br: 'Bridge', sw: 'Switch' };
var IC: any = {
    pc: '<rect class="ic" x="-11" y="-10" width="22" height="15" rx="2"/><path class="ic" d="M-5 10h10M0 5v5"/>',
    laptop: '<rect class="ic" x="-10" y="-9" width="20" height="13" rx="2"/><path class="ic" d="M-14 8h28"/>',
    hub: '<rect class="ic" x="-13" y="-7" width="26" height="14" rx="3"/><path class="ic" d="M-7 0h.1M-2.3 0h.1M2.3 0h.1M7 0h.1"/>',
    sw: '<rect class="ic" x="-14" y="-10" width="28" height="20" rx="3"/><path class="ic" d="M-7 -3h13l-3 -3M7 3h-13l3 3"/>',
    br: '<path class="ic" d="M-15 5h30M-11 5v-3a11 9 0 0 1 22 0v3M-6 5v-4M0 5v-6M6 5v-4"/>',
    rep: '<path class="ic" d="M-14 0h4l3-7 4 14 3-7h3"/><path class="ic" d="M8 -5l5 5-5 5"/>'
};
/* ---------- layouts: nodes, links and port numbers for each device ---------- */
function layout(): any {
    var L: any = { nodes: {}, links: [], ports: {}, rings: [], plabs: [] };
    function n(id?: any, x?: any, y?: any, ic?: any, k?: any): any { L.nodes[id] = { id: id, x: x, y: y, ic: ic, k: k }; }
    if (dev === 'rep') {
        n('A', 130, 280, 'pc', 'p');
        n('R', 600, 280, 'rep', 's');
        n('C', 1070, 280, 'pc', 'p');
        L.links = [['A', 'R'], ['R', 'C']];
    }
    else if (dev === 'br') {
        n('A', 150, 150, 'pc', 'p');
        n('B', 150, 450, 'pc', 'p');
        n('H1', 360, 300, 'hub', 's');
        n('X', 600, 300, 'br', 's');
        n('H2', 840, 300, 'hub', 's');
        n('C', 1050, 150, 'pc', 'p');
        n('D', 1050, 450, 'pc', 'p');
        L.links = [['A', 'H1'], ['B', 'H1'], ['H1', 'X'], ['X', 'H2'], ['H2', 'C'], ['H2', 'D']];
        L.ports = { H1: 1, H2: 2 };
        L.rings = [{ x: 40, y: 56, w: 430, h: 500, o: 's', t: 'Segment 1' }, { x: 730, y: 56, w: 430, h: 500, o: 'o', t: 'Segment 2' }];
    }
    else {
        n('A', 200, 150, 'pc', 'p');
        n('B', 200, 450, 'pc', 'p');
        n('C', 1000, 150, 'pc', 'p');
        n('D', 1000, 450, 'pc', 'p');
        n('X', 600, 300, dev, 's');
        L.links = [['A', 'X'], ['B', 'X'], ['C', 'X'], ['D', 'X']];
        L.ports = { A: 1, B: 2, C: 3, D: 4 };
        if (dev === 'sw' && risk) {
            n('E', 600, 495, 'laptop', 'x');
            L.links.push(['E', 'X']);
            L.ports.E = 5;
        }
        L.rings = [{ x: 40, y: 40, w: 1120, h: dev === 'sw' && risk ? 545 : 520, o: 's', t: 'Office LAN · one ' + (dev === 'hub' ? 'shared link' : 'link per port') }];
    }
    return L;
}
/* ---------- state ---------- */
var dev: any = 'sw', send: any = 'ac', risk: any = false, sec: any = false;
var TBL: any = { sw: [], br: [] }; /* the tables the switch and bridge have really learned */
var demo: any = true, tok: any = 0, T0: any = 0, LY: any, R: any, lastSec: any = -1, dom: any = {}, ended: any = false, tEnd: any = 0, tail: any = 2600;
var tried: any = {}, runs: any = {}, done: any = [0, 0, 0, 0];
var SENDS: any = [['ac', 'PC A → PC C'], ['ca', 'PC C → PC A'], ['ab', 'PC A → PC B'], ['bd', 'PC B → PC D'], ['db', 'PC D → PC B'], ['bc', 'Broadcast from PC A'], ['two', 'Two at once']];
function fr(code?: any): any { return ({ ac: { s: 'A', d: 'C' }, ca: { s: 'C', d: 'A' }, ab: { s: 'A', d: 'B' }, bd: { s: 'B', d: 'D' }, db: { s: 'D', d: 'B' }, bc: { s: 'A', d: '*' } } as any)[code]; }
function lab(f?: any): any { return f.s + '→' + (f.d === '*' ? 'ALL' : f.d); }
function cloneT(t?: any): any { return t.map(function (e?: any): any { return { mac: e.mac, dev: e.dev, port: e.port, ts: e.ts, fake: e.fake }; }); }
/* ---------- the simulator: builds a timeline of moves, bubbles, table snapshots and inspector updates ---------- */
function simulate(): any {
    var S: any = { moves: [], bubs: [], snaps: [], info: [], seen: [], flags: {}, W: cloneT(TBL[dev === 'br' ? 'br' : 'sw']), shut: false };
    var tbl: any = (dev === 'sw' || dev === 'br') ? S.W : null;
    function mv(a?: any, b?: any, t?: any, f?: any, o?: any): any { o = o || {}; S.moves.push({ a: a, b: b, t0: t, dur: o.dur || H, lab: o.lab || lab(f), cls: o.cls || '', stop: o.stop || 1, dead: !!o.dead, sig: !!o.sig }); }
    function bub(n?: any, txt?: any, kind?: any, t?: any, len?: any): any { S.bubs.push({ a: n, txt: txt, kind: kind, t0: t, t1: len === 0 ? 1e12 : t + (len || 1600) }); }
    function snap(t?: any, hi?: any): any { S.snaps.push({ t: t, rows: cloneT(tbl), hi: hi }); }
    function info(t?: any, f?: any, dec?: any, cls?: any): any { S.info.push({ t: t, f: f, dec: dec, cls: cls || '' }); }
    function seen(t?: any, f?: any, n?: any, st?: any): any { if (f.main)
        S.seen.push({ t: t, n: n, st: st }); }
    function nic(n?: any, f?: any, t?: any): any {
        if (n === 'E') {
            bub(n, 'Captured a copy', 'bad', t, 0);
            seen(t, f, n, 'cap');
            S.flags.cap = 1;
            return;
        }
        if (f.d === '*') {
            bub(n, 'Broadcast: accepted', 'ok', t);
            seen(t, f, n, 'ok');
            return;
        }
        if (n === f.d) {
            bub(n, 'My MAC: accepted', 'ok', t);
            seen(t, f, n, 'ok');
        }
        else {
            bub(n, 'Not my MAC: ignored', 'info', t);
            seen(t, f, n, 'ign');
        }
    }
    function find(mac?: any): any { for (var i: any = 0; i < tbl.length; i++)
        if (tbl[i].mac === mac)
            return tbl[i]; }
    function learn(node?: any, port?: any, t?: any, fake?: any): any {
        var mac: any = fake || MAC[node], e: any = find(mac);
        if (e) {
            e.ts = T0 + t;
            snap(t, mac);
            return true;
        }
        if (tbl.length >= CAP) {
            if (fake) {
                var i: any;
                for (i = 0; i < tbl.length; i++)
                    if (!tbl[i].fake)
                        break;
                if (i < tbl.length) {
                    tbl.splice(i, 1);
                }
                else
                    return false;
            }
            else
                return false;
        }
        tbl.push({ mac: mac, dev: fake ? 'Fake' : NAME[node], port: port, ts: T0 + t, fake: !!fake });
        snap(t, mac);
        return true;
    }
    function portNode(p?: any): any { for (var k in LY.ports)
        if (LY.ports[k] === p)
            return k; }
    function list(a?: any): any { return a.length === 1 ? 'port ' + a[0] : 'ports ' + a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
    /* switch */
    function sw(f?: any, t?: any): any {
        mv(f.s, 'X', t, f);
        t += H;
        var p: any = LY.ports[f.s], ok: any = learn(f.s, p, t);
        if (!ok) {
            bub('X', 'Table full: can’t learn ' + MAC[f.s], 'bad', t - 200, 1500);
            S.flags.full = 1;
        }
        var e: any = f.d === '*' ? null : find(MAC[f.d]), outs: any, dec: any;
        if (e && !e.fake) {
            outs = [portNode(e.port)];
            dec = MAC[f.d] + ' is on port ' + e.port + ': forward to port ' + e.port + ' only';
            bub('X', MAC[f.d] + ' → port ' + e.port + ' only', 'ok', t);
            if (f.main)
                S.flags.fwd = 1;
        }
        else {
            outs = Object.keys(LY.ports).filter(function (k?: any): any { return k !== f.s && !(k === 'E' && S.shut); });
            var pl: any = outs.map(function (k?: any): any { return LY.ports[k]; });
            dec = (f.d === '*' ? 'Broadcast' : 'Unknown ' + MAC[f.d]) + ': flood ' + list(pl);
            bub('X', (f.d === '*' ? 'Broadcast' : 'Unknown ' + MAC[f.d]) + ': flood', 'warn', t);
            if (f.main)
                S.flags[f.d === '*' ? 'bc' : 'flood'] = 1;
        }
        if (f.main) {
            info(t - H, f, 'Frame travelling to the switch');
            info(t, f, (ok ? 'Learned ' + MAC[f.s] + ' on port ' + p + '. ' : 'Could not learn ' + MAC[f.s] + '. ') + dec + '.', e && !e.fake ? 'ok' : 'warn');
        }
        outs.forEach(function (n?: any): any { mv('X', n, t, f); });
        t += H;
        outs.forEach(function (n?: any): any { nic(n, f, t); });
        return t;
    }
    /* hub (also used for each segment's hub in bridge mode) */
    function hub(f?: any, t?: any, c?: any, from?: any): any {
        var outs: any = LY.links.filter(function (l?: any): any { return l[0] === c || l[1] === c; }).map(function (l?: any): any { return l[0] === c ? l[1] : l[0]; }).filter(function (n?: any): any { return n !== from; });
        outs.forEach(function (n?: any): any { mv(c, n, t, f); });
        bub(c, 'Copied out of every other port', 'info', t - 150, 1300);
        if (f.main && dev === 'hub')
            info(t, f, 'A hub cannot read addresses. It repeats the signal out of ' + list(outs.map(function (n?: any): any { return LY.ports[n]; })) + '.', 'warn');
        t += H;
        outs.forEach(function (n?: any): any { if (n === 'X')
            return; nic(n, f, t); });
        return { t: t, toBridge: outs.indexOf('X') > -1 };
    }
    function hubSend(f?: any, t?: any): any { seen(t, f, f.s, 'snd'); mv(f.s, 'X', t, f); if (f.main)
        info(t, f, 'Frame travelling to the hub'); return hub(f, t + H, 'X', f.s).t; }
    /* bridge */
    function seg(n?: any): any { return n === 'A' || n === 'B' ? 1 : 2; }
    function br(f?: any, t?: any): any {
        var h: any = seg(f.s) === 1 ? 'H1' : 'H2', o: any = h === 'H1' ? 'H2' : 'H1', p: any = LY.ports[h];
        seen(t, f, f.s, 'snd');
        mv(f.s, h, t, f);
        if (f.main)
            info(t, f, 'Frame travelling to segment ' + seg(f.s) + '’s hub');
        t += H;
        var r: any = hub(f, t, h, f.s);
        t = r.t;
        learn(f.s, p, t);
        var e: any = f.d === '*' ? null : find(MAC[f.d]), dec: any, fw: any = true;
        if (f.d === '*') {
            dec = 'Broadcasts always cross: forward to segment ' + (3 - p);
            bub('X', 'Broadcast: forward', 'warn', t);
        }
        else if (e && e.port === p) {
            fw = false;
            dec = MAC[f.d] + ' is on this side (port ' + p + '): not forwarded';
            bub('X', 'Same side: not forwarded', 'ok', t, 0);
            if (f.main)
                S.flags.filt = 1;
        }
        else if (e) {
            dec = MAC[f.d] + ' is on port ' + e.port + ': forward to segment ' + e.port;
            bub('X', 'Forward to segment ' + e.port, 'ok', t);
            if (f.main)
                S.flags.cross = 1;
        }
        else {
            dec = 'Unknown ' + MAC[f.d] + ': forward to be safe';
            bub('X', 'Unknown ' + MAC[f.d] + ': forward to be safe', 'warn', t);
            if (f.main)
                S.flags.unk = 1;
        }
        if (f.main)
            info(t, f, 'Learned ' + MAC[f.s] + ' on port ' + p + ' (segment ' + p + '). ' + dec + '.', fw ? 'warn' : 'ok');
        if (!fw)
            return t;
        mv('X', o, t, f);
        t += H;
        return hub(f, t, o, 'X').t;
    }
    /* repeater */
    function rep(f?: any, t?: any): any {
        var a: any = f.s, b: any = f.d;
        mv(a, 'R', t, f, { dur: 1500, sig: 1 });
        if (f.main)
            info(t, f, 'The signal weakens as it travels along the cable');
        t += 1500;
        bub('R', 'Signal rebuilt as a clean copy', 'ok', t);
        if (f.main)
            info(t, f, 'Regenerated the signal and sent it on. A repeater does not read the frame or its addresses.', 'ok');
        mv('R', b, t, f, { dur: 1500, sig: 1 });
        t += 1500;
        nic(b, f, t);
        return t;
    }
    /* collision on a shared link: both frames are lost at the hub, then each PC waits and resends */
    function collide(f1?: any, f2?: any, t?: any, c?: any): any {
        mv(f1.s, c, t, f1, { stop: .86, dead: 1 });
        mv(f2.s, c, t, f2, { stop: .86, dead: 1 });
        var tc: any = t + H * .86;
        bub(c, 'Collision: both frames lost', 'bad', tc, 1800);
        seen(tc, f1, f1.s, 'lost');
        info(t, f1, 'Two frames heading onto one shared link');
        info(tc, f1, 'Collision. Both frames are lost, so each PC waits a random time and resends.', 'bad');
        bub(f1.s, 'Waits, then resends', 'warn', tc + 700, 1300);
        bub(f2.s, 'Waits longer', 'warn', tc + 700, 1300);
        S.flags.col = 1;
        return tc + 1300;
    }
    var t: any = 500, f: any;
    if (tbl)
        snap(0, null);
    /* MAC flooding comes first */
    if (dev === 'sw' && risk) {
        info(0, { s: 'E', d: '*' }, 'Attacker on port 5 is sending frames from fake addresses');
        for (var i: any = 0; i < FAKES.length; i++) {
            var tt: any = t + i * 220;
            mv('E', 'X', tt, null, { dur: 650, lab: 'FAKE', cls: 'fake' });
            if (sec && i === 1) {
                bub('X', 'Port 5 shut down: too many MACs', 'ok', tt + 650, 0);
                S.shut = true;
                S.flags.shut = 1;
                for (var j: any = tbl.length - 1; j >= 0; j--)
                    if (tbl[j].port === 5)
                        tbl.splice(j, 1);
                snap(tt + 650, null);
                break;
            }
            learn('E', 5, tt + 650, FAKES[i]);
        }
        if (!S.shut) {
            bub('X', 'Table full of fake addresses', 'bad', t + 8 * 220 + 500, 1800);
            S.flags.filled = 1;
        }
        t += 8 * 220 + 1300;
    }
    var Tstart: any = t;
    if (send === 'two') {
        var f1: any = { s: 'A', d: 'C', main: 1 }, f2: any = { s: 'B', d: 'D' };
        if (dev === 'sw') {
            var a: any = sw(f1, t), b: any = sw(f2, t);
            bub('X', 'Own link per port: no collision', 'ok', t + H - 100, 1500);
            S.flags.dup = 1;
            t = Math.max(a, b);
        }
        else if (dev === 'hub') {
            t = collide(f1, f2, t, 'X');
            t = hubSend(f1, t);
            t = hubSend(f2, t + 300);
        }
        else {
            t = collide(f1, f2, t, 'H1');
            t = br(f1, t);
            t = br(f2, t + 300);
        }
    }
    else {
        f = fr(send);
        f.main = 1;
        if (dev === 'sw')
            t = sw(f, t);
        else if (dev === 'hub')
            t = hubSend(f, t);
        else if (dev === 'br')
            t = br(f, t);
        else
            t = rep(f, t);
    }
    S.end = t;
    S.start = Tstart;
    return S;
}
/* ---------- outcome text ---------- */
function outcome(S?: any): any {
    var F: any = S.flags, f: any = send === 'two' ? { s: 'A', d: 'C' } : fr(send), d: any = f.d === '*' ? 'everyone' : NAME[f.d];
    if (dev === 'sw' && risk) {
        return S.shut ? ['Port security stopped it', 'Port 5 was allowed one MAC address. On the second, the switch shut the port down, so the table stayed clean and the attacker saw nothing.'] :
            ['The switch acts like a hub', 'Fake addresses filled the MAC table, so the switch could not learn or look up the real PCs and flooded the frame out of every port. The attacker received a copy.', 'bad'];
    }
    if (send === 'two') {
        if (dev === 'sw')
            return ['Both delivered at once', 'Each PC has its own link to the switch, so both frames travelled at the same time with no collision. This is full duplex.'];
        if (dev === 'hub')
            return ['Collision, then retry', 'Both frames met on the shared hub and were lost. Each PC waited and resent, one at a time. A hub works in half duplex.', 'warn'];
        return ['Collision on segment 1', 'PC A and PC B share segment 1’s hub, so their frames collided there. A bridge keeps collisions inside each segment, but each segment is still shared.', 'warn'];
    }
    if (dev === 'rep')
        return ['Signal restored', 'The signal weakened over the first 90 m. The repeater rebuilt it as a clean new signal, so the frame reached ' + d + ' 180 m away.'];
    if (dev === 'hub')
        return f.d === '*' ? ['Broadcast reached everyone', 'Every NIC accepted it, because a broadcast is meant for all devices.'] : ['Everyone saw it', 'The hub repeated the frame out of every port. Only ' + d + '’s NIC kept it, but every other PC received it and could have read it.', 'warn'];
    if (dev === 'br') {
        if (F.filt)
            return ['Kept on its own side', d + ' is on the same segment as ' + NAME[f.s] + ', so the bridge did not forward the frame. Segment ' + (f.s === 'A' || f.s === 'B' ? 2 : 1) + ' stayed quiet.'];
        if (F.unk)
            return ['Forwarded to be safe', 'The bridge did not know where ' + d + ' was yet, so it sent the frame across. It has now learned which side ' + NAME[f.s] + ' is on.'];
        if (f.d === '*')
            return ['Broadcast crossed the bridge', 'Broadcasts always cross a bridge, so both segments received it.'];
        return ['Crossed the bridge', 'The bridge knew ' + d + ' was on the other side, so it forwarded the frame to that segment only.'];
    }
    if (F.bc)
        return ['Broadcast reached every port', 'A switch still floods broadcasts. It limits unicast traffic, not broadcasts.'];
    if (F.flood)
        return ['Flooded, then learned', 'The switch did not know ' + MAC[f.d] + ' yet, so it flooded the frame. It learned ' + MAC[f.s] + ' on port ' + LY.ports[f.s] + '. Send the reply and watch it go to one port.', 'warn'];
    return ['Sent to one port only', 'The switch already knew where ' + MAC[f.d] + ' was, so only ' + d + ' received the frame. The other PCs saw nothing.'];
}
function tipText(): any {
    if (dev === 'rep')
        return 'A repeater works with signals only. It does not read addresses, and it would repeat errors too. Each side of it still has its own 100 m cable limit.';
    if (dev === 'hub')
        return 'Watch the strip under the banner. On a hub every PC receives every frame, which is why anyone plugged in can sniff the traffic.';
    if (dev === 'br')
        return 'A bridge learns only from the source of a frame. Send PC B → PC D first so it learns PC B is on segment 1, then send PC A → PC B and watch it stay on that side.';
    if (risk)
        return sec ? 'Port security limits how many MAC addresses a port may learn. Breaking the limit shuts the port down.' : 'Real switches hold thousands of entries. This one holds ' + CAP + ' so the attack is quick to watch.';
    return 'Send PC A → PC C, then PC C → PC A. The first is flooded, but the reply goes out of one port only, because the switch learned PC A from the first frame.';
}
/* ---------- draw the static map for the current device ---------- */
function drawMap(): any {
    LY = layout();
    var g: any = $('rings');
    g.innerHTML = '';
    LY.rings.forEach(function (r?: any): any { var e: any = sv('g', { 'class': 'rg ' + r.o }, g); sv('rect', { x: r.x, y: r.y, width: r.w, height: r.h, rx: 26 }, e); var t: any = sv('text', { x: r.x + 16, y: r.y + 26 }, e); t.textContent = r.t; });
    var dc: any = $('deco');
    dc.innerHTML = '';
    if (dev === 'rep') {
        var A: any = LY.nodes.A, C: any = LY.nodes.C, y: any = 400, lim: any = A.x + (C.x - A.x) * 100 / 180, rg: any = sv('g', { 'class': 'ruler' }, dc);
        sv('line', { x1: A.x, y1: y, x2: C.x, y2: y }, rg);
        [[A.x, '0 m'], [LY.nodes.R.x, '90 m'], [C.x, '180 m']].forEach(function (q?: any): any { sv('line', { x1: q[0], y1: y - 8, x2: q[0], y2: y + 8 }, rg); var t: any = sv('text', { x: q[0], y: y + 28 }, rg); t.textContent = q[1]; });
        sv('line', { 'class': 'lim', x1: lim, y1: 200, x2: lim, y2: y + 8 }, rg);
        var lt: any = sv('text', { 'class': 'lt', x: lim, y: y + 48 }, rg);
        lt.textContent = 'About 100 m: the limit for one cable';
        var tw: any = sv('text', { x: 600, y: 150 }, rg);
        tw.textContent = 'One long twisted-pair run, split by a repeater';
    }
    var lg: any = $('links');
    lg.innerHTML = '';
    dom.links = [];
    LY.links.forEach(function (l?: any): any { var a: any = LY.nodes[l[0]], b: any = LY.nodes[l[1]]; dom.links.push({ a: l[0], b: l[1], e: sv('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, 'class': 'lk' }, lg) }); });
    /* port numbers beside the device */
    Object.keys(LY.ports).forEach(function (k?: any): any {
        var X: any = LY.nodes.X, N: any = LY.nodes[k], f: any = k === 'H1' || k === 'H2' ? .3 : (k === 'E' ? .42 : .2);
        var t: any = sv('text', { 'class': 'plab', x: X.x + (N.x - X.x) * f, y: X.y + (N.y - X.y) * f - (k === 'E' ? 0 : 12) }, dc);
        t.textContent = 'P' + LY.ports[k];
    });
    var ng: any = $('nodes');
    ng.innerHTML = '';
    Object.keys(LY.nodes).forEach(function (id?: any): any {
        var n: any = LY.nodes[id], e: any = sv('g', { transform: 'translate(' + n.x + ' ' + n.y + ') scale(' + K + ')' }, ng);
        e.innerHTML = '<circle class="ring" r="22"/><circle class="body" r="22"/>' + '<g class="node-icon" transform="scale(0.72)">' + IC[n.ic] + '</g>' + '<text class="nname" y="38"></text>';
        e.querySelector('text').textContent = id === 'X' ? DEVN[dev] : NAME[id];
        if (MAC[id]) {
            var t: any = sv('text', { 'class': 'naddr', y: 52 }, e);
            t.textContent = (id === 'E' ? 'NIC in promiscuous mode' : 'MAC ' + MAC[id]);
        }
        n.e = e;
    });
}
/* ---------- build a run ---------- */
function build(): any {
    drawMap();
    R = simulate();
    R.out = outcome(R);
    tEnd = R.end + 800;
    R.bubs.forEach(function (b?: any): any { if (b.t1 === 1e12)
        tEnd = Math.max(tEnd, b.t0 + 600); });
    var pg: any = $('pks');
    pg.innerHTML = '';
    R.moves.forEach(function (m?: any): any {
        var e: any = sv('g', { 'class': 'pk' }, pg), w: any = 16 + m.lab.length * 7.6;
        m.w = w;
        sv('rect', { x: -w / 2, y: -12, width: w, height: 24, rx: 8 }, e);
        var t: any = sv('text', {}, e);
        t.textContent = m.lab;
        var b: any = sv('g', { 'class': 'bdg', transform: 'translate(' + (w / 2) + ' -11)' }, e);
        sv('circle', { r: 8 }, b);
        var bt: any = sv('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central' }, b);
        bt.textContent = '✕';
        e.style.display = 'none';
        m.e = e;
    });
    $('bubs').innerHTML = '';
    R.bubs.forEach(function (b?: any): any { b.e = sv('g', { 'class': 'bub ' + b.kind }, $('bubs')); b.r = sv('rect', { y: -14, height: 28, rx: 14 }, b.e); b.t = sv('text', { y: 1 }, b.e); b.t.textContent = b.txt; b.w = Math.max(110, b.txt.length * 6.9 + 28); b.r.setAttribute('x', -b.w / 2); b.r.setAttribute('width', b.w); b.e.style.display = 'none'; });
    /* who-saw strip */
    var r: any = $('route');
    r.innerHTML = '';
    dom.who = {};
    var who: any = dev === 'rep' ? ['A', 'C'] : ['A', 'B', 'C', 'D'].concat(LY.nodes.E ? ['E'] : []);
    who.forEach(function (n?: any): any { var c: any = document.createElement('span'); c.className = 'cv'; r.appendChild(c); dom.who[n] = c; });
    $('wcap').textContent = send === 'two' ? 'WHO SAW PC A’S FRAME' : 'WHO SAW THE FRAME';
    $('tip').textContent = tipText();
    var sl: any = SENDS.filter(function (s?: any): any { return s[0] === send; })[0][1];
    $('cc').textContent = (DEVN[dev] + ' · ' + sl + ' · ' + ({ rep: '180 M OF CABLE', hub: 'ONE SHARED LINK', br: 'TWO SEGMENTS', sw: 'ONE LINK PER PORT' } as any)[dev]).toUpperCase();
    $('map').setAttribute('aria-label', DEVN[dev] + ' joining ' + who.map(function (n?: any): any { return NAME[n]; }).join(', '));
    dom.hd = '';
    dom.tb = '';
    dom.who0 = '';
}
/* ---------- per-frame render ---------- */
function render(now?: any): any {
    var hot: any = {}, active: any = {}, dead: any = {}, sig: any = null;
    R.moves.forEach(function (m?: any): any {
        var A: any = LY.nodes[m.a], B: any = LY.nodes[m.b], f: any = (now - m.t0) / m.dur, e: any = m.e;
        if (now >= m.t0 + m.dur && now < m.t0 + m.dur + 420 && !m.dead)
            hot[m.b] = 1;
        var key: any = m.a + '-' + m.b;
        if (f < 0 || (f > 1 && !m.dead) || (m.dead && now > m.t0 + m.dur * m.stop + 1100)) {
            e.style.display = 'none';
            return;
        }
        var g: any = Math.min(f, m.stop), x: any, y: any;
        g = m.stop < 1 ? Math.min(g, m.stop) : g;
        var gg: any = ease(Math.min(1, g / m.stop)) * m.stop;
        x = A.x + (B.x - A.x) * gg;
        y = A.y + (B.y - A.y) * gg;
        var isDead: any = m.dead && f >= m.stop;
        if (isDead)
            dead[key] = 1;
        else
            active[key] = 1;
        if (m.sig) {
            sig = Math.round(100 - 55 * Math.min(1, f));
            e.style.opacity = (.35 + .65 * sig / 100).toFixed(2);
        }
        e.setAttribute('class', 'pk' + (m.cls ? ' ' + m.cls : '') + (isDead ? ' dead' : ''));
        e.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + (y - 34 * K).toFixed(1) + ') scale(' + K + ')');
        e.style.display = '';
    });
    dom.links.forEach(function (l?: any): any {
        var k1: any = l.a + '-' + l.b, k2: any = l.b + '-' + l.a, c: any = 'lk';
        if (dead[k1] || dead[k2])
            c += ' dead';
        else if (active[k1] || active[k2])
            c += ' on';
        if (l.a === 'E' && R.flags.shut && now >= shutT())
            c = 'lk shut';
        l.e.setAttribute('class', c);
    });
    Object.keys(LY.nodes).forEach(function (id?: any): any { var n: any = LY.nodes[id]; n.e.setAttribute('class', 'nd ' + n.k + (hot[id] ? ' hot' : '') + (id === 'E' && R.flags.shut && now >= shutT() ? ' shut' : '')); });
    /* bubbles */
    var used: any = [];
    R.bubs.forEach(function (b?: any): any {
        if (now < b.t0 || now > b.t1) {
            b.e.style.display = 'none';
            return;
        }
        var p: any = LY.nodes[b.a], bw: any = b.w * K, below: any = b.a === 'E' || (dev === 'rep' && b.a === 'R'), bx: any = Math.max(bw / 2 + 8, Math.min(1200 - bw / 2 - 8, p.x)), by: any = below ? p.y + (b.a === 'E' ? -80 : 72) * K : p.y - 80 * K;
        if (b.a === 'E')
            by = p.y - 62 * K;
        used.forEach(function (u?: any): any { if (Math.abs(u[0] - bx) < (u[2] + bw) / 2 && Math.abs(u[1] - by) < 34 * K)
            by = u[1] - 36 * K; });
        by = Math.max(22, by);
        used.push([bx, by, bw]);
        b.e.setAttribute('transform', 'translate(' + bx.toFixed(1) + ' ' + by.toFixed(1) + ') scale(' + K + ')');
        b.e.style.display = '';
    });
    /* who saw it */
    var st: any = {}, snd: any = send === 'two' ? 'A' : (fr(send) || {}).s;
    R.seen.forEach(function (q?: any): any { if (q.t <= now)
        st[q.n] = q.st; });
    var hw: any = '';
    Object.keys(dom.who).forEach(function (n?: any): any { var s: any = n === snd ? (st[n] === 'lost' ? 'lost' : 'snd') : st[n] || 'none'; hw += n + s; });
    if (hw !== dom.who0) {
        dom.who0 = hw;
        Object.keys(dom.who).forEach(function (n?: any): any {
            var c: any = dom.who[n], s: any = n === snd ? (st[n] === 'lost' ? 'lost' : 'snd') : st[n] || 'none';
            var M: any = ({ snd: ['cv snd', 'sender'], ok: ['cv ok', 'accepted'], ign: ['cv cur', 'saw it, ignored'], cap: ['cv bad', 'captured a copy'], lost: ['cv bad', 'frame lost, resending'], none: ['cv', 'never saw it'] } as any)[s];
            c.className = M[0];
            c.textContent = NAME[n] + ' · ' + M[1];
        });
    }
    /* inspector */
    var inf: any = null;
    R.info.forEach(function (q?: any): any { if (q.t <= now)
        inf = q; });
    var f0: any = send === 'two' ? { s: 'A', d: 'C' } : fr(send);
    if (inf && inf.f && inf.f.s === 'E')
        f0 = { s: 'E', d: '*' };
    var works: any = dev === 'rep' || dev === 'hub' ? 'Signals' : 'Frames and MAC addresses';
    var link: any = ({ rep: 'Signal passed along both ways', hub: 'Half duplex: one shared link', br: 'Half duplex inside each segment', sw: 'Full duplex: own link per port' } as any)[dev];
    var dname: any = f0.s === 'E' ? 'Fake addresses' : (NAME[f0.s] + ' → ' + (f0.d === '*' ? 'everyone (broadcast)' : NAME[f0.d]));
    var fl: any = [['FRAME', dname, '', 'w2'], ['SOURCE MAC', f0.s === 'E' ? 'many, all fake' : MAC[f0.s]], ['DESTINATION MAC', f0.d === '*' ? 'FF:FF:FF:FF:FF:FF' : MAC[f0.d]], [(dev === 'rep' ? 'REPEATER' : DEVN[dev].toUpperCase()) + ' WORKS WITH', works, '', 'w2'], ['DECISION', inf ? inf.dec : 'Waiting for the frame', inf ? inf.cls : '', 'w2'], ['LINK', link, dev === 'sw' ? 'ok' : '', 'w2']], h: any = '';
    fl.forEach(function (q?: any): any { h += '<div class="hc' + (q[2] ? ' ' + q[2] : '') + (q[3] ? ' ' + q[3] : '') + '"><span>' + q[0] + '</span><b>' + q[1] + '</b></div>'; });
    if (h !== dom.hd) {
        $('hd').innerHTML = h;
        dom.hd = h;
    }
    $('hp').textContent = now < R.start - 100 && dev === 'sw' && risk ? 'ATTACK' : now >= R.end ? 'DONE' : now < 500 ? 'READY' : 'IN FLIGHT';
    /* table or signal card */
    table(now, sig);
    if (!ended && now >= tEnd) {
        ended = true;
        ban(R.out[0], R.out[1], R.out[2]);
        if (!demo)
            credit();
    }
}
function shutT(): any { var t: any = 1e12; R.bubs.forEach(function (b?: any): any { if (b.txt.indexOf('shut down') > -1)
    t = b.t0; }); return t; }
function ease(f?: any): any { return f < .5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2; }
function table(now?: any, sig?: any): any {
    var h: any = '', tk: any = '', th: any = 'MAC TABLE', tn: any = '', sec: any = Math.floor(clock.now() / 1000);
    $('clr').style.display = (dev === 'sw' || dev === 'br') ? '' : 'none';
    if (dev === 'rep') {
        th = 'SIGNAL STRENGTH';
        var v: any = sig == null ? (now >= R.end ? 45 : 100) : sig;
        tk = v + '%';
        h = '<div class="mv">' + v + '%<small>illustrative</small></div><div class="meter' + (v < 60 ? ' low' : '') + '"><i style="width:' + v + '%"></i></div>';
        tn = 'The signal fades along each 90 m stretch. The repeater rebuilds it at the halfway point. Without it, 180 m is past the limit and the frame would arrive too distorted to read.';
    }
    else if (dev === 'hub') {
        tk = 'NONE';
        h = '<div class="tbl"><div class="em">A hub has no MAC table. It works with signals, not addresses, so it repeats every frame out of every other port.</div></div>';
    }
    else {
        var sn: any = null;
        R.snaps.forEach(function (q?: any): any { if (q.t <= now)
            sn = q; });
        var rows: any = sn ? sn.rows : TBL[dev];
        tk = DEVN[dev].toUpperCase() + ' · ' + rows.length + ' OF ' + CAP;
        h = '<div class="tbl"><div class="th"><span>MAC</span><span>DEVICE</span><span>PORT</span><span>' + (dev === 'br' ? 'SEGMENT' : 'AGE') + '</span></div>';
        if (!rows.length)
            h += '<div class="em">Empty. The ' + DEVN[dev].toLowerCase() + ' learns each address from the source of a frame it receives.</div>';
        rows.forEach(function (e?: any): any {
            var age: any = Math.max(0, Math.round((clock.now() - e.ts) / 1000));
            h += '<div class="tr' + (e.fake ? ' fk' : '') + (sn && sn.hi === e.mac && now - sn.t < 900 ? ' new' : '') + '"><span>' + e.mac + '</span><span>' + e.dev + '</span><span>' + e.port + '</span><span>' + (dev === 'br' ? 'Seg ' + e.port : age + ' s') + '</span></div>';
        });
        h += '</div>';
        tn = dev === 'sw' ? 'Entries expire after a period of silence, five minutes by default on Cisco switches. Real switches hold thousands; this one holds ' + CAP + '.' : 'The bridge port shows which segment each device is on.';
    }
    $('th').textContent = th;
    $('tk').textContent = tk;
    if (h !== dom.tb) {
        $('tb').innerHTML = h;
        dom.tb = h;
    }
    if ($('tn').textContent !== tn)
        $('tn').textContent = tn;
}
function ban(t?: any, x?: any, k?: any): any { $('bt').textContent = t; $('bx').textContent = x; var i: any = $('bi'); i.textContent = k ? '!' : '✓'; i.style.background = k === 'bad' ? 'linear-gradient(135deg,#e5484f,#f58a8f)' : k === 'warn' ? 'linear-gradient(135deg,#e0a21f,#f5c96d)' : ''; }
/* ---------- tasks ---------- */
function credit(): any {
    tried[dev] = 1;
    if (tried.rep && tried.hub && tried.br && tried.sw)
        done[0] = 1;
    var real: any = TBL.sw.filter(function (e?: any): any { return !e.fake; }).map(function (e?: any): any { return e.mac; });
    if (['A', 'B', 'C', 'D'].every(function (n?: any): any { return real.indexOf(MAC[n]) > -1; }))
        done[1] = 1;
    if (send === 'two' && !risk) {
        runs['two:' + dev] = 1;
        if (runs['two:hub'] && runs['two:sw'])
            done[2] = 1;
    }
    if (dev === 'sw' && risk) {
        runs['flood:' + (sec ? 'on' : 'off')] = 1;
        if (runs['flood:on'] && runs['flood:off'])
            done[3] = 1;
    }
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
    $('g-risk').hidden = dev !== 'sw';
    $('g-sec').hidden = !(dev === 'sw' && risk);
    [].forEach.call($('c-send').children, function (b?: any): any { b.hidden = dev === 'rep' && !(b.dataset.t === 'ac' || b.dataset.t === 'ca'); });
    var on: any = { 'c-dev': dev, 'c-send': send, 'c-risk': risk ? 'on' : 'off', 'c-sec': sec ? 'on' : 'off' };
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
        else {
            var s: any = Math.floor(clock.now() / 1000);
            if (s !== lastSec) {
                lastSec = s;
                table(1e12, null);
            }
            setTimeout(function (): any { if (t === tok)
                requestAnimationFrame(f); }, 500);
        }
    };
}
function start(auto?: any): any {
    var t: any = ++tok;
    demo = !!auto;
    ended = false;
    T0 = clock.now();
    build();
    if (!demo && (dev === 'sw' || dev === 'br'))
        TBL[dev] = cloneT(R.W); /* a real send teaches the device */
    upd();
    ban(demo ? 'Preview' : 'Sending', demo ? 'Press Send to run it. Only a real send teaches the switch and counts toward your tasks.' : 'Watch where the frame goes and which NICs keep it.');
    requestAnimationFrame(loop(t));
}
function idle(): any { start(true); }
function chip(box?: any, t?: any, l?: any, c?: any, fn?: any): any { var b: any = document.createElement('button'); b.className = 'chip'; b.dataset.t = t; b.style.setProperty('--c', c); b.innerHTML = '<i></i>' + l; b.onclick = fn; $(box).appendChild(b); }
[['rep', 'Repeater', '#94a3b8'], ['hub', 'Hub', '#f0b84a'], ['br', 'Bridge', '#13c99a'], ['sw', 'Switch', '#1764ed']].forEach(function (x?: any): any { chip('c-dev', x[0], x[1], x[2], function (): any { dev = x[0]; if (dev === 'rep' && send !== 'ac' && send !== 'ca')
    send = 'ac'; idle(); }); });
var SC: any = { ac: '#36b8f7', ca: '#36b8f7', ab: '#aa8aff', bd: '#aa8aff', db: '#aa8aff', bc: '#f0b84a', two: '#ec6fa9' };
SENDS.forEach(function (x?: any): any { chip('c-send', x[0], x[1], SC[x[0]], function (): any { send = x[0]; idle(); }); });
[['off', 'Off', '#94a3b8'], ['on', 'MAC flooding', '#f87171']].forEach(function (x?: any): any { chip('c-risk', x[0], x[1], x[2], function (): any { risk = x[0] === 'on'; idle(); }); });
[['off', 'Off', '#f87171'], ['on', 'On', '#34d399']].forEach(function (x?: any): any { chip('c-sec', x[0], x[1], x[2], function (): any { sec = x[0] === 'on'; idle(); }); });
$('clr').onclick = function (): any { if (TBL[dev])
    TBL[dev] = []; idle(); };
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

export default function VisualizeScreen({ topicId = "3-4", continueHref = "/learn/modules/networking/lesson?topic=3-4&stage=game", tracker = { label: "NETWORKING · MODULE 03 · TOPIC 3.4", exitHref: "/learn/modules/networking#module-3", xp: 40 } }: { topicId?: string; continueHref?: string; tracker?: { label: string; exitHref: string; xp: number } }) {
  const [tasksComplete, setTasksComplete] = useState(false);
  const mount = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = mount.current;
    if (!root) return;
    root.innerHTML = SIMULATION_MARKUP;
    return mountSimulation(root, setTasksComplete);
  }, []);
  return <div className="vz34-page">
    <StepTracker current="visualize" topicSlug={topicId} progressPct={40} {...tracker} />
    <div className="vz34-sim" ref={mount} />
    <footer className="vz34-footer">
      <Link className="btn" href={"/learn/modules/networking/lesson?topic=" + topicId + "&stage=concept"}><Icon name="ic-arrow-l" size={14} /> Back to Concept</Link>
      <StageContinue disabled={!tasksComplete} topicId={topicId} stage="visualize" href={continueHref} style={{ background:"linear-gradient(120deg,#1d4ed8,#38bdf8)", color:"#fff" }}>Continue to Game <Icon name="ic-arrow" size={15} /></StageContinue>
    </footer>
  </div>;
}
