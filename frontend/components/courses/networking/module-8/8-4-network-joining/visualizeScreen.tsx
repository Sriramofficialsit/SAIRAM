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
const SIMULATION_MARKUP = "<main class=\"app\">\n <section class=\"left\">\n  <div class=\"heading\"><div class=\"eye\">VISUALIZATION · TOPIC 8.4</div><h1>Which network are you really joining?</h1>\n   <p class=\"sub\">A laptop in a café hears beacons, picks a network and joins it. Change the security mode, bring in an evil twin with a stronger signal, and let an attacker forge disconnect messages to see what each Wi-Fi protection really stops.</p></div>\n  <div class=\"sim\">\n   <div class=\"top\"><span class=\"network-ready\"><i></i>Ready</span><div class=\"pill\" id=\"cc\"></div><div class=\"top-actions\"><button type=\"button\" class=\"rp\" id=\"rp\">REPLAY</button><button type=\"button\" class=\"continue\" id=\"sd\">SEND</button></div></div>\n   <div class=\"controlbar\">\n    <div class=\"controlgroup\"><span class=\"lb\">SECURITY MODE</span><div class=\"chips\" id=\"c-m\"></div></div>\n    <div class=\"controlgroup\"><span class=\"lb\">EVIL TWIN</span><div class=\"chips\" id=\"c-t\"></div></div>\n    <div class=\"controlgroup\"><span class=\"lb\">DEAUTH ATTACK</span><div class=\"chips\" id=\"c-d\"></div></div>\n    <div class=\"controlgroup\" id=\"g-k\"><span class=\"lb\">LAPTOP CHECKS SERVER CERTIFICATE</span><div class=\"chips\" id=\"c-k\"></div></div>\n    <div class=\"controlgroup\" id=\"g-p\"><span class=\"lb\">PREDICT: THE LAPTOP FIRST PICKS</span><div class=\"chips\" id=\"c-p\"></div></div>\n   </div>\n   <div class=\"netwrap\">\n    <svg id=\"map\" viewBox=\"0 -10 960 420\" role=\"img\" aria-label=\"A laptop in a café hears beacons from the real access point and possibly from an attacker's access point with the same name\">\n     <g id=\"links\"></g><g id=\"nodes\"></g><g id=\"pks\"></g>\n    </svg>\n   </div>\n   <div class=\"legend\" aria-hidden=\"true\">\n    <span><i style=\"background:#fff1bd;border-color:#f3b72e\"></i>Radio frame</span>\n    <span><i style=\"background:#e5edff;border-color:#1764ed\"></i>Encrypted frame</span>\n    <span><i style=\"background:#fff0f0;border-color:#ed626b\"></i>From the attacker</span>\n   </div>\n   <div class=\"ban\" role=\"status\" aria-live=\"polite\"><i id=\"bi\">✓</i><div><b id=\"bt\"></b><span id=\"bx\"></span></div></div>\n   <div class=\"cap\">THE EXCHANGE, STEP BY STEP</div>\n   <div class=\"trail\" id=\"trail\"></div>\n   <div class=\"stepsrow\">\n    <div class=\"st\" id=\"s1\"><div class=\"ck\">✓</div><div><b>1. Watch the handshake</b><span>WPA2 or WPA3, no attacker. Send.</span></div></div>\n    <div class=\"st\" id=\"s2\"><div class=\"ck\">✓</div><div><b>2. Predict the twin</b><span>Open, twin On. Predict, then send.</span></div></div>\n    <div class=\"st\" id=\"s3\"><div class=\"ck\">✓</div><div><b>3. Password vs the twin</b><span>Personal mode, twin On. Send.</span></div></div>\n    <div class=\"st\" id=\"s4\"><div class=\"ck\">✓</div><div><b>4. Knock it off</b><span>WPA2-Personal, deauth On. Send.</span></div></div>\n    <div class=\"st\" id=\"s5\"><div class=\"ck\">✓</div><div><b>5. Try WPA3</b><span>WPA3-Personal, deauth On. Send.</span></div></div>\n   </div>\n  </div>\n </section>\n <aside class=\"right\" aria-label=\"Packet and NAT details\">\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>WHAT SOMEONE IN RANGE SEES</b><span class=\"hop\" id=\"hp\">READY</span></div><pre id=\"cap\"></pre></section>\n  <section class=\"sidecard\"><div class=\"sidehead\"><b>WHAT THE LAPTOP HEARS</b></div><div id=\"heard\"></div></section>\n  <section class=\"sidecard tipc\"><div class=\"sidehead\"><b>TIP</b></div><p id=\"tip\"></p></section>\n </aside>\n \n<p class=\"task-status\" id=\"task-status\" role=\"status\"></p></main>";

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
var RM: any = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches, SPEED: any = 0.85, LEG: any = 800;
var P: any = { l: [139, 205], a: [505, 105], t: [505, 305], r: [834, 105] };
var IC: any = { c: '<rect class="ic" x="-11" y="-9" width="22" height="14" rx="2"/><path class="ic" d="M-15 8h30"/>',
    w: '<path class="ic" d="M-12-2q12-12 24 0M-7 3q7-7 14 0"/><circle class="ic" cx="0" cy="8" r="1"/>',
    r: '<rect class="ic" x="-11" y="-4" width="22" height="9" rx="2"/><path class="ic" d="M-6-8l-3 4M6-8l3 4"/>',
    e: '<path class="ic" d="M-12 0q12-13 24 0q-12 13-24 0z"/><circle class="ic" r="3.5"/>' };
var NM: any = { l: ['Laptop', 'joins CafeFree', 's', IC.c], a: ['Café AP', 'BSSID 00:1a:2b:aa:00:01', 'r', IC.w], t: ['Attacker', 'BSSID 00:1a:2b:de:ad:66', 'x', IC.e], r: ['Router', 'to the internet', 'w', IC.r] };
var MD: any = {
    o: { nm: 'Open', sec: 'open', enc: 'No', gs: 'n/a', us: 'No', pmf: 0, cap: '<span class="c"># 802.11 data frame · open network, nothing encrypted by Wi-Fi</span>\n<b class="r">DNS query: www.example.com (readable)</b>\n192.168.1.50 → 203.0.113.5 : 443\nTLS data 17 03 03 02 64 … (HTTPS still hides the login)\n<b class="r">a plain-HTTP site would expose password=Sunflower42</b>' },
    wep: { nm: 'WEP', sec: 'WEP', enc: 'Weak', gs: 'Key recovered from traffic in minutes', us: 'No', pmf: 0, cap: '<span class="c"># 802.11 data frame · WEP</span>\nIV 3f a1 09 · RC4 data 5e 91 c0 7d …\n<b class="r">enough frames reveal the key in minutes</b>' },
    wpa2: { nm: 'WPA2-Personal', sec: 'WPA2-Personal', enc: 'Yes, but anyone with the password can decrypt', gs: 'Yes, if the password is weak', us: 'No', pmf: 0, cap: '<span class="c"># 802.11 data frame · CCMP</span>\nencrypted: 7a 1c e4 90 b3 2f …\n<b class="r">anyone with the password + this device’s handshake can derive its key</b>' },
    wpa3: { nm: 'WPA3-Personal', sec: 'WPA3-Personal', enc: 'Yes', gs: 'No (SAE)', us: 'No', pmf: 1, cap: '<span class="c"># 802.11 data frame · SAE keys</span>\nencrypted: c4 0e 97 31 5a d2 …\nkey from SAE: knowing the password does not reveal it' },
    ent: { nm: 'WPA2/3-Enterprise', sec: 'WPA2/3-Enterprise', enc: 'Yes', gs: 'No shared password', us: 'Yes (802.1X)', pmf: 2, cap: '<span class="c"># 802.11 data frame · per-user keys</span>\nencrypted: 4d 82 1b e0 66 a9 …\nkey unique to this login session' }
};
var HJ: any = '<span class="c"># the attacker is now the AP and carries every frame</span>\n<b class="r">DNS, DHCP and IP addresses: readable and changeable</b>\nTLS data 17 03 03 02 64 … (HTTPS still hides the login)\n<b class="r">a plain-HTTP site, or a clicked-through certificate warning, would expose password=Sunflower42</b>';
var TIPS: any = ['Choose WPA2-Personal with the twin and deauth Off, press Connect, and follow the four handshake messages.', 'Choose Open, turn the evil twin On, predict which AP the laptop picks, then press Connect.', 'Choose WPA2 or WPA3-Personal, turn the evil twin On and press Connect. Where does the laptop end up?', 'Choose WPA2-Personal, keep the twin Off, turn Deauth On and press Connect.', 'Choose WPA3-Personal, keep the twin Off, turn Deauth On and press Connect.'];
var cfg: any = { m: 'wpa2', tw: 0, dd: 0, cc: 1 }, pred: any = null, tok: any = 0, T0: any = 0, tEnd: any = 0, S: any = [], out: any = null, cr: any = [], ended: any = false, demo: any = true, fin: any = false, done: any = [0, 0, 0, 0, 0], applied: any = -1, dom: any = {}, LS: any = {}, lastT: any = '', lastH: any = '';
function ban(t?: any, x?: any, k?: any): any { $('bt').textContent = t; $('bx').textContent = x; var i: any = $('bi'); i.textContent = k ? '!' : '✓'; i.style.background = k ? 'linear-gradient(135deg,#e0a21f,#f5c96d)' : ''; }
function setSt(d?: any, s?: any): any { if (dom['st' + d])
    dom['st' + d].textContent = s; }
function build(): any {
    var m: any = cfg.m, tw: any = cfg.tw, dd: any = cfg.dd, cc: any = cfg.cc, M: any = MD[m], t: any = 0, pers: any = m === 'wep' || m === 'wpa2' || m === 'wpa3', ent: any = m === 'ent', X: any = 'a', pt: any = '', stolen: any = false, tout: any = null, BA: any = '00:1a:2b:aa:00:01';
    NM.t[1] = tw ? 'BSSID 00:1a:2b:aa:00:01 (cloned)' : 'in range';
    S = [];
    out = null;
    cr = [];
    LS = {};
    function add(o?: any): any { o.t0 = t; o.len = o.chk ? 1700 : LEG + 250 + (o.ext || 0); t += o.len; S.push(o); return o; }
    function k(x?: any): any { return x === 't' ? 'atk' : ''; }
    function fail(X2?: any, ttl?: any, b?: any, c?: any): any { add({ n: 'FAIL', t: ttl, b: b, chk: 1, c: c, h: { fail: X2, ch: null }, st: ['l', 'left ' + NM[X2][0]] }); }
    function join(Y?: any): any {
        var T: any = Y === 't', kk: any = k(Y);
        function AS(t2?: any, b2?: any, j?: any): any { add({ n: 'ASSOC', t: t2, b: b2, legs: [['l', Y, 'Assoc request', kk], [Y, 'l', 'Assoc response', kk, LEG * 0.6]], ext: LEG * 0.6, c: '<span class="c"># 802.11 management frames</span>\nAssociation request → response\nSSID CafeFree · BSSID ' + (T ? BA + ' (cloned)' : BA), h: j ? { ch: Y, j: Y } : { ch: Y } }); }
        if (m === 'wpa2') {
            AS('Authenticate and associate', 'WPA2 starts with an open “authentication” and an association. This only links the laptop to ' + (T ? 'the attacker’s AP' : 'the café AP') + '. No key exists yet.');
            add({ n: '4-WAY 1', t: '4-way handshake, message 1', b: 'The AP sends a random number, the ANonce. The password itself is never sent.', legs: [[Y, 'l', 'M1 ANonce', kk]], c: '<span class="c"># EAPOL-Key</span>\nM1: ANonce 9f 2c 71 …' });
            add({ n: '4-WAY 2', t: '4-way handshake, message 2', b: T ? 'The laptop cannot tell this AP is fake yet, so it answers with its own random number (SNonce) and a check value (MIC) built from the password.' : 'The laptop sends its own random number (SNonce) and a check value (MIC) built from the password. The AP can only verify it if it knows the same password.', legs: [['l', Y, 'M2 SNonce+MIC', '']], c: '<span class="c"># EAPOL-Key</span>\nM2: SNonce 51 e7 b0 … + MIC\n<b class="r">with M1, enough to guess the password offline</b>' });
            if (T) {
                fail('t', 'Handshake fails, but…', 'The attacker does not know the password, so it cannot build a valid message 3, and the laptop gives up on it. The attacker still keeps messages 1 and 2, which is enough to guess the password offline.', '<span class="c"># no valid M3 arrives</span>\n<b class="r">attacker keeps ANonce + SNonce + MIC to guess offline</b>');
                return false;
            }
            add({ n: '4-WAY 3', t: '4-way handshake, message 3', b: 'The AP proves it knows the password too and delivers the group key, encrypted.', legs: [[Y, 'l', 'M3 GTK', 'enc']], c: '<span class="c"># EAPOL-Key</span>\nM3: GTK (encrypted) + MIC' });
            add({ n: '4-WAY 4', t: '4-way handshake, message 4', b: 'The laptop confirms and the session keys are installed. They come from the password plus the two random numbers, so anyone who knows the password and recorded these messages can work them out too.', legs: [['l', Y, 'M4 ack', 'enc']], c: '<span class="c"># EAPOL-Key</span>\nM4: ack · keys installed', h: { j: Y } });
        }
        else if (m === 'wpa3') {
            add({ n: 'SAE COMMIT', t: 'SAE commit, both ways', b: 'WPA3 replaces the open authentication with SAE, which runs before association. Each side sends a commit built from the password and a fresh secret. Nothing in them can be used to guess the password offline.', legs: [['l', Y, 'Commit', ''], [Y, 'l', 'Commit', kk, LEG * 0.5]], ext: LEG * 0.5, c: '<span class="c"># 802.11 authentication · SAE commit (both ways)</span>\nscalar 3b 8e … element c1 02 …\n<b class="r">nothing here can be guessed offline</b>' });
            add({ n: 'SAE CONFIRM', t: 'SAE confirm', b: T ? 'The laptop sends its confirm. Without the password, the twin cannot send one that matches.' : 'Each side sends a confirm proving it holds the same password. The key comes from a fresh exchange, so even someone who knows the password cannot work it out from what they hear.', legs: T ? [['l', Y, 'Confirm', '']] : [['l', Y, 'Confirm', ''], [Y, 'l', 'Confirm', '', LEG * 0.5]], ext: T ? 0 : LEG * 0.5, c: '<span class="c"># 802.11 authentication · SAE confirm</span>\nconfirm: 7d 44 a1 …' });
            if (T) {
                fail('t', 'SAE fails', 'The twin could send a commit, but without the password its confirm cannot match. The laptop stops before associating, and the attacker has nothing to guess offline.', '<span class="c"># no valid SAE confirm</span>\nthe attacker cannot prove the password');
                return false;
            }
            AS('Associate', 'SAE is done, so the laptop now associates with the café AP.');
            add({ n: 'KEYS', t: '4-way handshake', b: 'The usual 4-way handshake now installs keys built from the SAE secret, and management frames are protected (802.11w).', legs: [[Y, 'l', '4-way', 'enc']], c: '<span class="c"># EAPOL-Key M1-M4</span>\nkeys installed · management frames protected (802.11w)', h: { j: Y } });
        }
        else if (m === 'wep') {
            add({ n: 'WEP AUTH', t: 'Shared-key authentication', b: 'Before association, the AP sends a challenge in plain text and the laptop returns it encrypted with the shared key. Only the laptop proves anything: WEP never checks the AP.', legs: [[Y, 'l', 'Challenge', kk], ['l', Y, 'Response', '', LEG * 0.6]], ext: LEG * 0.6, c: '<span class="c"># 802.11 authentication · WEP shared key</span>\nchallenge (plain text) + response (encrypted)\n<b class="r">seeing both reveals keystream</b>' });
            AS('Associate', T ? 'The twin simply accepts: WEP gives the laptop no way to check the AP.' : 'The laptop associates with the café AP. Every device shares this one key.', !T);
            if (T) {
                fail('t', 'Nothing works through the twin', 'The twin does not have the key, so it cannot read or answer the laptop’s encrypted frames. DHCP never completes and the laptop gives up on it.', '<span class="c"># encrypted frames the twin cannot read</span>\nno DHCP reply');
                return false;
            }
        }
        else if (ent) {
            AS('Authenticate and associate', 'The laptop associates with ' + (T ? 'the attacker’s AP' : 'the café AP') + '. Nothing is encrypted yet; the login comes next.');
            add({ n: 'EAP CERT', t: 'Server certificate', b: T ? 'The twin runs its own login server and presents its own certificate, for wifi-login.attacker.example.' : 'The network’s login server, radius.corp.example, presents its certificate through the AP.', legs: [[Y, 'l', 'Server cert', kk]], c: '<span class="c"># 802.1X · EAP, TLS tunnel setup</span>\nserver certificate: ' + (T ? '<b class="r">wifi-login.attacker.example · issued by a public CA</b>' : 'radius.corp.example · issued by the company CA') });
            if (cc) {
                add({ n: 'CHECK', t: 'The laptop checks the certificate', b: T ? 'The laptop is set to expect radius.corp.example from the company CA. This one has another name and another CA, so it refuses to send credentials. Chaining to just any trusted CA would not be enough: an attacker can buy a trusted certificate for its own name.' : 'The laptop is set to expect radius.corp.example from the company CA. Both match, so it continues.', chk: 1, c: '<span class="c"># nothing on the air</span>\nexpected: radius.corp.example · company CA' });
                if (T) {
                    fail('t', 'Evil twin rejected', 'The laptop left the attacker’s AP without sending any credentials.', '<span class="c"># no credentials sent</span>');
                    return false;
                }
            }
            if (T) {
                add({ n: 'LOGIN', t: 'User login (802.1X)', b: 'The laptop was not set to check the certificate, so it logs in to the attacker’s server, inside the attacker’s own TLS tunnel.', legs: [['l', Y, 'Login', 'atk']], c: '<span class="c"># attacker’s fake login server</span>\n<b class="r">alex@corp.example · MSCHAPv2 challenge-response captured</b>\ncrackable offline if the password is weak' });
                stolen = true;
                fail('t', 'Login fails, but the credential is stolen', 'The twin cannot prove it knows the password, so the login cannot finish and the laptop gives up on it. The attacker keeps the challenge-response and can try to crack it offline.', '<span class="c"># no login success from the twin</span>\n<b class="r">the captured challenge-response stays with the attacker</b>');
                return false;
            }
            add({ n: 'LOGIN', t: 'User login (802.1X)', b: 'The user logs in with their own credentials inside the TLS tunnel, checked by the login server.', legs: [['l', Y, 'Login', 'enc']], c: '<span class="c"># 802.1X · inside the TLS tunnel</span>\nencrypted: 91 4e c7 0a …' });
            add({ n: 'KEYS', t: '4-way handshake', b: 'The login server gives the AP a key for this session, and the usual 4-way handshake installs fresh encryption keys for this login.', legs: [[Y, 'l', '4-way', 'enc']], c: '<span class="c"># EAPOL-Key M1-M4</span>\nkeys installed for this login session', h: { j: Y } });
        }
        else
            AS('Associate', 'An open network has no password and no handshake. The laptop just associates, and nothing proves which AP is the real one.', true);
        return true;
    }
    add({ n: 'SCAN', t: 'Beacons', b: 'Each AP broadcasts a beacon with its SSID, channel and security about ten times a second, so the laptop hears every network in range. (The laptop can also send probe requests asking for networks by name, and a twin can answer those too.)', legs: [['a', 'l', 'Beacon', '']].concat(tw ? [['t', 'l', 'Beacon', 'atk']] : []), c: '<span class="c"># beacon · channel 6 · 2.4 GHz</span>\nSSID CafeFree · BSSID …:01 · ' + M.sec + (tw ? '\nSSID CafeFree · BSSID …:01 · ' + M.sec + '\n<b class="r">same name and even the same BSSID, copied by the attacker</b>' : ''), h: { ls: 1 } });
    if (tw) {
        add({ n: 'PICK', t: 'The laptop picks a network', b: (pred ? 'You predicted ' + (pred === 't' ? 'the evil twin' : 'the real AP') + ': ' + (pred === 't' ? 'correct. ' : 'not quite. ') : '') + 'Both beacons say CafeFree with the same BSSID, so the laptop usually takes the strongest signal: the attacker’s at -41 dBm against -62 dBm.', chk: 1, c: '<span class="c"># nothing on the air</span>\nthe laptop compares signal strength', h: { ch: 't' } });
        X = 't';
    }
    var ok: any = join(X);
    if (!ok) {
        X = 'a';
        join('a');
    }
    add({ n: 'DHCP', t: 'DHCP gives the laptop an address', b: X === 't' ? 'DHCP, from the previous topic, now runs through the attacker’s AP, so the attacker sees and shapes it.' : (pers && m !== 'wep' || ent ? 'Only after the keys exist does DHCP, from the previous topic, give the laptop an address.' : m === 'wep' ? 'DHCP, from the previous topic, gives the laptop an address, encrypted with the shared WEP key.' : 'With no handshake, DHCP, from the previous topic, runs as soon as the laptop associates.'), legs: [['l', X, 'DHCP', X === 't' ? 'atk' : (pers || ent ? 'enc' : '')]], c: X === 't' ? '<span class="c"># the attacker carries every frame</span>\nDHCP Discover, Offer, Request, ACK' : '<span class="c"># 802.11 data frame</span>\nDHCP Discover → Offer → Request → ACK' + (pers || ent ? '\n(encrypted)' : '') });
    add({ n: 'DATA', t: 'The user logs in to a site', b: X === 't' ? 'Everything goes through the attacker, who can read and change anything that is not protected by HTTPS.' : 'Frames now travel encrypted over the air to the AP and on by cable to the router.'.replace('encrypted over the air', pers || ent ? 'encrypted over the air' : 'in plain text over the air'), legs: [['l', X, 'Login', X === 't' ? 'atk' : (pers || ent ? 'enc' : '')]].concat(X === 'a' ? [['a', 'r', 'Login', '']].map(function (q?: any): any { q[4] = LEG; return q; }) : []), ext: X === 'a' ? LEG : 0, c: X === 't' ? HJ : M.cap });
    if (X === 't') {
        out = ['Hijacked by the evil twin', 'The laptop joined the stronger signal. An open network cannot prove which AP is real, so the attacker now carries every frame and can read or change DNS, DHCP and any plain-HTTP page. Only HTTPS, with no clicked-through warnings, still protects the website itself.', 'warn'];
        if (m === 'o' && pred === 't')
            cr.push(1);
    }
    else {
        if (tw) {
            if (m === 'wpa2')
                out = ['The twin failed, but took something', 'The twin could not finish the handshake, so the laptop joined the real AP. But it recorded messages 1 and 2, enough to guess the password offline. A long random password makes that impractical, and WPA3 gives the twin nothing to guess. (If the attacker already knew the password, such as one posted on the café wall, the twin could succeed.)', 'warn'];
            else if (m === 'wpa3')
                out = ['Evil twin failed', 'SAE failed without the password and left nothing to guess offline, so the laptop joined the real AP. One catch: many networks run WPA3 in transition mode, also accepting WPA2 for older devices. A twin that advertises only WPA2 can pull such a laptop into the weaker handshake. (If the attacker knew the password, the twin could succeed.)', ''];
            else if (m === 'wep')
                out = ['Evil twin failed, for now', 'Without the key the twin could not read or answer the laptop’s frames, so the laptop joined the real AP. But WEP gives its key away in minutes, and then a twin works fine.', 'warn'];
            else if (stolen)
                out = ['Credential stolen', 'The laptop never checked the server’s certificate, so it logged in to the twin’s server. The twin could not finish the login and the laptop ended up on the real AP, but the attacker keeps the challenge-response to crack offline. Set the laptop to expect the company’s CA and server name.', 'warn'];
            else
                out = ['Evil twin rejected', 'The laptop expected the company’s CA and server name, saw neither and left before sending any credentials.', ''];
            if (!stolen)
                cr.push(2);
            tout = out;
        }
        else
            out = ['Connected', m === 'wpa2' ? 'The handshake created keys for this device, then DHCP gave it an address. Frames in the air are encrypted, but anyone who knows the password and recorded this handshake can work out the key. WPA3 closes that gap. Beyond the AP you still need HTTPS.' :
                    m === 'wpa3' ? 'SAE and the handshake created fresh keys that even someone who knows the password cannot work out from what they hear. Frames are encrypted as far as the AP; beyond it you still need HTTPS.' :
                        m === 'wep' ? 'Frames are encrypted, but with a shared key that anyone in range can recover in minutes.' :
                            ent ? 'The user’s own login created keys for this session, then DHCP gave the laptop an address. Frames are encrypted as far as the AP; beyond it you still need HTTPS.' :
                                'No encryption in the air: anyone in range reads every frame header, every DNS lookup and any plain-HTTP page.', (m === 'wpa2' || m === 'wpa3' || ent) ? '' : 'warn'];
        if (!tw && !dd && (m === 'wpa2' || m === 'wpa3'))
            cr.push(0);
        if (dd) {
            add({ n: 'DEAUTH', t: 'Forged deauthentication', b: 'The attacker sends a “disconnect” frame that looks like it came from the AP. Older Wi-Fi does not protect management frames.', legs: [['t', 'l', 'Deauth (forged)', 'atk']], c: '<span class="c"># 802.11 management frame</span>\nDeauthentication\n<b class="r">source: 00:1a:2b:aa:00:01 (forged)</b>' });
            if (M.pmf === 1) {
                out = ['Forged disconnect ignored', 'WPA3 requires Protected Management Frames (802.11w), so the laptop discarded the unsigned frame and stayed connected.', ''];
                cr.push(4);
            }
            else if (M.pmf === 2) {
                out = ['Depends on the network', 'WPA3-Enterprise requires Protected Management Frames, but older WPA2-Enterprise networks may not. Check the network’s settings.', ''];
            }
            else {
                add({ n: 'RECONNECT', t: 'The laptop is knocked off and reconnects', b: m === 'wpa2' ? 'The laptop obeyed the forged frame, dropped off and reconnected, and the attacker captured the fresh 4-way handshake.' : 'The laptop obeyed the forged frame, dropped off and had to reconnect.', legs: [['l', 'a', 'Reconnect', '']], c: m === 'wpa2' ? '<span class="c"># EAPOL-Key M1-M4 captured</span>\n<b class="r">the attacker now has a handshake to guess offline</b>' : '<span class="c"># 802.11 management frames</span>\nReassociation', h: { j: 'a' } });
                out = ['Knocked off, then reconnected', 'Management frames are not protected here, so anyone in range can force a disconnect to disrupt the device' + (m === 'wpa2' ? ' or to capture a fresh handshake when it reconnects. With it, anyone who knows the password can decrypt this laptop’s traffic, and anyone who does not can try to guess the password offline. WPA3 stops this.' : '.'), 'warn'];
                if (m === 'wpa2')
                    cr.push(3);
            }
            if (tout && tout !== out)
                out = [out[0], 'First, ' + tout[0].charAt(0).toLowerCase() + tout[0].slice(1) + '. ' + out[1], (out[2] || tout[2]) ? 'warn' : ''];
        }
    }
    tEnd = t;
}
function node(id?: any): any {
    var n: any = NM[id], p: any = P[id], idle: any = id === 't' && !cfg.tw && !cfg.dd, e: any = sv('g', { 'class': 'nd ' + n[2] + (idle ? ' idle' : ''), transform: 'translate(' + p[0] + ' ' + p[1] + ') scale(1.05)' }, $('nodes')), q: any;
    if (idle)
        e.style.opacity = '.4';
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
    sv('rect', { 'class': 'lan', x: 25, y: 18, width: 606, height: 372, rx: 16 }, L);
    sv('text', { 'class': 'lanl', x: 45, y: 40 }, L).textContent = 'CAFÉ · WI-FI RANGE';
    dom.lk.ar = sv('line', { 'class': 'lk', x1: P.a[0], y1: P.a[1], x2: P.r[0], y2: P.r[1] }, L);
    dom.lk.la = sv('line', { 'class': 'lk wl', x1: P.l[0], y1: P.l[1], x2: P.a[0], y2: P.a[1] }, L);
    dom.lk.lt = sv('line', { 'class': 'lk atk2' + (cfg.tw || cfg.dd ? '' : ' off'), x1: P.l[0], y1: P.l[1], x2: P.t[0], y2: P.t[1] }, L);
    if (!cfg.tw && !cfg.dd)
        dom.lk.lt.style.opacity = '.3';
    sv('text', { 'class': 'llab', x: 303, y: 138 }, L).textContent = '-62 dBm';
    if (cfg.tw)
        sv('text', { 'class': 'llab u', x: 303, y: 282 }, L).textContent = '-41 dBm · stronger';
    sv('text', { 'class': 'llab', x: 669, y: 96 }, L).textContent = 'cable';
    for (var q in NM)
        node(q);
    setSt('a', 'real network');
    setSt('t', cfg.tw ? 'copies the SSID' : 'idle');
    for (i = 0; i < 2; i++) {
        var g: any = sv('g', { 'class': 'pk' }, $('pks')), r: any = sv('rect', { y: -11, height: 22, rx: 6 }, g), tx: any = sv('text', { y: 1 }, g);
        g.style.display = 'none';
        dom.pk.push({ g: g, r: r, t: tx });
    }
}
function mv(q?: any, A?: any, B?: any, f?: any, lab?: any, cls?: any): any {
    var o: any = dom.pk[q], w: any = Math.max(34, lab.length * 7.2 + 16);
    o.g.setAttribute('class', 'pk ' + cls);
    o.t.textContent = lab;
    o.r.setAttribute('x', -w / 2);
    o.r.setAttribute('width', w);
    o.g.setAttribute('transform', 'translate(' + (A[0] + (B[0] - A[0]) * f).toFixed(1) + ' ' + (A[1] + (B[1] - A[1]) * f).toFixed(1) + ')');
    o.g.style.display = '';
}
function heard(): any {
    var M: any = MD[cfg.m], h: any = '';
    function row(id?: any, sig?: any, bs?: any): any {
        var cl: any = 'mr', tag: any = '';
        if (LS.fail === id) {
            cl += ' no';
            tag = 'failed';
        }
        else if (LS.j === id) {
            cl += id === 't' ? ' no' : ' ok';
            tag = id === 't' ? 'joined (attacker)' : 'joined';
        }
        else if (LS.ch === id)
            tag = 'chosen';
        return '<div class="' + cl + '"><span>CafeFree · …:' + bs + '<br>' + sig + ' dBm · ' + M.sec + '</span><span>' + tag + '</span></div>';
    }
    if (!LS.ls)
        h = '<div class="mr"><span>Waiting for beacons…</span></div>';
    else
        h = row('a', '-62', '01') + (cfg.tw ? row('t', '-41', '01') : '');
    if (h !== lastH) {
        lastH = h;
        $('heard').innerHTML = h;
    }
}
function apply(i?: any): any {
    var s: any = S[i], q: any;
    ban(s.t, s.b);
    $('hp').textContent = s.n;
    if (s.h)
        for (q in s.h)
            LS[q] = s.h[q];
    if (s.legs && s.legs[0]) {
        setSt('l', s.legs[0][0] === 'l' ? 'sending' : 'listening');
    }
    if (s.chk && s.n === 'CHECK')
        setSt('l', 'checking certificate');
    if (s.st)
        setSt(s.st[0], s.st[1]);
    if (LS.j)
        setSt('l', 'joined ' + (LS.j === 't' ? 'attacker' : 'café AP'));
    heard();
}
function trail(el?: any): any {
    var h: any = '', i: any;
    for (i = 0; i < S.length; i++)
        if (el >= S[i].t0)
            h += (h ? '<span class="arw">→</span>' : '') + '<span class="tc ok">' + S[i].n + '</span>';
    h = h || '<span class="tc">Press Connect to follow the exchange.</span>';
    if (h !== lastT) {
        lastT = h;
        $('trail').innerHTML = h;
    }
}
function render(el?: any): any {
    var i: any = 0, s: any, f: any, on: any = {};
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
        s.legs.forEach(function (L?: any, q?: any): any { var g: any = f - (L[4] || 0); if (g >= 0 && g < LEG) {
            mv(q, P[L[0]], P[L[1]], g / LEG, L[2], L[3]);
            on[L[0] + L[1]] = 1;
        } });
    if (s.chk || f >= LEG * .4)
        $('cap').innerHTML = s.c;
    var kk: any = { la: on.la || on.al, lt: on.lt || on.tl, ar: on.ar };
    for (var q in dom.lk) {
        var base: any = 'lk' + (q === 'la' ? ' wl' : q === 'lt' ? ' atk2' : ''), cl: any = base + (kk[q] ? ' on' : '');
        if (dom.lk[q].getAttribute('class') !== cl)
            dom.lk[q].setAttribute('class', cl);
    }
    trail(el);
    if (!ended && el >= tEnd) {
        ended = true;
        ban(out[0], out[1], out[2]);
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
    var all: any = true, first: any = -1, i: any, M: any = MD[cfg.m];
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
    $('g-k').hidden = !(cfg.m === 'ent' && cfg.tw);
    $('g-p').hidden = !cfg.tw;
    var g: any = { 'c-m': cfg.m, 'c-t': String(cfg.tw), 'c-d': String(cfg.dd), 'c-k': String(cfg.cc), 'c-p': pred || '' };
    Object.keys(g).forEach(function (id?: any): any { [].forEach.call($(id).children, function (b?: any): any { var o: any = b.dataset.t === g[id]; b.classList.toggle('on', o); b.setAttribute('aria-pressed', o ? 'true' : 'false'); }); });
    [].forEach.call(root.querySelectorAll('#cmp tr[data-m]'), function (r?: any): any { r.classList.toggle('h', r.dataset.m === cfg.m); });
    $('cc').textContent = M.nm.toUpperCase() + '  ·  TWIN ' + (cfg.tw ? 'ON' : 'OFF') + '  ·  DEAUTH ' + (cfg.dd ? 'ON' : 'OFF');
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
    lastT = lastH = '';
    build();
    draw();
    upd();
    heard();
    $('cap').innerHTML = '<span class="c"># waiting for traffic…</span>';
    $('hp').textContent = 'READY';
    T0 = clock.now();
    ban(demo ? 'Preview' : 'Connecting', demo ? 'Press Connect to run it for real. Only real runs count toward your tasks.' : 'Follow the exchange and watch what someone in range can see.');
    requestAnimationFrame(loop(t));
}
function chip(box?: any, v?: any, l?: any, c?: any, fn?: any): any { var b: any = document.createElement('button'); b.className = 'chip'; b.dataset.t = v; if (c)
    b.style.setProperty('--c', c); b.innerHTML = (c ? '<i></i>' : '') + l; b.onclick = fn; $(box).appendChild(b); }
[['o', 'Open', '#e5484f'], ['wep', 'WEP', '#e5484f'], ['wpa2', 'WPA2-Personal', '#f0b84a'], ['wpa3', 'WPA3-Personal', '#13c99a'], ['ent', 'Enterprise', '#13c99a']].forEach(function (x?: any): any { chip('c-m', x[0], x[1], x[2], function (): any { cfg.m = x[0]; start(true); }); });
[['0', 'Off', '#94a3b8'], ['1', 'On', '#e5484f']].forEach(function (x?: any): any { chip('c-t', x[0], x[1], x[2], function (): any { cfg.tw = +x[0]; start(true); }); });
[['0', 'Off', '#94a3b8'], ['1', 'On', '#e5484f']].forEach(function (x?: any): any { chip('c-d', x[0], x[1], x[2], function (): any { cfg.dd = +x[0]; start(true); }); });
[['1', 'Yes', '#13c99a'], ['0', 'No', '#e5484f']].forEach(function (x?: any): any { chip('c-k', x[0], x[1], x[2], function (): any { cfg.cc = +x[0]; start(true); }); });
[['a', 'Real AP'], ['t', 'Evil twin']].forEach(function (x?: any): any { chip('c-p', x[0], x[1], '', function (): any { pred = pred === x[0] ? null : x[0]; upd(); ban(pred ? 'Prediction set' : 'Prediction cleared', pred ? 'Press Connect and watch which AP the laptop picks.' : 'Pick one to make a prediction.'); }); });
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

export default function VisualizeScreen({ topicId = "8-4", continueHref = "/learn/modules/networking/lesson?topic=8-4&stage=game", tracker = { label: "NETWORKING · MODULE 08 · TOPIC 8.4", exitHref: "/learn/modules/networking#module-8", xp: 40 } }: { topicId?: string; continueHref?: string; tracker?: { label: string; exitHref: string; xp: number } }) {
  const mount = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = mount.current;
    if (!root) return;
    root.innerHTML = SIMULATION_MARKUP;
    return mountSimulation(root);
  }, []);
  return <div className="vz84-page">
    <StepTracker current="visualize" topicSlug={topicId} progressPct={40} {...tracker} />
    <div className="vz84-sim" ref={mount} />
    <footer className="vz84-footer">
      <Link className="btn" href={"/learn/modules/networking/lesson?topic=" + topicId + "&stage=concept"}><Icon name="ic-arrow-l" size={14} /> Back to Concept</Link>
      <StageContinue topicId={topicId} stage="visualize" href={continueHref} style={{ background:"linear-gradient(120deg,#1d4ed8,#38bdf8)", color:"#fff" }}>Continue to Game <Icon name="ic-arrow" size={15} /></StageContinue>
    </footer>
  </div>;
}
