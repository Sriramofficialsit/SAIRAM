import { apiFetch, apiErrorMessage, UNREACHABLE_MESSAGE } from "@/lib/auth";

// GET /api/leaderboard (backend/services/leaderboardService.js)

export type Board = "xp" | "ctf";

export type LeaderEntry = {
  rank: number;
  /** public nickname */
  name: string;
  /** picture path (avatarSrc), null without one */
  avatar: string | null;
  /** XP on the xp board, points on the ctf board */
  value: number;
  level?: number;
  title?: string;
  solves?: number;
  me: boolean;
};

export type Leaderboard = {
  board: Board;
  scope: string;
  /** Global, plus the learner's college or company when they have one */
  scopes: { id: string; label: string }[];
  players: number;
  /** Top 50, plus the learner's own row when they're further down */
  entries: LeaderEntry[];
  me: { rank: number; value: number; toPass: { name: string; gap: number } | null; toTop10: number | null } | null;
  mine: {
    xp: number;
    level: number;
    title: string;
    levelPct: number;
    streak: { current: number; best: number; activeToday: boolean };
    ctfPoints: number;
    ctfSolves: number;
  };
};

export async function fetchLeaderboard(board: Board, scope: string): Promise<Leaderboard> {
  let res: Response;
  try {
    const q = new URLSearchParams({ board, scope, tz: String(new Date().getTimezoneOffset()) });
    res = await apiFetch(`/api/leaderboard?${q}`);
  } catch {
    throw new Error(UNREACHABLE_MESSAGE);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(res.status === 401 ? "Sign in to see the leaderboard." : apiErrorMessage(res.status, body, "Could not load the leaderboard."));
  }
  return body as Leaderboard;
}
