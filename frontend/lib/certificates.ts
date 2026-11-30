import { API_BASE, apiFetch, UNREACHABLE_MESSAGE, apiErrorMessage } from "@/lib/auth";

// Client for /api/certificates. The backend decides eligibility from real
// learn-path progress and CTF Arena solves; these types mirror what it returns.

export type TrackState = "issued" | "ready" | "in_progress" | "not_started" | "locked" | "revoked" | "coming_soon";

export type Requirement = {
  type: "module" | "challenge" | "track";
  label: string;
  detail: string;
  done: boolean;
  href: string | null;
};

export type Certificate = {
  serial: string;
  holderName: string;
  trackCode: string;
  trackTitle: string;
  level: string;
  /** "event": a CTF Arena event certificate (trackTitle = the event, score = points scored) */
  kind: "track" | "event";
  score?: number;
  issuedAt: string;
  status: "valid" | "revoked";
  revokedAt: string | null;
};

export type Track = {
  code: string;
  title: string;
  level: string;
  summary: string;
  state: TrackState;
  pct: number;
  requirements: Requirement[];
  certificate: Certificate | null;
};

export type Overview = {
  tracks: Track[];
  /** CTF Arena event certificates, newest first */
  events: Certificate[];
  defaultName: string;
  counts: { issued: number; inProgress: number; available: number };
};

export class CertApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await apiFetch(path, init);
  } catch {
    throw new CertApiError(0, UNREACHABLE_MESSAGE);
  }

  const body = await res.json().catch(() => ({}));

  if (!res.ok) {
    const message =
      res.status === 401 ? "Sign in to see your certifications." : apiErrorMessage(res.status, body, "Something went wrong. Please try again.");
    throw new CertApiError(res.status, message);
  }

  return body as T;
}

export const fetchOverview = () => request<Overview>("/api/certificates");

export const claimCertificate = (code: string, name: string) =>
  request<{ certificate: Certificate; created: boolean }>(`/api/certificates/tracks/${encodeURIComponent(code)}/claim`, {
    method: "POST",
    body: JSON.stringify({ name }),
  });

// CTF Arena: claim an event's certificate once the event score reaches its minimum
export const claimEventCertificate = (eventId: string, name: string) =>
  request<{ certificate: Certificate; created: boolean }>(`/api/ctf/events/${encodeURIComponent(eventId)}/certificate`, {
    method: "POST",
    body: JSON.stringify(name.trim() ? { name: name.trim() } : {}),
  });

/** How a certificate is described: "certification" for tracks, "CTF Arena event" for events */
export const certificateKindText = (cert: Certificate) =>
  cert.kind === "event"
    ? { achieved: "reached the certificate score in the CTF Arena event", share: "earned the certificate of the CTF Arena event" }
    : { achieved: "has completed every requirement of the certification", share: "earned the certification" };

// Public: no session needed
export async function verifyCertificate(serial: string): Promise<Certificate> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/certificates/verify/${encodeURIComponent(serial.trim())}`);
  } catch {
    throw new CertApiError(0, UNREACHABLE_MESSAGE);
  }

  const body = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new CertApiError(res.status, apiErrorMessage(res.status, body, "Something went wrong. Please try again."));
  }

  return body.certificate as Certificate;
}

// Fetches the PDF with the session cookie and saves it
export async function downloadCertificatePdf(serial: string): Promise<void> {
  let res: Response;
  try {
    res = await apiFetch(`/api/certificates/${encodeURIComponent(serial)}/pdf`);
  } catch {
    throw new CertApiError(0, UNREACHABLE_MESSAGE);
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new CertApiError(res.status, apiErrorMessage(res.status, body, "Couldn't download the certificate."));
  }

  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = `CyberThulir-${serial}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function verifyUrl(serial: string): string {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}/verify?serial=${encodeURIComponent(serial)}`;
}

// LinkedIn's "Add licence or certification" form, pre-filled
export function linkedInAddUrl(cert: Certificate): string {
  const issued = new Date(cert.issuedAt);
  const params = new URLSearchParams({
    startTask: "CERTIFICATION_NAME",
    name: `${cert.trackTitle} (${cert.trackCode})`,
    organizationName: "CyberThulir",
    issueYear: String(issued.getFullYear()),
    issueMonth: String(issued.getMonth() + 1),
    certId: cert.serial,
    certUrl: verifyUrl(cert.serial),
  });
  return `https://www.linkedin.com/profile/add?${params}`;
}

export const formatIssued = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
