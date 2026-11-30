"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { ChallengeFrame, simApi } from "../ChallengeFrame";

// A generic in-browser HTTP client for simulated websites. The challenge's
// sim/router.js must answer:
//   GET /sim/info          { host, start }                 the site and its first page
//   GET /sim/page?path=/x  { url, status, type, body }     what the server returns for /x
// See backend/ctf/challenges/robots-know-best/sim/router.js.

type Page = { url: string; status: number; type: string; body: string };

// Links in an HTML page (href="/x"), so the learner can follow them
const linksIn = (page: Page | null) =>
  page && page.type.includes("html")
    ? [...new Set([...page.body.matchAll(/href="([^"]+)"/g)].map((m) => m[1]).filter((h) => h.startsWith("/")))]
    : [];

export function BrowserLab({ slug, name }: { slug: string; name: string }) {
  const [host, setHost] = useState("");
  const [path, setPath] = useState("/");
  const [page, setPage] = useState<Page | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = async (target: string, remember = true) => {
    const clean = (target.trim() || "/").replace(/^(?!\/)/, "/");
    setPath(clean);
    setLoading(true);
    setError("");
    try {
      const p = await simApi<Page & { message?: string }>(slug, `/page?path=${encodeURIComponent(clean)}`);
      if (typeof p.status !== "number") throw new Error(p.message || "The site didn't answer.");
      setPage(p);
      if (remember) setHistory((h) => (h[h.length - 1] === clean ? h : [...h, clean]));
    } catch (e: any) {
      setError(e instanceof TypeError ? "Could not reach the arena server." : e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    simApi<{ host?: string; start?: string }>(slug, "/info")
      .then((info) => {
        if (info.host) setHost(info.host);
        load(info.start || "/");
      })
      .catch(() => setError("Could not reach the arena server."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  const back = () => {
    if (history.length < 2) return;
    const prev = history[history.length - 2];
    setHistory((h) => h.slice(0, -1));
    load(prev, false);
  };

  const links = linksIn(page);
  const ok = page && page.status < 400;

  return (
    <div className="sb">
      <div className="sb-card">
        <div className="sb-head">
          <div>
            <div className="sb-name">{name}</div>
            <div className="sb-sub">Browsing <span className="mono">http://{host || "…"}</span></div>
          </div>
          <button type="button" className="sb-ghost" onClick={back} disabled={history.length < 2 || loading}>
            <Icon name="ic-arrow-l" size={14} />Back
          </button>
        </div>

        <form
          className="sb-request"
          onSubmit={(e) => {
            e.preventDefault();
            load(path);
          }}
        >
          <span className="sb-method mono">GET</span>
          <span className="sb-host mono">http://{host}</span>
          <input
            className="mono"
            value={path}
            onChange={(e) => setPath(e.target.value)}
            aria-label="Path"
            spellCheck={false}
            autoComplete="off"
          />
        </form>
        <button type="button" className="sb-send" onClick={() => load(path)} disabled={loading}>
          <Icon name="ic-play" size={14} />
          {loading ? "Sending…" : "Send request"}
        </button>

        {error && <div className="sb-error">{error}</div>}

        {page && (
          <div className={`sb-response${loading ? " loading" : ""}`}>
            <div className="sb-response-bar">
              <span><Icon name="ic-term" size={13} />Response</span>
              <span className="mono sb-type">{page.type}</span>
              <span className={`mono sb-status ${ok ? "ok" : "bad"}`}>HTTP {page.status}</span>
            </div>
            <pre className="sb-body mono">{page.body.trim()}</pre>
          </div>
        )}

        {links.length > 0 && (
          <div className="sb-links">
            <span>Links on this page</span>
            {links.map((l) => (
              <button key={l} type="button" className="mono" onClick={() => load(l)} disabled={loading}>
                {l}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** A challenge played with BrowserLab only: <BrowserChallenge slug="..." name="Brightleaf Books" /> */
export function BrowserChallenge({ slug, name }: { slug: string; name: string }) {
  return (
    <ChallengeFrame slug={slug} frame={false}>
      <BrowserLab slug={slug} name={name} />
    </ChallengeFrame>
  );
}
