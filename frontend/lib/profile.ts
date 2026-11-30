import { API_BASE, apiFetch, apiErrorMessage, UNREACHABLE_MESSAGE } from "@/lib/auth";

// /api/profile (backend/services/profileService.js): public profiles,
// nicknames, certificate name and privacy.
//
// The nickname is the only name other members see. The login username is
// private and never appears on a profile.

export type ProfileSettings = {
  nickname: string;
  /** false until the member picks one (shown as "member-…" meanwhile) */
  hasNickname: boolean;
  /** the nickname is also the login name: worth changing */
  nicknameIsUsername: boolean;
  /** API path of the profile picture (see avatarSrc), null without one */
  avatar: string | null;
  certificateName: string | null;
  visibility: ProfileVisibility;
  show: { stats: boolean; achievements: boolean; certificates: boolean };
  /** who can start a DM: everyone (strangers arrive as requests), squadmates, nobody */
  dmPrivacy: DmPrivacy;
};

export type DmPrivacy = "everyone" | "squadmates" | "nobody";

/** who can open the profile: every member, people in my squads, only me */
export type ProfileVisibility = "public" | "squadmates" | "private";

export type SettingsUpdate = {
  nickname?: string;
  certificateName?: string;
  visibility?: ProfileVisibility;
  dmPrivacy?: DmPrivacy;
  showStats?: boolean;
  showAchievements?: boolean;
  showCertificates?: boolean;
};

export type Tier = "bronze" | "silver" | "gold" | "platinum";

export type Achievement = {
  id: string;
  title: string;
  description: string;
  icon: string;
  tier: Tier;
  category: "learn" | "ctf" | "certification" | "community";
  goal: number;
  /** progress toward goal (capped at goal) */
  value: number;
  unlockedAt: string | null;
  /** % of members who have it */
  rarity: number | null;
};

export type CourseStat = {
  slug: string;
  title: string;
  topicsDone: number;
  topicsTotal: number;
  modulesCleared: number;
  modulesTotal: number;
  pct: number;
  completed: boolean;
};

export type PublicProfile = {
  nickname: string;
  avatar: string | null;
  isMe: boolean;
  accountLabel: string;
  memberSince: string | null;
  /** a private profile seen by someone else: only nickname and label */
  private: boolean;
  /** why it is hidden from this viewer (when private is true) */
  reason?: "squadmates" | "private";
  /** owner only */
  visibility?: ProfileVisibility;
  /** owner only: what other members can't see */
  hidden?: { profile: boolean; stats: boolean; achievements: boolean; certificates: boolean };
  level?: { level: number; title: string | null; xp: number };
  stats?: {
    learn: { xp: number; level: number; title: string | null; levelXp: number; levelGoal: number; bestStreak: number; topicsDone: number; courses: CourseStat[] };
    ctf: {
      solved: number; total: number; points: number; rank: number | null;
      byDifficulty: Record<string, number>; byCategory: Record<string, number>;
      cveSolved: number; cveTotal: number; eventsJoined: number;
    };
    community: { posts: number; comments: number; likesReceived: number };
  } | null;
  achievements?: { unlocked: number; total: number; list: Achievement[] } | null;
  certificates?: { title: string; level: string | null; kind: "track" | "event"; issuedAt: string | null }[] | null;
};

/** Full URL of a picture path from the API (they're served by the backend) */
export const avatarSrc = (path: string | null | undefined) => (path ? `${API_BASE}${path}` : null);

/** Link to a member's profile */
export const profileHref = (nickname: string) => `/profile?n=${encodeURIComponent(nickname)}`;

/** Fired with the new settings after they're saved, so the sidebar can update */
export const PROFILE_SETTINGS_EVENT = "ct:profile-settings";

async function call<T>(path: string, init: RequestInit, fallback: string): Promise<T> {
  let res: Response;
  try {
    res = await apiFetch(path, init);
  } catch {
    throw new Error(UNREACHABLE_MESSAGE);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(res.status === 401 ? "Sign in to see profiles." : apiErrorMessage(res.status, body, fallback));
  }
  return body as T;
}

export const fetchProfileSettings = () =>
  call<ProfileSettings>("/api/profile/me", {}, "Could not load your profile settings.");

/** Every API field is text, so booleans are sent as "true" / "false" */
export async function saveProfileSettings(update: SettingsUpdate): Promise<ProfileSettings> {
  const body: Record<string, string> = {};
  for (const [k, v] of Object.entries(update)) {
    if (v !== undefined) body[k] = typeof v === "boolean" ? String(v) : v;
  }
  const saved = await call<ProfileSettings>("/api/profile/me", { method: "PUT", body: JSON.stringify(body) }, "Could not save your profile.");
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(PROFILE_SETTINGS_EVENT, { detail: saved }));
  return saved;
}

export const checkNickname = (nickname: string) =>
  call<{ nickname: string; available: boolean; message: string | null }>(
    `/api/profile/nickname-available?${new URLSearchParams({ nickname })}`,
    {},
    "Could not check that nickname."
  );

export const fetchPublicProfile = (nickname: string) =>
  call<PublicProfile>(`/api/profile/u/${encodeURIComponent(nickname)}`, {}, "Could not load this profile.");

// ---------- profile picture ----------

const AVATAR_SIDE = 256;
const AVATAR_MAX_BYTES = 60 * 1024; // the backend allows 64 KB

const loadImage = (file: File) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That file couldn't be opened as a picture.")); };
    img.src = url;
  });

const byteLength = (dataUrl: string) => Math.floor(((dataUrl.length - dataUrl.indexOf(",") - 1) * 3) / 4);

/**
 * Crops the picture to a centred square and redraws it at 256x256. Drawing
 * it again also drops hidden photo data (camera, GPS location). Returns a
 * data URL small enough to upload: WebP where the browser can make it,
 * else JPEG.
 */
export async function prepareAvatar(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) throw new Error("Choose a PNG, JPEG, WebP or GIF picture.");
  if (file.size > 15 * 1024 * 1024) throw new Error("That picture is over 15 MB. Choose a smaller one.");
  const img = await loadImage(file);
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  if (side < 32) throw new Error("That picture is too small (at least 32×32 pixels).");

  const canvas = document.createElement("canvas");
  canvas.width = AVATAR_SIDE;
  canvas.height = AVATAR_SIDE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser can't resize pictures.");
  ctx.fillStyle = "#fff"; // transparent areas become white in JPEG
  ctx.fillRect(0, 0, AVATAR_SIDE, AVATAR_SIDE);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, AVATAR_SIDE, AVATAR_SIDE);

  // Browsers that can't make WebP (older Safari) return PNG: fall back to JPEG
  for (const [type, quality] of [["image/webp", 0.86], ["image/jpeg", 0.86], ["image/jpeg", 0.7], ["image/jpeg", 0.5]] as const) {
    const url = canvas.toDataURL(type, quality);
    if (url.startsWith(`data:${type};`) && byteLength(url) <= AVATAR_MAX_BYTES) return url;
  }
  throw new Error("Couldn't make that picture small enough. Try another one.");
}

export async function uploadAvatar(dataUrl: string): Promise<ProfileSettings> {
  const saved = await call<ProfileSettings>("/api/profile/avatar", { method: "PUT", body: JSON.stringify({ image: dataUrl }) }, "Could not upload the picture.");
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(PROFILE_SETTINGS_EVENT, { detail: saved }));
  return saved;
}

export async function removeAvatar(): Promise<ProfileSettings> {
  const saved = await call<ProfileSettings>("/api/profile/avatar", { method: "DELETE" }, "Could not remove the picture.");
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(PROFILE_SETTINGS_EVENT, { detail: saved }));
  return saved;
}

/** Same rule as the backend (utils/validation.js), for instant feedback */
export function nicknameProblem(nickname: string): string | null {
  if (nickname.length < 3 || nickname.length > 20) return "3–20 characters.";
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(nickname)) return "Letters, numbers, _ . - only, starting with a letter or number.";
  return null;
}
