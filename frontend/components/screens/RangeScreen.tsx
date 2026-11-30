"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { apiFetch } from "@/lib/auth";
import {
  CATEGORY_LABEL,
  CATEGORY_STYLE,
  DIFFICULTIES,
  DIFFICULTY_LABEL,
  challengeHref,
  rangeRank,
  type ChallengeSummary,
} from "@/lib/arena";
import { ART_ACCENT, CategoryArt } from "@/components/arena/art/CategoryArt";
import "./range.css";

// The Cyber Range (/range): the always-open library of every challenge, from
// /api/ctf/challenges (backend/ctf/). Time-limited events are in the CTF
// Arena (/ctf). See backend/ctf/notes.md.
// Styled like the Networking course page (course-map/outline-modern.css +
// campaign-chrome.css): navy board, light HUD, pill strip, white card panel.

const TYPE_LABEL: Record<string, string> = { static: "Files", simulated: "Simulated", instance: "Machine" };
const TYPE_ICON: Record<string, string> = { static: "ic-download", simulated: "ic-globe", instance: "ic-term" };

type Status = "all" | "todo" | "active" | "solved";
type Sort = "recommended" | "points-asc" | "points-desc" | "popular";

const STATUS_LABEL: Record<Status, string> = { all: "All", todo: "Not started", active: "In progress", solved: "Solved" };
const SORT_LABEL: Record<Sort, string> = {
  recommended: "Recommended",
  "points-asc": "Points: low to high",
  "points-desc": "Points: high to low",
  popular: "Most solved",
};

type Vars = CSSProperties & Record<`--${string}`, string>;

const isSolved = (c: ChallengeSummary) => c.progress?.status === "solved";
const isActive = (c: ChallengeSummary) => !!c.progress && !isSolved(c);
const stateOf = (c: ChallengeSummary) => (isSolved(c) ? "done" : isActive(c) ? "current" : "todo");
const diffRank = (d: string) => Math.max(DIFFICULTIES.indexOf(d), 0);

// Recommended order: in progress, then not started (easiest first), solved last
const recommended = (a: ChallengeSummary, b: ChallengeSummary) => {
  const w = (c: ChallengeSummary) => (isActive(c) ? 0 : isSolved(c) ? 2 : 1);
  return w(a) - w(b) || diffRank(a.difficulty) - diffRank(b.difficulty) || a.points - b.points;
};

function DiffBars({ difficulty }: { difficulty: string }) {
  const level = diffRank(difficulty) + 1;
  return (
    <span className="rx-diff">
      <span className="rx-diff-bars" aria-hidden="true">
        {[1, 2, 3, 4].map((n) => <i key={n} className={n <= level ? "on" : ""} />)}
      </span>
      {DIFFICULTY_LABEL[difficulty] || difficulty}
    </span>
  );
}

function MissionCard({ c, index }: { c: ChallengeSummary; index: number }) {
  const state = stateOf(c);
  const p = c.progress;
  return (
    <li className="rx-node" data-state={state} style={{ "--art": ART_ACCENT[c.category] || ART_ACCENT.misc, animationDelay: `${Math.min(index, 12) * 30}ms` } as Vars}>
      <Link href={challengeHref(c.slug)} className="rx-card">
        {/* banner: an illustrated scene per category, like the /learn subject cards */}
        <div className="rx-banner">
          <CategoryArt category={c.category} />
          <div className="rx-banner-top">
            <span className="rx-icon"><Icon name={CATEGORY_STYLE[c.category]?.icon || "ic-flag"} size={19} /></span>
            <span className="rx-status" data-state={state}>
              {state === "done" ? (
                <><Icon name="ic-check" size={11} />Captured</>
              ) : state === "current" ? (
                <><i aria-hidden="true" />In progress</>
              ) : (
                "New"
              )}
            </span>
          </div>
          <div className="rx-banner-bottom">
            <span className="rx-cat">{(CATEGORY_LABEL[c.category] || c.category).toUpperCase()}</span>
            {c.cve && <span className="rx-cve">CVE</span>}
            <span className="rx-pts"><Icon name="ic-zap" size={12} />{c.points} pts</span>
          </div>
        </div>

        <div className="rx-body">
          <h3 className="rx-title disp">{c.title}</h3>
          <p className="rx-tag">{c.summary}</p>

          <div className="rx-meta">
            <DiffBars difficulty={c.difficulty} />
            <span><Icon name={TYPE_ICON[c.type] || "ic-flag"} size={12} />{TYPE_LABEL[c.type] || c.type}</span>
            <span><Icon name="ic-users" size={12} />{c.solves} solve{c.solves === 1 ? "" : "s"}</span>
          </div>

          <div className="rx-foot">
            <span className="rx-foot-note">
              {state === "done"
                ? `+${p?.score ?? 0} pts${p?.solvedAt ? ` · ${new Date(p.solvedAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}` : ""}`
                : state === "current"
                  ? `${p?.attempts ?? 0} attempt${p?.attempts === 1 ? "" : "s"}${p?.hintsRevealed ? ` · ${p.hintsRevealed} hint${p.hintsRevealed === 1 ? "" : "s"}` : ""}`
                  : c.hintCount
                    ? `${c.hintCount} hint${c.hintCount === 1 ? "" : "s"} available`
                    : "No hints"}
            </span>
            <span className="rx-cta">
              {state === "done" ? "Review" : state === "current" ? "Resume" : "Launch"}
              <Icon name="ic-arrow" size={14} />
            </span>
          </div>
        </div>
      </Link>
    </li>
  );
}

export default function RangeScreen() {
  const [challenges, setChallenges] = useState<ChallengeSummary[] | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("all");
  const [status, setStatus] = useState<Status>("all");
  const [diff, setDiff] = useState<string>("all");
  const [sort, setSort] = useState<Sort>("recommended");
  const [query, setQuery] = useState("");

  useEffect(() => {
    apiFetch("/api/ctf/challenges")
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (r.status === 401) throw new Error("Sign in to use the Cyber Range.");
        if (!r.ok) throw new Error(d.message || "Could not load the challenges.");
        setChallenges(d.challenges);
      })
      .catch((e) => setError(e instanceof TypeError ? "Could not reach the server." : e.message));
  }, []);

  const all = useMemo(() => challenges || [], [challenges]);
  const categories = useMemo(() => [...new Set(all.map((c) => c.category))].sort(), [all]);
  const hasCve = all.some((c) => c.cve);
  const tabs = ["all", ...(hasCve ? ["cve"] : []), ...categories];
  const inTab = (c: ChallengeSummary, key: string) => key === "all" || (key === "cve" ? !!c.cve : c.category === key);
  const tabLabel = (key: string) => (key === "all" ? "All missions" : key === "cve" ? "Real CVEs" : CATEGORY_LABEL[key] || key);

  const solvedList = all.filter(isSolved);
  const earned = solvedList.reduce((s, c) => s + (c.progress?.score ?? 0), 0);
  const totalPts = all.reduce((s, c) => s + c.points, 0);
  const rank = rangeRank(earned);
  const inProgress = all.filter(isActive);
  const cveTotal = all.filter((c) => c.cve).length;
  const cveSolved = all.filter((c) => c.cve && isSolved(c)).length;
  const next = [...all].filter((c) => !isSolved(c)).sort(recommended)[0] || null;

  const q = query.trim().toLowerCase();
  const shown = all
    .filter((c) => inTab(c, tab))
    .filter((c) => diff === "all" || c.difficulty === diff)
    .filter((c) => status === "all" || (status === "solved" ? isSolved(c) : status === "active" ? isActive(c) : !c.progress))
    .filter((c) => !q || [c.title, c.summary, c.category, ...(c.tags || [])].join(" ").toLowerCase().includes(q))
    .sort((a, b) => {
      if (sort === "points-asc") return a.points - b.points;
      if (sort === "points-desc") return b.points - a.points;
      if (sort === "popular") return b.solves - a.solves;
      return recommended(a, b);
    });

  const filtered = tab !== "all" || status !== "all" || diff !== "all" || !!q;
  const resetFilters = () => { setTab("all"); setStatus("all"); setDiff("all"); setQuery(""); };

  return (
    <div data-screen className="rx">
      {/* ---------- title board ---------- */}
      <header className="rx-board">
        <nav className="rx-crumbs" aria-label="Breadcrumb">
          <Link href="/dashboard">Practice</Link>
          <Icon name="ic-chevron" size={12} />
          <span>Cyber Range</span>
        </nav>
        <h1 className="disp">Cyber <span className="rx-grad">Range</span></h1>
        <p className="rx-board-sub">
          Hands-on missions against simulated targets. Everything runs in your browser — find the flag, capture it,
          and climb the ranks. Time-limited competitions live in the CTF Arena.
        </p>
        <ul className="rx-board-meta">
          <li><Icon name="ic-target" size={15} />{challenges ? all.length : "–"} missions</li>
          <li><Icon name="ic-layers" size={15} />{challenges ? categories.length : "–"} categories</li>
          <li><Icon name="ic-gem" size={15} />{challenges ? totalPts : "–"} pts up for grabs</li>
          {hasCve && <li><Icon name="ic-bug" size={15} />{cveTotal} real-world CVEs</li>}
        </ul>
        <div className="rx-board-row">
          <span className="rx-scroll-tag">
            <Icon name="ic-flame" size={14} />
            {inProgress.length > 0
              ? <><b>{inProgress.length} mission{inProgress.length === 1 ? "" : "s"} in progress</b> · pick up where you left off</>
              : solvedList.length > 0
                ? <><b>{solvedList.length} flag{solvedList.length === 1 ? "" : "s"} captured</b> · keep the momentum going</>
                : <>Capture your first flag to start climbing the ranks</>}
          </span>
          <Link href="/ctf" className="rx-ghost"><Icon name="ic-swords" size={14} />CTF Arena</Link>
        </div>
      </header>

      {error && (
        <div className="rx-state">
          <Icon name={error.startsWith("Sign in") ? "ic-lock" : "ic-bug"} size={28} />
          <div className="rx-state-title">{error.startsWith("Sign in") ? "Sign in to enter the Range" : "Couldn't load the Range"}</div>
          <p>{error}</p>
          {error.startsWith("Sign in") ? (
            <Link href="/login" className="btn rx-play">Sign in</Link>
          ) : (
            <button type="button" className="btn rx-play" onClick={() => location.reload()}>Try again</button>
          )}
        </div>
      )}

      {!challenges && !error && (
        <div className="rx-state">
          <span className="rx-spinner" aria-hidden="true" />
          <div className="rx-state-title">Booting the Range…</div>
        </div>
      )}

      {challenges && (
        <>
          {/* ---------- HUD ---------- */}
          <div className="rx-hud">
            <div className="rx-player">
              <span className="rx-avatar" style={{ "--p": `${rank.pct}%` } as Vars}>
                <span className="rx-avatar-in"><Icon name="ic-shield" size={24} /></span>
                <span className="rx-lv mono">LV {rank.level}</span>
              </span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="rx-rank disp">{rank.title}</div>
                <div className="rx-xpbar"><span style={{ width: `${rank.pct}%` }} /></div>
                <div className="rx-xptext">
                  {rank.next ? `${rank.toNext} pts to ${rank.next.title}` : "Top rank reached"} · {earned} pts total
                </div>
              </div>
            </div>
            <div className="rx-stats">
              <div className="rx-stat"><Icon name="ic-flag" size={18} /><span><b>{solvedList.length}/{all.length}</b><small>Flags</small></span></div>
              <div className="rx-stat"><Icon name="ic-gem" size={18} /><span><b>{earned}</b><small>Points</small></span></div>
              <div className="rx-stat"><Icon name="ic-target" size={18} /><span><b>{inProgress.length}</b><small>Active</small></span></div>
              <div className="rx-stat"><Icon name="ic-bug" size={18} /><span><b>{cveSolved}/{cveTotal}</b><small>CVEs</small></span></div>
            </div>
            {next && (
              <Link href={challengeHref(next.slug)} className="btn rx-play" title={next.title}>
                <Icon name="ic-play" size={15} />{isActive(next) ? "Resume" : "Next mission"}
              </Link>
            )}
          </div>

          {/* ---------- category strip ---------- */}
          {all.length > 0 && (
            <nav className="rx-strip" aria-label="Categories">
              {tabs.map((key) => {
                const items = all.filter((c) => inTab(c, key));
                const done = items.filter(isSolved).length;
                const complete = items.length > 0 && done === items.length;
                const icon = key === "all" ? "ic-grid" : key === "cve" ? "ic-bug" : CATEGORY_STYLE[key]?.icon || "ic-flag";
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={tab === key}
                    data-done={complete ? "1" : undefined}
                    onClick={() => setTab(key)}
                  >
                    <i>{complete ? <Icon name="ic-check" size={12} style={{ strokeWidth: 3 }} /> : <Icon name={icon} size={12} />}</i>
                    {tabLabel(key)}
                    <span className="mono">{done}/{items.length}</span>
                  </button>
                );
              })}
            </nav>
          )}

          {/* ---------- mission board ---------- */}
          <section className="rx-panel">
            <div className="rx-head">
              <div>
                <div className="rx-eyebrow">Mission board</div>
                <div className="rx-heading disp">{tabLabel(tab)}</div>
              </div>
              <div className="rx-legend">
                <span><i data-k="done" />Solved</span>
                <span><i data-k="current" />In progress</span>
                <span><i />Not started</span>
              </div>
            </div>

            {tab === "cve" && (
              <div className="rx-note">
                <Icon name="ic-bug" size={16} />
                <span>
                  Based on real, patched vulnerabilities. Fingerprint the target, identify the CVE (try{" "}
                  <code>searchsploit</code>), then exploit it. Everything runs safely in the browser.
                </span>
              </div>
            )}

            {all.length > 0 && (
              <div className="rx-toolbar">
                <label className="rx-search">
                  <Icon name="ic-search" size={16} />
                  <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search missions, techniques, tags…" aria-label="Search challenges" />
                  {query && (
                    <button type="button" onClick={() => setQuery("")} aria-label="Clear search"><Icon name="ic-x" size={13} /></button>
                  )}
                </label>
                <div className="rx-seg" role="group" aria-label="Status">
                  {(Object.keys(STATUS_LABEL) as Status[]).map((k) => (
                    <button key={k} type="button" aria-pressed={status === k} onClick={() => setStatus(k)}>
                      {STATUS_LABEL[k]}
                    </button>
                  ))}
                </div>
                <label className="rx-select">
                  <span className="sr-only">Difficulty</span>
                  <select value={diff} onChange={(e) => setDiff(e.target.value)}>
                    <option value="all">All levels</option>
                    {DIFFICULTIES.filter((d) => all.some((c) => c.difficulty === d)).map((d) => (
                      <option key={d} value={d}>{DIFFICULTY_LABEL[d]}</option>
                    ))}
                  </select>
                  <Icon name="ic-chevron" size={13} />
                </label>
                <label className="rx-select">
                  <span className="sr-only">Sort</span>
                  <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                    {(Object.keys(SORT_LABEL) as Sort[]).map((k) => <option key={k} value={k}>{SORT_LABEL[k]}</option>)}
                  </select>
                  <Icon name="ic-chevron" size={13} />
                </label>
              </div>
            )}

            {all.length > 0 && (
              <div className="rx-count">
                <span>Showing <b>{shown.length}</b> of {all.length}</span>
                {filtered && <button type="button" onClick={resetFilters}>Clear filters</button>}
              </div>
            )}

            {all.length === 0 ? (
              <div className="rx-empty">
                <Icon name="ic-flag" size={26} />
                <b>No missions deployed yet</b>
                <span>New challenges appear here as soon as they're published.</span>
              </div>
            ) : shown.length === 0 ? (
              <div className="rx-empty">
                <Icon name="ic-search" size={26} />
                <b>No missions match these filters</b>
                <button type="button" className="rx-ghost-light" onClick={resetFilters}>Clear filters</button>
              </div>
            ) : (
              <ul className="rx-grid">
                {shown.map((c, i) => <MissionCard key={c.slug} c={c} index={i} />)}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
