"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import {
  checkNickname,
  fetchProfileSettings,
  nicknameProblem,
  prepareAvatar,
  profileHref,
  removeAvatar,
  saveProfileSettings,
  uploadAvatar,
  type DmPrivacy,
  type ProfileSettings,
  type ProfileVisibility,
} from "@/lib/profile";
import { UserAvatar } from "@/components/UserAvatar";
import "./settings.css";

// Settings → Public profile: nickname (what members see), certificate name
// (private, printed on new certificates) and who can see the profile.

type Form = {
  nickname: string;
  certificateName: string;
  visibility: ProfileVisibility;
  dmPrivacy: DmPrivacy;
  showStats: boolean;
  showAchievements: boolean;
  showCertificates: boolean;
};

const VISIBILITY_OPTIONS: [ProfileVisibility, string][] = [
  ["public", "All members"],
  ["squadmates", "My squads"],
  ["private", "Only me"],
];

const VISIBILITY_HELP: Record<ProfileVisibility, string> = {
  public: "Any signed-in member can open your profile from the leaderboard, Community or Squads.",
  squadmates: "Only members who share a squad with you can open it. Everyone else sees just your nickname and picture.",
  private: "Nobody else can open it: members see just your nickname and picture.",
};

const toForm = (s: ProfileSettings): Form => ({
  nickname: s.hasNickname ? s.nickname : "",
  certificateName: s.certificateName || "",
  visibility: s.visibility,
  dmPrivacy: s.dmPrivacy || "everyone",
  showStats: s.show.stats,
  showAchievements: s.show.achievements,
  showCertificates: s.show.certificates,
});

export function PublicProfileSettings({ onSaved }: { onSaved?: (message: string) => void }) {
  const [settings, setSettings] = useState<ProfileSettings | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [nickStatus, setNickStatus] = useState<{ state: "idle" | "checking" | "ok" | "bad"; message: string }>({ state: "idle", message: "" });
  const checkSeq = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState("");

  useEffect(() => {
    fetchProfileSettings()
      .then((s) => { setSettings(s); setForm(toForm(s)); })
      .catch((e: Error) => setLoadError(e.message));
  }, []);

  // Check the nickname while typing (after a short pause)
  useEffect(() => {
    if (!form || !settings) return;
    const nick = form.nickname.trim();
    if (!nick || (settings.hasNickname && nick.toLowerCase() === settings.nickname.toLowerCase())) {
      setNickStatus({ state: "idle", message: "" });
      return;
    }
    const problem = nicknameProblem(nick);
    if (problem) {
      setNickStatus({ state: "bad", message: problem });
      return;
    }
    setNickStatus({ state: "checking", message: "Checking…" });
    const seq = ++checkSeq.current;
    const t = setTimeout(() => {
      checkNickname(nick)
        .then((r) => {
          if (seq !== checkSeq.current) return;
          setNickStatus(r.available ? { state: "ok", message: "Available" } : { state: "bad", message: r.message || "Not available" });
        })
        .catch(() => seq === checkSeq.current && setNickStatus({ state: "idle", message: "" }));
    }, 400);
    return () => clearTimeout(t);
  }, [form?.nickname, settings]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loadError) {
    return (
      <section className="glass set-card" id="public-profile">
        <div className="set-sec-title" style={{ marginTop: 0 }}>Public profile</div>
        <p className="set-error">{loadError}</p>
      </section>
    );
  }
  if (!settings || !form) return null;

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const dirty = JSON.stringify(form) !== JSON.stringify(toForm(settings));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const nickname = form.nickname.trim();
    if (!nickname) { setError("Choose a nickname: it's the name other members see."); return; }
    if (nickStatus.state === "bad") { setError(nickStatus.message); return; }
    setSaving(true);
    setError("");
    try {
      const saved = await saveProfileSettings({
        nickname,
        certificateName: form.certificateName.trim(),
        visibility: form.visibility,
        dmPrivacy: form.dmPrivacy,
        showStats: form.showStats,
        showAchievements: form.showAchievements,
        showCertificates: form.showCertificates,
      });
      setSettings(saved);
      setForm(toForm(saved));
      setNickStatus({ state: "idle", message: "" });
      onSaved?.("Your public profile was saved.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const pickAvatar = async (file: File | undefined) => {
    if (!file) return;
    setAvatarBusy(true);
    setAvatarError("");
    try {
      const saved = await uploadAvatar(await prepareAvatar(file));
      setSettings(saved);
      onSaved?.("Your picture was updated.");
    } catch (err) {
      setAvatarError((err as Error).message);
    } finally {
      setAvatarBusy(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const dropAvatar = async () => {
    setAvatarBusy(true);
    setAvatarError("");
    try {
      setSettings(await removeAvatar());
      onSaved?.("Your picture was removed.");
    } catch (err) {
      setAvatarError((err as Error).message);
    } finally {
      setAvatarBusy(false);
    }
  };

  const toggles: [keyof Form, string][] = [
    ["showStats", "Stats and course progress"],
    ["showAchievements", "Achievements"],
    ["showCertificates", "Certificates (titles and dates only)"],
  ];

  return (
    <section className="glass set-card" id="public-profile" aria-labelledby="pp-title">
      <div className="set-id" style={{ marginBottom: 4 }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="set-sec-title" id="pp-title" style={{ marginTop: 0 }}>Public profile</div>
          <p className="set-row-lbl" style={{ textTransform: "none", letterSpacing: 0, fontSize: 13, margin: 0 }}>
            Other members only ever see your nickname. Your login username stays private.
          </p>
        </div>
        {settings.hasNickname && (
          <Link href={profileHref(settings.nickname)} className="btn btn-g btn-s"><Icon name="ic-eye" size={13} />View profile</Link>
        )}
      </div>

      {settings.nicknameIsUsername && (
        <p className="set-warn-note" role="note">
          <Icon name="ic-key" size={14} /> Your nickname is the same as your login username, so members can see your login name. Pick a different nickname to keep it private.
        </p>
      )}

      <div className="set-avatar-row">
        <UserAvatar avatar={settings.avatar} name={settings.nickname} fallback="mascot" size={84} radius={22} />
        <div style={{ minWidth: 0 }}>
          <div className="eyebrow">Profile picture</div>
          <p className="set-hint" style={{ margin: "4px 0 10px" }}>
            {settings.hasNickname
              ? "Shown next to your nickname everywhere. Cropped to a square; photo details like location are removed."
              : "Save a nickname first, then add a picture."}
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="btn btn-v btn-s" disabled={avatarBusy || !settings.hasNickname} onClick={() => fileInput.current?.click()}>
              <Icon name="ic-plus" size={13} />{avatarBusy ? "Working…" : settings.avatar ? "Change picture" : "Upload picture"}
            </button>
            {settings.avatar && (
              <button type="button" className="btn btn-g btn-s" disabled={avatarBusy} onClick={dropAvatar}>Remove</button>
            )}
          </div>
          <input
            ref={fileInput}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            hidden
            aria-label="Choose a profile picture"
            onChange={(e) => pickAvatar(e.target.files?.[0])}
          />
          {avatarError && <p className="set-error" role="alert" style={{ marginTop: 8 }}>{avatarError}</p>}
        </div>
      </div>

      <form className="set-form" onSubmit={save} noValidate>
        <label className="set-field">
          <span className="eyebrow">Nickname (public)</span>
          <input
            className="in"
            value={form.nickname}
            maxLength={20}
            autoComplete="off"
            placeholder="e.g. CipherCat"
            aria-describedby="pp-nick-help"
            aria-invalid={nickStatus.state === "bad"}
            onChange={(e) => set("nickname", e.target.value)}
          />
          <span id="pp-nick-help" className={`set-hint${nickStatus.state === "bad" ? " bad" : nickStatus.state === "ok" ? " ok" : ""}`} aria-live="polite">
            {nickStatus.message || "3–20 characters: letters, numbers, _ . -. Shown in chat, community and leaderboards."}
          </span>
        </label>

        <label className="set-field">
          <span className="eyebrow">Name on certificates (private)</span>
          <input
            className="in"
            value={form.certificateName}
            maxLength={80}
            autoComplete="name"
            placeholder="Your full name"
            aria-describedby="pp-cert-help"
            onChange={(e) => set("certificateName", e.target.value)}
          />
          <span id="pp-cert-help" className="set-hint">
            Printed on certificates you earn from now on. Certificates already issued keep their name.
          </span>
        </label>

        <div className="set-field set-span">
          <span className="eyebrow">Who can see your profile</span>
          <div className="set-seg" role="radiogroup" aria-label="Profile visibility" aria-describedby="pp-vis-help">
            {VISIBILITY_OPTIONS.map(([v, label]) => (
              <button key={v} type="button" role="radio" aria-checked={form.visibility === v} className={form.visibility === v ? "on" : ""} onClick={() => set("visibility", v)}>
                {label}
              </button>
            ))}
          </div>
          <span id="pp-vis-help" className="set-hint">
            {VISIBILITY_HELP[form.visibility]}
          </span>
        </div>

        <label className="set-field set-span">
          <span className="eyebrow">Who can send you a direct message</span>
          <select className="in" value={form.dmPrivacy} onChange={(e) => set("dmPrivacy", e.target.value as DmPrivacy)} aria-describedby="pp-dm-help">
            <option value="everyone">Everyone (people outside your squads send a request first)</option>
            <option value="squadmates">Only people in my squads</option>
            <option value="nobody">Nobody</option>
          </select>
          <span id="pp-dm-help" className="set-hint">Conversations you already have stay open. You can also block anyone from a DM or a squad&apos;s member list.</span>
        </label>

        {form.visibility !== "private" && (
          <fieldset className="set-field set-span set-checks">
            <legend className="eyebrow">Show on my profile</legend>
            {toggles.map(([k, label]) => (
              <label key={k} className="set-check">
                <input type="checkbox" checked={form[k] as boolean} onChange={(e) => set(k, e.target.checked as Form[typeof k])} />
                {label}
              </label>
            ))}
          </fieldset>
        )}

        {error && <p className="set-error set-span" role="alert">{error}</p>}

        <div className="set-actions set-span">
          <button type="button" className="btn btn-g" onClick={() => { setForm(toForm(settings)); setError(""); }} disabled={saving || !dirty}>Reset</button>
          <button type="submit" className="btn btn-v" disabled={saving || !dirty || nickStatus.state === "checking" || nickStatus.state === "bad"}>{saving ? "Saving…" : "Save profile"}</button>
        </div>
      </form>
    </section>
  );
}
