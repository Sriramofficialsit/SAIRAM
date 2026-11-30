import { apiFetch, apiErrorMessage, UNREACHABLE_MESSAGE } from "@/lib/auth";
import type { LearnProfile } from "@/lib/learn";

// GET /api/dashboard (backend/services/dashboardService.js): everything the
// learner dashboard shows, for the signed-in account. Days follow the
// browser's timezone; weeks start on Monday. Dates are "YYYY-MM-DD".

export type Difficulty = "easy" | "medium" | "hard" | "insane";

export type LeaderRow = { rank: number; /** public nickname */ name: string; /** picture path (avatarSrc) */ avatar: string | null; xp: number; me: boolean };

export type Dashboard = {
  user: { nickname: string | null; avatar: string | null; username: string | null; accountType: string; userType: string | null };
  learn: LearnProfile & { weekActive: boolean[] };
  course: {
    slug: string;
    title: string;
    pct: number;
    topicsDone: number;
    topicsTotal: number;
    minutesDone: number;
    current: { id: string; key: string; title: string; module: number; moduleTitle: string } | null;
    modules: { num: number; title: string; icon: string; done: number; total: number; pct: number; state: string }[];
  };
  ctf: {
    solved: number;
    total: number;
    points: number;
    rank: number | null;
    players: number;
    byDifficulty: Record<Difficulty, number>;
    totalByDifficulty: Record<Difficulty, number>;
  };
  today: { xp: number; stages: number; flags: number };
  thisWeek: { xp: number; lastWeekXp: number; topics: number; flags: number; days: { day: string; xp: number }[] };
  xpDaily: { day: string; xp: number }[];
  weekly: { week: string; stages: number; topics: number; flags: number }[];
  // null = a day still to come this week
  heat: { day: string; count: number | null }[];
  recent: { at: string; kind: "stage" | "topic" | "chest" | "flag"; label: string; xp?: number; points?: number }[];
  leaderboard: {
    players: number;
    me: { rank: number; xp: number } | null;
    top: LeaderRow[];
    nearby: LeaderRow[];
    toPass: (LeaderRow & { gap: number }) | null;
  };
  modules: { num: number; title: string; me: number; avg: number }[];
};

export async function fetchDashboard(): Promise<Dashboard> {
  let res: Response;
  try {
    res = await apiFetch(`/api/dashboard?tz=${new Date().getTimezoneOffset()}`);
  } catch {
    throw new Error(UNREACHABLE_MESSAGE);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(res.status === 401 ? "Sign in to see your dashboard." : apiErrorMessage(res.status, body, "Could not load your dashboard."));
  }
  return body as Dashboard;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-11-23" -> "Nov 23" */
export const shortDay = (day: string) => `${MONTHS[Number(day.slice(5, 7)) - 1]} ${Number(day.slice(8, 10))}`;

/** "2026-11-23T08:10:00Z" -> "2h ago" */
export function timeAgo(iso: string, now = Date.now()) {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  return d < 30 ? `${d}d ago` : shortDay(iso.slice(0, 10));
}
