import { apiFetch, UNREACHABLE_MESSAGE, apiErrorMessage } from "@/lib/auth";

// The learner's XP / level / streak profile (GET /api/learn/me), shown in the
// top bar. The learn course pages were removed; only the profile remains.

export type LearnProfile = {
  xp: number;
  level: number;
  rank: string;
  nextRank: { title: string; level: number } | null;
  levelXp: number;
  levelGoal: number;
  levelPct: number;
  streak: { current: number; best: number; activeToday: boolean };
};

export class LearnApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// Lets the top bar (and any open screen) pick up new XP and streak values
export const PROFILE_EVENT = "learn:profile";

export async function fetchProfile(): Promise<LearnProfile> {
  let res: Response;
  try {
    res = await apiFetch(`/api/learn/me?tz=${new Date().getTimezoneOffset()}`);
  } catch {
    throw new LearnApiError(0, UNREACHABLE_MESSAGE);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      res.status === 401 ? "Sign in to track your progress." : apiErrorMessage(res.status, body, "Something went wrong. Please try again.");
    throw new LearnApiError(res.status, message);
  }
  return (body as { profile: LearnProfile }).profile;
}
