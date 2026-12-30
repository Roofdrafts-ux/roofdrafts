import Link from "next/link";
import {
  Activity, Building2, ChevronDown, ClipboardList, LayoutDashboard, MessageSquare,
  ReceiptText, Settings2, Tags, UserRoundPlus, Users,
} from "lucide-react";
import { SignOutButton } from "@/components/dashboard/SignOutButton";
import { RoofMark } from "@/components/primitives";

const GROUPS = [
  { label: "Workspace", links: [
    { href: "/admin", label: "Overview", key: "overview", icon: LayoutDashboard },
    { href: "/admin/orders", label: "Orders", key: "orders", icon: ClipboardList },
    { href: "/admin/intelligence", label: "Intelligence", key: "intelligence", icon: Activity },
    { href: "/admin/chat", label: "Live chat", key: "chat", icon: MessageSquare },
  ] },
  { label: "Customers & finance", links: [
    { href: "/admin/companies", label: "Companies", key: "companies", icon: Building2 },
    { href: "/admin/users", label: "Users", key: "users", icon: Users },
    { href: "/admin/leads", label: "Leads", key: "leads", icon: UserRoundPlus },
    { href: "/admin/billing", label: "Billing", key: "billing", icon: ReceiptText },
  ] },
  { label: "Administration", links: [
    { href: "/admin/pricing", label: "Pricing & coverage", key: "pricing", icon: Tags },
    { href: "/admin/settings", label: "Settings", key: "settings", icon: Settings2 },
    { href: "/admin/audit", label: "Audit log", key: "audit", icon: Activity },
  ] },
] as const;

export function AdminNav({ active, user }: { active: string; user: string | null | undefined }) {
  const current = GROUPS.flatMap(group => [...group.links]).find(item => item.key === active)?.label ?? "Overview";
  const brand = (
    <Link href="/admin" className="rd-admin-brand" aria-label="RoofDrafts Admin overview">
      <RoofMark size={28} />
      <span className="rd-admin-brand-label"><span>roof<span className="rd-admin-brand-drafts">drafts</span></span><small>Admin workspace</small></span>
    </Link>
  );
  const navigation = (
    <nav className="rd-admin-nav" aria-label="Admin navigation">
      {GROUPS.map(group => (
        <div className="rd-admin-navgroup" key={group.label}>
          <p className="rd-admin-navgroup-label">{group.label}</p>
          {group.links.map(({ icon: Icon, href, label, key }) => (
            <Link href={href} key={key} aria-current={active === key ? "page" : undefined}
              className={`rd-admin-navlink${active === key ? " rd-admin-navlink-active" : ""}`}>
              <Icon size={17} strokeWidth={1.75} aria-hidden="true" />{label}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
  const account = <div className="rd-admin-account"><span className="rd-admin-user">{user}</span><SignOutButton /></div>;

  return (
    <>
      <a className="rd-admin-skip" href="#admin-content">Skip to admin content</a>
      <aside className="rd-admin-sidebar" data-theme="light" aria-label="RoofDrafts Admin">
        {brand}{navigation}{account}
      </aside>
      <header className="rd-admin-mobilebar" data-theme="light">
        {brand}
        <details className="rd-admin-drawer" key={active}>
          <summary aria-label={`Admin menu, current page: ${current}`}>
            <span>{current}</span><ChevronDown size={16} aria-hidden="true" />
          </summary>
          {navigation}{account}
        </details>
      </header>
    </>
  );
}
