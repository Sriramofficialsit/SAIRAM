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
const SIMULATION_MARKUP = "<main class=\"app\">\n <section class=\"left\">\n  <div class=\"heading\"><div class=\"eye\">VISUALIZATION · TOPIC 8.1</div><h1>Who answers the broadcast?</h1>\n   <p class=\"sub\">A new laptop has no address and shouts for help. Follow Discover, Offer, Request and Acknowledge, switch the server off, let an attacker answer first, then block the attacker with DHCP snooping.</p></div>\n  <div class=\"sim\">\n   <div class=\"top\"><span class=\"network-ready\"><i></i>Ready</span><div class=\"pill\" id=\"cc\"></div><div class=\"top-actions\"><button type=\"button\" class=\"rp\" id=\"rp\">REPLAY</button><button type=\"button\" class=\"continue\" id=\"sd\">SEND</button></div></div>\n   <div class=\"controlbar\">\n    <div class=\"controlgroup\"><span class=\"lb\">DHCP SERVER</span><div class=\"chips\" id=\"c-s\"></div></div>\n    <div class=\"controlgroup\"><span class=\"lb\">ROGUE SERVER</span><div class=\"chips\" id=\"c-r\"></div></div>\n    <div class=\"controlgroup\"><span class=\"lb\">DHCP SNOOPING</span><div class=\"chips\" id=\"c-n\"></div></div>\n    <div class=\"controlgroup\" id=\"g-l\"><span class=\"lb\">AFTER THE LEASE STARTS</span><div class=\"chips\" id=\"c-l\"></div></div>\n    <div class=\"controlgroup\" id=\"g-p\"><span class=\"lb\">PREDICT: THE LAPTOP’S GATEWAY WILL BE</span><div class=\"chips\" id=\"c-p\"></div></div>\n   </div>\n   <div class=\"netwrap\">\n    <svg id=\"map\" viewBox=\"0 0 960 420\" role=\"img\" aria-label=\"A new laptop, a switch, the real router with its DHCP server, and an attacker’s PC on one office network\">\n     <g id=\"links\"></g><g id=\"nodes\"></g><g id=\"pks\"></g>\n    </svg>\n   </div>\n   <div class=\"legend\" aria-hidden=\"true\">\n    <span><i style=\"background:#fff1bd;border-color:#f3b72e\"></i>DHCP message</span>\n    <span><i style=\"background:#fff0f0;border-color:#ed626b\"></i>From the rogue server</span>\n   </div>\n   <div class=\"ban\" role=\"status\" aria-live=\"polite\"><i id=\"bi\">✓</i><div><b id=\"bt\"></b><span id=\"bx\"></span></div></div>\n   <div class=\"cap\">THE EXCHANGE, STEP BY STEP</div>\n   <div class=\"trail\" id=\"trail\"></div>\n   <div class=\"stepsrow\">\n    <div class=\"st\" id=\"s1\"><div class=\"ck\">✓</div><div><b>1. Join the network</b><span>Server on. Follow all four messages.</span></div></div>\n    <div class=\"st\" id=\"s2\"><div class=\"ck\">✓</div><div><b>2. Renew the lease</b><span>Choose “Renew at 12 h”.</span></div></div>\n    <div class=\"st\" id=\"s3\"><div class=\"ck\">✓</div><div><b>3. Lose the server</b><span>Switch it off and see what the laptop gets.</span></div></div>\n    <div class=\"st\" id=\"s4\"><div class=\"ck\">✓</div><div><b>4. Predict the rogue</b><span>Rogue on, snooping off. Pick the gateway.</span></div></div>\n    <div class=\"st\" id=\"s5\"><div class=\"ck\">✓</div><div><b>5. Block the rogue</b><span>Turn snooping on and send again.</span></div></div>\n   </div>\n  </div>\n </section>\n <aside class=\"right\" aria-label=\"Packet and NAT details\">\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>PACKET INSPECTOR</b><span class=\"hop\" id=\"hp\">READY</span></div><div class=\"hdr\" id=\"hd\"></div></section>\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>WHAT EACH DEVICE LEARNED</b></div><div id=\"mem\"></div></section>\n  <section class=\"sidecard tipc\"><div class=\"sidehead\"><b>TIP</b></div><p id=\"tip\"></p></section>\n </aside>\n \n<p class=\"task-status\" id=\"task-status\" role=\"status\"></p></main>";

// Adapted from Networking_6_3_viz.html. This imperative SVG engine owns only
// its mount subtree; React owns the lesson chrome and server-backed progress.
function mountSimulation(root: HTMLDivElement, onTasksComplete: (complete: boolean) => void = () => {}) {
  const clock = new PlaybackClock();
  mountSpeedControl(root.querySelector(".controlbar")!, clock);
  const sidebar = root.querySelector<HTMLElement>(".right")!;
  const details = document.createElement("section");
  details.className = "sidecard simulation-events";
  for (const selector of [".ban", ".cap", ".trail"]) {
    const element = root.querySelector(selector);
    if (element) details.appendChild(element);
  }
  sidebar.append(details);
  root.querySelector(".sim")!.appendChild(root.querySelector(".task-status")!);
  sidebar.setAttribute("aria-label", "Packet inspector and DHCP details");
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
/* playback speed: 1 = normal, lower = slower */
var SPEED: any = 0.85;
var P: any = { l: [110, 210], w: [360, 210], r: [640, 110], a: [640, 310] };
var IC: any = { c: '<rect class="ic" x="-11" y="-9" width="22" height="14" rx="2"/><path class="ic" d="M-15 8h30"/>',
    w: '<rect class="ic" x="-12" y="-5" width="24" height="10" rx="2"/><path class="ic" d="M-7 0h.1M-2 0h.1M3 0h.1M8 0h.1"/>',
    r: '<rect class="ic" x="-11" y="-4" width="22" height="9" rx="2"/><path class="ic" d="M-6-8l-3 4M6 9l3-4M-6-8l3 0M6 9l-3 0"/>' };
var NM: any = { l: ['Laptop', '0.0.0.0', 's', IC.c], w: ['Switch', '', 'w', IC.w], r: ['Router + DHCP', '192.168.1.1', 'r', IC.r], a: ['Attacker’s PC', '192.168.1.66', 'w', IC.c] };
var LAP: any = '00:1a:2b:3c:4d:0a', RL: any = '00:1a:2b:3c:4d:01', RA: any = 'de:ad:be:ef:00:66', BC: any = 'ff:ff:ff:ff:ff:ff', LL: any = '169.254.37.112';
var SV: any = { r: { mac: RL, ip: '192.168.1.1', addr: '192.168.1.50', gw: '192.168.1.1', dns: '192.168.1.1', n: 'router' },
    a: { mac: RA, ip: '192.168.1.66', addr: '192.168.1.77', gw: '192.168.1.66', dns: '192.168.1.66', n: 'attacker' } };
var PLAB: any = { r: '192.168.1.1', a: '192.168.1.66', none: 'no gateway' };
var TIPS: any = ['Press Send with the server on and follow Discover, Offer, Request and Acknowledge.', 'Choose “Renew at 12 h” and send. Is the renewal a broadcast or a unicast?', 'Switch the DHCP server off and send. What address does the laptop end up with?', 'Turn the rogue server on, keep snooping off, predict the laptop’s gateway, then send.', 'Turn DHCP snooping on, keep the rogue server on, and send. Where does the rogue’s offer end up?'];
var cfg: any = { srv: 1, rog: 0, sn: 0, ls: 'none' }, pred: any = null, tok: any = 0, T0: any = 0, tEnd: any = 0, R: any = null, ST: any = null, ended: any = false, demo: any = true, fin: any = false, done: any = [0, 0, 0, 0, 0], lastT: any = '', lastH: any = '', lastR: any = '', dom: any = {};
function sh(m?: any): any { return '…' + m.slice(-5); }
function ban(t?: any, x?: any, k?: any): any { $('bt').textContent = t; $('bx').textContent = x; var i: any = $('bi'); i.textContent = k ? '!' : '✓'; i.style.background = k === 'bad' ? 'linear-gradient(135deg,#e5484f,#f58a8f)' : k ? 'linear-gradient(135deg,#e0a21f,#f5c96d)' : ''; }
function setSt(d?: any, s?: any): any { if (dom['st' + d])
    dom['st' + d].textContent = s; }
function setAd(d?: any, s?: any): any { if (dom['ad' + d])
    dom['ad' + d].textContent = s; }
function setRow(k?: any, key?: any, val?: any): any { var a: any = ST[k], i: any; for (i = 0; i < a.length; i++)
    if (a[i][0] === key) {
        a[i][1] = val;
        return;
    } a.push([key, val]); }
function K(a?: any, b?: any): any { return a < b ? a + '|' + b : b + '|' + a; }
function build(): any {
    var srv: any = cfg.srv, rog: any = cfg.rog, sn: any = cfg.sn, ls: any = cfg.ls, t: any = 0, gets: any = !!(rog && !sn), W: any = gets ? 'a' : (srv ? 'r' : null), X: any = W ? SV[W] : null, tw: any = 0, pr: any = rog && pred ? pred : null, pt: any = '', s: any;
    ST = { cfg: [['address', 'none'], ['gateway', 'none'], ['DNS server', 'none'], ['lease', 'none']], srv: [], sw: sn ? [['snooping', 'port 2 trusted · port 3 untrusted']] : [] };
    R = { legs: [], ev: [], tr: [], out: null, cr: [], W: W };
    if (pr)
        pt = 'You predicted ' + PLAB[pr] + ': ' + (pr === (W || 'none') ? 'correct. ' : 'not quite. ');
    function leg(x?: any, y?: any, fl?: any, cls?: any, lab?: any, ts?: any): any {
        var A: any = P[x], B: any = P[y], dd: any = Math.hypot(B[0] - A[0], B[1] - A[1]), du: any = Math.max(460, dd * 3.4), t0: any = ts === undefined ? t : ts;
        R.legs.push({ i: R.legs.length, a: x, b: y, t0: t0, t1: t0 + du, f: fl, cls: cls || '', lab: NM[x][0] + ' → ' + NM[y][0], pl: lab });
        if (ts === undefined)
            t += du;
        return t0 + du;
    }
    function hop(x?: any, y?: any, fl?: any, lab?: any, cls?: any): any { leg(x, 'w', fl, cls, lab); t += 60; leg('w', y, fl, cls, lab); }
    function evAt(ts?: any, fn?: any): any { R.ev.push({ t: ts, f: fn }); }
    function ev(fn?: any): any { evAt(t, fn); }
    function stage(txt?: any, title?: any, body?: any, kind?: any): any { R.tr.push({ t: t, txt: txt }); evAt(t, function (): any { ban(title, body, kind); }); }
    function flood(fl?: any, lab?: any, cls?: any, rs?: any, as?: any): any {
        leg('l', 'w', fl, cls, lab);
        var s0: any = t, a: any = leg('w', 'r', fl, cls, lab, s0), b: any = leg('w', 'a', fl, cls, lab, s0);
        t = Math.max(a, b);
        evAt(t, function (): any { if (rs)
            setSt('r', rs); if (as)
            setSt('a', as); });
    }
    function offerF(x?: any): any { return [x.mac, LAP, x.ip + ' : 67', x.addr + ' : 68', 'DHCPOFFER: ' + x.addr + ' · mask 255.255.255.0 · gateway ' + x.gw + ' · DNS ' + x.dns + ' · lease 24 h']; }
    var DISC: any = [LAP, BC, '0.0.0.0 : 68', '255.255.255.255 : 67', 'DHCPDISCOVER: any DHCP servers?'];
    /* 1. DISCOVER */
    stage('DISCOVER', 'DHCPDISCOVER', 'The laptop has no address, so it broadcasts from 0.0.0.0 to 255.255.255.255, port 67. The switch learns the laptop’s port and floods the broadcast out of every other port.');
    ev(function (): any { setRow('sw', sh(LAP), 'port 1'); });
    flood(DISC, 'DISCOVER', '', srv ? 'DHCP server hears it' : 'DHCP off: ignores', rog ? 'rogue server hears it' : 'not a server: ignores');
    t += 300;
    /* 2. OFFERS */
    var endA: any = 0, endR: any = 0;
    if (srv || rog) {
        var ob: any, st0: any = t, delay: any = gets ? 550 : 0;
        if (gets)
            ob = srv ? 'Two servers answer. The attacker’s rogue server replies instantly, so its offer arrives first: address 192.168.1.77, with the gateway and DNS server both set to 192.168.1.66. The real offer arrives later.' : 'Only the rogue server answers, offering 192.168.1.77 with the gateway and DNS server both set to the attacker, 192.168.1.66.';
        else if (rog)
            ob = 'The rogue server answers too, but its offer enters the switch on port 3, an untrusted port. DHCP snooping drops it.' + (srv ? ' Only the real server’s offer reaches the laptop.' : ' No other server answers.');
        else
            ob = 'The server picks a free address from its pool and offers it with the mask, gateway, DNS server and lease time. The laptop has no IP address yet, so the server sends the offer straight to its MAC address. (If the laptop sets the broadcast flag in its Discover, the server broadcasts the offer instead.)';
        stage('OFFER', 'DHCPOFFER', ob);
        if (rog) {
            endA = leg('a', 'w', offerF(SV.a), 'atk', 'OFFER', st0);
            evAt(endA, function (): any { setRow('sw', sh(RA), 'port 3'); });
            if (sn) {
                evAt(endA, function (): any { setSt('w', 'dropped rogue offer'); setSt('a', 'offer dropped'); setRow('sw', 'rogue offers dropped', '1'); });
            }
            else
                endA = leg('w', 'l', offerF(SV.a), 'atk', 'OFFER', endA + 60);
        }
        if (srv) {
            endR = leg('r', 'w', offerF(SV.r), '', 'OFFER', st0 + delay);
            (function (e?: any): any { evAt(e, function (): any { setRow('sw', sh(RL), 'port 2'); }); })(endR);
            endR = leg('w', 'l', offerF(SV.r), '', 'OFFER', endR + 60);
        }
        t = Math.max(endA, endR);
        if (W) {
            tw = W === 'a' ? endA : endR;
            evAt(tw, function (): any {
                setSt('l', 'takes the first offer');
                setRow('srv', X.n + ' · ' + sh(LAP), X.addr + ' · offered');
                if (pr)
                    ban(pt.replace(/\s+$/, ''), 'The laptop takes the first offer that arrives, and the gateway in it is ' + PLAB[W] + '.', W === 'a' ? 'warn' : '');
            });
        }
        t += 400;
    }
    if (W) {
        /* 3. REQUEST */
        stage('REQUEST', 'DHCPREQUEST', 'The laptop accepts the first offer, ' + X.addr + ' from ' + X.ip + '. It still has no address, so it broadcasts again. That also tells any other server that its offer was declined.');
        flood([LAP, BC, '0.0.0.0 : 68', '255.255.255.255 : 67', 'DHCPREQUEST: I accept ' + X.addr + ' from ' + X.ip], 'REQUEST', '', W === 'r' ? 'records the choice' : (srv ? 'offer declined' : 'DHCP off: ignores'), W === 'a' ? 'records the choice' : (rog ? 'sees the request' : 'not a server: ignores'));
        t += 300;
        /* 4. ACK */
        stage('ACK', 'DHCPACK', 'The server confirms and the 24-hour lease begins, again sent straight to the laptop’s MAC address. The laptop now has its address, mask, gateway and DNS server, but checks the address before using it.');
        var ac: any = W === 'a' ? 'atk' : '';
        var AK: any = [X.mac, LAP, X.ip + ' : 67', X.addr + ' : 68', 'DHCPACK: ' + X.addr + ' is yours for 24 hours'];
        leg(W, 'w', AK, ac, 'ACK');
        t += 60;
        leg('w', 'l', AK, ac, 'ACK');
        ev(function (): any {
            setRow('srv', X.n + ' · ' + sh(LAP), X.addr + ' · leased 24 h');
            if (sn && W === 'r')
                setRow('sw', 'binding ' + sh(LAP), X.addr);
            setSt('l', 'checking address');
            setSt(W, 'lease granted');
        });
        t += 300;
        stage('ARP PROBE', 'ARP probe', 'Before using ' + X.addr + ', the laptop broadcasts an ARP probe: “Who has ' + X.addr + '?”, sent with a sender address of 0.0.0.0. No reply means nobody else holds the address, so it is safe to use.');
        flood([LAP, BC, 'ARP · sender 0.0.0.0', 'ARP · target ' + X.addr, 'ARP probe: who has ' + X.addr + '?'], 'ARP', '', 'no reply', 'no reply');
        ev(function (): any {
            setRow('cfg', 'address', X.addr + '/24');
            setRow('cfg', 'gateway', X.gw);
            setRow('cfg', 'DNS server', X.dns);
            setRow('cfg', 'lease', '24 h');
            setAd('l', X.addr);
            setSt('l', 'connected');
        });
        t += 500;
        /* lease phase */
        if (ls === 'renew') {
            stage('12 h', 'Renewal at 50%', 'Twelve hours into the 24-hour lease, the laptop asks its own server, directly, to extend it. This is a unicast: both the frame and the packet are addressed to the server, not to everyone.');
            hop('l', W, [LAP, X.mac, X.addr + ' : 68', X.ip + ' : 67', 'DHCPREQUEST (renew)'], 'RENEW');
            t += 300;
            stage('ACK', 'Lease renewed', 'The server agrees and the lease restarts with a fresh 24 hours. The address stays the same.');
            hop(W, 'l', [X.mac, LAP, X.ip + ' : 67', X.addr + ' : 68', 'DHCPACK: renewed for 24 h'], 'ACK', ac);
            ev(function (): any { setRow('cfg', 'lease', '24 h · renewed at 12 h'); setSt('l', 'lease renewed'); });
            R.out = W === 'a' ? ['Renewed by the rogue', 'The renewal was a unicast to the same server that gave the lease, which here is the attacker. The laptop keeps its hijacked settings.', 'warn']
                : ['Lease renewed at 50%', 'The renewal was a unicast to the same server and the lease restarted at 24 hours. The address never changed.', ''];
        }
        else if (ls === 'outage') {
            stage('12 h', 'Renewal, no answer', 'At 12 hours the laptop unicasts a renewal to its server, but the server has gone down. The address is still valid, so the laptop keeps using it and keeps retrying.');
            hop('l', W, [LAP, X.mac, X.addr + ' : 68', X.ip + ' : 67', 'DHCPREQUEST (renew)'], 'RENEW');
            ev(function (): any { setSt(W, 'down: no answer'); setSt('l', 'retrying'); });
            t += 800;
            stage('21 h · REBIND', 'Rebinding at 87.5%', 'At 21 hours the laptop gives up on its own server and broadcasts the request to any server that will answer. Nobody does. The address still works for three more hours.');
            var nak: any = W === 'a' && srv;
            flood([LAP, BC, X.addr + ' : 68', '255.255.255.255 : 67', 'DHCPREQUEST (rebind)'], 'REBIND', '', nak ? 'not my lease' : 'still silent', 'still silent');
            t += nak ? 300 : 800;
            if (nak) {
                stage('21 h · NAK', 'DHCPNAK from the real server', 'The real server hears the rebind for ' + X.addr + ', a lease it never gave. As the authority for this network it replies with a NAK, broadcast because the laptop’s address is not valid.');
                var NK: any = [RL, BC, '192.168.1.1 : 67', '255.255.255.255 : 68', 'DHCPNAK: ' + X.addr + ' is not valid here'], n0: any = leg('r', 'w', NK, '', 'NAK');
                var n1: any = leg('w', 'l', NK, '', 'NAK', n0 + 60), n2: any = leg('w', 'a', NK, '', 'NAK', n0 + 60);
                t = Math.max(n1, n2);
                ev(function (): any { setRow('cfg', 'address', 'none'); setRow('cfg', 'gateway', 'none'); setRow('cfg', 'DNS server', 'none'); setRow('cfg', 'lease', 'refused (NAK)'); setAd('l', '0.0.0.0'); setSt('l', 'address dropped'); setSt('r', 'sent NAK'); });
                t += 1200;
                R.out = ['Refused by the real server', 'The rogue went silent, so the laptop broadcast a rebind at 21 h. The real server did not recognise the lease and sent a NAK. The laptop dropped the hijacked settings and starts again from Discover, where the real server can answer.', 'warn'];
            }
            else {
                stage('24 h · EXPIRED', 'Lease expired', 'The lease ran out with no answer. The laptop must stop using ' + X.addr + ', which a server could now give to another device, and start again from Discover.');
                ev(function (): any { setRow('cfg', 'address', 'none'); setRow('cfg', 'gateway', 'none'); setRow('cfg', 'DNS server', 'none'); setRow('cfg', 'lease', 'expired'); setAd('l', '0.0.0.0'); setSt('l', 'address given up'); });
                t += 1200;
                R.out = ['Lease expired', 'A broadcast at 21 h and a unicast at 12 h got no reply, so at 24 h the laptop gave up its address and has to start again from Discover.', 'warn'];
            }
        }
        else if (W === 'a') {
            R.out = [pt + 'Hijacked: the attacker is the gateway', 'The rogue server answered first. The laptop now sends its traffic and DNS queries to 192.168.1.66, so the attacker sits in the middle. Turn on DHCP snooping to stop it.', 'warn'];
        }
        else if (rog && sn) {
            R.out = ['Rogue offer blocked', 'The attacker’s offer was dropped at the untrusted port, so the laptop only ever saw the real server’s offer and got the right gateway.', ''];
        }
        else {
            R.out = ['Joined the network', 'Four messages (Discover and Request broadcast, Offer and ACK sent to the laptop’s MAC), an ARP check, and the laptop has an address, gateway and DNS server from the router. The lease runs 24 hours.', ''];
        }
        if (W === 'r')
            R.cr.push(0);
        if (W === 'r' && ls === 'renew')
            R.cr.push(1);
        if (W === 'a' && pred === 'a')
            R.cr.push(3);
        if (rog && sn && srv && W === 'r')
            R.cr.push(4);
    }
    else {
        /* no server answered */
        stage('WAIT', 'No offer', (rog && sn) ? 'The only server that answered was the rogue one, and snooping dropped its offer. Nothing valid comes back, so the laptop waits and tries again.' : 'Nobody answers. The laptop waits, then asks again, waiting longer between tries.');
        t += 700;
        stage('RETRY', 'DHCPDISCOVER (retry)', 'Still no offer. The laptop broadcasts another Discover.');
        flood(DISC, 'DISCOVER', '', srv ? 'DHCP server hears it' : 'DHCP off: ignores', rog ? 'rogue offer dropped' : 'not a server: ignores');
        t += 500;
        stage('169.254.x.x', 'No server found', 'After several tries, many systems give themselves a link-local address from 169.254.0.0/16. It only works on the local link, with no gateway and no DNS server.');
        ev(function (): any { setRow('cfg', 'address', LL + '/16'); setRow('cfg', 'gateway', 'none'); setRow('cfg', 'DNS server', 'none'); setRow('cfg', 'lease', 'none'); setAd('l', LL); setSt('l', 'self-assigned'); });
        t += 1200;
        R.out = [pt + 'No server answered', 'The laptop gave itself ' + LL + '/16. It can only reach devices on the same link: no gateway, no DNS, no internet. Seeing 169.254.x.x usually means DHCP failed.', 'warn'];
        if (!srv)
            R.cr.push(2);
    }
    R.ev.sort(function (a?: any, b?: any): any { return a.t - b.t; });
    tEnd = t + 700;
}
function node(id?: any): any {
    var n: any = NM[id], p: any = P[id], cls: any = id === 'a' ? (cfg.rog ? 'x' : 'w') : n[2], idle: any = (id === 'a' && !cfg.rog) || (id === 'r' && !cfg.srv), e: any = sv('g', { 'class': 'nd ' + cls + (idle ? ' idle' : ''), transform: 'translate(' + p[0] + ' ' + p[1] + ') scale(1.05)' }, $('nodes')), t: any;
    e.innerHTML = '<circle class="body" r="22"/><g class="node-icon" transform="scale(0.72)">' + n[3] + '</g><text class="nname" y="40"></text><text class="naddr" y="54"></text><text class="nst" y="68"></text>';
    t = e.querySelectorAll('text');
    t[0].textContent = n[0];
    t[1].textContent = n[1];
    dom['ad' + id] = t[1];
    dom['st' + id] = t[2];
}
function draw(): any {
    var L: any = $('links'), k: any;
    L.innerHTML = '';
    $('nodes').innerHTML = '';
    $('pks').innerHTML = '';
    dom.lk = {};
    sv('rect', { 'class': 'lan', x: 8, y: 18, width: 944, height: 394, rx: 16 }, L);
    sv('text', { 'class': 'lanl', x: 22, y: 38 }, L).textContent = 'OFFICE LAN · 192.168.1.0/24';
    [['l', 'w'], ['w', 'r'], ['w', 'a']].forEach(function (x?: any): any { dom.lk[K(x[0], x[1])] = sv('line', { 'class': 'lk', x1: P[x[0]][0], y1: P[x[0]][1], x2: P[x[1]][0], y2: P[x[1]][1] }, L); });
    sv('text', { 'class': 'llab', x: 235, y: 198 }, L).textContent = 'port 1';
    sv('text', { 'class': 'llab' + (cfg.sn ? ' t' : ''), x: 455, y: 168 }, L).textContent = cfg.sn ? 'port 2 · trusted' : 'port 2';
    sv('text', { 'class': 'llab' + (cfg.sn ? ' u' : ''), x: 455, y: 262 }, L).textContent = cfg.sn ? 'port 3 · untrusted' : 'port 3';
    for (k in NM)
        node(k);
    if (!cfg.srv)
        setSt('r', 'DHCP service off');
    if (cfg.rog)
        setSt('a', 'rogue DHCP server');
    if (cfg.sn)
        setSt('w', 'snooping on');
    R.legs.forEach(function (m?: any): any {
        var A: any = P[m.a], B: any = P[m.b], dx: any = B[0] - A[0], dy: any = B[1] - A[1], n: any = Math.hypot(dx, dy), ox: any = -dy / n * 9, oy: any = dx / n * 9, w: any = Math.max(34, m.pl.length * 7.2 + 16), e: any = sv('g', { 'class': 'pk ' + m.cls }, $('pks'));
        sv('rect', { x: -w / 2, y: -11, width: w, height: 22, rx: 6 }, e);
        sv('text', { y: 1 }, e).textContent = m.pl;
        e.style.display = 'none';
        m.e = e;
        m.x0 = A[0] + ox;
        m.y0 = A[1] + oy;
        m.x1 = B[0] + ox;
        m.y1 = B[1] + oy;
        m.k = K(m.a, m.b);
    });
}
function inspect(c?: any): any {
    var f: any = c ? c.f : null, pv: any = c && c.i > 0 ? R.legs[c.i - 1].f : null, L: any = ['SOURCE MAC', 'DESTINATION MAC', 'SOURCE IP : PORT', 'DESTINATION IP : PORT', 'CARRYING'], h: any = '', i: any;
    for (i = 0; i < 5; i++)
        h += '<div class="hc' + (i === 4 ? ' w2' : '') + (pv && f && pv[i] !== f[i] ? ' chg' : '') + '"><span>' + L[i] + '</span><b>' + (f ? f[i] : '–') + '</b></div>';
    if (h !== lastH) {
        lastH = h;
        $('hd').innerHTML = h;
    }
    $('hp').textContent = c ? c.lab.toUpperCase() : 'READY';
}
function mem(): any {
    var h: any = '';
    [['cfg', 'LAPTOP · IP SETTINGS', '→'], ['srv', 'DHCP SERVER · LEASE TABLE', '→'], ['sw', 'SWITCH · MAC TABLE AND SNOOPING', '→']].forEach(function (d?: any): any {
        var r: any = ST[d[0]];
        h += '<div class="mt"><b>' + d[1] + '</b>' + (r.length ? r.map(function (x?: any): any { return '<div class="mr"><span>' + x[0] + '</span><i>' + d[2] + '</i><span>' + x[1] + '</span></div>'; }).join('') : '<div class="mr em">empty</div>') + '</div>';
    });
    if (h !== lastR) {
        lastR = h;
        $('mem').innerHTML = h;
    }
}
function trail(now?: any): any {
    var h: any = '', i: any, x: any;
    for (i = 0; i < R.tr.length; i++) {
        x = R.tr[i];
        if (now >= x.t)
            h += (h ? '<span class="arw">→</span>' : '') + '<span class="tc ok">' + x.txt + '</span>';
    }
    h = h || '<span class="tc">Press Send to follow the exchange.</span>';
    if (h !== lastT) {
        lastT = h;
        $('trail').innerHTML = h;
    }
}
function render(now?: any): any {
    while (R.ev.length && R.ev[0].t <= now)
        R.ev.shift().f();
    var on: any = {}, cur: any = null, k: any;
    R.legs.forEach(function (m?: any): any {
        var f: any = (now - m.t0) / (m.t1 - m.t0);
        if (f < 0) {
            m.e.style.display = 'none';
            return;
        }
        if (!cur || m.t0 >= cur.t0)
            cur = m;
        if (f >= 1) {
            m.e.style.display = 'none';
            return;
        }
        m.e.setAttribute('transform', 'translate(' + (m.x0 + (m.x1 - m.x0) * f).toFixed(1) + ' ' + (m.y0 + (m.y1 - m.y0) * f).toFixed(1) + ')');
        m.e.style.display = '';
        on[m.k] = 1;
    });
    for (k in dom.lk) {
        var cl: any = 'lk' + (on[k] ? ' on' : '');
        if (dom.lk[k].getAttribute('class') !== cl)
            dom.lk[k].setAttribute('class', cl);
    }
    inspect(cur);
    mem();
    trail(now);
    if (!ended && now >= tEnd) {
        ended = true;
        ban(R.out[0], R.out[1], R.out[2]);
        if (!demo) {
            R.cr.forEach(function (i?: any): any { done[i] = 1; });
            upd();
        }
    }
}
function upd(): any {
    var all: any = true, first: any = -1, i: any, gets: any = cfg.srv || (cfg.rog && !cfg.sn), g: any = { 'c-s': String(cfg.srv), 'c-r': String(cfg.rog), 'c-n': String(cfg.sn), 'c-l': cfg.ls, 'c-p': pred || '' };
    for (i = 0; i < 5; i++) {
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
    $('g-p').hidden = !cfg.rog;
    $('g-l').hidden = !gets;
    Object.keys(g).forEach(function (id?: any): any { [].forEach.call($(id).children, function (b?: any): any { var o: any = b.dataset.t === g[id]; b.classList.toggle('on', o); b.setAttribute('aria-pressed', o ? 'true' : 'false'); }); });
    $('cc').textContent = 'SERVER ' + (cfg.srv ? 'ON' : 'OFF') + '  ·  ROGUE ' + (cfg.rog ? 'ON' : 'OFF') + '  ·  SNOOPING ' + (cfg.sn ? 'ON' : 'OFF');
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
    lastT = lastH = lastR = '';
    build();
    draw();
    upd();
    T0 = clock.now();
    ban(demo ? 'Preview' : 'Sending', demo ? 'Press Send to run it for real. Only real sends count toward your tasks.' : 'Follow the exchange and watch what each device learns.');
    requestAnimationFrame(loop(t));
}
function chip(box?: any, v?: any, l?: any, c?: any, fn?: any): any { var b: any = document.createElement('button'); b.className = 'chip'; b.dataset.t = v; if (c)
    b.style.setProperty('--c', c); b.innerHTML = (c ? '<i></i>' : '') + l; b.onclick = fn; $(box).appendChild(b); }
[['1', 'On', '#13c99a'], ['0', 'Off', '#94a3b8']].forEach(function (x?: any): any { chip('c-s', x[0], x[1], x[2], function (): any { cfg.srv = +x[0]; start(true); }); });
[['0', 'Off', '#94a3b8'], ['1', 'On', '#e5484f']].forEach(function (x?: any): any { chip('c-r', x[0], x[1], x[2], function (): any { cfg.rog = +x[0]; start(true); }); });
[['0', 'Off', '#94a3b8'], ['1', 'On', '#1764ed']].forEach(function (x?: any): any { chip('c-n', x[0], x[1], x[2], function (): any { cfg.sn = +x[0]; start(true); }); });
[['none', 'Just join', '#94a3b8'], ['renew', 'Renew at 12 h', '#13c99a'], ['outage', 'Server fails', '#f0b84a']].forEach(function (x?: any): any { chip('c-l', x[0], x[1], x[2], function (): any { cfg.ls = x[0]; start(true); }); });
[['r', '192.168.1.1'], ['a', '192.168.1.66'], ['none', 'None']].forEach(function (x?: any): any { chip('c-p', x[0], x[1], '', function (): any { pred = pred === x[0] ? null : x[0]; upd(); ban(pred ? 'Prediction set' : 'Prediction cleared', pred ? 'Press Send and watch which offer the laptop takes.' : 'Pick one to make a prediction.'); }); });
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

export default function VisualizeScreen({ topicId = "8-1", continueHref = "/learn/modules/networking/lesson?topic=8-1&stage=game", tracker = { label: "NETWORKING · MODULE 08 · TOPIC 8.1", exitHref: "/learn/modules/networking#module-8", xp: 40 } }: { topicId?: string; continueHref?: string; tracker?: { label: string; exitHref: string; xp: number } }) {
  const mount = useRef<HTMLDivElement>(null);
  const [tasksComplete, setTasksComplete] = useState(false);
  useEffect(() => {
    const root = mount.current;
    if (!root) return;
    root.innerHTML = SIMULATION_MARKUP;
    return mountSimulation(root, setTasksComplete);
  }, []);
  return <div className="vz81-page">
    <StepTracker current="visualize" topicSlug={topicId} progressPct={40} {...tracker} />
    <div className="vz81-sim" ref={mount} />
    <footer className="vz81-footer">
      <Link className="btn" href={"/learn/modules/networking/lesson?topic=" + topicId + "&stage=concept"}><Icon name="ic-arrow-l" size={14} /> Back to Concept</Link>
      <StageContinue disabled={!tasksComplete} topicId={topicId} stage="visualize" href={continueHref} style={{ background:"linear-gradient(120deg,#1d4ed8,#38bdf8)", color:"#fff" }}>Continue to Game <Icon name="ic-arrow" size={15} /></StageContinue>
    </footer>
  </div>;
}
