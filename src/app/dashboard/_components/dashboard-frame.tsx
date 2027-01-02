"use client";

import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import Link from "./dashboard-link";
import { usePathname } from "next/navigation";
import { ChartNoAxesColumnIncreasing, ChevronRight, CircleUserRound, Files, LayoutDashboard, Menu, PanelLeftClose, PanelLeftOpen, Ellipsis, ChevronDown, Check, X } from "lucide-react";
import { TaplifyIcon } from "@/app/_landing/taplify-icon";
import { Button } from "@/components/ui/button";
import { Popup } from "./popup";
import { NavigationUnread, projectLinks, UnreadBadge, type ProjectNavigation } from "./page-tabs";
import { CreateOrganization } from "./create-organization";
import { SignOut } from "@/components/auth/sign-out";
import { CookieFooter } from "@/components/cookies/cookie-footer";
import { organizationApiPath, type OrganizationSummary } from "@/lib/dashboard/organizations";
import type { PageSummary } from "@/lib/dashboard/pages";
import { organizationPath, pagePath } from "@/lib/dashboard/paths";
import { dashboardRequest, requestMessage } from "@/lib/dashboard/request";
import { cn } from "@/lib/utils";

type Account = { name: string; email: string };

const SidebarContext = createContext<{ collapsed: boolean; toggle: () => void } | null>(null);

export function SidebarProvider({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <SidebarContext.Provider value={{ collapsed, toggle: () => setCollapsed((value) => !value) }}>
      {children}
    </SidebarContext.Provider>
  );
}

export function DashboardFrame({ organization, organizations, account, projects, analytics, active, children }: {
  organization: OrganizationSummary;
  organizations: OrganizationSummary[];
  account: Account;
  projects: PageSummary[];
  analytics: boolean;
  active?: ProjectNavigation;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const mobileMenu = useRef<HTMLDialogElement>(null);
  const sidebar = useContext(SidebarContext);
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState("");
  if (!sidebar) throw new Error("DashboardFrame requires a SidebarProvider.");
  const { collapsed, toggle } = sidebar;
  const home = organizationPath(organization.id);
  const pageId = active?.id;
  const recent = projects.find((item) => item.id === pageId);
  const sidebarProjects = active && !recent ? [active, ...projects] : projects;
  const current = active?.name ?? (pathname.endsWith("/account") ? "Account settings" : pathname.endsWith("/settings") ? "Settings" :
    pathname.endsWith("/analytics") ? "Analytics" : pathname.endsWith("/new") ? "New page" : "Dashboard");

  async function switchOrganization(nextId: string) {
    if (switching || nextId === organization.id) return;
    setSwitching(true);
    setError("");
    try {
      await dashboardRequest(`${organizationApiPath(nextId)}/select`, { method: "POST" });
      mobileMenu.current?.close();
      window.location.assign(organizationPath(nextId));
    } catch (problem) {
      setError(requestMessage(problem));
    } finally {
      setSwitching(false);
    }
  }

  function navigation(compact: boolean) {
    return (
      <div className={cn("flex min-h-full flex-col gap-6", compact ? "p-2" : "p-3")}>
        <Link href="/dashboard" prefetch={false} className="flex h-10 items-center gap-2.5 px-2 font-black italic" aria-label="Taplify dashboard" onClick={() => mobileMenu.current?.close()}>
          <TaplifyIcon className="size-6 shrink-0" />{compact ? null : "taplify"}
        </Link>
        <nav aria-label="Dashboard" className="grid gap-1">
          {!compact && <p className="px-2 pb-1 text-xs text-muted-foreground">Workspace</p>}
          <Link href={home} aria-current={pathname === home ? "page" : undefined} title={compact ? "Dashboard" : undefined}
            className="dashboard-nav-link" onClick={() => mobileMenu.current?.close()}>
            <LayoutDashboard size={16} aria-hidden="true" /><span className={compact ? "sr-only" : ""}>Dashboard</span>
          </Link>
          {analytics && <Link href={`${home}/analytics`} aria-current={pathname === `${home}/analytics` ? "page" : undefined}
            title={compact ? "Analytics" : undefined} className="dashboard-nav-link" onClick={() => mobileMenu.current?.close()}>
            <ChartNoAxesColumnIncreasing size={16} aria-hidden="true" /><span className={compact ? "sr-only" : ""}>Analytics</span>
          </Link>}
        </nav>
        {sidebarProjects.length > 0 && (
          <nav aria-label="Projects" className="grid gap-1 border-t pt-3">
            {!compact && <p className="px-2 pb-1 text-xs text-muted-foreground">Projects</p>}
            {sidebarProjects.map((project) => (
              <div key={project.id} className="grid min-w-0 gap-1">
                <Link href={pagePath(project.id)} aria-current={project.id === pageId ? "true" : undefined}
                  title={compact ? project.name : undefined} className="dashboard-nav-link min-w-0" onClick={() => mobileMenu.current?.close()}>
                  <span aria-hidden="true" className="grid size-5 shrink-0 place-items-center rounded border bg-muted text-xs">{project.name.slice(0, 1).toUpperCase()}</span>
                  <span className={compact ? "sr-only" : "truncate"}>{project.name}</span>
                </Link>
                {active?.id === project.id && (
                  <div role="group" aria-label={`${project.name} sections`} className={cn("grid gap-0.5", !compact && "ml-4 border-l pl-2")}>
                    {projectLinks(active, pathname).map(({ href, label, Icon, current, unread }) => (
                      <Link key={href} href={href} aria-current={current ? "page" : undefined}
                        className="dashboard-nav-link relative" title={compact ? label : undefined} onClick={() => mobileMenu.current?.close()}>
                        <Icon size={15} aria-hidden="true" /><span className={compact ? "sr-only" : ""}>{label}</span>
                        <UnreadBadge count={unread} compact={compact} />
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </nav>
        )}
        <div className="mt-auto grid gap-2 border-t pt-3">
          <div className="flex min-w-0 items-center gap-2">
            {!compact && <><CircleUserRound size={17} aria-hidden="true" /><span className="min-w-0 flex-1 truncate text-sm">{account.name || "Account"}</span></>}
            <Popup label="Account menu" className="dashboard-nav-link shrink-0" trigger={<Ellipsis size={18} aria-hidden="true" />}>
              <p className="truncate px-2 py-2 text-xs text-muted-foreground">{account.email}</p>
              <Link className="dashboard-nav-link" href="/dashboard/account" onClick={() => mobileMenu.current?.close()}>Account settings</Link>
              <div className="border-t p-2"><SignOut /></div>
            </Popup>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="dashboard-theme flex min-h-dvh bg-background text-foreground lg:gap-3 lg:p-2.5" lang="en">
      <aside className={cn("sticky top-2.5 hidden h-[calc(100dvh-1.25rem)] shrink-0 lg:block", collapsed ? "w-14" : "w-52")}>
        <div className="h-full overflow-y-auto">{navigation(collapsed)}</div>
      </aside>
      <dialog ref={mobileMenu} className="dashboard-drawer" aria-label="Dashboard navigation"
        onClick={(event) => { if (event.target === event.currentTarget) mobileMenu.current?.close(); }}>
        <div className="flex justify-end border-b p-2">
          <Button type="button" size="icon" variant="ghost" aria-label="Close navigation" onClick={() => mobileMenu.current?.close()}>
            <X size={18} aria-hidden="true" />
          </Button>
        </div>
        <div className="flex-1 overflow-auto">{navigation(false)}</div>
      </dialog>
      <div className="min-w-0 flex-1 lg:rounded-xl lg:border">
        <header className="flex min-h-13 items-center gap-3 border-b bg-surface px-4 lg:rounded-t-xl lg:px-9">
          <Button type="button" size="sm" variant="ghost" className="lg:hidden" aria-label="Open navigation" onClick={() => mobileMenu.current?.showModal()}>
            <Menu size={17} aria-hidden="true" />
          </Button>
          <Button type="button" size="sm" variant="outline" className="hidden h-8 px-2 lg:inline-flex"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={toggle}>
            {collapsed ? <PanelLeftOpen size={15} aria-hidden="true" /> : <PanelLeftClose size={15} aria-hidden="true" />}
          </Button>
          <Popup label="Select organization" className="flex min-w-0 items-center gap-2 text-sm" trigger={<><span className="truncate">{organization.name}</span><ChevronDown size={14} className="shrink-0" aria-hidden="true" /></>}>
            <div className="max-h-64 overflow-auto">{organizations.map((item) => <button key={item.id} type="button" disabled={switching} className="dashboard-nav-link w-full" aria-current={item.id === organization.id ? "true" : undefined} onClick={() => void switchOrganization(item.id)}><span className="min-w-0 flex-1 truncate text-left">{item.name}</span>{item.id === organization.id && <Check size={14} aria-hidden="true" />}</button>)}</div>
            <div className="mt-2 border-t pt-2"><Link className="dashboard-nav-link" href={`${home}/settings`}>Organization settings</Link><CreateOrganization /></div>
          </Popup>
          <ChevronRight size={14} aria-hidden="true" className="shrink-0 text-muted-foreground" />
          <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium">
            {active && <Files size={14} aria-hidden="true" className="shrink-0" />}<span className="truncate">{current}</span>
          </span>
        </header>
        {error && <p role="alert" className="px-4 py-2 text-sm text-danger">{error}</p>}
        <main id="dashboard-content" className="mx-auto min-h-[70vh] max-w-7xl px-4 py-8 lg:px-9 lg:py-10">
          <NavigationUnread.Provider value={active?.unread}>{children}</NavigationUnread.Provider>
        </main>
        <CookieFooter className="dashboard-cookie-footer mx-4 py-4 text-xs lg:mx-9" />
      </div>
    </div>
  );
}
