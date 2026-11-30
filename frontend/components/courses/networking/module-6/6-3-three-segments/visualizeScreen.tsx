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
const SIMULATION_MARKUP = "<main class=\"app\">\n <section class=\"left\">\n  <div class=\"heading\"><div class=\"eye\">VISUALIZATION · TOPIC 6.3</div><h1>Three segments before any data</h1>\n   <p class=\"sub\">Time runs down the page. Run a scenario and watch each segment cross between client and server, with its flags, sequence number and acknowledgement number, while both sides move through their connection states. Then lose a SYN, knock on a closed port, scan, forge, and close.</p></div>\n  <div class=\"sim\">\n   <div class=\"top\"><span class=\"network-ready\"><i></i>Ready</span><div class=\"pill\" id=\"cc\"></div><div class=\"top-actions\"><button type=\"button\" class=\"rp\" id=\"rp\">REPLAY</button><button type=\"button\" class=\"continue\" id=\"sd\">SEND</button></div></div>\n   <div class=\"controlbar\">\n    <div class=\"controlgroup\"><span class=\"lb\">SCENARIO</span><div class=\"chips\" id=\"c-sc\"></div></div>\n    <div class=\"controlgroup\"><span class=\"lb\">SERVER PORT</span><div class=\"chips\" id=\"c-pt\"></div></div>\n    <div class=\"controlgroup\" id=\"g-cl\" hidden><span class=\"lb\">SERVER CLOSES WITH</span><div class=\"chips\" id=\"c-cl\"></div></div>\n    <div class=\"controlgroup\" id=\"g-pr\"><span class=\"lb\">PREDICT: THE REPLY TO SYN HAS ack =</span><div class=\"chips\" id=\"c-pr\"></div></div>\n    <div class=\"controlgroup\"><span class=\"lb\">ISN</span><div class=\"chips\" id=\"c-isn\"></div></div>\n   </div>\n   <div class=\"netwrap\">\n    <svg id=\"map\" viewBox=\"0 0 1000 600\" role=\"group\" aria-label=\"A sequence diagram. The client is on the left, the server on the right, and time runs downward. Segments cross between them as sloped arrows, and coloured bars along each side show the connection state.\">\n     <g id=\"heads\"></g><g id=\"bands\"></g><g id=\"tms\"></g><g id=\"segs\"></g><g id=\"pls\"></g><g id=\"pks\"></g>\n    </svg>\n   </div>\n   <div class=\"legend\" aria-label=\"What each colour means\">\n    <span style=\"--b:#f3b72e\"><i></i>SYN</span>\n    <span style=\"--b:#5aa2f5\"><i></i>ACK</span>\n    <span style=\"--b:#13c99a\"><i></i>Data</span>\n    <span style=\"--b:#a78bfa\"><i></i>FIN</span>\n    <span style=\"--b:#ed626b\"><i></i>RST, or ✕ lost</span>\n    <span style=\"--b:#eab54b\"><i></i>Half-open state</span>\n    <span style=\"--b:#4cdbb0\"><i></i>Established</span>\n   </div>\n   <div class=\"ban\" role=\"status\" aria-live=\"polite\"><i id=\"bi\">✓</i><div><b id=\"bt\"></b><span id=\"bx\"></span></div></div>\n   <div class=\"cap\">THE SEGMENTS, IN ORDER</div>\n   <div class=\"conv\" id=\"route\"></div>\n   <div class=\"stepsrow\">\n    <div class=\"st\" id=\"s1\"><div class=\"ck\">✓</div><div><b>1. Open a connection</b><span>Connect to :443. Both sides reach ESTABLISHED.</span></div></div>\n    <div class=\"st\" id=\"s2\"><div class=\"ck\">✓</div><div><b>2. Predict the ack</b><span>Pick the reply’s ack number before you send, and get it right.</span></div></div>\n    <div class=\"st\" id=\"s3\"><div class=\"ck\">✓</div><div><b>3. Lose the SYN</b><span>Run SYN lost. Watch the client wait, then resend.</span></div></div>\n    <div class=\"st\" id=\"s4\"><div class=\"ck\">✓</div><div><b>4. Knock on a closed port</b><span>Send a SYN to :8080. Nothing listens there.</span></div></div>\n    <div class=\"st\" id=\"s5\"><div class=\"ck\">✓</div><div><b>5. Leave it half-open</b><span>Run SYN scan or Forged SYN on :443.</span></div></div>\n    <div class=\"st\" id=\"s6\"><div class=\"ck\">✓</div><div><b>6. Close and wait</b><span>Run Close. Follow both FINs to TIME-WAIT.</span></div></div>\n   </div>\n  </div>\n </section>\n <aside class=\"right\" aria-label=\"Packet and NAT details\">\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>SEGMENT HEADER</b><span class=\"hop\" id=\"hp\">READY</span></div><div class=\"hdr\" id=\"hd\"></div></section>\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>WHAT ss -tan SHOWS</b><span class=\"hop\" id=\"sk\">START</span></div><div id=\"ss\"></div>\n   <div class=\"note\">ss shortens some names: SYN-RECEIVED shows as SYN-RECV and ESTABLISHED as ESTAB.</div></section>\n  <section class=\"sidecard tipc\"><div class=\"sidehead\"><b>TIP</b></div><p id=\"tip\"></p></section>\n </aside>\n \n<p class=\"task-status\" id=\"task-status\" role=\"status\"></p></main>";

// Adapted from Networking_6_3_viz.html. This imperative SVG engine owns only
// its mount subtree; React owns the lesson chrome and server-backed progress.
function mountSimulation(root: HTMLDivElement, onTasksComplete: (complete: boolean) => void = () => {}) {
  const clock = new PlaybackClock();
  mountSpeedControl(root.querySelector(".controlbar")!, clock);
  // Keep controls, diagram and tasks on the lesson side. Read-only details live beside it.
  const sidebar = root.querySelector<HTMLElement>(".right")!;
  const details = document.createElement("section");
  details.className = "sidecard simulation-events";
  for (const selector of [".ban", ".cap", ".conv"]) {
    const element = root.querySelector(selector);
    if (element) details.appendChild(element);
  }
  sidebar.append(details);
  root.querySelector(".sim")!.appendChild(root.querySelector(".task-status")!);
  sidebar.setAttribute("aria-label", "Segment inspector and connection details");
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
/* playback speed: 1 = normal, lower = slower */
const SPEED: any = 1;
const D: any = 1600, XC: any = 250, XS: any = 750, Y0: any = 150, K: any = 0.042, yt: any = (t?: any) => Y0 + t * K;
const CIP: any = '198.51.100.20', SIP: any = '203.0.113.5', FIP: any = '192.0.2.99';
const ST: any = { 'LISTEN': 'listen', 'SYN-SENT': 'half', 'SYN-RECEIVED': 'half', 'ESTABLISHED': 'est', 'FIN-WAIT-1': 'close', 'FIN-WAIT-2': 'close', 'CLOSE-WAIT': 'close', 'LAST-ACK': 'close', 'TIME-WAIT': 'tw', 'CLOSED': 'dead' };
const SS: any = { 'LISTEN': 'LISTEN', 'SYN-SENT': 'SYN-SENT', 'SYN-RECEIVED': 'SYN-RECV', 'ESTABLISHED': 'ESTAB', 'FIN-WAIT-1': 'FIN-WAIT-1', 'FIN-WAIT-2': 'FIN-WAIT-2', 'CLOSE-WAIT': 'CLOSE-WAIT', 'LAST-ACK': 'LAST-ACK', 'TIME-WAIT': 'TIME-WAIT' };
const SCN: any = [['connect', 'Connect'], ['lost', 'SYN lost'], ['scan', 'SYN scan'], ['forged', 'Forged SYN'], ['close', 'Close']];
const TIPS: any = ['Choose Connect and port :443, then press Send. Watch both sides reach ESTABLISHED.',
    'Before you send, pick the ack number you expect in the server’s reply. Hint: a SYN counts as one byte.',
    'Choose SYN lost and send. The client cannot tell a lost SYN from a slow one, so it waits for its timer.',
    'Switch SERVER PORT to :8080 and send any scenario except Close. What comes back instead of SYN-ACK?',
    'Back on :443, run SYN scan or Forged SYN. The server sends SYN-ACK, but no final ACK ever arrives.',
    'Choose Close and send. Try both 4 segments and 3 segments.'];
/* ---------- state ---------- */
let sc: any = 'connect', open: any = true, clMode: any = 4, pred: any = null, X: any = 0, Yn: any = 0;
let tok: any = 0, T0: any = 0, R: any = null, last: any = false, lastH: any = '', lastJ: any = null, lastS: any = '';
const done: any = [0, 0, 0, 0, 0, 0];
const A: any = (a?: any, b?: any) => (a + b) >>> 0;
function rnd(): any { return Math.floor(Math.random() * 4294967296) >>> 0; }
function reroll(): any { X = rnd(); Yn = rnd(); }
reroll();
const pt: any = () => open ? 443 : 8080;
function laneC(): any { return sc === 'scan' ? { k: 'k', n: 'Scanner (with permission)', a: CIP + ':51514' } : sc === 'forged' ? { k: 'a', n: 'Attacker, forging its source', a: FIP + ':40112 (fake)' } : { k: 'c', n: 'Client', a: CIP + ':51514' }; }
/* ---------- scenario ---------- */
function build(): any {
    const x: any = X, y: any = Yn, o: any = open, p: any = pt(), L: any = laneC(), csock: any = L.a.replace(' (fake)', ''), ssock: any = SIP + ':' + p;
    R = { segs: [], sts: [], tms: [], gaps: [], ev: [], ei: 0, end: 0, out: null, cur: null, credit: [], reply: null, lane: L };
    const seg: any = (side?: any, t0?: any, name?: any, flags?: any, seq?: any, ack?: any, o2?: any) => {
        o2 = o2 || {};
        const s: any = Object.assign({ side, t0, t1: t0 + D, name, flags, seq, ack, len: 0, cls: 'syn', sym: {},
            from: side === 'c' ? csock : ssock, to: side === 'c' ? ssock : csock }, o2);
        R.segs.push(s);
        return s;
    };
    const st: any = (side?: any, t?: any, name?: any, kind?: any, sub?: any) => R.sts.push({ side, t, name, kind: kind || ST[name] || 'note', sub });
    const tm: any = (side?: any, t0?: any, t1?: any, txt?: any) => R.tms.push({ side, t0, t1, txt });
    const bn: any = (t?: any, a?: any, b?: any, k?: any) => R.ev.push({ t, f: () => ban(a, b, k) });
    const synSay: any = '“I want to connect. My bytes will start counting from x.”';
    const rstReply: any = (t0?: any, extra?: any) => seg('s', t0, 'RST, ACK', ['RST', 'ACK'], 0, A(x, 1), Object.assign({ cls: 'rst', reply: 1, sym: { seq: '0', ack: 'x + 1' },
        say: '“Nothing listens on this port.” It acknowledges x + 1 so the sender knows which SYN it answers.' }, extra || {}));
    const synAck: any = (t0?: any, extra?: any) => seg('s', t0, 'SYN-ACK', ['SYN', 'ACK'], y, A(x, 1), Object.assign({ cls: 'ack', reply: 1, sym: { seq: 'y', ack: 'x + 1' },
        say: '“Agreed. Mine start from y, and I expect your byte x+1 next.”' }, extra || {}));
    if (sc !== 'close') {
        st('s', 0, o ? 'LISTEN' : 'nothing listening', o ? null : 'dead');
    }
    if (sc === 'connect') {
        st('c', 0, 'SYN-SENT');
        seg('c', 0, 'SYN', ['SYN'], x, null, { sym: { seq: 'x' }, say: synSay });
        bn(0, 'SYN: “Can we talk?”', 'The client picks a random starting number x and sends it with the SYN flag. No data travels in the handshake.');
        if (o) {
            st('s', D, 'SYN-RECEIVED');
            synAck(D);
            bn(D, 'SYN-ACK: one segment, two flags', 'The server answers with its own random number y and acknowledges x + 1. It now holds a half-open connection.');
            st('c', 2 * D, 'ESTABLISHED');
            seg('c', 2 * D, 'ACK', ['ACK'], A(x, 1), A(y, 1), { cls: 'ack', sym: { seq: 'x + 1', ack: 'y + 1' }, say: '“Got it. I expect your byte y+1 next.”' });
            bn(2 * D, 'ACK: the client is ESTABLISHED', 'Both starting numbers have now been sent and confirmed. The client may send data straight away.');
            seg('c', 2 * D + 800, 'DATA', ['PSH', 'ACK'], A(x, 1), A(y, 1), { cls: 'dat', len: 100, sym: { seq: 'x + 1', ack: 'y + 1' }, say: 'GET / … the first data, and it starts at x + 1, right where the handshake left off.' });
            st('s', 3 * D, 'ESTABLISHED');
            bn(3 * D, 'The server is ESTABLISHED too', 'The final ACK arrived, so the half-open entry becomes a full connection and the program on the server is told about it.');
            seg('s', 3 * D + 800, 'ACK', ['ACK'], A(y, 1), A(x, 101), { cls: 'ack', sym: { seq: 'y + 1', ack: 'x + 101' }, say: '“Got your 100 bytes. I expect byte x+101 next.”' });
            R.end = 4 * D + 800;
            R.credit = [0];
            R.out = ['Connected: three segments, then data', 'SYN, SYN-ACK, ACK swapped two random starting numbers and confirmed both. Only then did the first byte of data move.', ''];
        }
        else {
            rstReply(D);
            bn(D, 'RST instead of SYN-ACK', 'Nothing listens on :8080, so the server’s TCP stack answers the SYN with a reset.', 'bad');
            st('c', 2 * D, 'CLOSED', 'bad', 'connection refused');
            R.end = 2 * D + 600;
            R.credit = [3];
            R.out = ['Connection refused', 'A closed port answers a SYN with RST. The client gives up at once and reports “connection refused”. Nothing was ever half-open.', 'bad'];
        }
    }
    if (sc === 'lost') {
        st('c', 0, 'SYN-SENT');
        seg('c', 0, 'SYN', ['SYN'], x, null, { lost: .42, sym: { seq: 'x' }, say: synSay });
        bn(D * .42, 'The SYN is lost', 'The network dropped it. The server never knew, and the client cannot tell a lost SYN from a slow one.', 'bad');
        const RT: any = 4200;
        tm('c', 0, RT, 'retransmission timer · 1 s on Linux');
        bn(RT, 'Timer expired: send the SYN again', 'Same SYN, same sequence number x. The handshake simply starts over from the first segment.');
        seg('c', RT, 'SYN', ['SYN'], x, null, { resent: 1, sym: { seq: 'x' }, say: synSay + ' (sent again, with the same x)' });
        if (o) {
            st('s', RT + D, 'SYN-RECEIVED');
            synAck(RT + D);
            st('c', RT + 2 * D, 'ESTABLISHED');
            seg('c', RT + 2 * D, 'ACK', ['ACK'], A(x, 1), A(y, 1), { cls: 'ack', sym: { seq: 'x + 1', ack: 'y + 1' }, say: '“Got it. I expect your byte y+1 next.”' });
            st('s', RT + 3 * D, 'ESTABLISHED');
            R.end = RT + 3 * D + 600;
            R.out = ['Connected, one timer later', 'Losing the first segment cost a whole retransmission timeout before anything else could happen. On Linux the client retries a few more times, doubling the wait each time, before giving up.', ''];
        }
        else {
            rstReply(RT + D);
            st('c', RT + 2 * D, 'CLOSED', 'bad', 'connection refused');
            R.end = RT + 2 * D + 600;
            R.out = ['Resent, then refused', 'The resent SYN reached a port with nothing listening, so it got a reset.', 'bad'];
        }
        R.credit = o ? [2] : [2, 3];
    }
    if (sc === 'scan') {
        st('c', 0, 'SYN sent', 'note');
        seg('c', 0, 'SYN', ['SYN'], x, null, { sym: { seq: 'x' }, say: 'A normal-looking SYN. The scanner only wants to see what comes back.' });
        bn(0, 'A SYN scan starts like any connection', 'Nmap’s default scan crafts this SYN itself. Only scan systems you have permission to test.');
        if (o) {
            st('s', D, 'SYN-RECEIVED');
            synAck(D);
            bn(D, 'SYN-ACK means open', 'The server is ready to connect and holds a half-open entry while it waits for the final ACK.');
            st('c', 2 * D, '443 is open', 'est');
            seg('c', 2 * D, 'RST', ['RST'], A(x, 1), null, { cls: 'rst', sym: { seq: 'x + 1' }, say: '“Never mind.” The scanner aborts instead of finishing the handshake.' });
            bn(2 * D, 'RST instead of the final ACK', 'The scanner has its answer, so it resets the half-open connection. No full connection is ever made.');
            st('s', 3 * D, 'LISTEN', null, 'entry removed');
            R.end = 3 * D + 600;
            R.credit = [4];
            R.out = ['Open, but never connected', 'The server reached SYN-RECEIVED and no further. The program behind the port was never told a connection existed, which is why this is called a half-open scan.', ''];
        }
        else {
            rstReply(D);
            st('c', 2 * D, '8080 is closed', 'bad');
            R.end = 2 * D + 600;
            R.credit = [3];
            R.out = ['RST means closed', 'The scan reads the reset as “closed”. One SYN and one reply were enough to learn it.', 'bad'];
        }
    }
    if (sc === 'forged') {
        st('c', 0, 'will never send the ACK', 'bad');
        seg('c', 0, 'SYN', ['SYN'], x, null, { from: FIP + ':40112', sym: { seq: 'x' }, say: 'The source address is fake. The attacker will never see the reply.' });
        bn(0, 'A SYN with a forged source', 'The attacker writes ' + FIP + ' as the source. Nobody at that address asked for anything.', 'bad');
        if (o) {
            st('s', D, 'SYN-RECEIVED');
            synAck(D, { lost: .82, note: 'to ' + FIP + ': nobody there' });
            bn(D, 'SYN-ACK to an address that never asked', 'The server stores a half-open entry and waits for an ACK that will never come.', 'bad');
            tm('s', D, D + 4000, 'SYN-ACK retransmit timer');
            synAck(D + 4000, { lost: .82, resent: 1, note: 'to ' + FIP + ' again: still nobody' });
            bn(D + 4000, 'The server tries again', 'It resends the SYN-ACK and keeps the entry. Linux retries 5 times by default, about a minute in all.', 'bad');
            R.gaps.push({ side: 's', t: D + 6400, txt: '· · · more retries · · ·' });
            st('s', D + 7600, 'LISTEN', null, 'gave up, entry removed');
            R.end = D + 8200;
            R.credit = [4];
            R.out = ['Half-open for a minute, from one SYN', 'One forged SYN tied up an entry for about a minute. A SYN flood sends thousands of these to fill the table, which is what SYN cookies defend against.', 'bad'];
        }
        else {
            rstReply(D, { lost: .82, note: 'to ' + FIP + ': nobody there' });
            R.end = 2 * D + 600;
            R.credit = [3];
            R.out = ['Nothing to hold open', 'A closed port just resets. The server stored nothing, so a forged SYN here costs it almost nothing.', ''];
        }
    }
    if (sc === 'close') {
        const c: any = A(x, 101), s1: any = A(y, 1);
        st('c', 0, 'ESTABLISHED');
        st('s', 0, 'ESTABLISHED');
        seg('c', 800, 'FIN', ['FIN', 'ACK'], c, s1, { cls: 'fin', sym: { seq: 'x + 101', ack: 'y + 1' }, say: '“I have no more data to send.”' });
        st('c', 800, 'FIN-WAIT-1');
        bn(0, 'Closing one direction at a time', 'This continues the connection from Connect, after the 100-byte request. The client sends FIN: it has nothing more to say.');
        if (clMode === 4) {
            st('s', 800 + D, 'CLOSE-WAIT');
            seg('s', 800 + D, 'ACK', ['ACK'], s1, A(c, 1), { cls: 'ack', sym: { seq: 'y + 1', ack: 'x + 102' }, say: '“Got your FIN.” A FIN counts as one byte, like a SYN.' });
            bn(800 + D, 'The server acknowledges the FIN', 'The client-to-server direction is now closed. The server can still send until its program is done.');
            st('s', 1600 + D, 'LAST-ACK');
            seg('s', 1600 + D, 'FIN', ['FIN', 'ACK'], s1, A(c, 1), { cls: 'fin', sym: { seq: 'y + 1', ack: 'x + 102' }, say: '“I have no more data either.”' });
            st('c', 800 + 2 * D, 'FIN-WAIT-2');
            const tA: any = 1600 + 2 * D;
            st('c', tA, 'TIME-WAIT');
            seg('c', tA, 'ACK', ['ACK'], A(c, 1), A(s1, 1), { cls: 'ack', sym: { seq: 'x + 102', ack: 'y + 2' }, say: '“Got your FIN.”' });
            bn(tA, 'Last ACK, then TIME-WAIT', 'The side that closed first waits, so any late segment from this connection is not mistaken for a new one.');
            st('s', tA + D, 'CLOSED');
            tm('c', tA, tA + 3400, 'TIME-WAIT · 60 s on Linux');
            st('c', tA + 3400, 'CLOSED');
            R.end = tA + 3800;
        }
        else {
            st('s', 800 + D, 'LAST-ACK', null, 'via CLOSE-WAIT');
            seg('s', 800 + D, 'FIN, ACK', ['FIN', 'ACK'], s1, A(c, 1), { cls: 'fin', sym: { seq: 'y + 1', ack: 'x + 102' }, say: '“Got your FIN, and I am done too.” Both in one segment.' });
            bn(800 + D, 'FIN and ACK in one segment', 'The server had nothing left to send, so its FIN travels with the ACK. Three segments instead of four.');
            const tA: any = 800 + 2 * D;
            st('c', tA, 'TIME-WAIT');
            seg('c', tA, 'ACK', ['ACK'], A(c, 1), A(s1, 1), { cls: 'ack', sym: { seq: 'x + 102', ack: 'y + 2' }, say: '“Got your FIN.”' });
            bn(tA, 'Last ACK, then TIME-WAIT', 'The side that closed first waits, so any late segment from this connection is not mistaken for a new one.');
            st('s', tA + D, 'CLOSED');
            tm('c', tA, tA + 3400, 'TIME-WAIT · 60 s on Linux');
            st('c', tA + 3400, 'CLOSED');
            R.end = tA + 3800;
        }
        R.credit = [5];
        R.out = ['Closed in ' + clMode + ' segments', 'Each direction closed with its own FIN and ACK. The client, which closed first, sat in TIME-WAIT before the connection was fully gone.', ''];
    }
    /* the reply to the SYN: reveal the prediction */
    const rp: any = R.segs.find((s?: any) => s.reply);
    if (rp && pred) {
        const ok: any = pred === 'x1', lab: any = ({ x: 'x', x1: 'x + 1', y1: 'y + 1' } as any)[pred];
        R.ev.push({ t: rp.t0 + D * .5, f: () => {
                ban(ok ? 'You predicted ack = x + 1. Correct.' : 'You predicted ack = ' + lab + '. It is x + 1.', 'A SYN counts as one byte, so the reply acknowledges x + 1: the next byte it expects from the client.' + (ok ? '' : ' y is the server’s own number, so it goes in seq, not ack.'), ok ? '' : 'warn');
                if (ok) {
                    done[1] = 1;
                    upd();
                }
            } });
    }
    R.ev.sort((a?: any, b?: any) => a.t - b.t);
}
/* ---------- draw ---------- */
const IC: any = { c: '<rect class="ic" x="-11" y="-9" width="22" height="14" rx="2"/><path class="ic" d="M-15 8h30"/>',
    s: '<rect class="ic" x="-10" y="-11" width="20" height="9" rx="2"/><rect class="ic" x="-10" y="2" width="20" height="9" rx="2"/><path class="ic" d="M-5-6.5h.1M-5 6.5h.1"/>' };
function heads(): any {
    const g: any = $('heads');
    g.innerHTML = '';
    const L: any = laneC(), o: any = open;
    const sub: any = (sc === 'close') ? { c: 'started ESTABLISHED', s: 'started ESTABLISHED' } : { c: L.k === 'c' ? 'starts with no connection' : L.k === 'k' ? 'keeps no connection state' : 'never sees the replies', s: o ? 'starts in LISTEN' : 'closed port' };
    [['c', XC, L.k, L.n, L.a, 'ISN x = ' + X, sub.c], ['s', XS, 's' + (o ? '' : ' off'), 'Server', SIP + ':' + pt(), o ? 'ISN y = ' + Yn : 'nothing listens here', sub.s]].forEach((h?: any) => {
        const e: any = sv('g', { class: 'lh ' + h[2], transform: 'translate(' + h[1] + ' 40)' }, g);
        e.innerHTML = '<circle class="body" r="20"/><g class="node-icon" transform="scale(0.72)">' + (h[0] === 'c' ? IC.c : IC.s) + '</g>';
        sv('text', { class: 'ln1', y: 38 }, e).textContent = h[3];
        sv('text', { class: 'ln2', y: 53 }, e).textContent = h[4];
        sv('text', { class: 'ln3' + (h[5].indexOf('nothing') > -1 ? ' bad' : ''), y: 68 }, e).textContent = h[5];
        sv('text', { class: 'ln2', y: 83, style: 'font-weight:600;fill:#9aa8c4' }, e).textContent = h[6];
        sv('line', { class: 'lane', x1: h[1], y1: Y0 - 18, x2: h[1], y2: 590 }, g);
    });
    sv('text', { class: 'tax', x: 500, y: Y0 - 6 }, g).textContent = 'TIME ↓';
}
function begin(): any {
    const t: any = ++tok;
    build();
    heads();
    ['bands', 'tms', 'segs', 'pls', 'pks'].forEach((id?: any) => $(id).innerHTML = '');
    R.segs.forEach((s?: any) => {
        const g: any = $('segs'), xa: any = s.side === 'c' ? XC : XS, xb: any = s.side === 'c' ? XS : XC, ya: any = yt(s.t0), yb: any = yt(s.t1);
        s.P = [xa, ya, xb, yb];
        s.ln = sv('line', { class: 'sg ' + s.cls + (s.lost ? ' lost' : ''), x1: xa, y1: ya, x2: xa, y2: ya }, g);
        s.ah = sv('path', { class: 'ah ' + s.cls, d: 'M0 0l-11-5.5v11z' }, g);
        s.ah.style.display = 'none';
        const lim: any = s.lost || 1, mx: any = xa + (xb - xa) * lim / 2, my: any = ya + (yb - ya) * lim / 2, dx: any = xb - xa, dy: any = yb - ya, ang: any = Math.atan2(dx < 0 ? -dy : dy, dx < 0 ? -dx : dx) * 180 / Math.PI;
        const txt: any = s.name + (s.resent ? ' (again)' : '') + '  seq=' + s.seq + (s.ack != null ? '  ack=' + s.ack : '') + (s.len ? '  len=' + s.len : '');
        s.lb = sv('text', { class: 'sl ' + s.cls, transform: 'translate(' + mx.toFixed(1) + ' ' + (my - 9).toFixed(1) + ') rotate(' + ang.toFixed(2) + ')' }, g);
        s.lb.textContent = txt;
        s.lb.style.display = 'none';
        if (s.lost) {
            const lx: any = xa + dx * s.lost, ly: any = ya + dy * s.lost;
            s.xm = sv('text', { class: 'xm', x: lx, y: ly }, g);
            s.xm.textContent = '✕';
            s.xm.style.display = 'none';
            if (s.note) {
                s.xn = sv('text', { class: 'xn', x: lx, y: ly + 18 }, g);
                s.xn.textContent = s.note;
                s.xn.style.display = 'none';
            }
        }
        const w: any = s.name.length * 7 + 16, k: any = sv('g', { class: 'pk ' + s.cls }, $('pks'));
        sv('rect', { x: -w / 2, y: -10, width: w, height: 20, rx: 6 }, k);
        sv('text', { y: 1 }, k).textContent = s.name;
        k.style.display = 'none';
        s.pk = k;
    });
    R.tms.forEach((m?: any) => {
        const g: any = sv('g', { class: 'tm' }, $('tms')), x: any = m.side === 'c' ? XC + 18 : XS - 18, ya: any = yt(m.t0), yb: any = yt(m.t1), d: any = m.side === 'c' ? 6 : -6;
        m.ln = sv('line', { x1: x, y1: ya, x2: x, y2: ya }, g);
        m.cap = sv('path', { d: 'M' + (x - d) + ' ' + ya + 'h' + d }, g);
        m.tx = sv('text', { x: x + (m.side === 'c' ? 10 : -10), y: (ya + yb) / 2, style: 'text-anchor:' + (m.side === 'c' ? 'start' : 'end') }, g);
        m.tx.textContent = m.txt;
        m.tx.style.display = 'none';
        m.g = g;
    });
    R.gaps.forEach((gp?: any) => { gp.e = sv('text', { class: 'gp', x: gp.side === 's' ? XS - 150 : XC + 150, y: yt(gp.t) }, $('tms')); gp.e.textContent = gp.txt; gp.e.style.display = 'none'; });
    last = true;
    lastJ = null;
    lastH = '';
    T0 = clock.now();
    upd();
    requestAnimationFrame(function f(): any { if (t !== tok)
        return; const now: any = (clock.now() - T0) * SPEED * (RM ? 3 : 1); render(now); if (now < R.end + 300)
        requestAnimationFrame(f);
    else
        finish(); });
}
function render(now?: any): any {
    while (R.ei < R.ev.length && R.ev[R.ei].t <= now)
        R.ev[R.ei++].f();
    let cur: any = null;
    R.segs.forEach((s?: any) => {
        const f: any = (now - s.t0) / D, lim: any = s.lost || 1, [xa, ya, xb, yb]: any = s.P;
        if (f < 0) {
            s.ln.setAttribute('x2', xa);
            s.ln.setAttribute('y2', ya);
            s.pk.style.display = 'none';
            s.ah.style.display = 'none';
            s.lb.style.display = 'none';
            if (s.xm)
                s.xm.style.display = 'none';
            if (s.xn)
                s.xn.style.display = 'none';
            return;
        }
        cur = s;
        const u: any = Math.min(f, lim), hx: any = xa + (xb - xa) * u, hy: any = ya + (yb - ya) * u;
        s.ln.setAttribute('x2', hx.toFixed(1));
        s.ln.setAttribute('y2', hy.toFixed(1));
        s.lb.style.display = f > .12 ? '' : 'none';
        if (f < lim) {
            s.pk.setAttribute('transform', 'translate(' + hx.toFixed(1) + ' ' + hy.toFixed(1) + ')');
            s.pk.style.display = '';
        }
        else
            s.pk.style.display = 'none';
        const arrived: any = f >= 1 && !s.lost;
        s.ah.style.display = arrived ? '' : 'none';
        if (arrived) {
            const ang: any = Math.atan2(yb - ya, xb - xa) * 180 / Math.PI;
            s.ah.setAttribute('transform', 'translate(' + xb + ' ' + yb + ') rotate(' + ang.toFixed(1) + ')');
        }
        if (s.xm) {
            const v: any = f >= lim ? '' : 'none';
            s.xm.style.display = v;
            if (s.xn)
                s.xn.style.display = v;
        }
    });
    R.tms.forEach((m?: any) => {
        const u: any = Math.max(0, Math.min(1, (now - m.t0) / (m.t1 - m.t0))), y: any = yt(m.t0) + (yt(m.t1) - yt(m.t0)) * u;
        m.g.style.display = now >= m.t0 ? '' : 'none';
        m.ln.setAttribute('y2', y.toFixed(1));
        m.tx.style.display = u > .15 ? '' : 'none';
    });
    R.gaps.forEach((g?: any) => { g.e.style.display = now >= g.t ? '' : 'none'; });
    bands(now);
    if (cur !== R.cur) {
        R.cur = cur;
        insp();
    }
    journey(now);
    ssCard(now);
}
function bands(now?: any): any {
    const B: any = $('bands'), Pg: any = $('pls');
    B.innerHTML = '';
    Pg.innerHTML = '';
    ['c', 's'].forEach((side?: any) => {
        const L: any = R.sts.filter((s?: any) => s.side === side && s.t <= now), X0: any = side === 'c' ? XC : XS;
        L.forEach((s?: any, i?: any) => {
            const nx: any = i + 1 < L.length ? L[i + 1].t : now, y0: any = yt(s.t), y1: any = Math.max(y0 + 4, yt(Math.min(nx, R.end)));
            if (s.kind !== 'note' && s.kind !== 'bad' && s.kind !== 'dead')
                sv('rect', { class: 'band k-' + s.kind, x: X0 - 5, y: y0, width: 10, height: y1 - y0, rx: 5 }, B);
            const lab: any = s.name + (s.sub ? ' · ' + s.sub : ''), w: any = lab.length * 6.9 + 16, g: any = sv('g', { class: 'pl ' + side }, Pg), px: any = side === 'c' ? X0 - 16 : X0 + 16;
            sv('rect', { class: 'k-' + s.kind, x: side === 'c' ? px - w : px, y: y0 - 11, width: w, height: 22, rx: 7 }, g);
            sv('text', { class: 't-' + s.kind, x: side === 'c' ? px - 8 : px + 8, y: y0 + 1 }, g).textContent = lab;
        });
    });
}
function finish(): any {
    R.done = 1;
    journey(1e12);
    ban(R.out[0], R.out[1], R.out[2]);
    R.credit.forEach((i?: any) => { done[i] = 1; });
    upd();
}
/* ---------- side panels ---------- */
function ban(t?: any, x?: any, k?: any): any {
    $('bt').textContent = t;
    $('bx').textContent = x;
    const i: any = $('bi');
    i.textContent = k ? '!' : '✓';
    i.style.background = k === 'bad' ? 'linear-gradient(135deg,#e5484f,#f58a8f)' : k === 'warn' ? 'linear-gradient(135deg,#e0a21f,#f5c96d)' : '';
}
function flagsHtml(fl?: any): any { return '<div class="flags">' + ['URG', 'ACK', 'PSH', 'RST', 'SYN', 'FIN'].map((f?: any) => '<span class="fl f-' + f + (fl && fl.indexOf(f) > -1 ? ' on' : '') + '">' + f + '</span>').join('') + '</div>'; }
function insp(): any {
    const s: any = R && R.cur, hc: any = (a?: any, b?: any, c?: any, w?: any) => '<div class="hc' + (c ? ' ' + c : '') + (w ? ' w2' : '') + '"><span>' + a.toUpperCase() + '</span><b>' + b + '</b></div>';
    let h: any, tag: any;
    if (!s) {
        tag = 'READY';
        h = hc('Flags set', flagsHtml([]), '', 1) + hc('Client ISN (x)', sc === 'close' ? '—' : String(X)) + hc('Server ISN (y)', open ? String(Yn) : 'none') +
            hc('Question', sc === 'close' ? 'Each FIN counts as one byte. What does each ACK acknowledge?' : 'The server’s reply to the SYN: what goes in its ack field?', '', 1) +
            hc('Remember', 'Both ISNs are random 32-bit numbers, so an attacker cannot guess them.', 'say', 1);
    }
    else {
        tag = s.name + (s.lost ? ' · LOST' : '');
        const sym: any = (v?: any, k?: any) => v + (s.sym[k] ? '<small>' + s.sym[k] + '</small>' : '');
        h = hc('Flags set', flagsHtml(s.flags), '', 1) + hc('From', s.from) + hc('To', s.to) +
            hc('seq', sym(s.seq, 'seq')) + hc('ack', s.ack == null ? 'not set<small>ACK flag is off</small>' : sym(s.ack, 'ack')) +
            hc('Data', s.len ? s.len + ' bytes' : 'none', s.len ? 'ok' : '') + hc('Counts as', s.flags.indexOf('SYN') > -1 || s.flags.indexOf('FIN') > -1 ? '1 byte' : s.len ? s.len + ' bytes' : '0 bytes') +
            hc('What it says', s.say, 'say', 1) + (s.lost ? hc('Fate', s.note ? 'Sent ' + s.note : 'Dropped by the network', 'bad', 1) : '');
    }
    if (h !== lastH) {
        lastH = h;
        $('hd').innerHTML = h;
    }
    $('hp').textContent = tag.toUpperCase();
}
function stateAt(side?: any, now?: any): any { let b: any = null; (R ? R.sts : []).forEach((s?: any) => { if (s.side === side && s.t <= now && (!b || s.t >= b.t))
    b = s; }); return b; }
function ssCard(now?: any): any {
    const L: any = laneC(), o: any = open, p: any = pt(), csock: any = L.a.replace(' (fake)', ''), ssock: any = SIP + ':' + p;
    const sv_: any = stateAt('s', now), cv_: any = stateAt('c', now);
    let h: any = '<div class="term"><div class="th">server $ ss -tan</div>';
    if (o)
        h += '<div class="tr"><b>LISTEN</b>0.0.0.0:' + p + '<small>peer 0.0.0.0:*  · the listening socket stays put</small></div>';
    const sn: any = sc === 'close' && !R ? 'ESTABLISHED' : sv_ && sv_.name;
    if (sn && SS[sn] && sn !== 'LISTEN')
        h += '<div class="tr ' + (sn === 'ESTABLISHED' ? 'est' : 'new') + '"><b>' + SS[sn] + '</b>' + ssock + '<small>peer ' + (sc === 'forged' ? FIP + ':40112' : csock) + '</small></div>';
    else if (!o)
        h += '<div class="em">No row for :8080. Nothing is listening.</div>';
    h += '</div><div class="term"><div class="th">' + (L.k === 'c' ? 'client' : L.k === 'k' ? 'scanner' : 'attacker') + ' $ ss -tan</div>';
    if (L.k === 'k')
        h += '<div class="em">No row. Nmap crafts the SYN itself, so no socket is opened.</div>';
    else if (L.k === 'a')
        h += '<div class="em">No row. The forged SYN was not sent from a real socket.</div>';
    else {
        const cn: any = sc === 'close' && !R ? 'ESTABLISHED' : cv_ && cv_.name;
        if (cn && SS[cn])
            h += '<div class="tr ' + (cn === 'ESTABLISHED' ? 'est' : 'new') + '"><b>' + SS[cn] + '</b>' + csock + '<small>peer ' + ssock + '</small></div>';
        else
            h += '<div class="em">' + (cv_ && cv_.name === 'CLOSED' ? 'No row. This connection no longer exists.' : 'No row yet.') + '</div>';
    }
    h += '</div>';
    if (h !== lastS) {
        lastS = h;
        $('ss').innerHTML = h;
    }
    $('sk').textContent = !R ? 'START' : R.done ? 'END' : 'LIVE';
}
function journey(now?: any): any {
    const it: any = R ? R.segs.map((s?: any) => ({ t0: s.t0, t1: s.t0 + D * (s.lost || 1), txt: s.name + (s.resent ? ' again' : '') + (s.lost ? ' ✕' : ''), bad: s.lost || s.cls === 'rst' })).concat(R.tms.map((m?: any) => ({ t0: m.t0, t1: m.t1, txt: '⏱ timer' }))).sort((a?: any, b?: any) => a.t0 - b.t0) : [];
    const st: any = it.map((j?: any) => [now >= j.t1 ? (j.bad ? 'bad' : 'ok') : now >= j.t0 ? 'cur' : '', j.txt]), k: any = st.map((s?: any) => s[0] + s[1]).join('|');
    if (k === lastJ)
        return;
    lastJ = k;
    $('route').innerHTML = st.length ? st.map((s?: any) => '<span class="cv' + (s[0] ? ' ' + s[0] : '') + '">' + s[1] + '</span>').join('<span class="arw">→</span>')
        : '<span class="cv em">Press Send to follow the segments.</span>';
}
/* ---------- tasks and controls ---------- */
function upd(): any {
    let all: any = true, first: any = -1;
    for (let i: any = 0; i < 6; i++) {
        $('s' + (i + 1)).classList.toggle('d', !!done[i]);
        if (!done[i]) {
            all = false;
            if (first < 0)
                first = i;
        }
    }
    $('task-status').textContent = done.filter(Boolean).length + ' of 6 exploration tasks completed';
    onTasksComplete(all);
    $('tip').textContent = all ? 'All six tasks done. Continue to the game.' : TIPS[first];
    $('cc').textContent = SCN.find((s?: any) => s[0] === sc)[1].toUpperCase() + '  ·  :' + pt() + (open ? ' OPEN' : ' CLOSED') + (sc === 'close' ? '  ·  ' + clMode + ' SEGMENTS' : '') + '  ·  x=' + X + (open ? '  y=' + Yn : '');
    $('g-cl').hidden = sc !== 'close';
    $('g-pr').hidden = sc === 'close';
    const on: any = { 'c-sc': sc, 'c-pt': String(pt()), 'c-cl': String(clMode), 'c-pr': pred || '' };
    Object.keys(on).forEach((id?: any) => [].forEach.call($(id).children, (b?: any) => { const o: any = b.dataset.v === on[id]; b.classList.toggle('on', o); b.setAttribute('aria-pressed', o ? 'true' : 'false'); }));
    [].forEach.call($('c-sc').children, (b?: any) => { b.disabled = b.dataset.v === 'close' && !open; });
}
function idle(t?: any, x?: any): any {
    tok++;
    R = null;
    last = false;
    lastH = '';
    heads();
    ['bands', 'tms', 'segs', 'pls', 'pks'].forEach((id?: any) => $(id).innerHTML = '');
    insp();
    ssCard(0);
    journey(0);
    upd();
    ban(t || 'Ready', x || (sc === 'close' ? 'The connection from Connect is ESTABLISHED. Press Send to close it.' : 'Press Send to run ' + SCN.find((s?: any) => s[0] === sc)[1] + ' against port ' + pt() + '.'));
}
function chip(box?: any, v?: any, l?: any, c?: any, fn?: any, cls?: any): any { const b: any = document.createElement('button'); b.className = 'chip' + (cls ? ' ' + cls : ''); b.dataset.v = v; if (c)
    b.style.setProperty('--c', c); b.innerHTML = (c ? '<i></i>' : '') + l; b.onclick = fn; $(box).appendChild(b); }
SCN.forEach((s?: any) => chip('c-sc', s[0], s[1], '', () => { sc = s[0]; idle(); }));
[['443', ':443 open', '#13c99a', true], ['8080', ':8080 closed', '#ed626b', false]].forEach((x?: any) => chip('c-pt', x[0], x[1], x[2], () => { open = x[3]; if (!open && sc === 'close')
    sc = 'connect'; idle(); }));
[['4', '4 segments'], ['3', '3 segments (FIN with ACK)']].forEach((x?: any) => chip('c-cl', x[0], x[1], '', () => { clMode = +x[0]; idle(); }));
[['x', 'x'], ['x1', 'x + 1'], ['y1', 'y + 1']].forEach((x?: any) => chip('c-pr', x[0], x[1], '', () => {
    pred = pred === x[0] ? null : x[0];
    upd();
    ban(pred ? 'Prediction set: ack = ' + x[1] : 'Prediction cleared', pred ? 'Press Send and watch the server’s reply to the SYN.' : 'Pick one to make a prediction.');
}, 'mono'));
chip('c-isn', 'new', '↻ &nbsp;New random ISNs', '', () => { reroll(); idle('New ISNs', 'x = ' + X + ' and y = ' + Yn + '. Each side picks a fresh random number from the 32-bit range for every new connection.'); }, 'act');
$('sd').onclick = begin;
$('rp').onclick = begin;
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

export default function VisualizeScreen({ topicId = "6-3", continueHref = "/learn/modules/networking/lesson?topic=6-3&stage=game", tracker = { label: "NETWORKING · MODULE 06 · TOPIC 6.3", exitHref: "/learn/modules/networking#module-6", xp: 40 } }: { topicId?: string; continueHref?: string; tracker?: { label: string; exitHref: string; xp: number } }) {
  const mount = useRef<HTMLDivElement>(null);
  const [tasksComplete, setTasksComplete] = useState(false);
  useEffect(() => {
    const root = mount.current;
    if (!root) return;
    root.innerHTML = SIMULATION_MARKUP;
    return mountSimulation(root, setTasksComplete);
  }, []);
  return <div className="vz63-page">
    <StepTracker current="visualize" topicSlug={topicId} progressPct={40} {...tracker} />
    <div className="vz63-sim" ref={mount} />
    <footer className="vz63-footer">
      <Link className="btn" href={"/learn/modules/networking/lesson?topic=" + topicId + "&stage=concept"}><Icon name="ic-arrow-l" size={14} /> Back to Concept</Link>
      <StageContinue disabled={!tasksComplete} topicId={topicId} stage="visualize" href={continueHref} style={{ background:"linear-gradient(120deg,#1d4ed8,#38bdf8)", color:"#fff" }}>Continue to Game <Icon name="ic-arrow" size={15} /></StageContinue>
    </footer>
  </div>;
}
