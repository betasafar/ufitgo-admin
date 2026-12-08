import {
  Activity,
  Archive,
  BellRing,
  Banknote,
  BarChart3,
  BookOpenCheck,
  BriefcaseBusiness,
  CalendarClock,
  CreditCard,
  Database,
  Gift,
   Landmark,
  LayoutDashboard,
  ListChecks,
  Mail,
  Map,
  Megaphone,
  MonitorSmartphone,
  Package,
  Radio,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react"
import type { Permission } from "@/lib/rbac/permissions"

export interface AdminNavigationItem {
  label: string
  href: string
  icon: LucideIcon
  permissions?: readonly Permission[]
  mode?: "all" | "any"
  available?: boolean
}
export interface AdminNavigationGroup {
  label: string
  icon: LucideIcon
  permissions?: readonly Permission[]
  mode?: "all" | "any"
  items: AdminNavigationItem[]
}

export const DASHBOARD_NAVIGATION: AdminNavigationItem = {
  label: "Dashboard",
  href: "/dashboard",
  icon: LayoutDashboard,
  available: true,
}

export const ADMIN_NAVIGATION: AdminNavigationGroup[] = [
  {
    label: "Analytics",
    icon: BarChart3,
    permissions: ["analytics.read"],
    items: [
      { label: "Revenue", href: "/dashboard/analytics/revenue", icon: Banknote, permissions: ["analytics.read"], available: true },
      { label: "Bookings", href: "/dashboard/analytics/bookings", icon: BriefcaseBusiness, permissions: ["analytics.read"], available: true },
      { label: "Lima demand", href: "/dashboard/analytics/advisor-demand", icon: Activity, permissions: ["analytics.read"], available: true },
    ],
  },
  {
    label: "Operations",
    icon: BriefcaseBusiness,
    permissions: ["users.manage", "users.onboard", "operators.manage", "packages.manage", "bookings.manage", "journeys.manage"],
    mode: "any",
    items: [
      { label: "Customers", href: "/dashboard/customers", icon: Users, permissions: ["users.manage"], available: true },
      { label: "Customer onboarding", href: "/dashboard/onboarding", icon: Users, permissions: ["users.onboard"], available: true },
      { label: "Partners", href: "/dashboard/operators", icon: BriefcaseBusiness, permissions: ["operators.manage"], available: true },
      { label: "Partner onboarding", href: "/dashboard/operators/onboarding", icon: ListChecks, permissions: ["operators.manage"], available: true },
      { label: "Packages", href: "/dashboard/packages", icon: Package, permissions: ["packages.manage"], available: true },
      { label: "Bookings", href: "/dashboard/journeys", icon: Map, permissions: ["bookings.manage", "journeys.manage"], mode: "any", available: true },
      { label: "Archived bookings", href: "/dashboard/bookings-archive", icon: Archive, permissions: ["bookings.manage"], available: true },
    ],
  },
  {
    label: "Finance",
    icon: Banknote,
    permissions: ["payments.read", "settlements.manage", "commissions.manage", "reconciliation.manage"],
    mode: "any",
    items: [
      { label: "Payments", href: "/dashboard/payments", icon: CreditCard, permissions: ["payments.read"], available: true },
      { label: "Commissions", href: "/dashboard/commissions", icon: Banknote, permissions: ["commissions.manage"], available: true },
      { label: "Operator payout routing", href: "/dashboard/settlement-policy", icon: Landmark, permissions: ["settlements.manage"], available: true },
      { label: "Manual payout queue", href: "/dashboard/payout-queue", icon: ListChecks, permissions: ["settlements.manage"], available: true },
      { label: "Cancellations", href: "/dashboard/cancellations", icon: Archive, permissions: ["settlements.manage"], available: true },
    ],
  },
  {
    label: "Treasury & Float",
    icon: Landmark,
    permissions: ["payments.read", "reconciliation.manage", "sandbox.wallet.fund"],
    mode: "any",
    items: [
      { label: "Emergency alerts", href: "/dashboard/alerts", icon: BellRing, permissions: ["payments.read"], available: true },
      { label: "Float & Revenue", href: "/dashboard/treasury/float", icon: Database, permissions: ["payments.read", "reconciliation.manage"], mode: "any", available: true },
      { label: "BaaS Routing & Health", href: "/dashboard/treasury/providers", icon: ShieldAlert, permissions: ["payments.read", "reconciliation.manage"], mode: "any", available: true },
      { label: "DVA & Ledger Recon", href: "/dashboard/treasury/reconciliation", icon: ListChecks, permissions: ["payments.read", "reconciliation.manage"], mode: "any", available: true },
      { label: "Stuck Withdrawals", href: "/dashboard/treasury/withdrawals", icon: Banknote, permissions: ["payments.read", "reconciliation.manage"], mode: "any", available: true },
      { label: "Webhooks & Sandbox", href: "/dashboard/treasury/webhooks", icon: Radio, permissions: ["payments.read", "reconciliation.manage"], mode: "any", available: true },
      { label: "Sandbox Wallet Funder", href: "/dashboard/treasury/sandbox-funder", icon: CreditCard, permissions: ["sandbox.wallet.fund"], mode: "all", available: true },
    ],
  },
  {
    label: "Compliance",
    icon: ShieldCheck,
    permissions: ["kyc.manage", "kyb.manage", "compliance.manage"],
    mode: "any",
    items: [
      { label: "Licences", href: "/dashboard/compliance/licences", icon: CalendarClock, permissions: ["compliance.manage"], available: true },
      { label: "Cancellation policy", href: "/dashboard/cancellation-policy", icon: BookOpenCheck, permissions: ["compliance.manage"], available: true },
      { label: "Verifications", href: "/dashboard/verifications", icon: ShieldCheck, permissions: ["kyc.manage"], available: true },
      { label: "Audit logs", href: "/dashboard/audit-logs", icon: Activity, permissions: ["kyc.manage"], available: true },
    ],
  },
  {
    label: "Growth & marketing",
    icon: Megaphone,
    permissions: ["referrals.manage", "marketing.manage", "extensions.manage"],
    mode: "any",
    items: [
      { label: "Referrals", href: "/dashboard/referrals", icon: Gift, permissions: ["referrals.manage"], available: true },
      { label: "Sponsored ads", href: "/dashboard/ads", icon: Megaphone, permissions: ["marketing.manage"], available: true },
      { label: "Home content", href: "/dashboard/home-content", icon: LayoutDashboard, permissions: ["marketing.manage"], available: true },
      { label: "Broadcast", href: "/dashboard/broadcast", icon: Send, permissions: ["marketing.manage"], available: true },
      { label: "Email templates", href: "/dashboard/notification-templates", icon: Mail, permissions: ["marketing.manage"], available: true },
      { label: "App waitlist", href: "/dashboard/app-waitlist", icon: Users, permissions: ["marketing.manage"], available: true },
      { label: "Journey alerts", href: "/dashboard/journey-alerts", icon: BellRing, permissions: ["marketing.manage"], available: true },
    ],
  },
  {
    label: "Administration",
    icon: Settings,
    permissions: ["settings.manage", "audit.read", "users.cleanup"],
    mode: "any",
    items: [
      { label: "Test account cleanup", href: "/dashboard/account-cleanup", icon: Database, permissions: ["users.cleanup"], available: true },
      { label: "Platform admins", href: "/dashboard/admins", icon: ShieldCheck, permissions: ["settings.manage"], available: true },
      { label: "System architecture", href: "/dashboard/architecture", icon: BookOpenCheck, permissions: ["settings.manage"], available: true },
      { label: "Operator policies", href: "/dashboard/operator-policies", icon: BookOpenCheck, permissions: ["settings.manage"], available: true },
      { label: "Lima learning", href: "/dashboard/lima-guidance", icon: BookOpenCheck, permissions: ["settings.manage"], available: true },
      { label: "Scheduler", href: "/dashboard/scheduler", icon: Activity, permissions: ["settings.manage"], available: true },
      { label: "Settings", href: "/dashboard/settings", icon: Settings, permissions: ["settings.manage"], available: true },
    ],
  },
]

export const SESSION_NAVIGATION: AdminNavigationItem = {
  label: "Active sessions",
  href: "/dashboard/sessions",
  icon: MonitorSmartphone,
  available: true,
}

export function findNavigationItem(pathname: string) {
  if (pathname === DASHBOARD_NAVIGATION.href) return DASHBOARD_NAVIGATION
  if (pathname.startsWith(SESSION_NAVIGATION.href)) return SESSION_NAVIGATION
  return ADMIN_NAVIGATION.flatMap((group) => group.items)
    .find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
}
