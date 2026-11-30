import { UserAvatar } from "@/components/UserAvatar";
import { hashString } from "@/lib/redVsBlue";

// A generated avatar for members without a picture: a mirrored 5×5 glyph
// on one of a few hand-picked gradients, both chosen from the nickname, so
// the same player always looks the same. A real picture always wins.

const PALETTES: [string, string][] = [
  ["#6d5dfc", "#a855f7"],
  ["#0ea5a4", "#22d3ee"],
  ["#f43f5e", "#fb923c"],
  ["#10b981", "#84cc16"],
  ["#3b5bdb", "#60a5fa"],
  ["#d97706", "#ef4444"],
  ["#c026d3", "#8b5cf6"],
  ["#0f766e", "#2563eb"],
];

export function PatternAvatar({ name, avatar, size, radius }: { name: string; avatar?: string | null; size: number; radius?: number }) {
  if (avatar) return <UserAvatar avatar={avatar} name={name} size={size} radius={radius} />;

  const h = hashString(name || "?");
  const [c1, c2] = PALETTES[h % PALETTES.length];
  const id = `rvb-pa-${h.toString(36)}`;
  // 15 bits for the left three columns; the right two mirror them
  const cells: { x: number; y: number; dim: boolean }[] = [];
  for (let y = 0; y < 5; y++) {
    for (let x = 0; x < 3; x++) {
      const bit = (h >>> (y * 3 + x)) & 1;
      if (!bit) continue;
      const dim = ((h >>> (15 + ((y * 3 + x) % 15))) & 1) === 1;
      cells.push({ x, y, dim });
      if (x < 2) cells.push({ x: 4 - x, y, dim });
    }
  }
  // never blank: give it a centre column
  if (cells.length < 4) for (let y = 1; y < 4; y++) cells.push({ x: 2, y, dim: false });

  const r = radius ?? Math.round(size / 3);
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" style={{ flex: "none", borderRadius: r, display: "block" }} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={c1} />
          <stop offset="1" stopColor={c2} />
        </linearGradient>
      </defs>
      <rect width="40" height="40" fill={`url(#${id})`} />
      <circle cx="34" cy="6" r="14" fill="#fff" opacity=".12" />
      {cells.map((c, i) => (
        <rect key={i} x={7.5 + c.x * 5} y={7.5 + c.y * 5} width="4.2" height="4.2" rx="1.3" fill="#fff" opacity={c.dim ? 0.55 : 0.95} />
      ))}
    </svg>
  );
}
