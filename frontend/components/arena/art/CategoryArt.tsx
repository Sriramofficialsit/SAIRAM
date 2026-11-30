"use client";

import { useId, type ReactNode } from "react";

// Illustrated banner scenes per challenge category, in the /learn subject-card
// style (LearnScreen SUBJECTS): a tinted dark sky, a soft accent hill, a dark
// ridge and a detailed object for the category. Used by Range cards.

/** Accent per category, from the /learn palette */
export const ART_ACCENT: Record<string, string> = {
  web: "#fb7185",
  linux: "#a78bfa",
  network: "#38bdf8",
  osint: "#f2b84b",
  crypto: "#818cf8",
  forensics: "#2dd4a7",
  reversing: "#c084fc",
  pwn: "#f43f5e",
  misc: "#c2ef4e",
};

const MONO = "Monaco,Menlo,monospace";

function Scene({ category, id }: { category: string; id: string }): ReactNode {
  switch (category) {
    case "web":
      return (
        <g>
          <rect x="138" y="20" width="164" height="94" rx="9" fill="#1a0d17" stroke="rgba(251,113,133,.55)" />
          <path d="M138 29a9 9 0 0 1 9-9h146a9 9 0 0 1 9 9v9H138z" fill="#2c1424" />
          <circle cx="149" cy="29" r="2.6" fill="#fb7185" /><circle cx="158" cy="29" r="2.6" fill="#f2b84b" /><circle cx="167" cy="29" r="2.6" fill="#7ee0a8" />
          <rect x="178" y="24.5" width="114" height="9" rx="4.5" fill="rgba(255,255,255,.08)" />
          <text x="184" y="31.5" fontFamily={MONO} fontSize="6" fill="#fda4af">https://shop.local/login</text>
          <text x="156" y="54" fontFamily={MONO} fontSize="7" fill="#e7e2fb" fontWeight="700">Sign in</text>
          <rect x="156" y="60" width="112" height="13" rx="3.5" fill="rgba(255,255,255,.06)" stroke="rgba(242,184,75,.8)" />
          <text x="161" y="69.5" fontFamily={MONO} fontSize="7" fill="#fde68a">admin&apos; OR 1=1 --</text>
          <rect x="156" y="78" width="112" height="13" rx="3.5" fill="rgba(255,255,255,.06)" stroke="rgba(255,255,255,.14)" />
          <text x="161" y="87.5" fontFamily={MONO} fontSize="7" fill="#9c93bb">••••••••</text>
          <rect x="156" y="96" width="50" height="11" rx="3.5" fill="#fb7185" />
          <text x="166" y="104" fontFamily={MONO} fontSize="6.5" fill="#1a0d17" fontWeight="700">LOGIN</text>
          <path d="M252 98l0 14 4-4 3 6 3-1.5-3-6 5.5-.5z" fill="#fff" stroke="#1a0d17" strokeWidth=".8" />
          <circle cx="292" cy="58" r="15" fill="rgba(251,113,133,.18)" filter={`url(#${id}-glow)`} />
          <g fill="none" stroke="#fb7185" strokeWidth="1.8" strokeLinecap="round">
            <rect x="286" y="52" width="12" height="14" rx="5" fill="#2c1424" />
            <path d="M292 52v-4M286 57h-4M286 62h-4M298 57h4M298 62h4M288 49l-2-3M296 49l2-3" />
          </g>
        </g>
      );
    case "linux":
      return (
        <g>
          <rect x="132" y="18" width="176" height="98" rx="9" fill="#0a0614" stroke="rgba(167,139,250,.5)" />
          <path d="M132 27a9 9 0 0 1 9-9h158a9 9 0 0 1 9 9v6H132z" fill="#1c1330" />
          <circle cx="143" cy="25.5" r="2.4" fill="#fb7185" /><circle cx="151" cy="25.5" r="2.4" fill="#f2b84b" /><circle cx="159" cy="25.5" r="2.4" fill="#7ee0a8" />
          <text x="196" y="28" fontFamily={MONO} fontSize="6" fill="#9c93bb">analyst@web-01: ~</text>
          <g fontFamily={MONO} fontSize="7.2">
            <text x="141" y="47"><tspan fill="#7ee0a8">analyst@web-01</tspan><tspan fill="#e7e2fb">:</tspan><tspan fill="#60a5fa">~</tspan><tspan fill="#e7e2fb">$ sudo -l</tspan></text>
            <text x="141" y="59" fill="#c4b5fd">(root) NOPASSWD: /usr/bin/find</text>
            <text x="141" y="73"><tspan fill="#7ee0a8">analyst@web-01</tspan><tspan fill="#e7e2fb">$ sudo find . -exec sh \;</tspan></text>
            <text x="141" y="87"><tspan fill="#fb7185" fontWeight="700">root@web-01</tspan><tspan fill="#e7e2fb"># whoami</tspan></text>
            <text x="141" y="99" fill="#fff" fontWeight="700">root</text>
            <text x="141" y="110"><tspan fill="#fb7185" fontWeight="700">root@web-01</tspan><tspan fill="#e7e2fb"># </tspan></text>
          </g>
          <rect x="203" y="104" width="5" height="8" fill="#c2ef4e" className="ca-blink" />
        </g>
      );
    case "network":
      return (
        <g>
          <g stroke="rgba(56,189,248,.55)" strokeWidth="1.4" strokeDasharray="3 4" fill="none">
            <path d="M190 48L252 34M190 70L292 72M190 92L246 104M252 34L292 72M246 104L292 72" />
          </g>
          <rect x="142" y="26" width="48" height="88" rx="6" fill="#0c1a26" stroke="rgba(56,189,248,.55)" />
          {[34, 54, 74, 94].map((y, i) => (
            <g key={y}>
              <rect x="148" y={y} width="36" height="14" rx="2.5" fill="#132a3c" />
              <circle cx="154" cy={y + 7} r="2" fill={i === 2 ? "#f2b84b" : "#7ee0a8"} className={i === 1 ? "ca-blink" : undefined} />
              <path d={`M160 ${y + 5}h18M160 ${y + 9}h12`} stroke="rgba(125,211,252,.45)" strokeWidth="1.2" />
            </g>
          ))}
          {[[252, 34, 9], [292, 72, 11], [246, 104, 8]].map(([cx, cy, r]) => (
            <g key={`${cx}`}>
              <circle cx={cx} cy={cy} r={r + 7} fill="rgba(56,189,248,.14)" filter={`url(#${id}-glow)`} />
              <circle cx={cx} cy={cy} r={r} fill="#0c1a26" stroke="#38bdf8" strokeWidth="1.8" />
              <path d={`M${cx - r / 2} ${cy}h${r}M${cx} ${cy - r / 2}v${r}`} stroke="#7dd3fc" strokeWidth="1.4" />
            </g>
          ))}
          <circle r="3" fill="#c2ef4e"><animateMotion dur="2.6s" repeatCount="indefinite" path="M190 70L292 72" /></circle>
          <circle r="2.6" fill="#7dd3fc"><animateMotion dur="3.2s" repeatCount="indefinite" path="M190 48L252 34L292 72" /></circle>
        </g>
      );
    case "osint":
      return (
        <g>
          <circle cx="214" cy="66" r="44" fill="#1d1608" stroke="rgba(242,184,75,.6)" strokeWidth="1.6" />
          <g fill="none" stroke="rgba(242,184,75,.35)" strokeWidth="1.2">
            <ellipse cx="214" cy="66" rx="18" ry="44" /><ellipse cx="214" cy="66" rx="34" ry="44" />
            <path d="M170 66h88M176 44h76M176 88h76" />
          </g>
          <path d="M196 46c8-4 16 2 22-2s10 6 6 12-14 4-18 10-12 2-14-6 0-10 4-14z" fill="rgba(242,184,75,.35)" />
          <path d="M226 74c6-2 12 2 10 8s-10 8-14 4 0-10 4-12z" fill="rgba(242,184,75,.3)" />
          {[[204, 50, "#fb7185"], [232, 80, "#38bdf8"], [190, 84, "#c2ef4e"]].map(([x, y, c]) => (
            <path key={`${x}`} d={`M${x} ${Number(y) + 9}c-5-6-7-9-7-12a7 7 0 0 1 14 0c0 3-2 6-7 12z`} fill={c as string} stroke="#1d1608" strokeWidth=".8" />
          ))}
          <rect x="262" y="26" width="58" height="34" rx="6" fill="#241a0a" stroke="rgba(242,184,75,.55)" />
          <circle cx="276" cy="40" r="7" fill="#f2b84b" /><path d="M269 54a7 5 0 0 1 14 0" fill="#f2b84b" />
          <path d="M288 36h24M288 43h18M288 50h22" stroke="rgba(253,230,138,.7)" strokeWidth="2" strokeLinecap="round" />
          <circle cx="262" cy="96" r="15" fill="rgba(255,255,255,.08)" stroke="#fde68a" strokeWidth="2.4" />
          <path d="M273 107l12 12" stroke="#fde68a" strokeWidth="4" strokeLinecap="round" />
        </g>
      );
    case "crypto":
      return (
        <g>
          <g fontFamily={MONO} fontSize="7" fill="rgba(165,180,252,.45)">
            <text x="132" y="36">3f a9 7c 01</text><text x="132" y="50">e2 5b 90 d4</text><text x="132" y="64">8c 11 fa 6e</text>
            <text x="132" y="78">0d b7 42 c9</text><text x="132" y="92">71 ee 03 5a</text>
          </g>
          <path d="M222 56v-12a20 20 0 0 1 40 0v12" fill="none" stroke="#c7d2fe" strokeWidth="7" strokeLinecap="round" />
          <rect x="208" y="54" width="68" height="56" rx="10" fill={`url(#${id}-lock)`} stroke="rgba(255,255,255,.35)" />
          <rect x="208" y="54" width="68" height="16" rx="10" fill="rgba(255,255,255,.12)" />
          <circle cx="242" cy="78" r="6.5" fill="#0d0c1a" /><path d="M239.5 82h5l2 12h-9z" fill="#0d0c1a" />
          <circle cx="242" cy="82" r="30" fill="rgba(129,140,248,.14)" filter={`url(#${id}-glow)`} />
          <g transform="rotate(-24 300 92)">
            <circle cx="300" cy="92" r="10" fill="none" stroke="#f2b84b" strokeWidth="4" />
            <path d="M310 92h28M330 92v8M338 92v6" stroke="#f2b84b" strokeWidth="4" strokeLinecap="round" />
          </g>
        </g>
      );
    case "forensics":
      return (
        <g>
          <rect x="140" y="20" width="96" height="96" rx="7" fill="#0b1915" stroke="rgba(45,212,167,.5)" />
          <path d="M140 34h96" stroke="rgba(45,212,167,.3)" />
          <text x="148" y="30" fontFamily={MONO} fontSize="6" fill="#7ee0a8">evidence.img</text>
          <g fontFamily={MONO} fontSize="6.4" fill="rgba(167,243,208,.6)">
            <text x="148" y="46">0000 4d 5a 90 00</text><text x="148" y="58">0010 b8 00 00 00</text>
            <text x="148" y="70" fill="#fde68a">0020 66 6c 61 67</text><text x="148" y="82">0030 00 0e 1f ba</text>
            <text x="148" y="94">0040 0e 00 b4 09</text><text x="148" y="106">0050 cd 21 b8 01</text>
          </g>
          <circle cx="266" cy="66" r="30" fill="rgba(255,255,255,.07)" stroke="#2dd4a7" strokeWidth="3" />
          <circle cx="266" cy="66" r="36" fill="rgba(45,212,167,.12)" filter={`url(#${id}-glow)`} />
          <g fill="none" stroke="#a7f3d0" strokeWidth="1.5" strokeLinecap="round">
            <path d="M252 80c-4-8-4-18 2-24s16-6 22 0 6 14 4 20" />
            <path d="M258 82c-3-6-3-14 1-18s11-4 15 0 4 10 2 16" />
            <path d="M264 84c-2-5-2-10 1-13s7-2 8 1 1 8 0 12" />
          </g>
          <path d="M288 88l18 18" stroke="#2dd4a7" strokeWidth="6" strokeLinecap="round" />
        </g>
      );
    case "reversing":
      return (
        <g>
          <g fontFamily={MONO} fontSize="7">
            <text x="134" y="36" fill="#c084fc">mov</text><text x="154" y="36" fill="#e7e2fb">eax, [ebp-8]</text>
            <text x="134" y="50" fill="#c084fc">xor</text><text x="154" y="50" fill="#e7e2fb">eax, 0x5a</text>
            <text x="134" y="64" fill="#c084fc">cmp</text><text x="154" y="64" fill="#e7e2fb">eax, 0x31</text>
            <text x="134" y="78" fill="#fb7185">jne</text><text x="154" y="78" fill="#fde68a">fail</text>
            <text x="134" y="92" fill="#c084fc">call</text><text x="158" y="92" fill="#7ee0a8">win</text>
          </g>
          <path d="M222 74c14 0 14 18 30 18" fill="none" stroke="rgba(192,132,252,.6)" strokeWidth="1.4" strokeDasharray="3 3" />
          <g stroke="#c084fc" strokeWidth="2" strokeLinecap="round">
            {[0, 1, 2, 3, 4].map((i) => (
              <g key={i}>
                <path d={`M${262 + i * 10} 34v-8M${262 + i * 10} 106v8`} />
                <path d={`M254 ${44 + i * 12}h-8M310 ${44 + i * 12}h8`} />
              </g>
            ))}
          </g>
          <rect x="254" y="34" width="56" height="72" rx="8" fill={`url(#${id}-lock)`} stroke="rgba(255,255,255,.3)" />
          <rect x="266" y="48" width="32" height="44" rx="4" fill="#160c22" stroke="rgba(192,132,252,.5)" />
          <text x="270" y="74" fontFamily={MONO} fontSize="8" fill="#e9d5ff" fontWeight="700">x86</text>
          <circle cx="282" cy="70" r="40" fill="rgba(192,132,252,.12)" filter={`url(#${id}-glow)`} />
        </g>
      );
    case "pwn":
      return (
        <g>
          <text x="150" y="26" fontFamily={MONO} fontSize="6.5" fill="#9c93bb">stack</text>
          {[
            ["buf[0..7]", "#2a1016", "41 41 41 41", "#fda4af"],
            ["buf[8..15]", "#2a1016", "41 41 41 41", "#fda4af"],
            ["saved ebp", "#3a1219", "41 41 41 41", "#fb7185"],
            ["ret addr", "#4c1520", "ef be ad de", "#fde68a"],
          ].map(([label, fill, bytes, c], i) => (
            <g key={i}>
              <rect x="150" y={32 + i * 20} width="112" height="17" rx="3" fill={fill} stroke={i === 3 ? "#f2b84b" : "rgba(244,63,94,.5)"} strokeWidth={i === 3 ? 1.6 : 1} />
              <text x="156" y={43.5 + i * 20} fontFamily={MONO} fontSize="6.2" fill="#9c93bb">{label}</text>
              <text x="210" y={43.5 + i * 20} fontFamily={MONO} fontSize="6.6" fill={c} fontWeight="700">{bytes}</text>
            </g>
          ))}
          <path d="M140 34v76" stroke="#f43f5e" strokeWidth="3" strokeLinecap="round" />
          <path d="M134 102l6 10 6-10" fill="#f43f5e" />
          <path d="M266 100c20 0 22-24 40-24" fill="none" stroke="#f2b84b" strokeWidth="1.8" strokeDasharray="3 3" />
          <circle cx="314" cy="72" r="14" fill="#2a1016" stroke="#f43f5e" strokeWidth="2" />
          <circle cx="314" cy="72" r="22" fill="rgba(244,63,94,.16)" filter={`url(#${id}-glow)`} />
          <text x="306" y="76" fontFamily={MONO} fontSize="9" fill="#fff" fontWeight="700">#_</text>
        </g>
      );
    default:
      return (
        <g>
          <path d="M184 44h22a8 8 0 1 1 16 0h22v22a8 8 0 1 0 0 16v22h-22a8 8 0 1 1-16 0h-22z" fill={`url(#${id}-lock)`} stroke="rgba(255,255,255,.35)" />
          <path d="M252 30h28v20a7 7 0 1 1 0 14v20h-28v-20a7 7 0 1 0 0-14z" fill="rgba(194,239,78,.25)" stroke="#c2ef4e" strokeWidth="1.6" transform="rotate(12 266 56)" />
          <circle cx="226" cy="74" r="40" fill="rgba(194,239,78,.1)" filter={`url(#${id}-glow)`} />
        </g>
      );
  }
}

export function CategoryArt({ category }: { category: string }) {
  const id = useId().replace(/:/g, "");
  const a = ART_ACCENT[category] || ART_ACCENT.misc;
  return (
    <svg className="ca" viewBox="0 0 400 132" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <radialGradient id={`${id}-sky`} cx="22%" cy="-10%" r="130%">
          <stop offset="0" stopColor={a} stopOpacity=".55" />
          <stop offset=".45" stopColor="#170f2c" />
          <stop offset="1" stopColor="#0b0715" />
        </radialGradient>
        <linearGradient id={`${id}-lock`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="1" stopColor="#3b2a6b" />
        </linearGradient>
        <filter id={`${id}-glow`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6" /></filter>
        <pattern id={`${id}-dots`} width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="1.5" cy="1.5" r="1" fill="rgba(255,255,255,.14)" />
        </pattern>
      </defs>
      <rect width="400" height="132" fill={`url(#${id}-sky)`} />
      <rect width="400" height="132" fill={`url(#${id}-dots)`} opacity=".6" />
      <circle cx="58" cy="22" r="1.6" fill={a} className="ca-twinkle" />
      <circle cx="356" cy="18" r="1.4" fill="#fff" opacity=".7" className="ca-twinkle" />
      <circle cx="96" cy="40" r="1" fill="#fff" opacity=".5" />
      <path d="M0 132C40 132 54 96 96 84s70-30 110-30 72 32 112 44 60 10 82 14v20z" fill={a} fillOpacity=".2" />
      <path d="M0 132l56-30 44 16 70-46 54 40 60-32 52 26 64-20v46z" fill="#0b0715" fillOpacity=".75" />
      <Scene category={category} id={id} />
      <path d="M0 132l56-18 60 10 80-22 70 24 70-16 64 12v10z" fill="#0b0715" />
    </svg>
  );
}
