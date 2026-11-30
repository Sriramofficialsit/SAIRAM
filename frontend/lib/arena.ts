import type { Certificate } from "@/lib/certificates";

// Challenges (Cyber Range, /range) and events (CTF Arena, /ctf): shared types
// and links. The backend (backend/ctf/) decides which challenges exist; see
// backend/ctf/notes.md.

export const CATEGORY_LABEL: Record<string, string> = {
  web: "Web", crypto: "Crypto", forensics: "Forensics", osint: "OSINT", reversing: "Reversing",
  pwn: "Pwn", linux: "Linux", network: "Network", misc: "Misc",
};

// Accent colour and icon per category (Range cards, lab workspace)
export const CATEGORY_STYLE: Record<string, { color: string; icon: string }> = {
  web: { color: "#7c3aed", icon: "ic-globe" },
  network: { color: "#0891b2", icon: "ic-radar" },
  osint: { color: "#d97706", icon: "ic-search" },
  crypto: { color: "#db2777", icon: "ic-key" },
  forensics: { color: "#059669", icon: "ic-fp" },
  reversing: { color: "#4f46e5", icon: "ic-code" },
  pwn: { color: "#dc2626", icon: "ic-bug" },
  linux: { color: "#16a34a", icon: "ic-term" },
  misc: { color: "#64748b", icon: "ic-grid" },
};

export const DIFFICULTIES = ["easy", "medium", "hard", "insane"];
export const DIFFICULTY_LABEL: Record<string, string> = { easy: "Easy", medium: "Medium", hard: "Hard", insane: "Insane" };

// Range rank from points earned in the Cyber Range (display only)
const RANKS = [
  { min: 0, title: "Recruit" },
  { min: 100, title: "Script Kiddie" },
  { min: 300, title: "Operator" },
  { min: 700, title: "Specialist" },
  { min: 1500, title: "Elite Hacker" },
  { min: 3000, title: "Legend" },
];

/** Current rank, the next one and progress (0-100) towards it */
export function rangeRank(points: number) {
  let i = 0;
  while (i + 1 < RANKS.length && points >= RANKS[i + 1].min) i++;
  const cur = RANKS[i];
  const next = RANKS[i + 1] || null;
  const pct = next ? Math.round(((points - cur.min) / (next.min - cur.min)) * 100) : 100;
  return { level: i + 1, title: cur.title, next, pct, toNext: next ? next.min - points : 0 };
}

export type ChallengeProgress = {
  status: "in_progress" | "solved";
  hintsRevealed: number;
  hintPenalty: number;
  attempts: number;
  score: number | null;
  startedAt: string;
  solvedAt: string | null;
  // Cyber Range replays: play a solved challenge again (new flag, no points)
  replays?: number;
  replaying?: boolean;
  replaySolvedAt?: string | null;
};

/** One row of GET /api/ctf/challenges */
export type ChallengeSummary = {
  slug: string;
  title: string;
  /** README's first paragraph, plain text */
  summary: string;
  category: string;
  difficulty: string;
  type: "static" | "simulated" | "instance";
  points: number;
  tags: string[];
  author: string;
  hintCount: number;
  solves: number;
  /** Based on a real CVE (grouped under "CVE" in the Range); details stay hidden until solved */
  cve?: boolean;
  progress: ChallengeProgress | null;
};

/**
 * Every challenge is played by one page, /arena/play?c=<slug>, inside an
 * event with &event=<id> (static export: no per-challenge routes). Old
 * /learn/lab-nexacorp-* links redirect here (netlify.toml).
 */
export const challengeHref = (slug: string, eventId?: string | null) =>
  `/arena/play?c=${encodeURIComponent(slug)}${eventId ? `&event=${encodeURIComponent(eventId)}` : ""}`;

// ---------- CTF Arena events ----------

export type EventPhase = "upcoming" | "live" | "ended";

/** One row of GET /api/ctf/events (and the base of GET /api/ctf/events/:id) */
export type ArenaEvent = {
  id: string;
  title: string;
  description: string;
  startsAt: string;
  endsAt: string;
  phase: EventPhase;
  minScore: number;
  challengeCount: number;
  participants: number;
  collegeOnly: boolean;
  registered: boolean;
  myScore: number;
  mySolves: number;
  reachedMinScore: boolean;
  /** My certificate for this event, once claimed */
  certificate: { serial: string; status: string } | null;
};

/** GET /api/ctf/events/:id: challenges are null until the event starts */
export type ArenaEventDetail = ArenaEvent & {
  totalPoints: number;
  challenges: ChallengeSummary[] | null;
  /** The event certificate, once claimed */
  certificate: Certificate | null;
};

export const eventHref = (id: string) => `/ctf/event?id=${encodeURIComponent(id)}`;

/** "2d 4h", "3h 12m", "12m 30s" until `iso` (or "0s" once it has passed) */
export function timeUntil(iso: string, now = Date.now()) {
  let sec = Math.max(0, Math.floor((new Date(iso).getTime() - now) / 1000));
  const d = Math.floor(sec / 86400); sec -= d * 86400;
  const h = Math.floor(sec / 3600); sec -= h * 3600;
  const m = Math.floor(sec / 60); sec -= m * 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${sec}s`;
}

export const formatWhen = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
