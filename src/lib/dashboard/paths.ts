import { resourceId as uuid } from "./organizations";

export function compactId(id: string) {
  const hex = uuid.parse(id).replaceAll("-", "");
  let bytes = "";
  for (let i = 0; i < hex.length; i += 2) {
    bytes += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
  }
  return btoa(bytes).slice(0, 22).replaceAll("+", "-").replaceAll("/", "_");
}

export function expandId(value: string) {
  // The last character carries only two bits. Reject non-canonical padding bits.
  if (!/^[A-Za-z0-9_-]{21}[AQgw]$/.test(value)) return null;
  const bytes = atob(value.replaceAll("-", "+").replaceAll("_", "/") + "==");
  const hex = Array.from(bytes, (byte) => byte.charCodeAt(0).toString(16).padStart(2, "0")).join("");
  const id = [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
  return uuid.safeParse(id).success ? id : null;
}

export function invitationPath(invitationId: string) {
  return `/dashboard/invitations/${compactId(invitationId)}`;
}

export function organizationPath(organizationId: string) {
  return `/dashboard/org/${compactId(organizationId)}`;
}

export function pagePath(pageId: string) {
  return `/dashboard/pages/${compactId(pageId)}`;
}

export function leadPath(leadId: string) {
  return `/dashboard/leads/${compactId(leadId)}`;
}

export function legacyDashboardPath(pathname: string) {
  const [, root, organizationId, ...rest] = pathname.split("/");
  if (root !== "dashboard") return null;
  if (organizationId === "invitations" && rest.length === 1 && uuid.safeParse(rest[0]).success) {
    return invitationPath(rest[0]);
  }
  if (organizationId?.length !== 36 || !uuid.safeParse(organizationId).success) return null;

  const [section, pageId, tab, leadId] = rest;
  if (!rest.length) return organizationPath(organizationId);
  if (rest.length === 1) {
    if (section === "account") return "/dashboard/account";
    if (section === "settings" || section === "analytics") return `${organizationPath(organizationId)}/${section}`;
  }
  if (section !== "pages") return null;
  if (rest.length === 2 && pageId === "new") return `${organizationPath(organizationId)}/pages/new`;
  if (!uuid.safeParse(pageId).success) return null;
  if (rest.length === 2 || (rest.length === 3 && tab === "focus")) return pagePath(pageId);
  if (rest.length === 3 && ["editor", "preview", "settings", "analytics", "leads"].includes(tab)) {
    return `${pagePath(pageId)}/${tab}`;
  }
  if (rest.length === 4 && tab === "leads" && uuid.safeParse(leadId).success) return leadPath(leadId);
  return null;
}
