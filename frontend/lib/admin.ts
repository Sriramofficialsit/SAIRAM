import { apiFetch } from "@/lib/auth";

// Admin portal: calls to /api/admin with the admin session cookie
// (ct_admin_session, httpOnly, set by /api/admin/verify-login-otp). Most admin
// pages are still static design; the ones that call the API use adminApi()
// and send the admin to /admin/login when the session is missing.

export type StoredAdmin = { id: string; name: string; username: string | null; email: string; adminRole: string };

export class AdminAuthError extends Error {}

/** JSON call to the admin API. Throws AdminAuthError when not signed in as an admin. */
export async function adminApi<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await apiFetch(`/api/admin${path}`, init);
  } catch {
    throw new Error("Could not reach the server.");
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    throw new AdminAuthError(data.message || "Admin sign-in required");
  }
  if (!res.ok) {
    const err = new Error(data.message || `Request failed (${res.status})`) as Error & { errors?: string[] };
    err.errors = data.errors;
    throw err;
  }
  return data as T;
}

/** Fetches a file from the admin API (e.g. a PDF) and saves or opens it. */
export async function adminDownload(path: string, filename: string, init: RequestInit = {}, open = false): Promise<void> {
  let res: Response;
  try {
    res = await apiFetch(`/api/admin${path}`, init);
  } catch {
    throw new Error("Could not reach the server.");
  }
  if (res.status === 401) throw new AdminAuthError("Admin sign-in required");
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || `Download failed (${res.status})`);
  }
  const url = URL.createObjectURL(await res.blob());
  if (open) {
    window.open(url, "_blank", "noopener");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return;
  }
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
}

export const adminJson = (method: string, body?: unknown): RequestInit => ({
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
});

/** Display info for the signed-in admin (not a credential: only the cookie is). */
export function getStoredAdmin(): StoredAdmin | null {
  try {
    const raw = localStorage.getItem("admin");
    return raw ? (JSON.parse(raw) as StoredAdmin) : null;
  } catch {
    return null;
  }
}

export function setStoredAdmin(admin: StoredAdmin | null): void {
  try {
    if (admin) localStorage.setItem("admin", JSON.stringify(admin));
    else localStorage.removeItem("admin");
  } catch {
    // storage unavailable
  }
}

/** /admin/login, coming back to `next` afterwards */
export const adminLoginHref = (next: string) => `/admin/login?next=${encodeURIComponent(next)}`;
