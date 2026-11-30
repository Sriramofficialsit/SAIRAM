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
const SIMULATION_MARKUP = "<main class=\"app\">\n <section class=\"left\">\n  <div class=\"heading\"><div class=\"eye\">VISUALIZATION · TOPIC 8.5 · CAPSTONE</div><h1>Follow one web visit, then break it</h1>\n   <p class=\"sub\">A laptop joins the office Wi-Fi and opens https://www.example.com. Watch Wi-Fi, DHCP, ARP, DNS, TCP, TLS and HTTP each do their part, see which steps the padlock really covers, then pick an attack and switch its defence on or off.</p></div>\n  <div class=\"sim\">\n   <div class=\"top\"><span class=\"network-ready\"><i></i>Ready</span><div class=\"pill\" id=\"cc\"></div><div class=\"top-actions\"><button type=\"button\" class=\"rp\" id=\"rp\">REPLAY</button><button type=\"button\" class=\"continue\" id=\"sd\">SEND</button></div></div>\n   <div class=\"controlbar\">\n    <div class=\"controlgroup\"><span class=\"lb\">ATTACK</span><div class=\"chips\" id=\"c-a\"></div></div>\n    <div class=\"controlgroup\" id=\"g-d\"><span class=\"lb\">DEFENCE</span><div class=\"chips\" id=\"c-d\"></div><span id=\"dn\"></span></div>\n    <div class=\"controlgroup\" id=\"g-p\"><span class=\"lb\">PREDICT: THE PADLOCK PROTECTS</span><div class=\"chips\" id=\"c-p\"></div></div>\n   </div>\n   <div class=\"netwrap\">\n    <svg id=\"map\" viewBox=\"0 0 960 420\" role=\"img\" aria-label=\"A laptop connects through a Wi-Fi access point and router across the internet to DNS servers and a web server, with an optional attacker\">\n     <g id=\"links\"></g><g id=\"nodes\"></g><g id=\"pks\"></g>\n    </svg>\n   </div>\n   <div class=\"legend\" aria-hidden=\"true\">\n    <span><i style=\"background:#fff1bd;border-color:#f3b72e\"></i>Readable beyond the Wi-Fi link</span>\n    <span><i style=\"background:#e5edff;border-color:#1764ed\"></i>Encrypted</span>\n    <span><i style=\"background:#fff0f0;border-color:#ed626b\"></i>Via the attacker</span>\n   </div>\n   <div class=\"ban\" role=\"status\" aria-live=\"polite\"><i id=\"bi\">✓</i><div><b id=\"bt\"></b><span id=\"bx\"></span></div></div>\n   <div class=\"cap\">THE VISIT, STEP BY STEP</div>\n   <div class=\"trail\" id=\"trail\"></div>\n   <div class=\"stepsrow\">\n    <div class=\"st\" id=\"s1\"><div class=\"ck\">✓</div><div><b>1. Run a clean visit</b><span>Attack None. Press Start.</span></div></div>\n    <div class=\"st\" id=\"s2\"><div class=\"ck\">✓</div><div><b>2. Predict the padlock</b><span>Pick what it protects, then start.</span></div></div>\n    <div class=\"st\" id=\"s3\"><div class=\"ck\">✓</div><div><b>3. Break an early step</b><span>Evil twin, rogue DHCP or ARP spoof, defence Off.</span></div></div>\n    <div class=\"st\" id=\"s4\"><div class=\"ck\">✓</div><div><b>4. Break a later step</b><span>DNS, SYN flood, certificate or lookalike, Off.</span></div></div>\n    <div class=\"st\" id=\"s5\"><div class=\"ck\">✓</div><div><b>5. Switch a defence on</b><span>Any attack, defence On.</span></div></div>\n   </div>\n  </div>\n </section>\n <aside class=\"right\" aria-label=\"Packet and NAT details\">\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>WHAT SOMEONE ON THE PATH SEES</b><span class=\"hop\" id=\"hp\">READY</span></div><pre id=\"cap\"></pre></section>\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>WHAT THE LAPTOP NOW KNOWS</b></div><div id=\"kn\"></div></section>\n  <section class=\"sidecard tl\"><div class=\"sidehead\"><b>TIMELINE · 30 MS ROUND TRIP, ILLUSTRATIVE</b></div><div id=\"tl\"></div></section>\n  <section class=\"sidecard tipc\"><div class=\"sidehead\"><b>TIP</b></div><p id=\"tip\"></p></section>\n </aside>\n \n<p class=\"task-status\" id=\"task-status\" role=\"status\"></p></main>";

// Adapted from Networking_6_3_viz.html. This imperative SVG engine owns only
// its mount subtree; React owns the lesson chrome and server-backed progress.
function mountSimulation(root: HTMLDivElement) {
  const clock = new PlaybackClock();
  mountSpeedControl(root.querySelector(".controlbar")!, clock);
  const sidebar = root.querySelector<HTMLElement>(".right")!;
  const details = document.createElement("section"); details.className = "sidecard simulation-events";
  for (const selector of [".ban", ".cap", ".trail"]) { const element = root.querySelector(selector); if (element) details.appendChild(element); }
  sidebar.append(details); root.querySelector(".sim")!.appendChild(root.querySelector(".task-status")!);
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
var RM: any = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches, SPEED: any = 1.1;
var P: any = { l: [88, 190], w: [246, 190], r: [417, 190], n: [587, 190], d: [821, 95], s: [821, 300], x: [417, 330] };
var IC: any = { c: '<rect class="ic" x="-11" y="-9" width="22" height="14" rx="2"/><path class="ic" d="M-15 8h30"/>',
    w: '<path class="ic" d="M-12-2q12-12 24 0M-7 3q7-7 14 0"/><circle class="ic" cx="0" cy="8" r="1"/>',
    r: '<rect class="ic" x="-11" y="-4" width="22" height="9" rx="2"/><path class="ic" d="M-6-8l-3 4M6-8l3 4"/>',
    i: '<circle class="ic" r="10"/><path class="ic" d="M-10 0h20M0-10q-7 10 0 20M0-10q7 10 0 20"/>',
    e: '<path class="ic" d="M-12 0q12-13 24 0q-12 13-24 0z"/><circle class="ic" r="3.5"/>' };
var NM: any = { l: ['Laptop', '192.168.1.50', 's', IC.c], w: ['Wi-Fi AP + switch', 'WPA3', 'w', IC.w], r: ['Router', 'DHCP · DNS · NAT', 'r', IC.r], n: ['Internet', 'many routers', 'w', IC.i], d: ['DNS servers', 'resolver · root · TLD', 'w', IC.r], s: ['Web server', '203.0.113.5', 'r', IC.r], x: ['Attacker', '00:1a:2b:de:ad:66', 'x', IC.e] };
var AT: any = { none: { n: 'None', d: '', e: 0 }, evil: { n: 'Evil twin', d: 'WPA3-Enterprise (802.1X) with certificate checks', e: 1, xp: [246, 330] }, dhcp: { n: 'Rogue DHCP', d: 'DHCP snooping', e: 1 }, arp: { n: 'ARP spoof', d: 'Dynamic ARP Inspection', e: 1 },
    dns: { n: 'Forged DNS', d: 'encrypted DNS (DoH or DoT) to a DNSSEC-validating resolver', e: 2, xp: [619, 330] }, syn: { n: 'SYN flood', d: 'SYN cookies', e: 2, xp: [619, 330] }, cert: { n: 'Fake certificate', d: 'certificate checks, with HSTS so the warning cannot be clicked through', e: 2 }, phish: { n: 'Lookalike site', d: 'check the name, not just the padlock', e: 2 } };
var STN: any = ['Wi-Fi', 'DHCP', 'Browser', 'ARP', 'DNS', 'TCP', 'TLS', 'HTTP', 'More'];
var TLB: any = [['DNS lookup', 40, 67], ['TCP handshake', 30, 50], ['TLS handshake', 30, 50], ['Request → page', 40, 67], ['More requests', 'same connection', 100]];
var TIPS: any = ['Leave the attack on None and press Start Visit. Follow all nine steps.', 'Pick what the padlock protects, with attack None, then start the visit.', 'Pick Evil twin, Rogue DHCP or ARP spoof, keep the defence Off, and start.', 'Pick Forged DNS, SYN flood, Fake certificate or Lookalike site, defence Off, and start.', 'Pick any attack, switch the defence On and start. Where does it stop?'];
var cfg: any = { a: 'none', d: 0 }, pred: any = null, tok: any = 0, T0: any = 0, tEnd: any = 0, S: any = [], out: any = null, cr: any = [], ended: any = false, demo: any = true, fin: any = false, done: any = [0, 0, 0, 0, 0], applied: any = -1, dom: any = {}, K: any = {}, lastT: any = '', lastK: any = '', lastS: any = '';
function ban(t?: any, x?: any, k?: any): any { $('bt').textContent = t; $('bx').textContent = x; var i: any = $('bi'); i.textContent = k ? '!' : '✓'; i.style.background = k ? 'linear-gradient(135deg,#e0a21f,#f5c96d)' : ''; }
function setSt(d?: any, s?: any): any { if (dom['st' + d])
    dom['st' + d].textContent = s; }
function dur(p?: any): any { return 350 + (p.length - 1) * 170; }
function rev(p?: any): any { return p.slice().reverse(); }
function lg(p?: any, l?: any, k?: any, d?: any): any { return { p: p, l: l, k: p.indexOf('x') > -1 ? 'atk' : k, d: d || 0 }; }
function build(): any {
    var A: any = cfg.a, D: any = cfg.d, on: any = !D, t: any = 0, ev: any = A === 'evil' && on, rg: any = A === 'dhcp' && on, as: any = A === 'arp' && on, fd: any = A === 'dns' && on, sf: any = A === 'syn' && on, fc: any = A === 'cert' && on, ph: any = A === 'phish', ce: any = A === 'cert', via: any = rg || as || ce, fx: any = fd || rg, SITE: any = ph ? 'www.examp1e.com' : 'www.example.com', early: any = null;
    S = [];
    out = null;
    cr = [];
    K = {};
    P.x = (AT[A].xp || [417, 330]).slice();
    function add(o?: any): any { o.t0 = t; o.len = o.chk ? 1500 : Math.max.apply(null, o.legs.map(function (L?: any): any { return L.d + dur(L.p); })) + 260; t += o.len; S.push(o); return o; }
    function cR(v?: any): any { return ['l', ev ? 'x' : 'w'].concat(v ? ['x'] : []).concat(['r']); }
    function toS(): any { if (rg)
        return ['l', 'w', 'x']; var p: any = cR(via).concat(['n']); return p.concat(fd ? ['x'] : ['s']); }
    var dest: any = fx ? 'the attacker’s server' : ph ? 'the lookalike site' : 'the web server';
    /* 1 Wi-Fi */
    var a1: any = ['x', 'l'], a2: any = ev ? ['l', 'x'] : ['l', 'w'];
    add({ n: 'Wi-Fi', g: 0, t: 'Join the WPA3 network', b: A === 'evil' ? (ev ? 'The attacker copied the network name with a stronger signal. It knows the office Wi-Fi password, as everyone in the office does, so it completes WPA3’s SAE exchange and the laptop joins it. WPA3-Personal proves the AP knows the password, not that it is the real AP.' : 'Here the office uses WPA3-Enterprise: each user logs in with 802.1X, and the laptop expects the login server’s certificate for radius.corp.example. The twin cannot present it, so the laptop refuses the twin and joins the real AP.') : 'The laptop finds the office network from its beacons, associates, and completes WPA3’s password exchange and 4-way handshake. Its frames to the AP are now encrypted.',
        legs: A === 'evil' ? [lg(a1, 'Beacon (copy)', 'atk', 0), lg(a2, ev ? 'SAE + 4-way' : '802.1X + 4-way', 'enc', dur(a1))] : [lg(['l', 'w'], 'SAE + 4-way', 'enc', 0), lg(['w', 'l'], 'keys ready', 'enc', dur(['l', 'w']))],
        c: ev ? '<span class="c"># on the radio link only</span>\n<b class="r">SAE with the attacker’s AP: it knows the password</b>\n4-way handshake with the attacker' : A === 'evil' ? '<span class="c"># on the radio link only</span>\n802.1X login · server certificate checked: radius.corp.example\n<b class="r">twin’s certificate rejected</b> · 4-way with the real AP' : '<span class="c"># on the radio link only</span>\nSAE commit / confirm\n4-way handshake, then encrypted frames', k: { wifi: ev ? ['the attacker’s AP', 1] : ['WPA3 · radio encrypted', 0] }, bad: ev, w: -1 });
    /* 2 DHCP */
    var d1: any = cR(false), dl: any = [lg(d1, 'DHCP Discover', '', 0)];
    if (rg)
        dl.push(lg(['x', 'w', 'l'], 'Offer (rogue)', 'atk', dur(d1) * .5), lg(rev(d1), 'Offer (late)', '', dur(d1)));
    else if (A === 'dhcp')
        dl.push(lg(['x', 'w'], 'Offer dropped', 'atk', dur(d1) * .5), lg(rev(d1), 'Offer + ACK', '', dur(d1)));
    else
        dl.push(lg(rev(d1), 'Offer + ACK', '', dur(d1)));
    add({ n: 'DHCP', g: 1, t: 'DHCP: address, gateway, DNS', b: rg ? 'The attacker’s offer arrives first and names the attacker as gateway and DNS server. The laptop takes it.' : A === 'dhcp' ? 'DHCP snooping on the switch drops the offer arriving on the attacker’s untrusted port, so only the real server’s offer reaches the laptop.' : 'Discover, Offer, Request, ACK. The router’s DHCP server lends 192.168.1.50 for 24 hours and names 192.168.1.1 as gateway and DNS server.',
        legs: dl, c: '<span class="c"># UDP 68 → 67 · not encrypted past the Wi-Fi link</span>\nDHCPDISCOVER (broadcast)\nDHCPOFFER: 192.168.1.' + (rg ? '77 · gateway <b class="r">192.168.1.66</b>' : '50 · gateway 192.168.1.1') + '\nDNS server: ' + (rg ? '<b class="r">192.168.1.66</b>' : '192.168.1.1'),
        k: { ip: [rg ? '192.168.1.77/24' : '192.168.1.50/24', 0], gw: [rg ? '192.168.1.66 (attacker)' : '192.168.1.1', rg ? 1 : 0] }, bad: rg, w: -1 });
    /* 3 Browser */
    add({ n: 'Browser', g: 2, chk: 1, t: 'Enter is pressed', b: ph ? 'The user types https://www.examp1e.com. Look closely: a 1 stands where the l should be. https means TLS on port 443, and caches are empty.' : 'The browser reads https://www.example.com: https means TLS on port 443, and the name must become an address. Both DNS caches are empty.', c: '<span class="c"># nothing on the wire yet</span>\nURL: https://' + SITE, w: 0 });
    if (ph && D) {
        out = ['Lookalike spotted', 'You read the name, not just the padlock, and stopped at www.examp1e.com before sending anything.', ''];
        cr.push(4);
        tEnd = t;
        return;
    }
    /* 4 ARP */
    var q4: any = rg ? ['l', 'w', 'x'] : cR(false), al: any = [lg(q4, 'ARP who has ' + (rg ? '.66' : '.1') + '?', '', 0)];
    if (rg || as || ce)
        al.push(lg(['x', 'w', 'l'], 'ARP reply', 'atk', dur(q4) * .6));
    else if (A === 'arp')
        al.push(lg(['x', 'w'], 'Forged (dropped)', 'atk', dur(q4) * .5), lg(rev(q4), 'ARP reply', '', dur(q4)));
    else
        al.push(lg(rev(q4), 'ARP reply', '', dur(q4)));
    add({ n: 'ARP', g: 3, t: 'ARP for the gateway', b: rg ? 'DHCP named 192.168.1.66 as the gateway, so the laptop asks for that address, and the attacker answers honestly: it is 192.168.1.66.' : ce ? 'To get into the path for the certificate attack, the attacker ARP-spoofs first: it keeps sending replies nobody asked for, each claiming 192.168.1.1, so its MAC address overwrites the gateway’s in the laptop’s cache.' : via ? 'The attacker keeps sending ARP replies nobody asked for, each claiming 192.168.1.1, so its MAC address overwrites the real gateway’s in the laptop’s cache. Frames for the gateway now go to the attacker.' : A === 'arp' ? 'Dynamic ARP Inspection on the switch drops the forged replies, so only the real gateway’s answer is used.' : 'The DNS server is on the laptop’s own network, and it is the gateway too, so one ARP answer serves every packet that follows.',
        legs: al, c: '<span class="c"># ARP is never encrypted</span>\nWho has ' + (rg ? '192.168.1.66' : '192.168.1.1') + '? Tell 192.168.1.50\n… is at ' + (via ? '<b class="r">00:1a:2b:de:ad:66</b>' : '00:1a:2b:3c:4d:01'), k: { mac: [via ? '…de:ad:66 (attacker)' : '…4d:01', via ? 1 : 0] }, bad: as || ce, w: -1 });
    /* 5 DNS */
    var dn: any = cR(via).concat(['n', 'd']), dd: any = A === 'dns' && D, dl5: any = rg ? [lg(['l', 'w', 'x'], 'DNS query', '', 0), lg(['x', 'w', 'l'], 'Forged answer', 'atk', dur(['l', 'w', 'x']))] : [lg(dn, dd ? 'DoH query' : 'DNS query', dd ? 'enc' : '', 0)];
    if (fd)
        dl5.push(lg(['x', 'n', 'r', 'w', 'l'], 'Forged answer', 'atk', dur(dn) * .6));
    else if (A === 'dns')
        dl5.push(lg(['x', 'n'], 'Forged (rejected)', 'atk', dur(dn) * .6));
    if (!rg)
        dl5.push(lg(rev(dn), dd ? 'DoH answer' : 'DNS answer', dd ? 'enc' : '', dur(dn)));
    add({ n: 'DNS', g: 4, t: 'DNS: name to address', b: rg ? 'DHCP named the attacker as the DNS server, so the laptop asks the attacker directly. There is no race to win: it simply answers with 203.0.113.66, an address it controls.' : fd ? 'The forged answer arrives first and points ' + SITE + ' at 203.0.113.66, the attacker’s server.' : A === 'dns' ? 'The laptop sends its question over DoH, inside an encrypted, authenticated connection to its resolver. The forged plain-DNS reply is not part of that connection, so it is ignored. The resolver checks its own lookups with DNSSEC signatures, which a forgery lacks.' : ph ? 'The lookalike name is real and registered by the attacker, so DNS honestly returns the attacker’s address.' : 'The resolver asks a root server, a .com server and the authoritative server, and returns 203.0.113.5 with a TTL of 3600 seconds. About 40 ms.',
        legs: dl5, c: dd ? '<span class="c"># DNS over HTTPS · TCP 443 · encrypted</span>\nquery and answer hidden from the path\nforged plain-DNS reply ignored' : '<span class="c"># plain DNS · UDP 53 · readable</span>\nQuery: A ' + SITE + '\nAnswer: ' + (fx ? '<b class="r">203.0.113.66</b>' : ph ? '203.0.113.99' : '203.0.113.5'), k: { site: [fx ? '203.0.113.66 (attacker)' : ph ? '203.0.113.99 (lookalike)' : '203.0.113.5', fx || ph ? 1 : 0] }, bad: fd || ph, w: 1 });
    /* 6 TCP */
    var tp: any = toS(), tl: any = [];
    if (A === 'syn')
        tl.push(lg(['x', 'n', 's'], 'SYN flood', 'atk', 0));
    tl.push(lg(tp, 'SYN', '', A === 'syn' ? 250 : 0));
    if (!sf)
        tl.push(lg(rev(tp), 'SYN-ACK', '', dur(tp) + (A === 'syn' ? 250 : 0)));
    add({ n: 'TCP', g: 5, t: 'TCP handshake', b: sf ? 'Thousands of fake SYNs fill the server’s queue, so the laptop’s SYN gets no answer.' : A === 'syn' ? 'The flood arrives, but SYN cookies let the server answer without storing a half-open connection, so the real handshake still works. (They do not help against a flood big enough to fill the server’s bandwidth; that needs filtering upstream.)' : 'SYN, SYN-ACK, ACK. The router lowers TTL and NAT rewrites 192.168.1.50:51514 to 198.51.100.4:40001. One round trip: 30 ms.',
        legs: tl, c: '<span class="c"># TCP headers are visible</span>\n192.168.1.50:51514 → ' + (fx ? '<b class="r">203.0.113.66</b>' : '203.0.113.5') + ':443 [SYN]\nNAT: 198.51.100.4:40001', k: { tcp: [sf ? 'timed out' : 'established', sf ? 1 : 0] }, bad: sf, w: 2 });
    if (sf) {
        add({ n: 'TIMEOUT', g: 5, chk: 1, t: 'The connection times out', b: 'The server is overwhelmed and never answers. The visit stops here.', c: '<span class="c"># no SYN-ACK</span>', w: 2 });
        out = ['SYN flood: the visit failed', 'The server spent its queue on fake connections, so the real visitor got nothing. SYN cookies are the defence.', 'warn'];
        cr.push(3);
        tEnd = t;
        return;
    }
    /* 7 TLS */
    add({ n: 'TLS', g: 6, t: 'TLS handshake', b: (ce ? 'The attacker intercepts the ClientHello and answers the handshake itself, while opening its own TLS connection to the real server. ' : '') + 'ClientHello names ' + SITE + '. ' + (ce ? 'The attacker' : 'The server') + ' answers with its key share and, encrypted, its certificate and a CertificateVerify signature made with the certificate’s private key. Another round trip: 30 ms.', legs: [lg(tp, 'ClientHello', '', 0), lg(rev(tp), 'ServerHello', 'enc', dur(tp))],
        c: '<span class="c"># TLS 1.3 · first message readable</span>\nClientHello\n<b class="r">server name (SNI): ' + SITE + '</b>\nencrypted: certificate, CertificateVerify, Finished', w: 2 });
    if (fx) {
        add({ n: 'CERT', g: 6, chk: 1, t: 'The certificate check fails', b: 'The attacker’s server has no valid certificate for www.example.com. It could copy the real one, but without its private key it cannot sign CertificateVerify. The browser blocks the page.', c: '<span class="c"># inside the browser</span>\nno trusted certificate for www.example.com with a valid signature', k: { tls: ['blocked: bad certificate', 1] }, w: 3 });
        out = ['Wrong server, caught by TLS', (rg ? 'The rogue DHCP server made the attacker the gateway and the DNS server, so everything before TLS was exposed and it sent the laptop to its own address. ' : 'The forged DNS answer sent the laptop to the attacker, ') + 'but TLS’s certificate check stopped the page. Without HTTPS the fake page would have loaded.', 'warn'];
        cr.push(rg ? 2 : 3);
        tEnd = t;
        return;
    }
    if (A === 'cert') {
        add({ n: 'CERT', g: 6, chk: 1, t: fc ? 'The laptop accepts the certificate' : 'The browser blocks the certificate', b: fc ? 'The attacker presented its own certificate for www.example.com. It does not chain to a trusted root, but this site does not use HSTS, so the user could click past the warning, and did. The laptop now trusts the attacker’s key.' : 'The attacker’s certificate does not chain to a trusted root, so the browser blocks the page. Because the site uses HSTS, the browser offers no way to click past the warning.', c: '<span class="c"># inside the browser</span>\nchain: ' + (fc ? '<b class="r">self-made, accepted anyway</b>' : 'not trusted: blocked'), k: { tls: [fc ? 'attacker’s certificate accepted' : 'blocked: not trusted', fc ? 1 : 0] }, bad: fc, w: 3 });
        if (!fc) {
            out = ['Fake certificate blocked', 'The attacker was in the path through ARP spoofing, but its certificate did not chain to a trusted root. With HSTS the browser gave no option to click through, so the visit stopped before any request was sent.', ''];
            cr.push(4);
            tEnd = t;
            return;
        }
    }
    else
        add({ n: 'CERT', g: 6, chk: 1, t: 'The certificate checks out', b: 'The chain leads to a trusted root, the dates are current, the name matches, and the CertificateVerify signature proves the server holds the key' + (ph ? ' the lookalike name, because the attacker bought a valid certificate for it' : '') + '. The padlock appears.', c: '<span class="c"># inside the browser</span>\nchain ✓  dates ✓  name ✓  key proof ✓', k: { tls: ['valid certificate', 0] }, w: 3 });
    /* 8 HTTP */
    add({ n: 'HTTP', g: 7, t: 'GET / inside TLS', b: fc ? 'On the wire this is still TLS, but the laptop’s TLS ends at the attacker. It decrypts the request, reads it, and re-encrypts it on its own connection to the real server.' : ph ? 'The page loads over genuine HTTPS. The padlock is real, but the site is not.' : 'The browser sends GET / with the Host header, encrypted. About 10 ms of server time, 40 ms in all. On the Wi-Fi link it is encrypted twice, by TLS and by WPA3.',
        legs: [lg(tp, 'GET /', 'enc', 0), lg(rev(tp), '200 OK', 'enc', dur(tp))], c: fc ? '<span class="c"># what the attacker reads after decrypting (still TLS on the wire)</span>\nGET / HTTP/1.1\nHost: www.example.com\n<b class="r">Cookie: session=8f3a91c2</b>' : '<span class="c"># TLS application data</span>\n17 03 03 02 64 9f 3a c1 7e 52\n08 d4 b6 e1 0c 47 2b 91 f0 6a …', k: { page: [ph ? 'a fake page, valid padlock' : '200 OK, the page', ph || fc ? 1 : 0] }, bad: fc || ph, w: 4 });
    add({ n: 'More', g: 8, t: 'Images, styles and scripts', b: 'The HTML mentions more files. HTTP/2 fetches them over the same connection, so there is no new DNS, TCP or TLS handshake. Then the page is drawn.', legs: [lg(tp, 'GET ×6', 'enc', 0), lg(rev(tp), 'files', 'enc', dur(tp))], c: '<span class="c"># same TLS connection</span>\nencrypted application data …', w: 5 });
    var pt: any = A === 'none' && pred ? 'You predicted ' + (pred === 'http' ? 'the HTTP exchange only: correct. ' : 'something else: not quite. ') : '';
    if (A === 'none') {
        out = [pt + 'Page loaded', 'Wi-Fi, DHCP, ARP, DNS, TCP, TLS and HTTP each did their part. The padlock covered only the HTTP exchange: DHCP, ARP and plain DNS ran outside it, protected only by Wi-Fi on the radio link.', ''];
        cr.push(0);
        if (pred === 'http')
            cr.push(1);
    }
    else if (ev) {
        out = ['Joined the attacker’s AP', 'The attacker knew the shared Wi-Fi password, so WPA3-Personal could not tell its AP from the real one. Every frame went through it, and it read DHCP, ARP and DNS in clear. TLS kept the page itself private. WPA3-Enterprise with certificate checks stops this.', 'warn'];
        cr.push(2);
    }
    else if (as) {
        out = ['Traffic routed through the attacker', 'The attacker’s MAC replaced the gateway’s, so it saw DNS and TCP headers, and could drop or delay packets. TLS still hid the page. Dynamic ARP Inspection stops this.', 'warn'];
        cr.push(2);
    }
    else if (fc) {
        out = ['Fake certificate accepted', 'The attacker got into the path with ARP spoofing, ended the laptop’s TLS connection itself and opened its own to the real server. Because the warning was clicked through, it read the whole exchange. Certificate checks with HSTS, which removes the click-through, stop this.', 'warn'];
        cr.push(3);
    }
    else if (ph) {
        out = ['The padlock was real, the site was not', 'TLS proved the connection was private to www.examp1e.com, not that the site was honest. Check the name, not just the padlock.', 'warn'];
        cr.push(3);
    }
    else {
        out = [AT[A].n + ' defeated', 'The defence (' + AT[A].d + ') stopped the attack at its own step, and the visit finished normally.', ''];
        cr.push(4);
    }
    tEnd = t;
}
function node(id?: any): any {
    var n: any = NM[id], p: any = P[id], idle: any = id === 'x' && (cfg.a === 'none' || cfg.a === 'phish'), nm: any = n[0], ad: any = n[1], e: any, q: any;
    if (id === 's' && cfg.a === 'phish') {
        nm = 'Lookalike site';
        ad = '203.0.113.99';
    }
    e = sv('g', { 'class': 'nd ' + (id === 's' && cfg.a === 'phish' ? 'x' : n[2]), transform: 'translate(' + p[0] + ' ' + p[1] + ') scale(1.05)' }, $('nodes'));
    if (idle)
        e.style.opacity = '.35';
    e.innerHTML = '<circle class="body" r="22"/><g class="node-icon" transform="scale(0.72)">' + n[3] + '</g><text class="nname" y="40"></text><text class="naddr" y="54"></text><text class="nst" y="68"></text>';
    q = e.querySelectorAll('text');
    q[0].textContent = nm;
    q[1].textContent = ad;
    dom['st' + id] = q[2];
}
function draw(): any {
    var L: any = $('links'), i: any, tg: any = cfg.a === 'evil' ? 'l' : cfg.a === 'dhcp' || cfg.a === 'arp' || cfg.a === 'cert' ? 'w' : 'n';
    L.innerHTML = '';
    $('nodes').innerHTML = '';
    $('pks').innerHTML = '';
    dom.lk = {};
    dom.pk = [];
    sv('rect', { 'class': 'lan', x: 18, y: 18, width: 508, height: 392, rx: 16 }, L);
    sv('text', { 'class': 'lanl', x: 38, y: 40 }, L).textContent = 'OFFICE NETWORK';
    [['l', 'w', 'wl'], ['w', 'r', ''], ['r', 'n', ''], ['n', 'd', ''], ['n', 's', '']].forEach(function (x?: any): any { dom.lk[x[0] + x[1]] = sv('line', { 'class': 'lk ' + x[2], x1: P[x[0]][0], y1: P[x[0]][1], x2: P[x[1]][0], y2: P[x[1]][1] }, L); });
    if (cfg.a !== 'none' && cfg.a !== 'phish') {
        var xl: any = sv('line', { 'class': 'lk atk2', x1: P.x[0], y1: P.x[1], x2: P[tg][0], y2: P[tg][1] }, L);
        xl.style.opacity = '.6';
    }
    for (var q in NM)
        node(q);
    setSt('x', cfg.a === 'none' || cfg.a === 'phish' ? 'idle' : AT[cfg.a].n);
    for (i = 0; i < 3; i++) {
        var g: any = sv('g', { 'class': 'pk' }, $('pks')), r: any = sv('rect', { y: -11, height: 22, rx: 6 }, g), tx: any = sv('text', { y: 1 }, g);
        g.style.display = 'none';
        dom.pk.push({ g: g, r: r, t: tx });
    }
}
function pos(p?: any, f?: any): any {
    var pts: any = p.map(function (n?: any): any { return P[n]; }), L: any = 0, i: any, seg: any = [], d: any;
    for (i = 1; i < pts.length; i++) {
        d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        seg.push(d);
        L += d;
    }
    var tgt: any = L * f;
    for (i = 0; i < seg.length; i++) {
        if (tgt <= seg[i] || i === seg.length - 1) {
            var u: any = seg[i] ? Math.min(1, tgt / seg[i]) : 1;
            return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * u, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u];
        }
        tgt -= seg[i];
    }
}
function mv(q?: any, p?: any, f?: any, lab?: any, cls?: any): any {
    var o: any = dom.pk[q], w: any = Math.max(34, lab.length * 7.2 + 16), z: any = pos(p, f);
    o.g.setAttribute('class', 'pk ' + cls);
    o.t.textContent = lab;
    o.r.setAttribute('x', -w / 2);
    o.r.setAttribute('width', w);
    o.g.setAttribute('transform', 'translate(' + z[0].toFixed(1) + ' ' + z[1].toFixed(1) + ')');
    o.g.style.display = '';
}
function know(): any {
    var R: any = [['wifi', 'Wi-Fi link'], ['ip', 'IP address'], ['gw', 'Gateway and DNS'], ['mac', 'Gateway MAC'], ['site', 'Site address'], ['tcp', 'TCP'], ['tls', 'TLS'], ['page', 'Page']], h: any = '';
    R.forEach(function (r?: any): any { var v: any = K[r[0]]; h += '<div class="mr' + (v ? (v[1] ? ' no' : ' ok') : '') + '"><span>' + r[1] + '</span><span>' + (v ? v[0] : '–') + '</span></div>'; });
    if (h !== lastK) {
        lastK = h;
        $('kn').innerHTML = h;
    }
}
function strip(gi?: any, bad?: any): any {
    var h: any = '', i: any;
    for (i = 0; i < 9; i++) {
        var on: any = gi >= i;
        h += '<div class="sg' + (on ? ' on' : '') + (bad[i] ? ' bad' : '') + '"><b>' + STN[i] + '</b>' + (i === 2 ? '' : '<i class="w"></i><i class="t"' + (i < 6 && on ? ' style="visibility:hidden"' : '') + '></i>') + '</div>';
    }
    if (h !== lastS) {
        lastS = h;
        if ($('strip'))
            $('strip').innerHTML = h;
    }
}
function tlr(wi?: any): any {
    var h: any = '', B: any = cfg.a === 'syn' && !cfg.d;
    TLB.forEach(function (b?: any, i?: any): any { var on: any = wi > i; h += '<div class="tr"><span>' + b[0] + '</span><div class="bar"><i' + (on && i === 1 && B ? ' class="bad"' : '') + ' style="width:' + (on ? (i === 1 && B ? 100 : b[2]) : 0) + '%"></i></div><span>' + (on ? (i === 1 && B ? 'timeout' : typeof b[1] === 'number' ? b[1] + ' ms' : 'none new') : '') + '</span></div>'; });
    if ($('tl').dataset.h !== h) {
        $('tl').dataset.h = h;
        $('tl').innerHTML = h;
    }
}
var BD: any = [];
function apply(i?: any): any {
    var s: any = S[i], q: any;
    ban(s.t, s.b);
    $('hp').textContent = s.n;
    if (s.k)
        for (q in s.k)
            K[q] = s.k[q];
    if (s.bad)
        BD[s.g] = 1;
    if (s.legs) {
        setSt('l', 'sending');
    }
    else
        setSt('l', s.n === 'CERT' ? 'checking certificate' : 'thinking');
    know();
    strip(s.g, BD);
    if (s.w !== undefined && s.w >= 0)
        tlr(s.w + 1);
}
function trail(el?: any): any {
    var h: any = '', i: any;
    for (i = 0; i < S.length; i++)
        if (el >= S[i].t0)
            h += (h ? '<span class="arw">→</span>' : '') + '<span class="tc ok">' + S[i].n + '</span>';
    h = h || '<span class="tc">Press Start Visit to follow it.</span>';
    if (h !== lastT) {
        lastT = h;
        $('trail').innerHTML = h;
    }
}
function render(el?: any): any {
    var i: any = 0, s: any, f: any;
    while (i + 1 < S.length && el >= S[i + 1].t0)
        i++;
    while (applied < i) {
        applied++;
        apply(applied);
    }
    dom.pk.forEach(function (o?: any): any { o.g.style.display = 'none'; });
    s = S[i];
    f = el - s.t0;
    if (s.legs)
        s.legs.forEach(function (L?: any, q?: any): any { var g: any = f - L.d; if (g >= 0 && g < dur(L.p))
            mv(q, L.p, g / dur(L.p), L.l, L.k); });
    if (s.chk || f >= 300)
        $('cap').innerHTML = s.c;
    trail(el);
    if (!ended && el >= tEnd) {
        ended = true;
        ban(out[0], out[1], out[2]);
        setSt('l', out[2] ? 'compromised or blocked' : 'page loaded');
        if (!demo) {
            cr.forEach(function (j?: any): any { done[j] = 1; });
            upd();
            if (done.every(Boolean) && !fin) {
                fin = true;
            }
        }
    }
}
function upd(): any {
    var all: any = true, first: any = -1, i: any, a: any = cfg.a;
    for (i = 0; i < 5; i++) {
        $('s' + (i + 1)).classList.toggle('d', !!done[i]);
        if (!done[i]) {
            all = false;
            if (first < 0)
                first = i;
        }
    }
    $('task-status').textContent = done.filter(Boolean).length + ' of 5 exploration tasks completed';
    $('tip').textContent = all ? 'All five tasks done. Continue to the game.' : TIPS[first];
    $('g-d').hidden = a === 'none';
    $('g-p').hidden = a !== 'none';
    $('dn').textContent = a === 'none' ? '' : 'On = ' + AT[a].d;
    var g: any = { 'c-a': a, 'c-d': String(cfg.d), 'c-p': pred || '' };
    Object.keys(g).forEach(function (id?: any): any { [].forEach.call($(id).children, function (b?: any): any { var o: any = b.dataset.t === g[id]; b.classList.toggle('on', o); b.setAttribute('aria-pressed', o ? 'true' : 'false'); }); });
    $('cc').textContent = (a === 'none' ? 'CLEAN VISIT' : AT[a].n.toUpperCase() + '  ·  DEFENCE ' + (cfg.d ? 'ON' : 'OFF'));
}
function loop(t?: any): any {
    return function f(): any {
        if (t !== tok)
            return;
        var el: any = (clock.now() - T0) * (RM ? 3 : 1) * SPEED;
        render(el);
        if (el < tEnd + 2200)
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
    applied = -1;
    lastT = lastK = lastS = '';
    BD = [];
    build();
    draw();
    upd();
    know();
    strip(-1, []);
    tlr(0);
    $('cap').innerHTML = '<span class="c"># waiting for traffic…</span>';
    $('hp').textContent = 'READY';
    T0 = clock.now();
    ban(demo ? 'Preview' : 'Visiting', demo ? 'Press Start Visit to run it for real. Only real runs count toward your tasks.' : 'Follow the visit and watch what each step exposes.');
    requestAnimationFrame(loop(t));
}
function chip(box?: any, v?: any, l?: any, c?: any, fn?: any): any { var b: any = document.createElement('button'); b.className = 'chip'; b.dataset.t = v; if (c)
    b.style.setProperty('--c', c); b.innerHTML = (c ? '<i></i>' : '') + l; b.onclick = fn; $(box).appendChild(b); }
Object.keys(AT).forEach(function (k?: any): any { chip('c-a', k, AT[k].n, k === 'none' ? '#13c99a' : '#e5484f', function (): any { cfg.a = k; start(true); }); });
[['0', 'Off', '#e5484f'], ['1', 'On', '#13c99a']].forEach(function (x?: any): any { chip('c-d', x[0], x[1], x[2], function (): any { cfg.d = +x[0]; start(true); }); });
[['all', 'Every step'], ['http', 'The HTTP exchange only'], ['wifi', 'Only the Wi-Fi link']].forEach(function (x?: any): any { chip('c-p', x[0], x[1], '', function (): any { pred = pred === x[0] ? null : x[0]; upd(); ban(pred ? 'Prediction set' : 'Prediction cleared', pred ? 'Start the visit and compare with the result at the end.' : 'Pick one to make a prediction.'); }); });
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

export default function VisualizeScreen({ topicId = "8-5", continueHref = "/learn/modules/networking/lesson?topic=8-5&stage=game", tracker = { label: "NETWORKING · MODULE 08 · TOPIC 8.5", exitHref: "/learn/modules/networking#module-8", xp: 40 } }: { topicId?: string; continueHref?: string; tracker?: { label: string; exitHref: string; xp: number } }) {
  const mount = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = mount.current;
    if (!root) return;
    root.innerHTML = SIMULATION_MARKUP;
    return mountSimulation(root);
  }, []);
  return <div className="vz85-page">
    <StepTracker current="visualize" topicSlug={topicId} progressPct={40} {...tracker} />
    <div className="vz85-sim" ref={mount} />
    <footer className="vz85-footer">
      <Link className="btn" href={"/learn/modules/networking/lesson?topic=" + topicId + "&stage=concept"}><Icon name="ic-arrow-l" size={14} /> Back to Concept</Link>
      <StageContinue topicId={topicId} stage="visualize" href={continueHref} style={{ background:"linear-gradient(120deg,#1d4ed8,#38bdf8)", color:"#fff" }}>Continue to Game <Icon name="ic-arrow" size={15} /></StageContinue>
    </footer>
  </div>;
}
