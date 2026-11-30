"use client";
import { observeSimulationLog } from "../../shared/simulationFeedback";
import { PlaybackClock, mountSpeedControl } from "../../shared/playbackSpeed";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import "./visualize.css";

// Static, reviewed markup from the supplied simulation; never API/user HTML.
const SIMULATION_MARKUP = "<main class=\"app\">\n <section class=\"left\">\n  <div class=\"heading\"><div class=\"eye\">VISUALIZATION · TOPIC 6.4</div><h1>Open, closed and filtered ports</h1>\n   <p class=\"sub\">Scan a server, read how each port answers, then shrink the attack surface with four fixes and scan again.</p></div>\n  <div class=\"sim\">\n   <div class=\"top\"><span class=\"network-ready\"><i></i>Ready</span><div class=\"pill\" id=\"cc\"></div><button class=\"rp\" id=\"rp\">↻ &nbsp;RESET</button></div>\n   <div class=\"controlbar\">\n    <div class=\"controlgroup\"><span class=\"lb\">SCAN FROM</span><div class=\"chips\" id=\"sc\"></div></div>\n    <div class=\"controlgroup\"><span class=\"lb\">FIXES</span><div class=\"chips\" id=\"fc\"></div></div>\n    <div class=\"controlgroup\"><span class=\"lb\">TAP A PORT TO PROBE IT</span></div>\n   </div>\n   <div class=\"mapbox\"><div class=\"netwrap\">\n    <svg id=\"map\" viewBox=\"0 0 960 445\" role=\"group\" aria-label=\"A scanner on the left probes six ports on a server on the right, through a firewall in the middle.\">\n     <g id=\"lay\"></g><g id=\"doors\"></g><g id=\"nodes\"></g><g id=\"mgl\"></g>\n    </svg>\n   </div></div>\n   <div class=\"legend\" aria-hidden=\"true\"><span><i style=\"background:#fff1bd;border-color:#f3b72e\"></i>SYN probe</span><span><i style=\"background:#d9fbef;border-color:#16b98c\"></i>SYN-ACK: open</span><span><i style=\"background:#ffe9e0;border-color:#ef7a4a\"></i>RST: closed</span><span><i style=\"background:#eceff6;border-color:#8e9bb8;border-style:dashed\"></i>No reply: filtered</span></div>\n   <div class=\"ban\" role=\"status\" aria-live=\"polite\"><i>✓</i><div><b id=\"bt\"></b><span id=\"bx\"></span></div></div>\n   <div class=\"stepsrow\">\n    <div class=\"st\" id=\"s1\"><div class=\"ck\">✓</div><b>1. Scan the server</b></div>\n    <div class=\"st\" id=\"s2\"><div class=\"ck\">✓</div><b>2. Check a port</b></div>\n    <div class=\"st\" id=\"s3\"><div class=\"ck\">✓</div><b>3. Close what is not needed</b></div>\n    <div class=\"st\" id=\"s4\"><div class=\"ck\">✓</div><b>4. Deny by default</b></div>\n    <div class=\"st\" id=\"s5\"><div class=\"ck\">✓</div><b>5. Harden and rescan</b></div>\n   </div>\n   <div class=\"tip\"><b>TIP</b><span id=\"tip\"></span></div>\n  </div>\n </section>\n <aside class=\"right\" aria-label=\"Packet and NAT details\">\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>PORT INSPECTOR</b><span class=\"hop\" id=\"hp\"></span></div><div class=\"hdr\" id=\"hd\"></div></section>\n  <section class=\"sidecard dk\"><div class=\"sidehead\"><b>ON THE SERVER</b></div><div class=\"term\" id=\"tm\"></div><div class=\"tnote\">Amber: reachable from the network. Green: this machine only.</div></section>\n </aside>\n \n<p class=\"task-status\" id=\"task-status\" role=\"status\"></p></main>";

// Adapted from Networking_6_3_viz.html. This imperative SVG engine owns only
// its mount subtree; React owns the lesson chrome and server-backed progress.
function mountSimulation(root: HTMLDivElement) {
  const clock = new PlaybackClock();
  mountSpeedControl(root.querySelector(".controlbar")!, clock);
  const top = root.querySelector<HTMLElement>(".top")!;
  const actions = document.createElement("div");
  actions.className = "top-actions";
  const scan = document.createElement("button");
  scan.type = "button";
  scan.className = "continue";
  scan.id = "sd";
  scan.textContent = "SEND";
  actions.append(scan);
  const replay = root.querySelector<HTMLButtonElement>("#rp")!;
  replay.textContent = "REPLAY";
  actions.prepend(replay);
  top.append(actions);
  const sidebar = root.querySelector<HTMLElement>(".right")!;
  const details = document.createElement("section");
  details.className = "sidecard simulation-events";
  for (const selector of [".ban", ".tip"]) {
    const element = root.querySelector(selector);
    if (element) details.appendChild(element);
  }
  sidebar.append(details);
  root.querySelector(".sim")!.appendChild(root.querySelector(".task-status")!);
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
const PORTS: any = [{ p: 22, n: 'SSH', prog: 'sshd', unused: 0, local: 0 }, { p: 23, n: 'Telnet', prog: 'telnetd', unused: 1, local: 0 }, { p: 80, n: 'HTTP', prog: 'nginx', unused: 0, local: 0 }, { p: 443, n: 'HTTPS', prog: 'nginx', unused: 0, local: 0 }, { p: 3306, n: 'MySQL', prog: 'mysqld', unused: 0, local: 1 }, { p: 8080, n: 'No service', prog: null, unused: 0, local: 0 }];
const SC: any = [90, 220], WX: any = 317, TX: any = 545, RT: any = 34, R: any = 34, rowY: any = (k?: any) => 108 + k * 52;
const FIX: any = [['off', 'Turn off unused', '#16b98c'], ['local', 'Listen locally', '#ef8a2a'], ['deny', 'Deny by default', '#7b52e6'], ['hard', 'Harden', '#1764ed']];
const TIPS: any = ['Press Scan server to see how the server looks from outside.', 'Tap a port to probe it and read its details.', 'Switch on Turn off unused and Listen locally.', 'Switch on Deny by default, then scan again.', 'Switch on all four fixes, then scan again.'];
let src: any = 'net', F: any = { off: 0, local: 0, deny: 0, hard: 0 }, SEL: any = null, tok: any = 0, T0: any = 0, tEnd: any = 0, tmax: any = 0, msgs: any = [], ms: any = [], msi: any = 0, pks: any = [], res: any = {};
const done: any = [0, 0, 0, 0, 0];
const prog: any = (k?: any) => { const q: any = PORTS[k]; return q.prog && !(F.off && q.unused) ? q.prog : null; };
const bind: any = (k?: any) => prog(k) ? (F.local && PORTS[k].local ? '127.0.0.1' : '0.0.0.0') : null;
const allow: any = (k?: any) => !F.deny || PORTS[k].p === 80 || PORTS[k].p === 443 || (PORTS[k].p === 22 && src === 'office');
const stOf: any = (k?: any) => !allow(k) ? 'filtered' : bind(k) === '0.0.0.0' ? 'open' : 'closed';
const cnt: any = (s?: any) => PORTS.filter((_?: any, k?: any) => stOf(k) === s).length;
const allFix: any = () => F.off && F.local && F.deny && F.hard;
const srcName: any = () => src === 'net' ? 'the internet' : 'the office';
function sv(t?: any, a?: any, p?: any): any { const e: any = document.createElementNS(NS, t); for (const k in a)
    e.setAttribute(k, a[k]); if (p)
    p.appendChild(e); return e; }
function ban(t?: any, x?: any): any { $('bt').textContent = t; $('bx').textContent = x; }
function draw(): any {
    const L: any = $('lay'), D: any = $('doors'), N: any = $('nodes');
    sv('rect', { class: 'srv', x: 520, y: 36, width: 425, height: 369, rx: 20 }, L);
    sv('text', { class: 'zn', x: 540, y: 64 }, L).textContent = 'Linux server · 203.0.113.10';
    sv('rect', { id: 'wall', class: 'wall', x: WX - 17, y: 36, width: 34, height: 369, rx: 10 }, L);
    sv('text', { class: 'zn', x: WX, y: 26, style: 'text-anchor:middle' }, L).textContent = 'Firewall';
    sv('text', { id: 'wst', class: 'zc', x: WX, y: 424, style: 'text-anchor:middle' }, L);
    PORTS.forEach((q?: any, k?: any) => { const y: any = rowY(k), d: any = 'M' + SC[0] + ' ' + SC[1] + 'L' + WX + ' ' + y + 'L' + TX + ' ' + y; sv('path', { class: 'lk', d }, L); sv('path', { class: 'ln', d }, L); });
    const wy: any = rowY(4);
    sv('path', { class: 'lk', d: 'M' + (TX + 240) + ' ' + wy + 'L808 ' + wy }, L);
    PORTS.forEach((q?: any, k?: any) => {
        const y: any = rowY(k);
        sv('rect', { id: 'gt' + k, class: 'gate', x: WX - 17, y: y - 7, width: 34, height: 14, rx: 5 }, D);
        const T: any = sv('g', { class: 'tl', id: 't' + k, 'data-port': k, tabindex: 0, role: 'button', 'aria-label': 'Port ' + q.p + ', ' + q.n + '. Probe it.' }, D);
        sv('rect', { class: 'tile', x: TX, y: y - 23, width: 240, height: 46, rx: 12 }, T);
        sv('circle', { id: 'td' + k, class: 'dot', cx: TX + 16, cy: y, r: 5 }, T);
        sv('text', { class: 'pn', x: TX + 30, y: y - 6 }, T).textContent = q.p + '  ' + q.n;
        sv('text', { id: 'tb' + k, class: 'tb', x: TX + 30, y: y + 12 }, T);
        sv('rect', { id: 'pr' + k, class: 'pill2', x: TX + 152, y: y - 12, width: 80, height: 24, rx: 12 }, T);
        sv('text', { id: 'pt' + k, class: 'pt', x: TX + 192, y: y }, T);
    });
    const W: any = sv('g', {}, N);
    sv('rect', { class: 'app2', x: 808, y: wy - 23, width: 127, height: 46, rx: 12 }, W);
    sv('text', { class: 'pn', x: 871, y: wy - 6, style: 'text-anchor:middle' }, W).textContent = 'Website app';
    sv('text', { id: 'wa', class: 'tb', x: 871, y: wy + 12, style: 'text-anchor:middle' }, W);
    const S: any = sv('g', { class: 'nodeg s', id: 'n_s', transform: 'translate(' + SC[0] + ' ' + SC[1] + ')' }, N);
    sv('circle', { class: 'ring', r: R }, S);
    sv('circle', { class: 'body', r: R }, S);
    const I: any = sv('g', {}, S);
    sv('circle', { class: 'ic', cx: -4, cy: -4, r: 12 }, I);
    sv('path', { class: 'ic', d: 'M5 5L16 16' }, I);
    sv('text', { id: 'sn', class: 'nname', x: 0, y: R + 18 }, S);
    sv('text', { id: 'sip', class: 'nip', x: 0, y: R + 33 }, S);
    sv('text', { id: 'st_s', class: 'stt', x: 0, y: R + 48 }, S);
}
function mkPath(pts?: any): any { const c: any = [0]; for (let i: any = 1; i < pts.length; i++)
    c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, c, L: c[c.length - 1] }; }
function at(P?: any, s?: any): any { let i: any = 1; while (i < P.pts.length - 1 && P.c[i] < s)
    i++; const a: any = P.pts[i - 1], b: any = P.pts[i], t: any = (s - P.c[i - 1]) / (P.c[i] - P.c[i - 1] || 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
function build(): any {
    const g: any = $('mgl');
    g.innerHTML = '';
    pks = [];
    msgs.forEach((m?: any) => { const w: any = m.label.length * 7.4 + 20, e: any = sv('g', { class: 'mg ' + m.cls }, g); sv('rect', { x: -w / 2, y: -11, width: w, height: 22, rx: 7 }, e); sv('text', {}, e).textContent = m.label; pks.push(e); });
}
function plan(list?: any): any {
    const full: any = list.length === PORTS.length, gap: any = full ? 420 : 0;
    msgs = [];
    ms = [];
    res = {};
    msi = 0;
    let tm: any = 0;
    list.forEach((k?: any, j?: any) => {
        const y: any = rowY(k), P: any = mkPath([SC, [WX, y], [TX + 34, y]]), st: any = stOf(k), ts: any = j * gap, d: any = Math.max(700, (P.L - 2 * RT) * 2.2);
        if (st === 'filtered') {
            const cut: any = P.c[1], dc: any = Math.max(300, (cut - RT) * 2.2);
            msgs.push({ label: 'SYN', cls: 'rq', P, t0: ts, d: dc, rev: 0, cut, k });
            res[k] = { t: ts + dc + 800, st };
            tm = Math.max(tm, ts + dc + 800);
        }
        else {
            const t1: any = ts + d + 250;
            msgs.push({ label: 'SYN', cls: 'rq', P, t0: ts, d, rev: 0, k });
            msgs.push({ label: st === 'open' ? 'SYN-ACK' : 'RST', cls: st === 'open' ? 'rp' : 'rs', P, t0: t1, d, rev: 1, k });
            res[k] = { t: t1 + d, st };
            tm = Math.max(tm, t1 + d);
        }
    });
    tmax = tm;
    tEnd = tm + 800;
    const j: any = (a?: any) => a.length ? a.join(', ') : 'none', g: any = (s?: any) => list.filter((k?: any) => stOf(k) === s).map((k?: any) => PORTS[k].p);
    if (full) {
        const o: any = g('open'), c: any = g('closed'), f: any = g('filtered');
        let tail: any = src === 'net' && allFix() ? 'The surface is as small as it gets here: only the public website ports answer, and they are hardened.' : src === 'net' && o.length ? 'Each open port is attack surface. Scanners like Shodan find them within days.' : f.length ? 'Silent ports are filtered: the firewall dropped the SYN.' : '';
        ms = [{ t: 0, ti: 'Scanning ' + list.length + ' ports from ' + srcName(), x: 'The scanner sends a SYN to each port. Each reply, or the lack of one, shows the port state.', dn: [] },
            { t: tm, ti: 'Scan finished', x: 'Open: ' + j(o) + '. Closed: ' + j(c) + '. Filtered: ' + j(f) + '. ' + tail, dn: allFix() ? [0, 4] : [0] }];
    }
    else {
        const k: any = list[0], q: any = PORTS[k], st: any = stOf(k);
        const T: any = ({ open: ['Open: SYN-ACK received', 'A program (' + prog(k) + ') listens on port ' + q.p + ' and the firewall let the SYN through.'], closed: ['Closed: RST received', 'Nothing accepts connections on port ' + q.p + ' from here, so the server refuses with an RST. That RST also proves the server is there.'], filtered: ['Filtered: no reply', 'The firewall dropped the SYN, so the scanner learns nothing, not even whether a program is listening.'] } as any)[st];
        ms = [{ t: 0, ti: 'Probing port ' + q.p, x: 'Sending a SYN to port ' + q.p + ' from ' + srcName() + '.', dn: [] }, { t: tm, ti: T[0], x: T[1], dn: [] }];
    }
}
function render(now?: any): any {
    const hot: any = {};
    msgs.forEach((m?: any, k?: any) => {
        const el: any = pks[k], u: any = (now - m.t0) / m.d;
        if (now >= m.t0 && u < 1) {
            const L: any = m.P.L, e: any = m.cut || L - RT, s: any = m.rev ? L - RT - (L - 2 * RT) * u : RT + (e - RT) * u, q: any = at(m.P, s);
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
            if (!m.rev) {
                if (u < .07)
                    hot.s = 1;
                if (u > .93)
                    hot[(m.cut ? 'g' : 'k') + m.k] = 1;
            }
            else {
                if (u > .93)
                    hot.s = 1;
            }
        }
        else
            el.style.display = 'none';
    });
    PORTS.forEach((q?: any, k?: any) => {
        const r: any = res[k], on: any = r && now >= r.t;
        $('pr' + k).setAttribute('class', 'pill2 ' + (on ? r.st : ''));
        const t: any = $('pt' + k);
        t.setAttribute('class', 'pt ' + (on ? r.st : ''));
        t.textContent = on ? r.st.toUpperCase() : 'NOT SCANNED';
        $('t' + k).setAttribute('class', 'tl' + (SEL === k ? ' sel' : '') + (hot['k' + k] ? ' hot' : ''));
        $('gt' + k).setAttribute('class', 'gate ' + (allow(k) ? 'ok' : 'no') + (hot['g' + k] ? ' hot' : ''));
    });
    $('n_s').setAttribute('class', 'nodeg s' + (hot.s ? ' hot' : ''));
    $('st_s').textContent = msgs.length ? (now < tmax ? 'scanning…' : 'scan complete') : '';
    while (msi < ms.length && now >= ms[msi].t) {
        const m: any = ms[msi++];
        ban(m.ti, m.x);
        m.dn.forEach((j?: any) => { done[j] = 1; });
        upd();
    }
}
const hc: any = (a?: any, b?: any, c?: any) => '<div class="hc' + (c ? ' ' + c : '') + '"><span>' + a + '</span><b>' + b + '</b></div>';
const fw: any = (k?: any) => { const p: any = PORTS[k].p; return !F.deny ? 'No rules: all traffic allowed' : p === 22 ? 'Allowed from the office only' : p === 80 || p === 443 ? 'Allowed from anywhere' : 'Blocked (default deny)'; };
function insp(): any {
    let h: any, tag: any;
    if (SEL === null) {
        tag = 'OVERVIEW';
        h = hc('Seen from', src === 'net' ? 'the internet · 203.0.113.50' : 'the office · 10.0.0.15') + hc('Open (answers)', cnt('open') + ' of 6') + hc('Closed (RST)', cnt('closed')) + hc('Filtered (silent)', cnt('filtered')) + hc('Open and not hardened', F.hard ? 0 : cnt('open'));
    }
    else {
        const q: any = PORTS[SEL], st: any = stOf(SEL);
        tag = 'PORT ' + q.p;
        h = hc('Service', q.n) + hc('Program listening', prog(SEL) || 'none') + hc('Bind address', bind(SEL) || 'none') + hc('Firewall rule', fw(SEL)) + hc('Reply to a SYN', ({ open: 'SYN-ACK · open', closed: 'RST · closed', filtered: 'No reply · filtered' } as any)[st], st === 'open' ? 'ok' : '');
        if (prog(SEL))
            h += hc('Hardening', F.hard ? 'Patched, keys or TLS, logged' : 'Not hardened');
    }
    $('hd').innerHTML = h;
    $('hp').textContent = tag;
}
function ss(): any {
    let h: any = '<span class="c">$ sudo ss -tulnp</span>\n<span class="c">Netid State  Local Address:Port</span>\n';
    PORTS.forEach((q?: any, k?: any) => { const b: any = bind(k); if (b)
        h += '<span class="' + (b === '0.0.0.0' ? 'am' : 'gr') + '">' + ('tcp  LISTEN ' + (b + ':' + q.p).padEnd(16)) + '</span><u>' + prog(k) + '</u>\n'; });
    $('tm').innerHTML = h + '<span class="gr">udp  UNCONN 127.0.0.53%lo:53</span> <u>resolved</u>';
}
function paint(): any {
    PORTS.forEach((q?: any, k?: any) => {
        const b: any = bind(k), tb: any = $('tb' + k);
        $('td' + k).setAttribute('class', 'dot' + (b ? ' on' : ''));
        tb.textContent = b ? 'bind ' + b : (q.prog ? 'service off' : 'no program');
        tb.setAttribute('class', 'tb ' + (b === '0.0.0.0' ? 'am' : b ? 'gr' : ''));
    });
    $('wall').setAttribute('class', 'wall' + (F.deny ? ' on' : ''));
    $('wst').textContent = F.deny ? 'default deny' : 'allow all';
    $('sn').textContent = src === 'net' ? 'Internet scanner' : 'Office admin PC';
    $('sip').textContent = src === 'net' ? '203.0.113.50' : '10.0.0.15';
    $('wa').textContent = 'uses ' + (F.local ? '127.0.0.1' : '0.0.0.0');
    $('cc').textContent = 'OPEN TO THIS SCAN ' + cnt('open') + ' / 6 · UNHARDENED ' + (F.hard ? 0 : cnt('open'));
    [].forEach.call($('sc').children, (b?: any) => { const o: any = b.dataset.s === src; b.classList.toggle('on', o); b.setAttribute('aria-pressed', o); });
    [].forEach.call($('fc').children, (b?: any) => { const o: any = !!F[b.dataset.f]; b.classList.toggle('on', o); b.setAttribute('aria-pressed', o); });
    insp();
    ss();
    upd();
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
    $('tip').textContent = all ? 'All five tasks done. Continue to the game.' : TIPS[first];
}
function loop(t?: any): any { return function f(): any { if (t !== tok)
    return; const now: any = clock.now() - T0; render(now); if (now < tEnd + 600)
    requestAnimationFrame(f); }; }
function run(list?: any): any { const t: any = ++tok; plan(list); build(); T0 = clock.now(); requestAnimationFrame(loop(t)); }
function stopRun(): any { tok++; msgs = []; ms = []; msi = 0; res = {}; build(); render(0); }
const FTXT: any = { off: ['Telnet stopped', 'Nothing unused is listening now. A port with no listener cannot be attacked, and it answers RST.'], local: ['MySQL listens on 127.0.0.1', 'The website on this server still reaches the database, but nobody else can.'], deny: ['Default deny is on', 'The firewall blocks everything except 80, 443 and SSH from the office. Blocked ports go silent.'], hard: ['Open services hardened', 'Patched, encrypted, key logins and logging. They stay reachable, but are much harder to break.'] };
function fix(f?: any): any {
    F[f] ^= 1;
    stopRun();
    paint();
    if (F[f])
        ban(FTXT[f][0], FTXT[f][1] + ' Scan again to see the difference.');
    else
        ban(FTXT[f][0].split(' ')[0] + ' fix removed', 'Scan again to see how the server looks now.');
    if (F.off && F.local)
        done[2] = 1;
    if (F.deny)
        done[3] = 1;
    upd();
}
function pick(e?: any): any { const t: any = e.target.closest && e.target.closest('[data-port]'); if (!t)
    return; SEL = +t.dataset.port; done[1] = 1; paint(); run([SEL]); }
$('doors').onclick = pick;
$('doors').onkeydown = (e?: any) => { if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    pick(e);
} };
[['net', 'Internet'], ['office', 'Office']].forEach((x?: any) => { const b: any = document.createElement('button'); b.className = 'chip'; b.dataset.s = x[0]; b.textContent = x[1]; b.onclick = () => { src = x[0]; stopRun(); paint(); ban('Scanning from ' + srcName(), x[0] === 'office' ? 'The office is a named source: with default deny on, SSH is open to it and nothing else changes.' : 'Anyone on the internet can send probes. Assume everything exposed will be found.'); }; $('sc').appendChild(b); });
FIX.forEach((x?: any) => { const b: any = document.createElement('button'); b.className = 'chip'; b.dataset.f = x[0]; b.style.setProperty('--c', x[2]); b.innerHTML = '<i></i>' + x[1]; b.onclick = () => fix(x[0]); $('fc').appendChild(b); });
$('sd').onclick = () => run(PORTS.map((_?: any, k?: any) => k));
$('rp').onclick = () => run(PORTS.map((_?: any, k?: any) => k));
draw();
build();
render(0);
paint();
ban('Ready', 'A scanner on the internet is about to probe this server. Press Scan server to see which ports answer.');

  return () => {
    stopLog();
    disposed = true;
    tok++;
    frames.forEach(id => window.cancelAnimationFrame(id));
    timers.forEach(id => window.clearTimeout(id));
    root.replaceChildren();
  };
}

export default function VisualizeScreen({ topicId = "6-3", continueHref = "/learn/modules/networking/lesson?topic=6-3&stage=game", tracker = { label: "NETWORKING · MODULE 06 · TOPIC 6.3", exitHref: "/learn/modules/networking#module-6", xp: 40 } }: { topicId?: string; continueHref?: string; tracker?: { label: string; exitHref: string; xp: number } }) {
  const mount = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = mount.current;
    if (!root) return;
    root.innerHTML = SIMULATION_MARKUP;
    return mountSimulation(root);
  }, []);
  return <div className="vz64-page">
    <StepTracker current="visualize" topicSlug={topicId} progressPct={40} {...tracker} />
    <div className="vz64-sim" ref={mount} />
    <footer className="vz64-footer">
      <Link className="btn" href={"/learn/modules/networking/lesson?topic=" + topicId + "&stage=concept"}><Icon name="ic-arrow-l" size={14} /> Back to Concept</Link>
      <StageContinue topicId={topicId} stage="visualize" href={continueHref} style={{ background:"linear-gradient(120deg,#1d4ed8,#38bdf8)", color:"#fff" }}>Continue to Game <Icon name="ic-arrow" size={15} /></StageContinue>
    </footer>
  </div>;
}
