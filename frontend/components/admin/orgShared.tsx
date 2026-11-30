import { s } from "@/lib/style";

// Shared by /admin/organizations (list) and /admin/organizations/view (one
// organization). Backend: adminOrganizationsController (superior admins only).

export type OrgType = "college" | "company";
export type OrgStatus = "active" | "inactive";

export const STATUS_BADGE: Record<string, string> = { active: "st-ok", inactive: "st-no", pending: "st-warn", disabled: "st-no" };
export const muted = `font-size:11.5px;color:#9a8fb5`;

export const orgHref = (id: string) => `/admin/organizations/view?id=${encodeURIComponent(id)}`;
export const when = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—");
export const whenTime = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
export const errText = (e: unknown) => (e as Error).message;

export function OrgIcon({ type, size = 30 }: { type: OrgType; size?: number }) {
  return (
    <span title={type} style={s(`width:${size}px;height:${size}px;border-radius:${Math.round(size / 3.3)}px;background:${type === "college" ? "rgba(124,58,237,.1)" : "rgba(47,159,224,.12)"};display:flex;align-items:center;justify-content:center;flex:none`)}>
      <svg className="ic" viewBox="0 0 24 24" style={s(`width:${Math.round(size / 2)}px;height:${Math.round(size / 2)}px;stroke:${type === "college" ? "#5b21b6" : "#2f6fb0"}`)}><use href="#a-building" /></svg>
    </span>
  );
}
