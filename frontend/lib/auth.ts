// In development the API runs on the same machine as the frontend, so call
// it on whatever host the page was opened with: localhost on this PC, or e.g.
// 192.168.1.7 from a phone on the same Wi-Fi. (Production uses NEXT_PUBLIC_API_URL.)
const devHost = typeof window !== "undefined" ? window.location.hostname : "localhost";
export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ||
  (process.env.NODE_ENV === "development" ? `http://${devHost}:5001` : "http://localhost:5001");

/** Shown when fetch() itself fails (backend down, wrong URL, CORS). */
export const UNREACHABLE_MESSAGE = `Backend not running at ${API_BASE}. Start it with "npm run dev" in backend/.`;

/**
 * Turns a failed API response into a message for the UI. Uses the
 * backend's `message`, adds its `code` (e.g. SCHEMA_OUTDATED) when present,
 * and never hides a 5xx behind a vague "Something went wrong".
 */
export function apiErrorMessage(status: number, body: unknown, fallback: string): string {
  const b = (body && typeof body === "object" ? body : {}) as { message?: unknown; code?: unknown };
  const message =
    typeof b.message === "string" && b.message
      ? b.message
      : status >= 500
        ? `Server error (HTTP ${status}). Check the backend terminal for details.`
        : fallback;
  const code = typeof b.code === "string" && b.code ? b.code : "";
  return code ? `${message} [${code}]` : message;
}

export type StoredUser = {
  id: string;
  username: string;
  email: string;
  accountType: string;
  userType: string | null;
};

/**
 * Calls the backend with the session cookie. The login token itself is an
 * httpOnly cookie, so this code never sees it (and neither can an XSS).
 * The X-CSRF-Protection header is required by the backend on every
 * state-changing request made with the cookie.
 */
export function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);

  headers.set("X-CSRF-Protection", "1");

  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  return fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    credentials: "include",
  });
}

/**
 * Display info about the signed-in user (not a credential — only the
 * cookie proves who you are). Null means nobody logged in on this device.
 */
export function getStoredUser(): StoredUser | null {
  try {
    const raw = localStorage.getItem("user");
    return raw ? (JSON.parse(raw) as StoredUser) : null;
  } catch {
    return null;
  }
}

export function setStoredUser(user: StoredUser): void {
  try {
    localStorage.setItem("user", JSON.stringify(user));
    // tokens used to be kept here; make sure no old copy lingers
    localStorage.removeItem("token");
  } catch {
    // storage unavailable (private mode etc.)
  }
}

/**
 * Ends the session: the backend revokes the token and clears the cookie,
 * then the saved user is removed. The backend call is best effort — local
 * logout must work even if the server is unreachable.
 */
export async function logout(): Promise<void> {
  try {
    await apiFetch("/api/auth/logout", { method: "POST" });
  } catch {
    // ignore — still clear the local session below
  }

  try {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
  } catch {
    // storage unavailable (private mode etc.)
  }
}
