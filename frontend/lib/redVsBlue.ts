// Red vs Blue: season, tiers and standings for /red-vs-blue.
//
// There is no Red vs Blue backend yet, so SEASON and STANDINGS below are
// sample data (the page labels them "Preview"). When matches exist, replace
// them with an API call that returns the same shapes and set PREVIEW to false.

export const PREVIEW = true;

export type Side = "red" | "blue";

export type Tier = {
  id: string;
  name: string;
  /** lowest rating in this tier */
  min: number;
  color: string;
};

// Lowest first. A player's tier is the last one whose `min` they reach.
export const TIERS: Tier[] = [
  { id: "bronze", name: "Bronze", min: 0, color: "#c98a52" },
  { id: "silver", name: "Silver", min: 1200, color: "#9aa0b4" },
  { id: "gold", name: "Gold", min: 1400, color: "#e0a400" },
  { id: "platinum", name: "Platinum", min: 1600, color: "#22b8cf" },
  { id: "diamond", name: "Diamond", min: 1800, color: "#4c7dff" },
  { id: "elite", name: "Elite", min: 2000, color: "#7c3aed" },
];

export function tierFor(rating: number): Tier {
  let t = TIERS[0];
  for (const tier of TIERS) if (rating >= tier.min) t = tier;
  return t;
}

export type Season = {
  number: number;
  name: string;
  /** ISO dates */
  startsAt: string;
  endsAt: string;
  placementMatches: number;
};

export const SEASON: Season = {
  number: 1,
  name: "Breach Protocol",
  startsAt: "2026-11-01T00:00:00Z",
  endsAt: "2027-01-31T23:59:59Z",
  placementMatches: 5,
};

export type Standing = {
  nickname: string;
  avatar: string | null;
  rating: number;
  wins: number;
  losses: number;
  /** points scored on each side this season */
  redPoints: number;
  bluePoints: number;
  /** places gained (+) or lost (−) since yesterday */
  trend: number;
  /** side the player wins most with */
  main: Side;
};

const row = (nickname: string, rating: number, wins: number, losses: number, redPoints: number, bluePoints: number, trend: number): Standing => ({
  nickname,
  avatar: null,
  rating,
  wins,
  losses,
  redPoints,
  bluePoints,
  trend,
  main: redPoints >= bluePoints ? "red" : "blue",
});

export const STANDINGS: Standing[] = [
  row("NullRoute", 2184, 61, 14, 4820, 3110, 0),
  row("ZeroDayZara", 2097, 55, 17, 2950, 4630, 1),
  row("PacketWitch", 2041, 49, 15, 4210, 2380, -1),
  row("RootKitRaj", 1968, 47, 21, 3880, 2640, 2),
  row("BlueTeamBen", 1922, 44, 20, 1760, 4410, 0),
  row("SynFlood", 1876, 40, 22, 3540, 1990, -2),
  row("HexHunter", 1831, 38, 24, 2710, 2830, 3),
  row("FirewallFaye", 1790, 36, 23, 1420, 3960, 0),
  row("CipherCrow", 1744, 33, 25, 2980, 1870, -1),
  row("ShellSeeker", 1702, 31, 26, 2540, 2120, 1),
  row("LogLurker", 1655, 29, 27, 1180, 3350, 0),
  row("Portscan_Pia", 1611, 27, 28, 2760, 1290, -3),
  row("XSSential", 1573, 25, 27, 2490, 1110, 2),
  row("HoneyPotter", 1528, 23, 29, 990, 2970, 0),
  row("TraceRouteTom", 1486, 21, 30, 1640, 1580, 1),
];

// ── Per-player detail (sample) ──
// Generated from the nickname, so each player always gets the same history.

/** 32-bit FNV-1a hash of a string. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Small seeded random generator (mulberry32): same seed, same sequence. */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SEASON_START_RATING = 1500;

export type PlayerDetail = {
  /** rating after each match day, from the season start to now */
  history: number[];
  peak: number;
  /** last 10 results, oldest first */
  form: ("W" | "L")[];
  /** longest win streak this season */
  bestStreak: number;
};

export function playerDetail(p: Standing, points = 24): PlayerDetail {
  const rnd = seeded(hashString(p.nickname));
  const history: number[] = [];
  for (let i = 0; i < points; i++) {
    const k = i / (points - 1);
    const line = SEASON_START_RATING + (p.rating - SEASON_START_RATING) * k;
    const wobble = (rnd() - 0.5) * 120 * Math.sin(Math.PI * k); // no wobble at the ends
    history.push(Math.round(line + wobble));
  }
  history[points - 1] = p.rating;
  const winRate = p.wins / Math.max(p.wins + p.losses, 1);
  const form = Array.from({ length: 10 }, () => (rnd() < winRate ? "W" : "L") as "W" | "L");
  return {
    history,
    peak: Math.max(...history),
    form,
    bestStreak: Math.max(2, Math.round(3 + winRate * 8 * rnd())),
  };
}

/** Matches played on each of the last 14 days, oldest first (sample). */
export const DAILY_MATCHES = [21, 18, 26, 24, 31, 29, 22, 35, 33, 38, 30, 41, 44, 39];

export type Mode = {
  id: string;
  name: string;
  detail: string;
  blurb: string;
  icon: string;
  players: string;
  ranked: boolean;
};

export const MODES: Mode[] = [
  {
    id: "duel",
    name: "Quick Duel",
    detail: "1v1 · ranked",
    blurb: "Pick a side and keep it: answer MCQs for your role, then attack or defend live for 10 minutes against a player near your rating.",
    icon: "ic-swords",
    players: "2 players · ~15 min",
    ranked: true,
  },
  {
    id: "team",
    name: "Team Battle",
    detail: "6v6 · ranked",
    blurb: "Two squads, one attacking and one defending. Lobby, MCQ round, live round, then an MVP vote.",
    icon: "ic-users",
    players: "12 players · ~30 min",
    ranked: true,
  },
  {
    id: "room",
    name: "Private Room",
    detail: "1v1 or teams · unranked",
    blurb: "Make a room and share its code with friends or your squad. Pick the side, round length and vulnerability set.",
    icon: "ic-key",
    players: "2–12 players",
    ranked: false,
  },
  {
    id: "practice",
    name: "Practice",
    detail: "Solo · unranked",
    blurb: "Warm up against a bot on either side. Same rounds, no rating on the line.",
    icon: "ic-target",
    players: "1 player",
    ranked: false,
  },
];
