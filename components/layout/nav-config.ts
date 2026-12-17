import {
  Activity,
  BadgeCheck,
  BarChart3,
  Building2,
  CalendarClock,
  ClipboardList,
  FileCheck2,
  FileText,
  Gauge,
  ListChecks,
  Mail,
  MapPinned,
  Search,
  Settings,
  ShieldCheck,
  Ticket,
  UserPlus,
  UserSquare2,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { AccountType } from "@/lib/account";
import type { Permission } from "@/lib/permissions";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  permission?: Permission;
  /** Match nested routes for the active state. */
  match?: string[];
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

/**
 * One clean navigation per account type. Every entry points to an existing
 * page; `permission` hides tools a role cannot use. There is deliberately no
 * customer / role-switch entry here — customers use the /client app and demo
 * account switching lives on the sign-in screen.
 */
export const NAV_SECTIONS: Record<AccountType, NavSection[]> = {
  /* ---------------------------------------------------------------- */
  /* OEM / Vendor — one workspace, no duplicate dashboards             */
  /* ---------------------------------------------------------------- */
  oem: [
    {
      title: "Workspace",
      items: [
        { href: "/dashboard", label: "Dashboard", icon: Gauge },
        { href: "/oem/tickets", label: "Service requests", icon: Ticket, permission: "oem.tickets.view", match: ["/oem/tickets"] },
        { href: "/oem/reports", label: "Service reports", icon: FileCheck2, permission: "oem.reports.review", match: ["/oem/reports"] },
        /* Vendor-only tools — hidden from OEM roles by permissions. */
        { href: "/vendor/assignments", label: "Assignment workflow", icon: ListChecks, permission: "eng.requests.view", match: ["/vendor/assignments"] },
        { href: "/vendor/repair-requests", label: "Repair requests", icon: Wrench, permission: "repair.requests.view", match: ["/vendor/repair-requests"] },
        { href: "/vendor/engineers", label: "My team", icon: Users, permission: "eng.onboarding.submit", match: ["/vendor/engineers"] },
        { href: "/vendor/onboarding", label: "Onboard engineer", icon: UserPlus, permission: "eng.onboarding.submit" },
      ],
    },
    {
      title: "Installed base",
      items: [
        { href: "/oem/customers", label: "Customers", icon: Users, permission: "oem.customers.view", match: ["/oem/customers"] },
        { href: "/oem/sites", label: "Sites", icon: MapPinned, permission: "oem.customers.view" },
        { href: "/amc", label: "AMC & maintenance", icon: ClipboardList, match: ["/amc"] },
      ],
    },
    {
      title: "General",
      items: [
        { href: "/search", label: "Search", icon: Search, permission: "shared.search" },
        { href: "/notifications", label: "Notifications", icon: Mail, permission: "shared.notifications" },
        { href: "/settings", label: "Settings", icon: Settings, permission: "shared.settings" },
      ],
    },
  ],

  /* ---------------------------------------------------------------- */
  /* Engineer — only their own work                                    */
  /* ---------------------------------------------------------------- */
  engineer: [
    {
      title: "My work",
      items: [
        { href: "/dashboard", label: "Dashboard", icon: Gauge },
        { href: "/engineer/requests", label: "Available requests", icon: ClipboardList, permission: "eng.requests.view", match: ["/engineer/requests"] },
        { href: "/engineer/assignments", label: "My assignments", icon: ListChecks, permission: "eng.requests.view", match: ["/engineer/assignments"] },
        { href: "/engineer/visits", label: "Visits", icon: CalendarClock, permission: "eng.visits.manage", match: ["/engineer/visits"] },
        { href: "/engineer/reports", label: "Service reports", icon: FileText, permission: "eng.reports.submit", match: ["/engineer/reports"] },
        { href: "/engineer/jobs", label: "Live jobs console", icon: Activity, match: ["/engineer/jobs"] },
        { href: "/engineer/availability", label: "Availability", icon: Gauge, match: ["/engineer/availability"] },
      ],
    },
    {
      title: "Account",
      items: [
        { href: "/engineer/earnings", label: "Earnings & performance", icon: BarChart3, match: ["/engineer/earnings"] },
        { href: "/engineer/onboarding", label: "Get verified", icon: BadgeCheck, permission: "eng.onboarding.submit" },
        { href: "/engineer/profile", label: "My profile", icon: UserSquare2, permission: "eng.profile.manage" },
        { href: "/notifications", label: "Notifications", icon: Mail, permission: "shared.notifications" },
        { href: "/settings", label: "Settings", icon: Settings, permission: "shared.settings" },
      ],
    },
  ],

  /* ---------------------------------------------------------------- */
  /* RAYVIQ Super Admin — platform control centre                      */
  /* ---------------------------------------------------------------- */
  admin: [
    {
      title: "Operations",
      items: [
        { href: "/dashboard", label: "Dashboard", icon: Gauge },
        { href: "/admin/engineers", label: "Engineer approvals", icon: ShieldCheck, permission: "admin.engineers.verify", match: ["/admin/engineers"] },
        { href: "/admin/oems", label: "OEM partners", icon: Building2, permission: "admin.oems.manage", match: ["/admin/oems"] },
        { href: "/admin/service", label: "Service requests", icon: Wrench, match: ["/admin/service"] },
      ],
    },
  ],

  /* The customer interface is the standalone /client app (header +
     bottom navigation); the workspace sidebar never renders for them. */
  customer: [],
};
