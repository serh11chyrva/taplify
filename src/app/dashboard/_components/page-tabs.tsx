"use client";

import { createContext, useContext, useLayoutEffect } from "react";
import { ChartNoAxesColumnIncreasing, Focus, Inbox, Pencil, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const sections = {
  focus: { label: "Focus", Icon: Focus },
  editor: { label: "Editor", Icon: Pencil },
  leads: { label: "Leads", Icon: Inbox },
  analytics: { label: "Analytics", Icon: ChartNoAxesColumnIncreasing },
  settings: { label: "Settings", Icon: Settings },
};

export type PageSection = keyof typeof sections;
export type ProjectNavigation = { id: string; name: string; base: string; sections: PageSection[] };
export const ActiveProjectContext = createContext<((project: ProjectNavigation | null) => void) | null>(null);

export function projectLinks(project: ProjectNavigation, pathname: string) {
  return project.sections.map((segment) => {
    const href = `${project.base}/${segment}`;
    const current = pathname === href || pathname.startsWith(`${href}/`);
    return { ...sections[segment], href, current };
  });
}

export function PageTabs({ project }: { project: ProjectNavigation }) {
  const pathname = usePathname();
  const setActiveProject = useContext(ActiveProjectContext);
  useLayoutEffect(() => {
    setActiveProject?.(project);
    return () => setActiveProject?.(null);
  }, [project, setActiveProject]);

  return (
    <nav aria-label="Page sections" className="mb-6 flex gap-1 overflow-x-auto rounded-lg border bg-surface p-1 text-sm">
      {projectLinks(project, pathname).map(({ href, label, current }) => (
        <Link key={href} href={href} aria-current={current ? "page" : undefined}
          className="shrink-0 rounded-md px-3 py-1.5 text-muted-foreground hover:bg-muted aria-[current=page]:bg-muted aria-[current=page]:text-foreground">
          {label}
        </Link>
      ))}
    </nav>
  );
}
