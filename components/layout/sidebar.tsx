"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useStore } from "@/lib/store";
import { can } from "@/lib/permissions";
import { accountTypeForRole } from "@/lib/account";
import { cn } from "@/lib/utils";
import { BrandLogo } from "@/components/brand/logo";
import { NAV_SECTIONS } from "./nav-config";

function Logo({ compact }: { compact?: boolean }) {
  return (
    <BrandLogo
      variant={compact ? "mark" : "full"}
      href="/dashboard"
      className="rounded-lg px-1 py-1"
      priority
    />
  );
}

function NavList({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const { effectiveRole } = useStore();
  const account = accountTypeForRole(effectiveRole);
  const sections = NAV_SECTIONS[account];

  const isActive = (href: string, match?: string[]) => {
    if (href === "/dashboard") return pathname === "/dashboard" || pathname === "/";
    if (match?.length) return match.some((m) => pathname.startsWith(m));
    return pathname === href || pathname.startsWith(href + "/");
  };

  return (
    <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Main">
      {sections.map((section) => {
        const items = section.items.filter(
          (item) => !item.permission || can(effectiveRole, item.permission),
        );
        if (items.length === 0) return null;
        return (
          <div key={section.title}>
            {!collapsed && (
              <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
                {section.title}
              </p>
            )}
            {collapsed && <div className="mx-2 mb-2 border-t border-line" aria-hidden />}
            <ul className="space-y-1">
              {items.map((item) => {
                const active = isActive(item.href, item.match);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      title={collapsed ? item.label : undefined}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors",
                        active
                          ? "bg-brand-50 text-brand-700"
                          : "text-ink-soft hover:bg-surface-alt hover:text-ink",
                        collapsed && "justify-center px-2",
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0",
                          active ? "text-brand-600" : "text-ink-faint group-hover:text-ink-soft",
                        )}
                        aria-hidden
                      />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

export function Sidebar() {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-line bg-surface transition-[width] duration-200 lg:flex",
        collapsed ? "w-16" : "w-60",
      )}
    >
      <div className="flex h-14 items-center justify-between border-b border-line px-3">
        <Logo compact={collapsed} />
        {!collapsed && (
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            aria-label="Collapse sidebar"
            className="rounded-md p-1.5 text-ink-faint transition-colors hover:bg-surface-alt hover:text-ink"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        )}
        {collapsed && (
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            aria-label="Expand sidebar"
            className="absolute -right-3 top-16 z-10 flex h-6 w-6 items-center justify-center rounded-full border border-line bg-surface text-ink-faint shadow-card hover:text-ink"
          >
            <PanelLeftOpen className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <NavList collapsed={collapsed} />
    </aside>
  );
}

export function MobileTopLogo() {
  return (
    <div className="flex items-center gap-2 lg:hidden">
      <BrandLogo href="/dashboard" imgClassName="h-7 w-auto" priority />
    </div>
  );
}
