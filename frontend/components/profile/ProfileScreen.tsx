"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import { UserAvatar } from "@/components/UserAvatar";
import {
  fetchProfileSettings,
  fetchPublicProfile,
  type Achievement,
  type PublicProfile,
} from "@/lib/profile";
import "@/components/dashboard/dash.css";
import "./profile.css";

// /profile?n=<nickname>   a member's public profile
// /profile                your own (the nickname comes from your settings)

const fmt = (n: number) => n.toLocaleString();
const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "";

const CATEGORY_LABEL: Record<Achievement["category"] | "all", string> = {
  all: "All",
  learn: "Learn",
  ctf: "CTF",
  certification: "Certification",
  community: "Community",
};

function Badge({ a }: { a: Achievement }) {
  const unlocked = Boolean(a.unlockedAt);
  return (
    <div className={`pf-badge ${a.tier}${unlocked ? "" : " locked"}`}>
      <div className="pf-badge-ic" aria-hidden="true">
        <Icon name={unlocked ? a.icon : "ic-lock"} size={20} />
      </div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div className="pf-badge-t">{a.title}</div>
        <div className="pf-badge-d">{a.description}</div>
        <div className="pf-badge-m">
          <span className="pf-tier">{a.tier}</span>
          {unlocked ? <span>· {fmtDate(a.unlockedAt)}</span> : <span>· {fmt(a.value)} / {fmt(a.goal)}</span>}
          {a.rarity !== null && <span title="Share of members who have it">· {a.rarity}% of members</span>}
        </div>
        {!unlocked && a.goal > 1 && (
          <div className="bar" aria-label={`${a.value} of ${a.goal}`}>
            <i className="barfx" style={{ width: `${Math.round((a.value / a.goal) * 100)}%` }} />
          </div>
        )}
      </div>
    </div>
  );
}

function Achievements({ data }: { data: NonNullable<PublicProfile["achievements"]> }) {
  const [filter, setFilter] = useState<Achievement["category"] | "all">("all");
  const categories = useMemo(
    () => ["all", ...new Set(data.list.map((a) => a.category))] as (Achievement["category"] | "all")[],
    [data.list]
  );
  const shown = data.list.filter((a) => filter === "all" || a.category === filter);
  return (
    <section className="card pf-sec" aria-labelledby="pf-ach">
      <div className="pf-sec-head">
        <h2 id="pf-ach">Achievements</h2>
        <span>{data.unlocked} of {data.total} unlocked</span>
      </div>
      <div className="bar pf-ach-bar"><i className="barfx" style={{ width: `${Math.round((data.unlocked / Math.max(data.total, 1)) * 100)}%` }} /></div>
      <div className="pf-filter" role="tablist" aria-label="Achievement category">
        {categories.map((c) => (
          <button key={c} type="button" role="tab" aria-selected={filter === c} className={filter === c ? "on" : ""} onClick={() => setFilter(c)}>
            {CATEGORY_LABEL[c]}
          </button>
        ))}
      </div>
      <div className="pf-ach">
        {shown.map((a) => <Badge key={a.id} a={a} />)}
      </div>
    </section>
  );
}

function HiddenNote({ what }: { what: string }) {
  return (
    <section className="card pf-sec">
      <p className="pf-muted" style={{ margin: 0 }}><Icon name="ic-eye" size={14} style={{ stroke: "#9a8fb5", verticalAlign: -2 }} /> This member keeps their {what} private.</p>
    </section>
  );
}

export default function ProfileScreen() {
  const params = useSearchParams();
  const requested = params.get("n");
  const [nickname, setNickname] = useState<string | null>(requested);
  const [data, setData] = useState<PublicProfile | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  // /profile without ?n= is your own profile
  useEffect(() => {
    if (requested) {
      setNickname(requested);
      return;
    }
    fetchProfileSettings()
      .then((s) => setNickname(s.nickname))
      .catch((e: Error) => { setError(e.message); setLoading(false); });
  }, [requested]);

  const load = useCallback(() => {
    if (!nickname) return;
    setLoading(true);
    setError("");
    fetchPublicProfile(nickname)
      .then(setData)
      .catch((e: Error) => { setData(null); setError(e.message); })
      .finally(() => setLoading(false));
  }, [nickname]);

  useEffect(load, [load]);

  if (!data) {
    return (
      <div data-screen className="pf">
        {error ? (
          <div className="dq-card dq-panel dq-state" role="alert">
            <Icon name="ic-x" size={18} />
            <div><b>Couldn&apos;t load this profile</b><span>{error}</span></div>
            {nickname && <button type="button" className="btn btn-v btn-s" onClick={load} disabled={loading}>{loading ? "Retrying…" : "Try again"}</button>}
          </div>
        ) : (
          <div className="dq-skel" aria-busy="true" aria-label="Loading the profile"><div className="row two"><i /><i /></div></div>
        )}
      </div>
    );
  }

  const lvl = data.level;
  const stats = data.stats;
  const levelPct = stats ? Math.round((stats.learn.levelXp / stats.learn.levelGoal) * 100) : 0;
  const hiddenFromOthers = data.hidden
    ? (Object.entries(data.hidden) as [string, boolean][]).filter(([k, v]) => v && k !== "profile").map(([k]) => k)
    : [];

  return (
    <div data-screen className="pf">
      <header className="pf-hero">
        <UserAvatar avatar={data.avatar} name={data.nickname} fallback="mascot" className="pf-avatar" />
        <div className="pf-id">
          <div className="eyebrow" style={{ color: "rgba(255,255,255,.6)" }}>{data.isMe ? "Your public profile" : "Member profile"}</div>
          <h1 className="disp pf-name">{data.nickname}</h1>
          <div className="pf-meta">
            <span className="pf-chip"><Icon name="ic-users" size={13} />{data.accountLabel}</span>
            {lvl?.title && <span className="pf-chip"><Icon name="ic-star" size={13} />{lvl.title}</span>}
            {data.memberSince && <span className="pf-chip"><Icon name="ic-cal" size={13} />Member since {fmtDate(data.memberSince)}</span>}
            {data.achievements && <span className="pf-chip"><Icon name="ic-medal" size={13} />{data.achievements.unlocked} achievements</span>}
          </div>
          {data.isMe && (
            <div className="pf-actions" style={{ marginTop: 14 }}>
              <Link href="/settings#public-profile" className="btn btn-w btn-s"><Icon name="ic-gear" size={14} />Edit profile</Link>
            </div>
          )}
        </div>
        {lvl && !data.private && (
          <div className="pf-level" style={{ ["--pct" as string]: `${levelPct}%` }} title={`${fmt(lvl.xp)} XP`}>
            <div><b className="disp">{lvl.level}</b><span>Level</span></div>
          </div>
        )}
      </header>

      {data.isMe && data.hidden && (data.hidden.profile || hiddenFromOthers.length > 0) && (
        <div className="pf-owner">
          <Icon name="ic-eye" size={16} />
          <div>
            {data.hidden.profile
              ? data.visibility === "squadmates"
                ? <>Only <b>members of your squads</b> can see your profile{hiddenFromOthers.length > 0 && <> (without: {hiddenFromOthers.join(", ")})</>}; everyone else sees your nickname. You see everything here.</>
                : <>Your profile is <b>private</b>: other members only see your nickname. You see everything here.</>
              : <>Hidden from other members: <b>{hiddenFromOthers.join(", ")}</b>. You see everything here.</>}
            {" "}<Link href="/settings#public-profile" style={{ color: "#5b21b6", fontWeight: 700 }}>Change</Link>
          </div>
        </div>
      )}

      {data.private ? (
        <div className="glass pf-private">
          <Icon name="ic-lock" size={28} />
          {data.reason === "squadmates" ? (
            <>
              <b>Visible to squadmates only</b>
              <span className="pf-muted">{data.nickname} shares their progress only with members of their squads.</span>
            </>
          ) : (
            <>
              <b>This profile is private</b>
              <span className="pf-muted">{data.nickname} has chosen not to share their progress.</span>
            </>
          )}
        </div>
      ) : (
        <>
          {stats && (
            <div className="pf-tiles">
              <div className="card pf-tile"><div className="eyebrow"><Icon name="ic-zap" size={13} />Total XP</div><b className="disp">{fmt(stats.learn.xp)}</b><small>Level {stats.learn.level} · {stats.learn.levelXp}/{stats.learn.levelGoal} to next</small></div>
              <div className="card pf-tile"><div className="eyebrow"><Icon name="ic-flag" size={13} />CTF points</div><b className="disp">{fmt(stats.ctf.points)}</b><small>{stats.ctf.rank ? `Rank #${stats.ctf.rank}` : "Not ranked yet"}</small></div>
              <div className="card pf-tile"><div className="eyebrow"><Icon name="ic-target" size={13} />Flags</div><b className="disp">{stats.ctf.solved}<span style={{ fontSize: 14, color: "#9a8fb5" }}> / {stats.ctf.total}</span></b><small>Cyber Range challenges</small></div>
              <div className="card pf-tile"><div className="eyebrow"><Icon name="ic-flame" size={13} />Best streak</div><b className="disp">{stats.learn.bestStreak}</b><small>day{stats.learn.bestStreak === 1 ? "" : "s"} in a row</small></div>
            </div>
          )}

          <div className="pf-grid">
            <div className="pf-col">
              {stats ? (
                <section className="card pf-sec" aria-labelledby="pf-courses">
                  <div className="pf-sec-head"><h2 id="pf-courses">Course completion</h2><span>{stats.learn.topicsDone} topics done</span></div>
                  {stats.learn.courses.map((c) => (
                    <div key={c.slug} className="pf-course">
                      <div className="pf-course-top">
                        <div>{c.title}{c.completed && <Icon name="ic-check" size={14} style={{ stroke: "#1f8a55", marginLeft: 6, verticalAlign: -2 }} />}</div>
                        <span>{c.topicsDone}/{c.topicsTotal} topics · {c.modulesCleared}/{c.modulesTotal} modules · {c.pct}%</span>
                      </div>
                      <div className="bar"><i className="barfx" style={{ width: `${Math.max(c.pct, c.topicsDone ? 2 : 0)}%` }} /></div>
                    </div>
                  ))}
                </section>
              ) : <HiddenNote what="stats" />}

              {data.achievements ? <Achievements data={data.achievements} /> : <HiddenNote what="achievements" />}
            </div>

            <aside className="pf-col">
              {stats && (
                <section className="card pf-sec" aria-labelledby="pf-ctf">
                  <div className="pf-sec-head"><h2 id="pf-ctf">Cyber Range</h2><span>{stats.ctf.solved}/{stats.ctf.total} solved</span></div>
                  <div className="pf-rows">
                    <div className="pf-row"><span>Points</span><b>{fmt(stats.ctf.points)}</b></div>
                    <div className="pf-row"><span>Global rank</span><b>{stats.ctf.rank ? `#${stats.ctf.rank}` : "–"}</b></div>
                    <div className="pf-row"><span>CVE challenges</span><b>{stats.ctf.cveSolved}/{stats.ctf.cveTotal}</b></div>
                    <div className="pf-row"><span>CTF events joined</span><b>{stats.ctf.eventsJoined}</b></div>
                  </div>
                  <div className="pf-diff">
                    {(["easy", "medium", "hard", "insane"] as const).map((d) => (
                      <div key={d}><b className="disp">{stats.ctf.byDifficulty[d] || 0}</b><span>{d}</span></div>
                    ))}
                  </div>
                </section>
              )}

              {data.certificates ? (
                <section className="card pf-sec" aria-labelledby="pf-certs">
                  <div className="pf-sec-head"><h2 id="pf-certs">Certificates</h2><span>{data.certificates.length}</span></div>
                  {data.certificates.length === 0 ? (
                    <p className="pf-muted" style={{ margin: 0 }}>No certificates yet.</p>
                  ) : (
                    <div className="pf-certs">
                      {data.certificates.map((c, i) => (
                        <div key={`${c.title}-${i}`} className="pf-cert">
                          <Icon name={c.kind === "event" ? "ic-flag" : "ic-cert"} size={20} />
                          <div style={{ minWidth: 0 }}><b>{c.title}</b><span>{[c.level, fmtDate(c.issuedAt)].filter(Boolean).join(" · ")}</span></div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              ) : <HiddenNote what="certificates" />}

              {stats && (
                <section className="card pf-sec" aria-labelledby="pf-comm">
                  <div className="pf-sec-head"><h2 id="pf-comm">Community</h2></div>
                  <div className="pf-rows">
                    <div className="pf-row"><span>Posts</span><b>{stats.community.posts}</b></div>
                    <div className="pf-row"><span>Comments</span><b>{stats.community.comments}</b></div>
                    <div className="pf-row"><span>Likes received</span><b>{stats.community.likesReceived}</b></div>
                  </div>
                </section>
              )}
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
