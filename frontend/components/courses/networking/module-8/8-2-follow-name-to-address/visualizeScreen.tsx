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
const SIMULATION_MARKUP = "<main class=\"app\">\n <section class=\"left\">\n  <div class=\"heading\"><div class=\"eye\">VISUALIZATION · TOPIC 8.2</div><h1>Follow the name to an address</h1>\n   <p class=\"sub\">The laptop asks for a name. Watch the resolver walk the DNS tree, skip steps it already knows, fetch different record types, then let an attacker race a forged answer and stop it with DNSSEC.</p></div>\n  <div class=\"sim\">\n   <div class=\"top\"><span class=\"network-ready\"><i></i>Ready</span><div class=\"pill\" id=\"cc\"></div><div class=\"top-actions\"><button type=\"button\" class=\"rp\" id=\"rp\">REPLAY</button><button type=\"button\" class=\"continue\" id=\"sd\">SEND</button></div></div>\n   <div class=\"controlbar\">\n    <div class=\"controlgroup\"><span class=\"lb\">RESOLVER’S CACHE</span><div class=\"chips\" id=\"c-c\"></div></div>\n    <div class=\"controlgroup\"><span class=\"lb\">RECORD</span><div class=\"chips\" id=\"c-t\"></div></div>\n    <div class=\"controlgroup\"><span class=\"lb\">ATTACKER</span><div class=\"chips\" id=\"c-a\"></div></div>\n    <div class=\"controlgroup\"><span class=\"lb\">DNSSEC</span><div class=\"chips\" id=\"c-s\"></div></div>\n    <div class=\"controlgroup\"><span class=\"lb\">LAPTOP TO RESOLVER</span><div class=\"chips\" id=\"c-d\"></div></div>\n    <div class=\"controlgroup\" id=\"g-p\"><span class=\"lb\">PREDICT: THE RESOLVER ACCEPTS</span><div class=\"chips\" id=\"c-p\"></div></div>\n   </div>\n   <div class=\"netwrap\">\n    <svg id=\"map\" viewBox=\"0 0 960 420\" role=\"img\" aria-label=\"A laptop, a recursive resolver, an attacker’s PC, and the DNS tree of root, top-level domain and authoritative servers\">\n     <g id=\"links\"></g><g id=\"nodes\"></g><g id=\"pks\"></g>\n    </svg>\n   </div>\n   <div class=\"legend\" aria-hidden=\"true\">\n    <span><i style=\"background:#fff1bd;border-color:#f3b72e\"></i>Query</span>\n    <span><i style=\"background:#eef6ff;border-color:#8cbaff;border-style:dashed\"></i>Referral</span>\n    <span><i style=\"background:#d9fbef;border-color:#16b98c\"></i>Answer</span>\n    <span><i style=\"background:#fff0f0;border-color:#ed626b\"></i>Forged or poisoned</span>\n   </div>\n   <div class=\"ban\" role=\"status\" aria-live=\"polite\"><i id=\"bi\">✓</i><div><b id=\"bt\"></b><span id=\"bx\"></span></div></div>\n   <div class=\"cap\">THE LOOKUP, STEP BY STEP</div>\n   <div class=\"trail\" id=\"trail\"></div>\n   <div class=\"stepsrow\">\n    <div class=\"st\" id=\"s1\"><div class=\"ck\">✓</div><div><b>1. Walk the tree</b><span>Empty cache. Follow root, TLD and authoritative.</span></div></div>\n    <div class=\"st\" id=\"s2\"><div class=\"ck\">✓</div><div><b>2. Hit the cache</b><span>Cache has the answer. See who is never asked.</span></div></div>\n    <div class=\"st\" id=\"s3\"><div class=\"ck\">✓</div><div><b>3. Try another record</b><span>Pick MX, PTR or another, then send.</span></div></div>\n    <div class=\"st\" id=\"s4\"><div class=\"ck\">✓</div><div><b>4. Predict the forgery</b><span>Attacker on, DNSSEC off. Pick the answer.</span></div></div>\n    <div class=\"st\" id=\"s5\"><div class=\"ck\">✓</div><div><b>5. Sign the answer</b><span>Keep the attacker, turn DNSSEC on.</span></div></div>\n   </div>\n  </div>\n </section>\n <aside class=\"right\" aria-label=\"Packet and NAT details\">\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>PACKET INSPECTOR</b><span class=\"hop\" id=\"hp\">READY</span></div><div class=\"hdr\" id=\"hd\"></div></section>\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>WHAT EACH DEVICE LEARNED</b></div><div id=\"mem\"></div></section>\n  <section class=\"sidecard tipc\"><div class=\"sidehead\"><b>TIP</b></div><p id=\"tip\"></p></section>\n </aside>\n \n<p class=\"task-status\" id=\"task-status\" role=\"status\"></p></main>";

// Adapted from Networking_6_3_viz.html. This imperative SVG engine owns only
// its mount subtree; React owns the lesson chrome and server-backed progress.
function mountSimulation(root: HTMLDivElement) {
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
  sidebar.setAttribute("aria-label", "DNS packet inspector and lookup details");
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
var P: any = { l: [110, 210], res: [360, 210], root: [760, 75], tld: [760, 205], auth: [720, 335], net: [880, 335], att: [360, 330] };
var IC: any = { c: '<rect class="ic" x="-11" y="-9" width="22" height="14" rx="2"/><path class="ic" d="M-15 8h30"/>',
    s: '<rect class="ic" x="-10" y="-11" width="20" height="9" rx="2"/><rect class="ic" x="-10" y="2" width="20" height="9" rx="2"/><path class="ic" d="M-5-6.5h.1M-5 6.5h.1"/>' };
var REC: any = {
    A: { name: 'www.example.com', real: '203.0.113.5', fake: '198.51.100.66', zone: 'com', tn: '.com TLD server', tldHost: 'a.gtld-servers.net', tldIp: '192.5.6.30', dom: 'example.com', authHost: 'ns1.example.com', authIp: '203.0.113.2', use: 'The record behind almost every web visit: name in, IPv4 address out.' },
    AAAA: { name: 'www.example.com', real: '2001:db8::5', fake: '2001:db8:66::66', zone: 'com', tn: '.com TLD server', tldHost: 'a.gtld-servers.net', tldIp: '192.5.6.30', dom: 'example.com', authHost: 'ns1.example.com', authIp: '203.0.113.2', use: 'Same job as A, for IPv6. A name can have both, and the device picks which to use.' },
    CNAME: { name: 'shop.example.com', real: 'stores.example.net. → 203.0.113.9', fake: 'evil.example.net.', zone: 'com', tn: '.com TLD server', tldHost: 'a.gtld-servers.net', tldIp: '192.5.6.30', dom: 'example.com', authHost: 'ns1.example.com', authIp: '203.0.113.2', use: 'An alias: “this name is really that name”. The resolver then looks up the target to get an address.' },
    MX: { name: 'example.com', real: '10 mail.example.com.', fake: '10 mail.evil.example.', zone: 'com', tn: '.com TLD server', tldHost: 'a.gtld-servers.net', tldIp: '192.5.6.30', dom: 'example.com', authHost: 'ns1.example.com', authIp: '203.0.113.2', use: 'Tells other mail servers where to deliver email for @example.com. The lower number is tried first.' },
    TXT: { name: 'example.com', real: '"v=spf1 mx -all"', fake: '"v=spf1 +all"', zone: 'com', tn: '.com TLD server', tldHost: 'a.gtld-servers.net', tldIp: '192.5.6.30', dom: 'example.com', authHost: 'ns1.example.com', authIp: '203.0.113.2', use: 'Free text, here an SPF policy listing which servers may send email for the domain.' },
    PTR: { name: '5.113.0.203.in-addr.arpa', real: 'www.example.com.', fake: 'trusted.evil.example.', zone: 'arpa', tn: '.arpa server', tldHost: 'a.ns.arpa', tldIp: 'a.ns.arpa', dom: '113.0.203.in-addr.arpa', authHost: 'ns.isp.example', authIp: '198.51.100.25', note: ' Shortened here: in reality the .arpa servers refer to in-addr.arpa, then to the regional registry that runs 203.in-addr.arpa, and only then to the ISP that runs 113.0.203.in-addr.arpa.', use: 'A reverse lookup: address in, name out. It walks a different branch of the tree, under in-addr.arpa.' }
};
var PLAB: any = { real: 'the real answer', fake: 'the attacker’s answer' };
var NM: any = null;
var TIPS: any = ['Empty the cache, press Send, and follow the question from the resolver to the root, the TLD and the authoritative server.', 'Set the resolver’s cache to “Has the answer” and send. Which servers are never contacted?', 'Pick a record other than A, such as MX or PTR, and send. How does the path change?', 'Turn the attacker on, keep DNSSEC off, predict which answer the laptop will accept, then send.', 'Keep the attacker on and turn DNSSEC on, then send. What happens to the forged reply?'];
var cfg: any = { cache: 'empty', rec: 'A', att: 0, sec: 0, doh: 0 }, pred: any = null, tok: any = 0, T0: any = 0, tEnd: any = 0, R: any = null, ST: any = null, ended: any = false, demo: any = true, fin: any = false, done: any = [0, 0, 0, 0, 0], lastT: any = '', lastH: any = '', lastR: any = '', dom: any = {};
function ban(t?: any, x?: any, k?: any): any { $('bt').textContent = t; $('bx').textContent = x; var i: any = $('bi'); i.textContent = k ? '!' : '✓'; i.style.background = k === 'bad' ? 'linear-gradient(135deg,#e5484f,#f58a8f)' : k ? 'linear-gradient(135deg,#e0a21f,#f5c96d)' : ''; }
function setSt(d?: any, s?: any): any { if (dom['st' + d])
    dom['st' + d].textContent = s; }
function setRow(k?: any, key?: any, val?: any, bad?: any): any { var a: any = ST[k], i: any; for (i = 0; i < a.length; i++)
    if (a[i][0] === key) {
        a[i][1] = val;
        a[i][2] = !!bad;
        return;
    } a.push([key, val, !!bad]); }
function K(a?: any, b?: any): any { return a < b ? a + '|' + b : b + '|' + a; }
function F(a?: any, b?: any, c?: any, d?: any, e?: any): any { return [a, b, c, d, e]; }
function build(): any {
    var cache: any = cfg.cache, rec: any = cfg.rec, att: any = cfg.att, sec: any = cfg.sec, doh: any = cfg.doh, Q: any = REC[rec], t: any = 0, spoof: any = !!(att && cache !== 'ans'), win: any = spoof && !sec, val: any = win ? Q.fake : Q.real, pr: any = (att && cache !== 'ans' && pred) ? pred : null, pt: any = '', LA: any = '192.168.1.50 : 53124', RL: any = doh ? '198.51.100.53 : 443' : '198.51.100.53 : 53', RU: any = '198.51.100.53 : 40412', RT: any = '198.41.0.4 : 53', TL: any = Q.tldIp + ' : 53', AU: any = Q.authIp + ' : 53', RU2: any = '198.51.100.53 : 51877', NA: any = '198.51.100.20 : 53', PU: any = 'UDP 53', P1: any = doh ? 'TCP 443 · DoH (encrypted)' : 'UDP 53 · plain', QT: any = Q.name + ' ' + rec + '?', ENCQ: any = 'encrypted: an eavesdropper cannot read the name', ENCA: any = 'encrypted: an eavesdropper cannot read the answer';
    NM = { l: ['Laptop', '192.168.1.50', 's', IC.c], res: ['Recursive resolver', '198.51.100.53', 'r', IC.s], root: ['Root server', '198.41.0.4', 'w', IC.s], tld: [Q.tn, Q.tldIp, 'w', IC.s], auth: [rec === 'CNAME' ? 'example.com server' : 'Authoritative', Q.authIp, 'o', IC.s], att: ['Attacker’s PC', '192.0.2.66', 'w', IC.c] };
    if (rec === 'CNAME')
        NM.net = ['example.net server', '198.51.100.20', 'o', IC.s];
    ST = { lap: [], res: [] };
    if (cache !== 'empty')
        ST.res.push([Q.zone + ' NS', Q.tldHost + ' (cached)', false]);
    if (cache === 'ans')
        ST.res.push([Q.name + ' ' + rec, Q.real + ' · TTL 2950 left', false]);
    R = { legs: [], ev: [], tr: [], out: null, cr: [] };
    if (pr)
        pt = 'You predicted ' + PLAB[pr] + ': ' + (pr === (win ? 'fake' : 'real') ? 'correct. ' : 'not quite. ');
    function leg(x?: any, y?: any, fl?: any, cls?: any, lab?: any, ts?: any): any {
        var A: any = P[x], B: any = P[y], dd: any = Math.hypot(B[0] - A[0], B[1] - A[1]), du: any = Math.max(460, dd * 3.4), t0: any = ts === undefined ? t : ts;
        R.legs.push({ i: R.legs.length, a: x, b: y, t0: t0, t1: t0 + du, f: fl, cls: cls || '', lab: NM[x][0] + ' → ' + NM[y][0], pl: lab });
        if (ts === undefined)
            t += du;
        return t0 + du;
    }
    function evAt(ts?: any, fn?: any): any { R.ev.push({ t: ts, f: fn }); }
    function ev(fn?: any): any { evAt(t, fn); }
    function stage(txt?: any, title?: any, body?: any, kind?: any): any { R.tr.push({ t: t, txt: txt }); evAt(t, function (): any { ban(title, body, kind); }); }
    stage('QUERY', 'Laptop asks the resolver', 'The laptop’s own cache has nothing, so its stub resolver asks the recursive resolver it got from DHCP. This is a recursive query: “find me the final answer”. ' + (doh ? 'The question travels inside HTTPS (DoH), so an eavesdropper sees only that you talked to the resolver.' : 'This is plain DNS, so anyone on the path can read the name.'));
    leg('l', 'res', F(LA, RL, P1, 'Recursive query', doh ? ENCQ : QT), '', 'QUERY');
    t += 300;
    if (cache === 'ans') {
        stage('CACHE HIT', 'Answer already cached', 'The answer is still in the resolver’s cache with 2950 seconds left, so it replies at once. The root, TLD and authoritative servers are not contacted at all.');
        ev(function (): any { setSt('res', 'answer in cache'); setSt('root', 'not asked'); setSt('tld', 'not asked'); setSt('auth', 'not asked'); });
        leg('res', 'l', F(RL, LA, P1, 'Answer', doh ? ENCA : Q.name + ' ' + rec + ' ' + Q.real + ' · TTL 2950 left'), 'ans', 'ANSWER');
        ev(function (): any { setRow('lap', Q.name + ' ' + rec, Q.real + ' · TTL 2950'); setSt('l', 'has the answer'); });
        R.out = ['Answered from cache', (att ? 'The attacker had nothing to race: no question was sent upstream, so there was nothing to forge. Spoofing only works while the resolver is waiting for an answer. ' : '') + 'When the DNS TTL reaches zero, the next query walks the tree again.', ''];
    }
    else {
        if (cache === 'empty') {
            stage('ROOT', 'Resolver asks the root', 'The resolver’s cache is empty, so it starts at the top and asks a root server.');
            leg('res', 'root', F(RU, RT, PU, 'Iterative query', QT), '', 'QUERY');
            ev(function (): any { setSt('root', 'knows only the TLDs'); });
            t += 200;
            stage('REFERRAL', 'Root refers to .' + Q.zone, 'The root does not know ' + Q.name + '. It only knows who runs ' + Q.zone + ', so it sends a referral one level down.');
            leg('root', 'res', F(RT, RU, PU, 'Referral', 'Referral: ask the ' + Q.zone + ' servers, ' + Q.tldHost + (Q.tldIp !== Q.tldHost ? ' (' + Q.tldIp + ')' : '') + (sec ? ' · + DS for ' + Q.zone + ' (signed)' : '')), 'ref', 'REFERRAL');
            ev(function (): any { setRow('res', Q.zone + ' NS', Q.tldHost, false); });
            t += 300;
        }
        else {
            stage('ROOT SKIPPED', 'Root skipped', 'The resolver already knows the servers for ' + Q.zone + ' from an earlier lookup, so it goes straight to the TLD.');
            t += 1200;
        }
        stage('TLD', 'Resolver asks the TLD', 'The resolver asks a ' + Q.zone + ' server the same question.');
        leg('res', 'tld', F(RU, TL, PU, 'Iterative query', QT), '', 'QUERY');
        ev(function (): any { setSt('tld', 'knows who runs ' + Q.dom); });
        t += 200;
        stage('REFERRAL', 'TLD refers to the domain’s servers', 'The ' + Q.zone + ' server does not hold the records either, but knows which servers do, and refers the resolver to them.' + (Q.note || '') + (sec ? ' With DNSSEC, each referral also carries a DS record: a signed fingerprint of the next zone’s key. This chain of trust, starting at the root, is what the resolver checks the final answer against.' : ''));
        leg('tld', 'res', F(TL, RU, PU, 'Referral', 'Referral: ask ' + Q.authHost + ' (' + Q.authIp + ')' + (sec ? ' · + DS for ' + Q.dom + ' (signed)' : '')), 'ref', 'REFERRAL');
        ev(function (): any { setRow('res', Q.dom + ' NS', Q.authHost, false); });
        t += 300;
        stage('AUTH', 'Resolver asks the authoritative server', (cache === 'empty' ? 'On the third query' : 'On the second query') + ', the question reaches the server that is authoritative for ' + Q.dom + '.' + (spoof ? ' The attacker cannot see this question. It only knows roughly when it is sent, so it floods the resolver with forged replies, each guessing the 16-bit query ID and the random source port. One guess has to match before the real answer arrives.' : ''));
        var qEnd: any = leg('res', 'auth', F(RU, AU, PU, 'Iterative query', QT), '', 'QUERY'), fEnd: any = 0, rEnd: any;
        ev(function (): any { setSt('auth', 'authoritative: answers'); if (spoof)
            setSt('att', 'flooding guessed replies'); });
        t = qEnd;
        stage('ANSWER', spoof ? 'Two answers race back' : 'Authoritative answer', win ? 'The forged reply arrives first. The resolver has no signature to check, so it accepts it. The real answer arrives late and is ignored.' :
            spoof ? 'One forged reply arrives first and matches the query, so the resolver stops waiting. With DNSSEC it then checks for the domain owner’s signature. The forgery has none, so it is marked bogus and thrown away. The real reply arrives after the query was closed, so it is discarded too.' :
                'The authoritative server gives the real answer, with a TTL of 3600 seconds. The resolver caches it, along with the referrals it collected on the way.', win ? 'warn' : '');
        if (spoof)
            fEnd = leg('att', 'res', F('claims ' + AU, RU, PU, 'Forged answer', Q.name + ' ' + rec + ' ' + Q.fake + ' · ' + (sec ? 'no signature (no RRSIG)' : 'TTL 3600') + ' · guessed ID and port · really sent by the attacker'), 'atk', 'FORGED', qEnd);
        rEnd = leg('auth', 'res', F(AU, RU, PU, 'Answer', Q.name + ' ' + rec + ' ' + Q.real + ' · TTL 3600' + (sec ? ' · signed (RRSIG)' : '')), 'ans', 'ANSWER', qEnd + (spoof ? 250 : 0));
        if (win) {
            evAt(fEnd, function (): any { setSt('res', 'accepts the forged answer'); setRow('res', Q.name + ' ' + rec, Q.fake + ' · TTL 3600 · FORGED', true); });
            evAt(rEnd, function (): any { setSt('res', 'ignores the late answer'); });
        }
        else if (spoof) {
            evAt(fEnd, function (): any { setSt('res', 'no signature: bogus, dropped'); });
            evAt(rEnd, function (): any { setSt('res', 'late reply: query closed'); });
        }
        else {
            evAt(rEnd, function (): any { setSt('res', 'answer cached'); setRow('res', Q.name + ' ' + rec, Q.real + ' · TTL 3600', false); });
        }
        t = Math.max(rEnd, fEnd) + 300;
        if (spoof && sec) {
            stage('ASK AGAIN', 'Resolver asks again', 'Because the answer it received was bogus, the resolver sends the question again with a new query ID and source port. The attacker can keep forging, but without the owner’s key it can never produce a valid signature.');
            leg('res', 'auth', F(RU2, AU, PU, 'Iterative query (retry)', QT), '', 'QUERY');
            leg('auth', 'res', F(AU, RU2, PU, 'Answer', Q.name + ' ' + rec + ' ' + Q.real + ' · TTL 3600 · signed (RRSIG)'), 'ans', 'ANSWER');
            ev(function (): any { setSt('res', 'signature valid, cached'); setRow('res', Q.name + ' ' + rec, Q.real + ' · TTL 3600 · verified', false); });
            t += 300;
        }
        if (rec === 'CNAME' && !win) {
            stage('FOLLOW ALIAS', 'Follow the alias', 'The answer is an alias, so the resolver must now look up its target, stores.example.net. That is a different zone, so ns1.example.com cannot answer it. The resolver already knows the .net servers (the same a.gtld-servers.net machines also serve .net), so it asks them.');
            ev(function (): any { setRow('res', 'net NS', 'a.gtld-servers.net (cached)', false); setSt('tld', 'also serves .net'); });
            leg('res', 'tld', F(RU, TL, PU, 'Iterative query', 'stores.example.net A?'), '', 'QUERY');
            t += 200;
            leg('tld', 'res', F(TL, RU, PU, 'Referral', 'Referral: ask ns1.example.net (198.51.100.20)' + (sec ? ' · + DS for example.net (signed)' : '')), 'ref', 'REFERRAL');
            ev(function (): any { setRow('res', 'example.net NS', 'ns1.example.net', false); });
            t += 300;
            stage('ALIAS TARGET', 'Ask example.net’s server', 'The resolver asks the server that is authoritative for example.net and gets the address.');
            leg('res', 'net', F(RU, NA, PU, 'Iterative query', 'stores.example.net A?'), '', 'QUERY');
            ev(function (): any { setSt('net', 'authoritative: answers'); });
            leg('net', 'res', F(NA, RU, PU, 'Answer', 'stores.example.net A 203.0.113.9 · TTL 3600' + (sec ? ' · signed (RRSIG)' : '')), 'ans', 'ANSWER');
            ev(function (): any { setRow('res', 'stores.example.net A', '203.0.113.9 · TTL 3600', false); });
            t += 300;
        }
        stage('ANSWER', 'Resolver answers the laptop', (pr ? pt : '') + 'The resolver hands the final answer back' + (win ? ', and it is the attacker’s.' : '. The laptop caches it too.'), win ? 'warn' : '');
        leg('res', 'l', F(RL, LA, P1, 'Answer', doh ? ENCA : Q.name + ' ' + rec + ' ' + val), win ? 'atk' : 'ans', 'ANSWER');
        ev(function (): any { setRow('lap', Q.name + ' ' + rec, val + ' · TTL 3600', win); setSt('l', win ? 'sent to the attacker' : 'has the answer'); });
        if (win) {
            t += 300;
            stage('POISONED', 'The cache is poisoned', 'The forged answer now sits in the resolver’s cache for 3600 seconds. Every other device that uses this resolver gets it too, until the TTL runs out.', 'warn');
            t += 1200;
        }
        if (win)
            R.out = [pt + 'Poisoned: the laptop is sent to the attacker', 'The forged reply beat the real one and had no signature to check, so the resolver cached it. For the next 3600 seconds everyone using this resolver gets ' + Q.fake + '. DNSSEC prevents this.', 'warn'];
        else if (spoof)
            R.out = [pt + 'Forgery rejected', 'The forged reply arrived first but carried no signature, so the resolver marked it bogus, asked again with a new query ID and port, and accepted the real, signed answer. DNSSEC signs answers; it does not encrypt them.', ''];
        else
            R.out = ['Resolved', (rec === 'CNAME' ? 'The alias pointed into a different zone, so the resolver followed it to the .net servers and then to example.net’s own server. It cached every referral and answer for its TTL. ' : cache === 'empty' ? 'Three questions to three servers: root, TLD, authoritative. The resolver cached each referral and the answer for its TTL. ' : 'The resolver skipped the root because it already knew the TLD servers. ') + Q.use, ''];
    }
    if (cache === 'empty')
        R.cr.push(0);
    if (cache === 'ans')
        R.cr.push(1);
    if (rec !== 'A' && cache !== 'ans')
        R.cr.push(2);
    if (win && pred === 'fake')
        R.cr.push(3);
    if (spoof && sec)
        R.cr.push(4);
    R.ev.sort(function (a?: any, b?: any): any { return a.t - b.t; });
    tEnd = t + 700;
}
function node(id?: any): any {
    var n: any = NM[id], p: any = P[id], cls: any = id === 'att' ? (cfg.att ? 'x' : 'w') : n[2], idle: any = id === 'att' && !cfg.att, e: any = sv('g', { 'class': 'nd ' + cls + (idle ? ' idle' : ''), transform: 'translate(' + p[0] + ' ' + p[1] + ') scale(1.05)' }, $('nodes')), t: any;
    e.innerHTML = '<circle class="body" r="22"/><g class="node-icon" transform="scale(0.72)">' + n[3] + '</g><text class="nname" y="40"></text><text class="naddr" y="54"></text><text class="nst" y="68"></text>';
    t = e.querySelectorAll('text');
    t[0].textContent = n[0];
    t[1].textContent = n[1];
    dom['st' + id] = t[2];
}
function draw(): any {
    var L: any = $('links'), k: any;
    L.innerHTML = '';
    $('nodes').innerHTML = '';
    $('pks').innerHTML = '';
    dom.lk = {};
    sv('rect', { 'class': 'lan', x: 630, y: 18, width: 322, height: 394, rx: 16 }, L);
    sv('text', { 'class': 'lanl', x: 644, y: 38 }, L).textContent = 'THE DNS TREE';
    [['l', 'res'], ['res', 'root'], ['res', 'tld'], ['res', 'auth'], ['att', 'res']].concat(NM.net ? [['res', 'net']] : []).forEach(function (x?: any): any { dom.lk[K(x[0], x[1])] = sv('line', { 'class': 'lk', x1: P[x[0]][0], y1: P[x[0]][1], x2: P[x[1]][0], y2: P[x[1]][1] }, L); });
    for (k in NM)
        node(k);
    if (cfg.att)
        setSt('att', 'off-path: cannot see queries');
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
    var f: any = c ? c.f : null, pv: any = c && c.i > 0 ? R.legs[c.i - 1].f : null, L: any = ['FROM', 'TO', 'PROTOCOL', 'MESSAGE', 'CARRYING'], h: any = '', i: any;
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
    [['lap', 'LAPTOP · DNS CACHE'], ['res', 'RESOLVER · CACHE']].forEach(function (d?: any): any {
        var r: any = ST[d[0]];
        h += '<div class="mt"><b>' + d[1] + '</b>' + (r.length ? r.map(function (x?: any): any { return '<div class="mr' + (x[2] ? ' bad' : '') + '"><span>' + x[0] + '</span><i>→</i><span>' + x[1] + '</span></div>'; }).join('') : '<div class="mr em">empty</div>') + '</div>';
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
    h = h || '<span class="tc">Press Send to follow the lookup.</span>';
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
    var all: any = true, first: any = -1, i: any, g: any = { 'c-c': cfg.cache, 'c-t': cfg.rec, 'c-a': String(cfg.att), 'c-s': String(cfg.sec), 'c-d': String(cfg.doh), 'c-p': pred || '' };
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
    $('g-p').hidden = !(cfg.att && cfg.cache !== 'ans');
    Object.keys(g).forEach(function (id?: any): any { [].forEach.call($(id).children, function (b?: any): any { var o: any = b.dataset.t === g[id]; b.classList.toggle('on', o); b.setAttribute('aria-pressed', o ? 'true' : 'false'); }); });
    // @ts-ignore The cache value is limited to the controlled simulation chips.
    $('cc').textContent = 'CACHE ' + ({ empty: 'EMPTY', com: 'KNOWS THE TLD', ans: 'HAS THE ANSWER' })[cfg.cache] + '  ·  ' + cfg.rec + '  ·  ATTACKER ' + (cfg.att ? 'ON' : 'OFF') + '  ·  DNSSEC ' + (cfg.sec ? 'ON' : 'OFF');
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
    ban(demo ? 'Preview' : 'Sending', demo ? 'Press Send to run it for real. Only real sends count toward your tasks.' : 'Follow the lookup and watch what each device learns.');
    requestAnimationFrame(loop(t));
}
function chip(box?: any, v?: any, l?: any, c?: any, fn?: any): any { var b: any = document.createElement('button'); b.className = 'chip'; b.dataset.t = v; if (c)
    b.style.setProperty('--c', c); b.innerHTML = (c ? '<i></i>' : '') + l; b.onclick = fn; $(box).appendChild(b); }
[['empty', 'Empty', '#94a3b8'], ['com', 'Knows the TLD', '#f0b84a'], ['ans', 'Has the answer', '#13c99a']].forEach(function (x?: any): any { chip('c-c', x[0], x[1], x[2], function (): any { cfg.cache = x[0]; start(true); }); });
['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'PTR'].forEach(function (x?: any): any { chip('c-t', x, x, '#1764ed', function (): any { cfg.rec = x; start(true); }); });
[['0', 'Off', '#94a3b8'], ['1', 'On', '#e5484f']].forEach(function (x?: any): any { chip('c-a', x[0], x[1], x[2], function (): any { cfg.att = +x[0]; start(true); }); });
[['0', 'Off', '#94a3b8'], ['1', 'On', '#1764ed']].forEach(function (x?: any): any { chip('c-s', x[0], x[1], x[2], function (): any { cfg.sec = +x[0]; start(true); }); });
[['0', 'Plain', '#94a3b8'], ['1', 'Encrypted (DoH)', '#13c99a']].forEach(function (x?: any): any { chip('c-d', x[0], x[1], x[2], function (): any { cfg.doh = +x[0]; start(true); }); });
[['real', 'The real answer'], ['fake', 'The attacker’s answer']].forEach(function (x?: any): any { chip('c-p', x[0], x[1], '', function (): any { pred = pred === x[0] ? null : x[0]; upd(); ban(pred ? 'Prediction set' : 'Prediction cleared', pred ? 'Press Send and watch which answer the resolver accepts.' : 'Pick one to make a prediction.'); }); });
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

export default function VisualizeScreen({ topicId = "8-2", continueHref = "/learn/modules/networking/lesson?topic=8-2&stage=game", tracker = { label: "NETWORKING · MODULE 08 · TOPIC 8.2", exitHref: "/learn/modules/networking#module-8", xp: 40 } }: { topicId?: string; continueHref?: string; tracker?: { label: string; exitHref: string; xp: number } }) {
  const mount = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = mount.current;
    if (!root) return;
    root.innerHTML = SIMULATION_MARKUP;
    return mountSimulation(root);
  }, []);
  return <div className="vz82-page">
    <StepTracker current="visualize" topicSlug={topicId} progressPct={40} {...tracker} />
    <div className="vz82-sim" ref={mount} />
    <footer className="vz82-footer">
      <Link className="btn" href={"/learn/modules/networking/lesson?topic=" + topicId + "&stage=concept"}><Icon name="ic-arrow-l" size={14} /> Back to Concept</Link>
      <StageContinue topicId={topicId} stage="visualize" href={continueHref} style={{ background:"linear-gradient(120deg,#1d4ed8,#38bdf8)", color:"#fff" }}>Continue to Game <Icon name="ic-arrow" size={15} /></StageContinue>
    </footer>
  </div>;
}
