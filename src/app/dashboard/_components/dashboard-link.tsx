"use client";

import type { ComponentProps } from "react";
import { createPortal } from "react-dom";
import Link, { useLinkStatus } from "next/link";

function NavigationProgress() {
  const { pending } = useLinkStatus();
  if (!pending) return null;

  // Keep progress visible when the originating drawer or popover closes.
  return createPortal(
    <div className="dashboard-progress" role="progressbar" aria-label="Loading page" />,
    document.body,
  );
}

export default function DashboardLink({ children, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link {...props}>
      {children}
      <NavigationProgress />
    </Link>
  );
}
