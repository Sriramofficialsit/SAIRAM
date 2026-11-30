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
const SIMULATION_MARKUP = "<main class=\"app\">\n <section class=\"left\">\n  <div class=\"heading\"><div class=\"eye\">VISUALIZATION · TOPIC 8.3</div><h1>Can anyone read the login?</h1>\n   <p class=\"sub\">A user logs in to www.example.com on open café Wi-Fi while a listener sits on the same network. Send the login over HTTP, then HTTPS, follow the TLS handshake, and see what the browser does with a bad certificate.</p></div>\n  <div class=\"sim\">\n   <div class=\"top\"><span class=\"network-ready\"><i></i>Ready</span><div class=\"pill\" id=\"cc\"></div><div class=\"top-actions\"><button type=\"button\" class=\"rp\" id=\"rp\">REPLAY</button><button type=\"button\" class=\"continue\" id=\"sd\">SEND</button></div></div>\n   <div class=\"controlbar\">\n    <div class=\"controlgroup\"><span class=\"lb\">THE SITE USES</span><div class=\"chips\" id=\"c-h\"></div></div>\n    <div class=\"controlgroup\" id=\"g-c\"><span class=\"lb\">SERVER CERTIFICATE</span><div class=\"chips\" id=\"c-c\"></div></div>\n    <div class=\"controlgroup\" id=\"g-p\"><span class=\"lb\">PREDICT: THE LISTENER CAN STILL SEE</span><div class=\"chips\" id=\"c-p\"></div></div>\n   </div>\n   <div class=\"netwrap\">\n    <svg id=\"map\" viewBox=\"0 -10 960 420\" role=\"img\" aria-label=\"A laptop on open café Wi-Fi sends a login to a web server while a listener on the same network watches the traffic\">\n     <g id=\"links\"></g><g id=\"nodes\"></g><g id=\"pks\"></g>\n    </svg>\n   </div>\n   <div class=\"legend\" aria-hidden=\"true\">\n    <span><i style=\"background:#fff1bd;border-color:#f3b72e\"></i>Readable plain text</span>\n    <span><i style=\"background:#e5edff;border-color:#1764ed\"></i>Encrypted by TLS</span>\n   </div>\n   <div class=\"ban\" role=\"status\" aria-live=\"polite\"><i id=\"bi\">✓</i><div><b id=\"bt\"></b><span id=\"bx\"></span></div></div>\n   <div class=\"cap\">THE EXCHANGE, STEP BY STEP</div>\n   <div class=\"trail\" id=\"trail\"></div>\n   <div class=\"stepsrow\">\n    <div class=\"st\" id=\"s1\"><div class=\"ck\">✓</div><div><b>1. Log in over HTTP</b><span>Send it and read the password.</span></div></div>\n    <div class=\"st\" id=\"s2\"><div class=\"ck\">✓</div><div><b>2. Switch to HTTPS</b><span>Valid certificate. Send again.</span></div></div>\n    <div class=\"st\" id=\"s3\"><div class=\"ck\">✓</div><div><b>3. Predict</b><span>Pick what the listener still sees.</span></div></div>\n    <div class=\"st\" id=\"s4\"><div class=\"ck\">✓</div><div><b>4. Bad date or name</b><span>Try Expired or Wrong name.</span></div></div>\n    <div class=\"st\" id=\"s5\"><div class=\"ck\">✓</div><div><b>5. Self-signed</b><span>Watch the chain check fail.</span></div></div>\n   </div>\n  </div>\n </section>\n <aside class=\"right\" aria-label=\"Packet and NAT details\">\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>WHAT THE LISTENER SEES</b><span class=\"hop\" id=\"hp\">READY</span></div><pre id=\"cap\"></pre></section>\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>THE BROWSER CHECKS THE CERTIFICATE</b></div><div id=\"chk\"></div></section>\n  <section class=\"sidecard tipc\"><div class=\"sidehead\"><b>TIP</b></div><p id=\"tip\"></p></section>\n </aside>\n \n<p class=\"task-status\" id=\"task-status\" role=\"status\"></p></main>";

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
var RM: any = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches, SPEED: any = 0.85, LEG: any = 900;
var P: any = { l: [126, 170], w: [417, 170], s: [783, 170], e: [417, 310] };
var IC: any = { c: '<rect class="ic" x="-11" y="-9" width="22" height="14" rx="2"/><path class="ic" d="M-15 8h30"/>',
    w: '<path class="ic" d="M-12-2q12-12 24 0M-7 3q7-7 14 0"/><circle class="ic" cx="0" cy="8" r="1"/>',
    r: '<rect class="ic" x="-11" y="-10" width="22" height="7" rx="2"/><rect class="ic" x="-11" y="-1" width="22" height="7" rx="2"/><path class="ic" d="M-6-6.5h.1M-6 2.5h.1"/>',
    e: '<path class="ic" d="M-12 0q12-13 24 0q-12 13-24 0z"/><circle class="ic" r="3.5"/>' };
var NM: any = { l: ['Laptop', '192.168.1.50', 's', IC.c], w: ['Café Wi-Fi', 'open network', 'w', IC.w], s: ['Web server', '203.0.113.5', 'r', IC.r], e: ['Listener', 'same Wi-Fi', 'x', IC.e] };
var PL: any = { none: 'nothing at all', site: 'the site name and IPs', pw: 'the password' };
var CERT: any = { valid: { ok: [1, 1, 1, 1], b: 'Padlock shown' }, expired: { ok: [1, 0, 1, 1], b: 'NET::ERR_CERT_DATE_INVALID', t: 'Certificate expired', al: 'certificate_expired', x: 'The chain and name are fine, but the validity period has ended. The browser cannot tell a forgotten renewal from an attack, so it shows a full-page warning instead of the site.' },
    wrong: { ok: [1, 1, 0, 1], b: 'NET::ERR_CERT_COMMON_NAME_INVALID', t: 'Certificate is for another name', al: 'bad_certificate', x: 'This is a real, trusted certificate, and the server even holds its key, but it is for shop.example.net. It proves nothing about www.example.com, so the browser shows a warning instead of the site.' + ' A listener trying to intercept would hit this same check: it can present a certificate for its own name, or sign one for www.example.com itself, but it cannot get a trusted certificate for www.example.com.' },
    self: { ok: [0, 1, 1, 1], b: 'NET::ERR_CERT_AUTHORITY_INVALID', t: 'Self-signed certificate', al: 'unknown_ca', x: 'The certificate signed itself, so there is no chain to a trusted root. Anyone can make one for any name, so the browser shows a warning that it cannot verify who it is talking to.' + ' A listener trying to intercept would hit this same check: it can present a certificate for its own name, or sign one for www.example.com itself, but it cannot get a trusted certificate for www.example.com.' } };
var TIPS: any = ['Choose HTTP, press Send login, and read what the listener captures.', 'Choose HTTPS with a valid certificate and send again. Compare the capture.', 'Pick what the listener can still see over HTTPS, then send.', 'Choose HTTPS with an Expired or Wrong name certificate and send.', 'Choose HTTPS with a Self-signed certificate and send.'];
var cfg: any = { h: 0, c: 'valid' }, pred: any = null, tok: any = 0, T0: any = 0, tEnd: any = 0, S: any = [], out: any = null, cr: any = [], ended: any = false, demo: any = true, fin: any = false, done: any = [0, 0, 0, 0, 0], applied: any = -1, dom: any = {}, CK: any = [0, 0, 0, 0], cktxt: any = '', lastT: any = '';
function ban(t?: any, x?: any, k?: any): any { $('bt').textContent = t; $('bx').textContent = x; var i: any = $('bi'); i.textContent = k ? '!' : '✓'; i.style.background = k ? 'linear-gradient(135deg,#e0a21f,#f5c96d)' : ''; }
function setSt(d?: any, s?: any): any { if (dom['st' + d])
    dom['st' + d].textContent = s; }
function build(): any {
    var h: any = cfg.h, c: any = cfg.c, ce: any = CERT[c], pw: any = '<b class="r">password=Sunflower42</b>', t: any = 0, pt: any = '';
    S = [];
    out = null;
    cr = [];
    function add(o?: any): any { o.t0 = t; o.len = o.chk ? 1800 : 2 * LEG + 200; t += o.len; S.push(o); }
    if (!h) {
        add({ n: 'TCP', t: 'TCP handshake', b: 'The laptop opens a TCP connection to port 80. Nothing is encrypted, so everything sent next is plain text.', a: 'l', z: 's', p: 'SYN', k: '', c: '<span class="c"># 192.168.1.50 → 203.0.113.5:80</span>\nTCP SYN, SYN-ACK, ACK\n(only connection setup so far)' });
        add({ n: 'GET', t: 'GET /login', b: 'The browser asks for the login page. Anyone on the café network can read this request.', a: 'l', z: 's', p: 'GET /login', k: '', c: '<span class="c"># 192.168.1.50 → 203.0.113.5:80</span>\nGET /login HTTP/1.1\nHost: www.example.com\nCookie: theme=dark' });
        add({ n: 'POST', t: 'POST /login', b: 'The user submits the form. The username and password travel in the body of the request as readable text.', a: 'l', z: 's', p: 'POST /login', k: '', c: '<span class="c"># 192.168.1.50 → 203.0.113.5:80</span>\nPOST /login HTTP/1.1\nHost: www.example.com\nContent-Type: application/x-www-form-urlencoded\nContent-Length: 34\n\nusername=alex&amp;' + pw });
        add({ n: '302', t: '302 Found + session cookie', b: 'The login worked. The server sets a session cookie, which the listener can also read and reuse.', a: 's', z: 'l', p: '302 + cookie', k: '', c: '<span class="c"># 203.0.113.5 → 192.168.1.50</span>\nHTTP/1.1 302 Found\n<b class="r">Set-Cookie: session=8f3a91c2</b>\nLocation: /dashboard' });
        out = ['Everything was readable', 'The listener read the page, the cookie and the password in plain text, and could have changed the response without either side noticing. Switch to HTTPS and send again.', 'warn'];
        cr.push(0);
    }
    else {
        add({ n: 'TCP', t: 'TCP handshake', b: 'HTTPS starts the same way, with a TCP connection, this time to port 443.', a: 'l', z: 's', p: 'SYN', k: '', c: '<span class="c"># 192.168.1.50 → 203.0.113.5:443</span>\nTCP SYN, SYN-ACK, ACK\n(only connection setup so far)' });
        add({ n: 'ClientHello', t: 'ClientHello', b: 'The browser proposes TLS versions, ciphers and a key share, and names the site it wants. This first message is not encrypted, so the name is visible. (Newer browsers can hide it with Encrypted Client Hello, ECH.)', a: 'l', z: 's', p: 'ClientHello', k: '', c: '<span class="c"># 192.168.1.50 → 203.0.113.5:443</span>\nTLS ClientHello\n<b class="r">server name (SNI): www.example.com</b>\nkey share: 9a 3f c1 …' });
        add({ n: 'ServerHello', t: 'ServerHello + certificate', b: 'The server answers with its key share. Both sides can now work out the same secret key without ever sending it. The rest travels encrypted: the certificate, then CertificateVerify, a signature over the handshake made with the certificate’s private key, then Finished. A certificate is public and anyone can copy it; only the real owner can make that signature.', a: 's', z: 'l', p: 'ServerHello', k: 'enc', c: '<span class="c"># 203.0.113.5 → 192.168.1.50</span>\nTLS ServerHello, key share\nencrypted: certificate, CertificateVerify (signature), Finished\n8c 21 f0 7a 44 d1 …' });
        add({ n: 'CHECK', t: 'The browser checks the certificate', b: 'Chain to a trusted root, validity dates, the name in the address bar, and the CertificateVerify signature, which proves the server holds the certificate’s private key. All four must pass.', chk: 1, c: '<span class="c"># nothing on the wire</span>\nThe check happens inside the browser.' });
        if (c !== 'valid') {
            add({ n: 'ALERT', t: 'Alert and close', b: 'The browser aborts the handshake. It sends the server a TLS alert, here ' + ce.al + ', and closes the connection. No password or cookie is ever sent.', a: 'l', z: 's', p: 'Alert', k: 'enc', c: '<span class="c"># 192.168.1.50 → 203.0.113.5:443</span>\nTLS alert (encrypted, so the listener sees only a short record):\n17 03 03 00 13 4e a1 …\nthen TCP FIN: connection closed' });
            out = [ce.t, ce.x + ' The connection stopped before any password was sent. Most warning pages let the user click through anyway, which is risky. If the site uses HSTS, the browser offers no way past the warning.', 'warn'];
            cr.push(c === 'self' ? 4 : 3);
        }
        else {
            add({ n: 'FIN', t: 'Finished', b: 'The browser sends Finished. From here on, everything is encrypted with the shared key.', a: 'l', z: 's', p: 'Finished', k: 'enc', c: '<span class="c"># 192.168.1.50 → 203.0.113.5:443</span>\nTLS Finished\nencrypted bytes: 17 03 03 00 45 b2 …' });
            add({ n: 'POST', t: 'Encrypted POST /login', b: 'The same login request is sent again, now inside TLS. The listener sees bytes, not words.', a: 'l', z: 's', p: 'POST 🔒', k: 'enc', c: '<span class="c"># 192.168.1.50 → 203.0.113.5:443</span>\nTLS application data, 612 bytes:\n17 03 03 02 64 9f 3a c1 7e 52\n08 d4 b6 e1 0c 47 2b 91 f0 6a\n3d c8 55 0e a7 14 6f b2 89 d3 …' });
            add({ n: '302', t: 'Encrypted response', b: 'The 302 response and its session cookie come back encrypted too.', a: 's', z: 'l', p: '302 🔒', k: 'enc', c: '<span class="c"># 203.0.113.5 → 192.168.1.50</span>\nTLS application data, 188 bytes:\n17 03 03 00 bc 5e 21 9c 04 d8\n6b f1 33 0a e7 72 c5 18 2d …' });
            if (pred)
                pt = 'You predicted ' + PL[pred] + ': ' + (pred === 'site' ? 'correct. ' : 'not quite. ');
            out = [pt + 'Only encrypted bytes', (pred && pred !== 'site' ? 'The listener still saw the IP addresses, ports, sizes and the site name in the ClientHello. ' : '') + 'The listener saw IP addresses, ports, sizes and usually the site name, from the ClientHello and from the DNS lookup before it, which is usually plain too. It did not see the password, the page or the cookie, and any change would have been detected.', ''];
            cr.push(1);
            if (pred === 'site')
                cr.push(2);
        }
    }
    tEnd = t;
}
function node(id?: any): any {
    var n: any = NM[id], p: any = P[id], e: any = sv('g', { 'class': 'nd ' + n[2], transform: 'translate(' + p[0] + ' ' + p[1] + ') scale(1.05)' }, $('nodes')), q: any;
    e.innerHTML = '<circle class="body" r="22"/><g class="node-icon" transform="scale(0.72)">' + n[3] + '</g><text class="nname" y="40"></text><text class="naddr" y="54"></text><text class="nst" y="68"></text>';
    q = e.querySelectorAll('text');
    q[0].textContent = n[0];
    q[1].textContent = n[1];
    dom['st' + id] = q[2];
}
function draw(): any {
    var L: any = $('links'), i: any;
    L.innerHTML = '';
    $('nodes').innerHTML = '';
    $('pks').innerHTML = '';
    dom.lk = {};
    dom.pk = [];
    sv('rect', { 'class': 'lan', x: 25, y: 18, width: 543, height: 372, rx: 16 }, L);
    sv('text', { 'class': 'lanl', x: 45, y: 40 }, L).textContent = 'OPEN CAFÉ WI-FI';
    sv('text', { 'class': 'lanl', x: 682, y: 40 }, L).textContent = 'INTERNET';
    [['l', 'w', ''], ['w', 's', ''], ['w', 'e', 'sp2']].forEach(function (x?: any): any { dom.lk[x[0] + x[1]] = sv('line', { 'class': 'lk ' + x[2], x1: P[x[0]][0], y1: P[x[0]][1], x2: P[x[1]][0], y2: P[x[1]][1] }, L); });
    for (var k in NM)
        node(k);
    setSt('s', cfg.h ? 'port 443' : 'port 80');
    setSt('e', 'watching');
    for (i = 0; i < 3; i++) {
        var g: any = sv('g', { 'class': 'pk' }, $('pks')), r: any = sv('rect', { y: -11, height: 22, rx: 6 }, g), tx: any = sv('text', { y: 1 }, g);
        g.style.display = 'none';
        dom.pk.push({ g: g, r: r, t: tx });
    }
}
function mv(k?: any, A?: any, B?: any, f?: any, lab?: any, cls?: any): any {
    var o: any = dom.pk[k], w: any = Math.max(34, lab.length * 7.2 + 16);
    o.g.setAttribute('class', 'pk ' + cls);
    o.t.textContent = lab;
    o.r.setAttribute('x', -w / 2);
    o.r.setAttribute('width', w);
    o.g.setAttribute('transform', 'translate(' + (A[0] + (B[0] - A[0]) * f).toFixed(1) + ' ' + (A[1] + (B[1] - A[1]) * f).toFixed(1) + ')');
    o.g.style.display = '';
}
function chk(show?: any): any {
    var h: any = '', R: any = ['Chain ends at a trusted root', 'Certificate is in date', 'Name matches www.example.com', 'Server proved it holds the certificate’s key'], i: any;
    if (!cfg.h)
        h = '<div class="mr">HTTP has no certificate, so nothing proves the server’s identity.</div>';
    else
        for (i = 0; i < 4; i++)
            h += '<div class="mr' + (show ? (CK[i] ? ' ok' : ' no') : '') + '"><span>' + R[i] + '</span><span>' + (show ? (CK[i] ? '✓' : '✕') : '–') + '</span></div>';
    if (cfg.h)
        h += '<div class="mr' + (show ? (CERT[cfg.c].ok.every(Boolean) ? ' ok' : ' no') : '') + '"><span>Browser shows</span><span>' + (show ? CERT[cfg.c].b : '–') + '</span></div>';
    if (h !== cktxt) {
        cktxt = h;
        $('chk').innerHTML = h;
    }
}
function apply(i?: any): any {
    var s: any = S[i];
    ban(s.t, s.b);
    $('hp').textContent = s.n.toUpperCase();
    if (s.chk) {
        CK = CERT[cfg.c].ok.slice();
        chk(true);
        var okk: any = CK.every(Boolean);
        setSt('l', okk ? 'certificate trusted' : 'connection blocked');
        ban(okk ? 'Certificate accepted' : CERT[cfg.c].t, okk ? 'The chain, the dates and the name check out, and the signature proves the server holds the certificate’s key, so the handshake continues.' : CERT[cfg.c].x, okk ? '' : 'warn');
    }
    else
        setSt('l', s.a === 'l' ? 'sending' : 'waiting');
    if (s.a && s.a !== 'l')
        setSt(s.a, 'sending');
}
function trail(el?: any): any {
    var h: any = '', i: any;
    for (i = 0; i < S.length; i++)
        if (el >= S[i].t0)
            h += (h ? '<span class="arw">→</span>' : '') + '<span class="tc ok">' + S[i].n + '</span>';
    h = h || '<span class="tc">Press Send login to follow the exchange.</span>';
    if (h !== lastT) {
        lastT = h;
        $('trail').innerHTML = h;
    }
}
function render(el?: any): any {
    var i: any = 0, s: any, f: any, A: any, B: any, W: any = P.w, E: any = P.e, k: any;
    while (i + 1 < S.length && el >= S[i + 1].t0)
        i++;
    while (applied < i) {
        applied++;
        apply(applied);
    }
    dom.pk.forEach(function (o?: any): any { o.g.style.display = 'none'; });
    var on: any = {};
    s = S[i];
    f = el - s.t0;
    if (s.a && f < 2 * LEG) {
        A = P[s.a];
        B = P[s.z];
        if (f < LEG)
            mv(0, A, W, f / LEG, s.p, s.k);
        else {
            var q: any = (f - LEG) / LEG;
            mv(1, W, B, q, s.p, s.k);
            mv(2, W, E, q, s.p, s.k);
            on.we = 1;
            on.ws = 1;
        }
    }
    if (s.a && f >= LEG) {
        $('cap').innerHTML = s.c;
    }
    if (s.chk)
        $('cap').innerHTML = s.c;
    var lc: any = s.a && f < LEG ? { lw: 1 } : {};
    for (k in dom.lk) {
        var cl: any = 'lk' + (k === 'we' ? ' sp2' : '') + ((on[k] || lc[k]) ? ' on' : '');
        if (dom.lk[k].getAttribute('class') !== cl)
            dom.lk[k].setAttribute('class', cl);
    }
    trail(el);
    if (!ended && el >= tEnd) {
        ended = true;
        ban(out[0], out[1], out[2]);
        setSt('l', out[2] ? (cfg.h ? 'blocked' : 'exposed') : 'logged in');
        if (cfg.h && out[2])
            setSt('s', 'connection closed');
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
    var all: any = true, first: any = -1, i: any;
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
    $('g-c').hidden = !cfg.h;
    $('g-p').hidden = !(cfg.h && cfg.c === 'valid');
    var g: any = { 'c-h': String(cfg.h), 'c-c': cfg.c, 'c-p': pred || '' };
    Object.keys(g).forEach(function (id?: any): any { [].forEach.call($(id).children, function (b?: any): any { var o: any = b.dataset.t === g[id]; b.classList.toggle('on', o); b.setAttribute('aria-pressed', o ? 'true' : 'false'); }); });
    $('cc').textContent = (cfg.h ? 'HTTPS · PORT 443 · CERT ' + cfg.c.toUpperCase() : 'HTTP · PORT 80 · NO ENCRYPTION');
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
    lastT = '';
    cktxt = '';
    CK = [0, 0, 0, 0];
    build();
    draw();
    chk(false);
    upd();
    $('cap').innerHTML = '<span class="c"># waiting for traffic…</span>';
    $('hp').textContent = 'READY';
    T0 = clock.now();
    ban(demo ? 'Preview' : 'Sending', demo ? 'Press Send login to run it for real. Only real sends count toward your tasks.' : 'Follow the exchange and watch what the listener captures.');
    requestAnimationFrame(loop(t));
}
function chip(box?: any, v?: any, l?: any, c?: any, fn?: any): any { var b: any = document.createElement('button'); b.className = 'chip'; b.dataset.t = v; if (c)
    b.style.setProperty('--c', c); b.innerHTML = (c ? '<i></i>' : '') + l; b.onclick = fn; $(box).appendChild(b); }
[['0', 'HTTP', '#e5484f'], ['1', 'HTTPS', '#13c99a']].forEach(function (x?: any): any { chip('c-h', x[0], x[1], x[2], function (): any { cfg.h = +x[0]; start(true); }); });
[['valid', 'Valid', '#13c99a'], ['expired', 'Expired', '#f0b84a'], ['wrong', 'Wrong name', '#f0b84a'], ['self', 'Self-signed', '#e5484f']].forEach(function (x?: any): any { chip('c-c', x[0], x[1], x[2], function (): any { cfg.c = x[0]; start(true); }); });
[['none', 'Nothing at all'], ['site', 'Site name and IPs'], ['pw', 'The password']].forEach(function (x?: any): any { chip('c-p', x[0], x[1], '', function (): any { pred = pred === x[0] ? null : x[0]; upd(); ban(pred ? 'Prediction set' : 'Prediction cleared', pred ? 'Press Send login and compare with the capture.' : 'Pick one to make a prediction.'); }); });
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

export default function VisualizeScreen({ topicId = "8-3", continueHref = "/learn/modules/networking/lesson?topic=8-3&stage=game", tracker = { label: "NETWORKING · MODULE 08 · TOPIC 8.3", exitHref: "/learn/modules/networking#module-8", xp: 40 } }: { topicId?: string; continueHref?: string; tracker?: { label: string; exitHref: string; xp: number } }) {
  const mount = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = mount.current;
    if (!root) return;
    root.innerHTML = SIMULATION_MARKUP;
    return mountSimulation(root);
  }, []);
  return <div className="vz83-page">
    <StepTracker current="visualize" topicSlug={topicId} progressPct={40} {...tracker} />
    <div className="vz83-sim" ref={mount} />
    <footer className="vz83-footer">
      <Link className="btn" href={"/learn/modules/networking/lesson?topic=" + topicId + "&stage=concept"}><Icon name="ic-arrow-l" size={14} /> Back to Concept</Link>
      <StageContinue topicId={topicId} stage="visualize" href={continueHref} style={{ background:"linear-gradient(120deg,#1d4ed8,#38bdf8)", color:"#fff" }}>Continue to Game <Icon name="ic-arrow" size={15} /></StageContinue>
    </footer>
  </div>;
}
