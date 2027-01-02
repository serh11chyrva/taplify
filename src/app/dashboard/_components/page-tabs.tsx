"use client";

import { createContext, useContext, useEffect } from "react";
import { ChartNoAxesColumnIncreasing, Focus, Inbox, Pencil, Settings } from "lucide-react";
import Link from "./dashboard-link";
import { usePathname, useRouter } from "next/navigation";

const sections = {
  focus: { label: "Focus", Icon: Focus },
  editor: { label: "Editor", Icon: Pencil },
  leads: { label: "Leads", Icon: Inbox },
  analytics: { label: "Analytics", Icon: ChartNoAxesColumnIncreasing },
  settings: { label: "Settings", Icon: Settings },
};

export type PageSection = keyof typeof sections;
export type ProjectNavigation = { id: string; name: string; base: string; sections: PageSection[]; unread?: number };

export function projectLinks(project: ProjectNavigation, pathname: string) {
  return project.sections.map((segment) => {
    const href = segment === "focus" ? project.base : `${project.base}/${segment}`;
    const current = pathname === href || (segment === "leads" && pathname.startsWith("/dashboard/leads/"));
    return { ...sections[segment], href, current, unread: segment === "leads" ? project.unread : undefined };
  });
}

export const NavigationUnread = createContext<number | undefined>(undefined);

export function InboxUnread({ count }: { count: number }) {
  const navigationCount = useContext(NavigationUnread);
  const router = useRouter();
  useEffect(() => {
    // Next can reuse the project layout when switching tabs after a new inquiry arrives.
    if (navigationCount !== undefined && navigationCount !== count) router.refresh();
  }, [navigationCount, count, router]);

  return (
    <span role="status" title="Unread inquiries outside the archive"
      className="rounded-full border bg-muted px-2.5 py-1 text-xs font-medium tabular-nums">
      {count} unread
    </span>
  );
}

export function UnreadBadge({ count, compact = false }: { count?: number; compact?: boolean }) {
  if (!count) return null;
  const description = `${count} unread ${count === 1 ? "inquiry" : "inquiries"}`;
  return (
    <span title={description}
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-primary font-semibold tabular-nums text-primary-foreground ${
        compact ? "absolute -right-1 -top-1 h-4 min-w-4 px-1 text-[10px]" : "ml-auto h-5 min-w-5 px-1.5 text-xs"
      }`}>
      <span aria-hidden="true">{count > 99 ? "99+" : count}</span>
      <span className="sr-only">{description}</span>
    </span>
  );
}

export function PageTabs({ project }: { project: ProjectNavigation }) {
  const pathname = usePathname();

  return (
    <nav aria-label="Page sections" className="mb-6 flex gap-1 overflow-x-auto rounded-lg border bg-surface p-1 text-sm">
      {projectLinks(project, pathname).map(({ href, label, current, unread }) => (
        <Link key={href} href={href} aria-current={current ? "page" : undefined}
          className="flex shrink-0 items-center gap-2 rounded-md px-3 py-1.5 text-muted-foreground hover:bg-muted aria-[current=page]:bg-muted aria-[current=page]:text-foreground">
          {label}<UnreadBadge count={unread} />
        </Link>
      ))}
    </nav>
  );
}
