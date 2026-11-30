"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { s } from "@/lib/style";
import { AdminAuthError, adminApi, adminJson, adminLoginHref } from "@/lib/admin";
import { UserAvatar } from "@/components/UserAvatar";

// /admin/community: Community moderation (backend communityService +
// adminModerationController). Every action is written to the audit log
// (Squads safety → Audit log).

type Author = { name: string; avatar?: string | null; role: string | null; staff: boolean };
type QueueItem = {
  type: "post" | "comment"; id: string; postId: string; title: string | null; body: string; status: string;
  author: Author; authorKey: string; authorUsername: string | null; openReports: number;
  reasons: { reason: string; count: number; details: string[] }[]; createdAt: string;
};
type PostItem = {
  id: string; kind: string; title: string; body: string; tags: string[]; status: string; pinned: boolean;
  openReports: number; likeCount: number; commentCount: number; author: Author; authorKey: string;
  authorUsername: string | null; createdAt: string;
};
type Stats = { posts: { visible: number; hidden: number; removed: number }; comments: number; reported: number };

const REASON_LABEL: Record<string, string> = {
  spam: "Spam", harassment: "Harassment", spoiler: "Spoiler", off_topic: "Off-topic", unsafe: "Unsafe", other: "Other",
};
const KIND_BADGE: Record<string, string> = { writeup: "st-ok", question: "st-v", announcement: "st-warn" };
const STATUS_BADGE: Record<string, string> = { visible: "st-ok", hidden: "st-warn", removed: "st-no" };

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const muted = `font-size:11.5px;color:#9a8fb5`;
const card = `padding:16px 18px`;
const bodyBox = `font-size:13px;line-height:1.55;white-space:pre-wrap;word-break:break-word;color:#3b3550;margin-top:8px`;

// Author line, with "Remove picture" for members who have one
function AuthorLine({ author, authorKey, username, onRemoved, onError }: {
  author: Author; authorKey: string; username: string | null; onRemoved: () => void; onError: (m: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const removePicture = async () => {
    if (!window.confirm(`Remove ${author.name}'s profile picture? They can upload a new one.`)) return;
    const i = authorKey.indexOf(":");
    setBusy(true);
    try {
      await adminApi(`/users/${authorKey.slice(i + 1)}/avatar?accountType=${authorKey.slice(0, i)}`, adminJson("DELETE"));
      onRemoved();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div style={s(`display:flex;align-items:center;gap:10px;flex-wrap:wrap`)}>
      {author.staff
        ? <img src="/logo.png" alt="" style={s(`width:30px;height:30px;object-fit:contain`)} />
        : <UserAvatar avatar={author.avatar} name={author.name} size={30} radius={9} />}
      <span style={s(`font-size:12.5px`)}>
        <b>{author.name}</b>
        {username && username !== author.name && <span style={s(muted)}> · @{username}</span>}
        {author.role && <span style={s(muted)}> · {author.role}</span>}
      </span>
      {!author.staff && author.avatar && (
        <button type="button" className="btn btn-g btn-s" style={s(`padding:5px 9px;font-size:10.5px`)} disabled={busy} onClick={removePicture}>Remove picture</button>
      )}
    </div>
  );
}

function QueueCard({ item, onDone, onError }: { item: QueueItem; onDone: (m: string) => void; onError: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  const act = async (action: string, label: string) => {
    setBusy(true);
    try {
      await adminApi(`/community/${item.type === "post" ? "posts" : "comments"}/${item.id}/moderate`, adminJson("POST", { action }));
      onDone(label);
    } catch (e) {
      onError((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <div className="card" style={s(card + (item.status !== "visible" ? ";background:rgba(229,72,77,.05)" : ""))}>
      <div style={s(`display:flex;gap:6px;flex-wrap:wrap;align-items:center`)}>
        <span className="st st-info">{item.type === "post" ? "Post" : "Comment"}</span>
        <span className="st st-no">{item.openReports} open report{item.openReports === 1 ? "" : "s"}</span>
        {item.status !== "visible" && <span className={`st ${STATUS_BADGE[item.status] || "st-warn"}`}>{item.status === "hidden" ? "Hidden automatically" : item.status}</span>}
        <span style={s(muted)}>{when(item.createdAt)}</span>
      </div>
      {item.title && <div style={s(`font-size:14px;font-weight:700;margin-top:8px`)}>{item.title}</div>}
      <div style={s(bodyBox + ";max-height:180px;overflow:auto")}>{item.body}</div>
      <div style={s(`margin-top:10px`)}>
        <AuthorLine author={item.author} authorKey={item.authorKey} username={item.authorUsername} onRemoved={() => onDone("Picture removed")} onError={onError} />
      </div>
      <div className="eyebrow" style={s(`margin-top:12px`)}>Reports</div>
      <ul style={s(`list-style:none;padding:0;margin:6px 0 0;display:flex;flex-direction:column;gap:4px`)}>
        {item.reasons.map((r) => (
          <li key={r.reason} style={s(`font-size:12.5px`)}>
            <b>{REASON_LABEL[r.reason] || r.reason}</b> × {r.count}
            {r.details.map((d, i) => <div key={i} style={s(`color:#6a6480;margin-left:10px`)}>&ldquo;{d}&rdquo;</div>)}
          </li>
        ))}
      </ul>
      <div style={s(`display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;padding-top:10px;border-top:1px solid rgba(124,58,237,.12)`)}>
        {item.status !== "removed" && <button type="button" className="btn btn-no btn-s" disabled={busy} onClick={() => act("remove", `${item.type === "post" ? "Post" : "Comment"} removed`)}>Remove</button>}
        {item.status !== "visible" && <button type="button" className="btn btn-ok btn-s" disabled={busy} onClick={() => act("restore", "Restored")}>Restore</button>}
        <button type="button" className="btn btn-g btn-s" disabled={busy} onClick={() => act("dismiss", "Reports dismissed")}>Dismiss reports</button>
      </div>
    </div>
  );
}

function PostRow({ post, onDone, onError }: { post: PostItem; onDone: (m: string) => void; onError: (m: string) => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const act = async (action: string, label: string) => {
    setBusy(true);
    try {
      await adminApi(`/community/posts/${post.id}/moderate`, adminJson("POST", { action }));
      onDone(label);
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="card" style={s(card)}>
      <div style={s(`display:flex;gap:12px;align-items:flex-start;flex-wrap:wrap`)}>
        <div style={s(`flex:1;min-width:240px`)}>
          <div style={s(`display:flex;gap:6px;flex-wrap:wrap;align-items:center`)}>
            <span className={`st ${KIND_BADGE[post.kind] || "st-info"}`}>{post.kind}</span>
            {post.status !== "visible" && <span className={`st ${STATUS_BADGE[post.status]}`}>{post.status}</span>}
            {post.pinned && <span className="st st-v">Pinned</span>}
            {post.openReports > 0 && <span className="st st-no">{post.openReports} report{post.openReports === 1 ? "" : "s"}</span>}
          </div>
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} style={s(`all:unset;cursor:pointer;display:block;font-size:14px;font-weight:700;margin-top:6px`)}>{post.title}</button>
          <div style={s(muted + ";margin-top:3px")}>{when(post.createdAt)} · {post.likeCount} ♥ · {post.commentCount} comment{post.commentCount === 1 ? "" : "s"}{post.tags.length ? ` · ${post.tags.map((t) => `#${t}`).join(" ")}` : ""}</div>
        </div>
        <div style={s(`display:flex;gap:6px;flex-wrap:wrap`)}>
          <button type="button" className="btn btn-g btn-s" onClick={() => setOpen(!open)}>{open ? "Hide" : "Read"}</button>
          {post.status === "visible" && <button type="button" className="btn btn-g btn-s" disabled={busy} onClick={() => act(post.pinned ? "unpin" : "pin", post.pinned ? "Unpinned" : "Pinned")}>{post.pinned ? "Unpin" : "Pin"}</button>}
          {post.status !== "removed" && <button type="button" className="btn btn-no btn-s" disabled={busy} onClick={() => window.confirm(`Remove "${post.title}"?`) && act("remove", "Post removed")}>Remove</button>}
          {post.status !== "visible" && <button type="button" className="btn btn-ok btn-s" disabled={busy} onClick={() => act("restore", "Post restored")}>Restore</button>}
        </div>
      </div>
      {open && (
        <>
          <div style={s(bodyBox + ";max-height:320px;overflow:auto;background:rgba(124,58,237,.04);border-radius:8px;padding:10px")}>{post.body}</div>
          <div style={s(`margin-top:10px`)}>
            <AuthorLine author={post.author} authorKey={post.authorKey} username={post.authorUsername} onRemoved={() => onDone("Picture removed")} onError={onError} />
          </div>
        </>
      )}
      {!open && <div style={s(`margin-top:8px`)}><AuthorLine author={post.author} authorKey={post.authorKey} username={post.authorUsername} onRemoved={() => onDone("Picture removed")} onError={onError} /></div>}
    </div>
  );
}

function Announce({ onPublished, onError }: { onPublished: () => void; onError: (m: string) => void }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [tags, setTags] = useState("");
  const [pinned, setPinned] = useState(true);
  const [busy, setBusy] = useState(false);
  const publish = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await adminApi("/community/announcements", adminJson("POST", { title: title.trim(), body: body.trim(), tags, pinned: String(pinned) }));
      setTitle(""); setBody(""); setTags("");
      onPublished();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={publish} className="glass" style={s(`border-radius:15px;padding:18px`)}>
      <div className="disp" style={s(`font-size:14px;font-weight:600`)}>Publish an announcement</div>
      <p style={s(muted + ";margin:4px 0 0")}>Posted as &ldquo;CyberThulir Team&rdquo; in Community.</p>
      <input className="in" style={s(`margin-top:12px`)} placeholder="Title (5–140 characters)" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} required aria-label="Title" />
      <textarea className="in" rows={6} style={s(`margin-top:10px;resize:vertical`)} placeholder="What's new? (10 characters or more)" value={body} onChange={(e) => setBody(e.target.value)} maxLength={10000} required aria-label="Body" />
      <input className="in" style={s(`margin-top:10px`)} placeholder="Tags, comma separated (optional)" value={tags} onChange={(e) => setTags(e.target.value)} aria-label="Tags" />
      <label style={s(`display:flex;gap:8px;align-items:center;font-size:13px;margin-top:10px;cursor:pointer`)}>
        <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} style={s(`accent-color:#7c3aed`)} /> Pin to the top of Community
      </label>
      <button type="submit" className="btn btn-v btn-s" style={s(`width:100%;margin-top:12px`)} disabled={busy || title.trim().length < 5 || body.trim().length < 10}>{busy ? "Publishing…" : "Publish"}</button>
      <div className="eyebrow" style={s(`font-size:10px;margin-top:16px`)}>Community rules</div>
      <div style={s(`font-size:11.5px;color:#6a6480;margin-top:6px;line-height:1.6`)}>
        Members agree to the <Link href="/guidelines" target="_blank" style={s(`color:#5b21b6;font-weight:600`)}>Community Guidelines</Link>. Posts with 5 open reports are hidden automatically until reviewed.
      </div>
    </form>
  );
}

type Tab = "reported" | "posts" | "announcements";

export default function AdminCommunityScreen() {
  const [tab, setTab] = useState<Tab>("reported");
  const [stats, setStats] = useState<Stats | null>(null);
  const [queue, setQueue] = useState<QueueItem[] | null>(null);
  const [posts, setPosts] = useState<{ items: PostItem[]; page: number; pages: number; total: number } | null>(null);
  const [status, setStatus] = useState("all");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const fail = (e: unknown) => (e instanceof AdminAuthError ? setNeedsLogin(true) : setError((e as Error).message));

  const load = useCallback(async () => {
    setError("");
    try {
      const [st] = await Promise.all([
        adminApi<Stats>("/community/stats"),
        tab === "reported"
          ? adminApi<{ items: QueueItem[] }>("/community/queue").then((r) => setQueue(r.items))
          : adminApi<{ items: PostItem[]; page: number; pages: number; total: number }>(
              `/community/posts?${new URLSearchParams({ status, q: query, page: String(page), kind: tab === "announcements" ? "announcement" : "" })}`
            ).then(setPosts),
      ]);
      setStats(st);
    } catch (e) {
      fail(e);
    }
  }, [tab, status, query, page]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 3000); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { setPage(1); }, [tab, status, query]);

  const done = (m: string) => { setToast(m); load(); };

  if (needsLogin) {
    return (
      <div className="card" style={s(`padding:24px`)}>
        <b>Admin sign-in required</b>
        <div><Link href={adminLoginHref("/admin/community")} className="btn btn-v btn-s" style={s(`margin-top:14px;display:inline-block`)}>Sign in as admin</Link></div>
      </div>
    );
  }

  const tabs: [Tab, string][] = [
    ["reported", `Reported${stats ? ` (${stats.reported})` : ""}`],
    ["posts", "All posts"],
    ["announcements", "Announcements"],
  ];

  return (
    <div data-screen>
      <div style={s(`margin-bottom:18px`)}>
        <h1 className="disp" style={s(`font-size:24px;font-weight:600`)}>Community moderation</h1>
        <p style={s(`font-size:12.5px;color:#7a7489;margin-top:3px`)}>
          {stats
            ? `${stats.posts.visible} posts · ${stats.comments} comments · ${stats.posts.hidden} hidden by reports · ${stats.posts.removed} removed`
            : "Loading…"}
          {" "}· every action is recorded in the <Link href="/admin/squads" style={s(`color:#5b21b6`)}>audit log</Link>
        </p>
      </div>

      <div style={s(`display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:18px;align-items:start`)} className="admin-comm-grid">
        <div style={s(`display:flex;flex-direction:column;gap:12px;min-width:0`)}>
          <div style={s(`display:flex;gap:8px;flex-wrap:wrap`)}>
            {tabs.map(([k, label]) => (
              <button key={k} type="button" className={`btn btn-s ${tab === k ? "btn-v" : "btn-g"}`} onClick={() => setTab(k)}>{label}</button>
            ))}
          </div>

          {error && <div className="card" style={s(`padding:12px 16px;color:#b4323a`)}>{error}</div>}

          {tab === "reported" ? (
            queue === null ? <p style={s(muted)}>Loading…</p> : queue.length === 0 ? (
              <div className="card" style={s(card)}>No reported posts or comments. 🎉</div>
            ) : queue.map((item) => <QueueCard key={`${item.type}-${item.id}`} item={item} onDone={done} onError={setError} />)
          ) : (
            <>
              <form onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); }} style={s(`display:flex;gap:8px;flex-wrap:wrap`)}>
                <select className="in" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status" style={s(`width:auto`)}>
                  <option value="all">Any status</option>
                  <option value="visible">Visible</option>
                  <option value="hidden">Hidden by reports</option>
                  <option value="removed">Removed</option>
                </select>
                <input className="in" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title or text" aria-label="Search posts" style={s(`flex:1;min-width:180px`)} />
                <button type="submit" className="btn btn-g btn-s">Search</button>
              </form>
              {posts === null ? <p style={s(muted)}>Loading…</p> : posts.items.length === 0 ? (
                <div className="card" style={s(card)}>No posts match.</div>
              ) : (
                <>
                  {posts.items.map((p) => <PostRow key={p.id} post={p} onDone={done} onError={setError} />)}
                  {posts.pages > 1 && (
                    <div style={s(`display:flex;gap:8px;align-items:center;justify-content:center`)}>
                      <button type="button" className="btn btn-g btn-s" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
                      <span style={s(muted)}>Page {posts.page} of {posts.pages} · {posts.total} posts</span>
                      <button type="button" className="btn btn-g btn-s" disabled={page >= posts.pages} onClick={() => setPage(page + 1)}>Next</button>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>

        <Announce onPublished={() => { setTab("announcements"); done("Announcement published"); }} onError={setError} />
      </div>

      <style>{`@media (max-width: 1000px) { .admin-comm-grid { grid-template-columns: minmax(0,1fr) !important; } }`}</style>
      {toast && <div className="set-toast" role="status">{toast}</div>}
    </div>
  );
}
