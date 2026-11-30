"use client";

import { useState } from "react";
import { avatarSrc } from "@/lib/profile";

// A member's profile picture, or a fallback when they have none (or it
// fails to load): the mascot, or their first letter on a colour made from
// their nickname (the style chat and community already used).

const hue = (name: string) => [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 0);

export function UserAvatar({
  avatar,
  name,
  size,
  radius,
  fallback = "letter",
  className,
  style,
}: {
  /** picture path from the API (e.g. entry.avatar), or null */
  avatar: string | null | undefined;
  /** nickname, for the letter fallback and alt text */
  name: string;
  /** px; leave out to size it with className (e.g. an existing .avatar style) */
  size?: number;
  radius?: number;
  fallback?: "letter" | "mascot";
  className?: string;
  style?: React.CSSProperties;
}) {
  const [failed, setFailed] = useState(false);
  const src = failed ? null : avatarSrc(avatar);
  const box: React.CSSProperties = size
    ? { width: size, height: size, borderRadius: radius ?? Math.round(size / 3), flex: "none", objectFit: "cover", ...style }
    : { objectFit: "cover", ...(radius !== undefined ? { borderRadius: radius } : {}), ...style };

  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" className={className} style={box} onError={() => setFailed(true)} />;
  }
  if (fallback === "mascot") {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src="/bird-head.jpg" alt="" className={className} style={box} />;
  }
  const h = hue(name || "?");
  return (
    <span
      aria-hidden="true"
      className={className}
      style={{
        ...box,
        display: "grid",
        placeItems: "center",
        fontWeight: 700,
        fontSize: Math.round((size || 36) * 0.4),
        color: "#fff",
        background: `linear-gradient(135deg,hsl(${h} 70% 55%),hsl(${(h + 40) % 360} 70% 45%))`,
      }}
    >
      {(name || "?").slice(0, 1).toUpperCase()}
    </span>
  );
}
