"use client";

import { useEffect, useState } from "react";
import { API_BASE, UNREACHABLE_MESSAGE } from "@/lib/auth";

type Check = { ok: boolean; message?: string };
type Health = { ok: boolean; checks?: Record<string, Check> };

const LABELS: Record<string, string> = {
  postgres: "Postgres",
  schema: "Schema",
  mongo: "MongoDB",
  email: "Email",
};

/**
 * Development only: asks the backend's GET /api/health once on load and
 * shows a small banner listing what's broken (database down, schema behind
 * the code, SMTP login failing) or that the backend isn't running at all.
 * Renders nothing when everything is fine or in a production build.
 */
export function DevHealthBanner() {
  const [problems, setProblems] = useState<string[]>([]);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;

    let cancelled = false;

    (async () => {
      let res: Response;
      try {
        res = await fetch(`${API_BASE}/api/health`, { cache: "no-store" });
      } catch {
        if (!cancelled) setProblems([UNREACHABLE_MESSAGE]);
        return;
      }

      // An older backend without the endpoint: nothing to report
      if (res.status === 404) return;

      const body = (await res.json().catch(() => null)) as Health | null;
      if (cancelled) return;

      if (!body || !body.checks) {
        if (!res.ok) setProblems([`Health check failed (HTTP ${res.status}). Check the backend terminal.`]);
        return;
      }

      setProblems(
        Object.entries(body.checks)
          .filter(([, c]) => c && !c.ok)
          .map(([key, c]) => `${LABELS[key] || key}: ${c.message || "not OK"}`)
      );
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  if (process.env.NODE_ENV === "production" || dismissed || problems.length === 0) return null;

  return (
    <div className="dev-health" role="status">
      <div className="dev-health-head">
        <strong>Dev check: backend problems</strong>
        <button type="button" className="dev-health-x" aria-label="Dismiss" onClick={() => setDismissed(true)}>
          ×
        </button>
      </div>
      <ul>
        {problems.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
    </div>
  );
}
