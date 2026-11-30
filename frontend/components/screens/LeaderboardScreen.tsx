"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { SummitBadges } from "@/components/dashboard/SummitBadges";
import { fetchLeaderboard, type Board, type Leaderboard, type LeaderEntry } from "@/lib/leaderboard";
import { profileHref } from "@/lib/profile";
import { UserAvatar } from "@/components/UserAvatar";
import "@/components/dashboard/dash.css";
import "@/components/leaderboard/leaderboard.css";

const MEDALS = [
  { icon: "ic-crown", color: "#f5b301", height: 150, avatar: 54 },
  { icon: "ic-medal", color: "#b8b8c8", height: 120, avatar: 46 },
  { icon: "ic-medal", color: "#c98a52", height: 102, avatar: 46 },
];

const BOARD_LABEL: Record<Board, { unit: string; ranked: string }> = {
  xp: { unit: "XP", ranked: "Ranked by total XP from the learn path" },
  ctf: { unit: "pts", ranked: "Ranked by Cyber Range points · ties go to whoever got there first" },
};

const fmt = (n: number) => n.toLocaleString();

function Detail({ e, board }: { e: LeaderEntry; board: Board }) {
  return <span className="lb-detail">{board === "xp" ? `LV ${e.level} · ${e.title}` : `${e.solves} solve${e.solves === 1 ? "" : "s"}`}</span>;
}

export default function LeaderboardScreen() {
  const [board, setBoard] = useState<Board>("xp");
  const [scope, setScope] = useState("global");
  const [data, setData] = useState<Leaderboard | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    fetchLeaderboard(board, scope)
      .then((d) => {
        setData(d);
        if (d.scope !== scope) setScope(d.scope);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [board, scope]);

  useEffect(load, [load]);

  const unit = BOARD_LABEL[board].unit;
  const top = data?.entries.slice(0, 3) || [];
  const rest = data?.entries.slice(3) || [];
  const leader = Math.max(data?.entries[0]?.value || 0, 1);
  const scopeLabel = data?.scopes.find((s) => s.id === scope)?.label || "Global";

  return (
    <div data-screen className="lb">
      <div className="lb-head">
        <div>
          <div className="eyebrow" style={{ marginBottom: 8 }}>{scope === "global" ? "All learners" : scopeLabel}</div>
          <h1 className="disp"><span className="grad">Leaderboard</span></h1>
          <p className="lead">
            {BOARD_LABEL[board].ranked}
            {data ? ` · ${fmt(data.players)} ranked` : ""}
          </p>
        </div>
        <img src="/bird-head.jpg" alt="" className="float lb-mascot" />
      </div>

      <div className="lb-controls">
        <div className="lb-seg" role="tablist" aria-label="Board">
          {(["xp", "ctf"] as Board[]).map((b) => (
            <button key={b} type="button" role="tab" aria-selected={board === b} className={board === b ? "on" : ""} onClick={() => setBoard(b)}>
              <Icon name={b === "xp" ? "ic-zap" : "ic-flag"} size={14} />
              {b === "xp" ? "XP" : "CTF points"}
            </button>
          ))}
        </div>
        {data && data.scopes.length > 1 && (
          <div className="lb-scopes" role="tablist" aria-label="Who to compare with">
            {data.scopes.map((s) => (
              <button key={s.id} type="button" role="tab" aria-selected={scope === s.id} className={`btn btn-s ${scope === s.id ? "btn-v" : "btn-g"}`} onClick={() => setScope(s.id)}>
                {s.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {!data ? (
        error ? (
          <div className="dq-card dq-panel dq-state" role="alert">
            <Icon name="ic-x" size={18} />
            <div><b>Couldn&apos;t load the leaderboard</b><span>{error}</span></div>
            <button type="button" className="btn btn-v btn-s" onClick={load} disabled={loading}>{loading ? "Retrying…" : "Try again"}</button>
          </div>
        ) : (
          <div className="dq-skel" aria-busy="true" aria-label="Loading the leaderboard"><div className="row two"><i /><i /></div></div>
        )
      ) : (
        <div className={`lb-grid${loading ? " lb-loading" : ""}`}>
          <div>
            {data.entries.length === 0 ? (
              <div className="glass lb-empty">
                <Icon name={board === "xp" ? "ic-zap" : "ic-flag"} size={26} />
                <b>No one on this board yet</b>
                <span>{board === "xp" ? "Finish a lesson stage to earn the first XP." : "Capture a flag in the Cyber Range to score the first points."}</span>
                <Link href={board === "xp" ? "/learn" : "/range"} className="btn btn-v btn-s">{board === "xp" ? "Start learning" : "Open the Cyber Range"}</Link>
              </div>
            ) : (
              <>
                <div className="glass lb-podium">
                  {top.map((e, i) => (
                    <div key={`${e.name}-${i}`} className={`lb-pod${e.me ? " me" : ""}`}>
                      <UserAvatar avatar={e.avatar} name={e.name} fallback="mascot" className="avatar" style={{ width: MEDALS[i].avatar, height: MEDALS[i].avatar }} />
                      <Link href={profileHref(e.name)} className="disp lb-pod-name">{e.name}{e.me && " (you)"}</Link>
                      <div className="lb-pod-val">{fmt(e.value)} {unit}</div>
                      <Detail e={e} board={board} />
                      <div className="card lb-pod-step" style={{ height: MEDALS[i].height }}>
                        <Icon name={MEDALS[i].icon} size={22} style={{ stroke: MEDALS[i].color }} />
                        <span className="disp" style={{ color: MEDALS[i].color }}>{e.rank}</span>
                      </div>
                    </div>
                  ))}
                </div>

                {rest.length > 0 && (
                  <div className="card lb-list">
                    {rest.map((e, i) => {
                      // The learner's own row, added after the top 50
                      const gap = e.me && i === rest.length - 1 && data.entries.length > 50;
                      return (
                        <div key={`${e.name}-${i}`}>
                          {gap && <div className="lb-gap" aria-hidden="true">···</div>}
                          <div className={`lb-row${e.me ? " me" : ""}`}>
                            <span className="lb-rank">{e.rank}</span>
                            <span className="lb-who">
                              <UserAvatar avatar={e.avatar} name={e.name} fallback="mascot" className="avatar" />
                              <Link href={profileHref(e.name)} className="lb-name">{e.name}{e.me && " (you)"}</Link>
                              <Detail e={e} board={board} />
                            </span>
                            <div className="bar"><i className="barfx" style={{ width: `${Math.max(Math.round((e.value / leader) * 100), 2)}%` }} /></div>
                            <span className="lb-val">{fmt(e.value)}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>

          <aside className="lb-rail">
            <div className="card lb-card">
              <div className="eyebrow">Your standing</div>
              {data.me ? (
                <>
                  <div className="disp lb-standing">#{data.me.rank}<small> of {fmt(data.players)}</small></div>
                  <div className="lb-sub">
                    {fmt(data.me.value)} {unit}
                    {data.me.toPass ? ` · ${fmt(data.me.toPass.gap)} to pass ${data.me.toPass.name}` : " · top of this board"}
                  </div>
                  {data.me.toPass && (
                    <div className="bar" style={{ height: 8, marginTop: 12 }}>
                      <i className="barfx" style={{ width: `${Math.round((data.me.value / (data.me.value + data.me.toPass.gap)) * 100)}%` }} />
                    </div>
                  )}
                  {data.me.toTop10 !== null && <div className="lb-sub" style={{ marginTop: 8 }}>{fmt(data.me.toTop10)} {unit} to reach the top 10</div>}
                </>
              ) : (
                <>
                  <div className="disp lb-standing">–</div>
                  <div className="lb-sub">
                    {board === "xp" ? "Earn XP on the learn path to join this board." : "Capture a flag in the Cyber Range to join this board."}
                  </div>
                </>
              )}
            </div>

            <div className="card lb-card">
              <div className="eyebrow">Your totals</div>
              <div className="lb-total">
                <span className="lb-total-ic" style={{ background: "rgba(124,58,237,.12)" }}><Icon name="ic-zap" size={16} style={{ stroke: "#7c3aed" }} /></span>
                <div>
                  <b>{fmt(data.mine.xp)} XP</b>
                  <span>Level {data.mine.level} · {data.mine.title}</span>
                  <div className="bar" style={{ height: 6, marginTop: 6 }}><i className="barfx" style={{ width: `${Math.max(data.mine.levelPct, 2)}%` }} /></div>
                </div>
              </div>
              <div className="lb-total">
                <span className="lb-total-ic" style={{ background: "rgba(244,63,94,.12)" }}><Icon name="ic-flag" size={16} style={{ stroke: "#f43f5e" }} /></span>
                <div>
                  <b>{fmt(data.mine.ctfPoints)} pts</b>
                  <span>{data.mine.ctfSolves} challenge{data.mine.ctfSolves === 1 ? "" : "s"} solved in the Cyber Range</span>
                </div>
              </div>
            </div>

            <Link href="/learn" className="card lift lb-card lb-streak">
              <span className="orb" style={{ width: 44, height: 44 }}>
                <span className="ring" /><span className="ball" />
                <svg viewBox="0 0 24 24" style={{ width: 18, height: 18 }}><use href="#ic-flame" /></svg>
                <span className="base" />
              </span>
              <div>
                <div className="disp" style={{ fontSize: 14, fontWeight: 600 }}>
                  {data.mine.streak.current > 0 ? `${data.mine.streak.current}-day streak` : "Start a streak"}
                </div>
                <div style={{ fontSize: 11, color: "#9a8fb5" }}>
                  {data.mine.streak.activeToday
                    ? "Done for today"
                    : data.mine.streak.current > 0
                      ? "Learn today to keep it going"
                      : "Finish a lesson stage today"}
                  {data.mine.streak.best > 0 ? ` · best ${data.mine.streak.best}` : ""}
                </div>
              </div>
            </Link>
          </aside>
        </div>
      )}

      <div className="dash2" style={{ marginTop: 26 }}>
        <SummitBadges />
      </div>
    </div>
  );
}
