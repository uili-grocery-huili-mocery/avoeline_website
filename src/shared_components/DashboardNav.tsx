"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Menu,
  X,
  LayoutDashboard,
  CalendarDays,
  ChartColumn,
  Store,
  FileText,
  Package,
  CalendarCheck,
  Code2,
  LogOut,
  Building2,
  Megaphone,
  Inbox,
  Users,
  Link2,
  ClipboardList,
  LifeBuoy,
  FolderTree,
  ShieldCheck,
  KeyRound,
  CreditCard,
  ScrollText,
  Globe,
  type LucideIcon,
} from "lucide-react";
import { NotificationBell } from "@/src/shared_components/NotificationBell";
import { BrandMark } from "@/src/shared_components/ui/BrandMark";
import { ThemeToggle } from "@/src/shared_components/ui/ThemeToggle";
import { signOutAction } from "@/src/features/auth/actions";
import { clearDeskLists } from "@/src/lib/deskOffline";

/**
 * Icons are keyed by name rather than passed as components, because the layouts
 * are Server Components and a React component is a function -- it cannot cross
 * the server/client boundary. EventTab already does this for the same reason.
 */
const ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  events: CalendarDays,
  analytics: ChartColumn,
  vendors: Store,
  quotes: FileText,
  services: Package,
  bookings: CalendarCheck,
  hackathon: Code2,
  clubs: Building2,
  announce: Megaphone,
  requests: Inbox,
  teams: Users,
  connections: Link2,
  forms: ClipboardList,
  // SaaS owner / platform staff (same sidebar as every other account type).
  approvals: Inbox,
  orgs: Building2,
  organizers: Users,
  support: LifeBuoy,
  categories: FolderTree,
  admins: ShieldCheck,
  tenants: KeyRound,
  plans: CreditCard,
  website: Globe,
  audit: ScrollText,
};

export type NavIcon = keyof typeof ICONS;

export type NavItem = {
  label: string;
  href: string;
  icon?: NavIcon;
  /** Also light this item up under these paths (detail routes outside its prefix). */
  activePrefix?: string;
  activePrefixes?: string[];
};

export type DashboardNavProps = {
  /** Already resolved by the layout: organizer uses userId, vendor roleId. */
  basePath: string;
  /** Brand / home link. Defaults to `{basePath}/dashboard`. */
  homeHref?: string;
  /** Hide profile + notifications when this chrome has no account pages. */
  showAccount?: boolean;
  name: string;
  items: NavItem[];
  logoUrl?: string;
  unreadCount?: number;
  profileHref?: string;
  notificationsHref?: string;
};

/**
 * One navigation for both dashboards, in two shapes.
 *
 * From `md` up it is a fixed forest rail (`--rail-*` from theme.css); below that
 * it stays the topbar with the same mobile panel. Two shapes rather than a
 * sidebar that collapses to icons, because an icon rail needs tooltips and this
 * nav is short enough that labels earn their width.
 *
 * Active state uses longest-prefix match (same rule as EventTab).
 */
function aliasesOf(item: NavItem): string[] {
  return [item.activePrefix, ...(item.activePrefixes ?? [])].filter((p): p is string => !!p);
}

export function DashboardNav({
  basePath,
  name,
  items,
  logoUrl,
  unreadCount = 0,
  homeHref,
  showAccount = true,
  profileHref,
  notificationsHref,
}: DashboardNavProps) {
  const home = homeHref ?? `${basePath}/dashboard`;
  const profile = profileHref ?? `${basePath}/profile`;
  const notifications = notificationsHref ?? `${basePath}/notifications`;
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  const activeHref = items
    .filter((i) => {
      const homeItem = i.href === home;
      const pathMatch = homeItem
        ? pathname === i.href
        : pathname === i.href || pathname.startsWith(`${i.href}/`);
      const aliasMatch = aliasesOf(i).some((p) => pathname === p || pathname.startsWith(`${p}/`));
      return pathMatch || aliasMatch;
    })
    .sort((a, b) => {
      const aLen = Math.max(a.href.length, ...aliasesOf(a).map((p) => p.length));
      const bLen = Math.max(b.href.length, ...aliasesOf(b).map((p) => p.length));
      return bLen - aLen;
    })[0]?.href;

  const initial = name?.charAt(0)?.toUpperCase() ?? "?";

  const avatar = (onInk: boolean) => (
    <span
      className={`flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-semibold ${
        // A logo needs a light backing: most are dark marks on transparent, and
        // on the near-black rail those vanish into it entirely.
        logoUrl ? "bg-white" : onInk ? "bg-white/15 text-white" : "bg-muted-strong text-ink"
      }`}
    >
      {logoUrl ? (
        // object-contain, not cover. A logo is usually wider than it is tall, so
        // cropping it into a 32px circle keeps the middle and throws away the
        // mark — which is why this rendered as an unreadable fragment. Contain
        // plus a hair of padding shows the whole thing, small but recognisable.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt="" className="h-full w-full object-contain p-0.5" />
      ) : (
        <span aria-hidden="true">{initial}</span>
      )}
    </span>
  );

  return (
    <>
      {/* ── Rail: md and up — Cobalt: a light paper rail with a hairline edge ── */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-rail text-rail-fg md:flex">
        <Link
          href={home}
          className="group/brand flex h-16 shrink-0 items-center gap-2 px-5 rounded-xs focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <BrandMark className="h-7 w-auto shrink-0 transition group-hover/brand:opacity-80" />
          <span className="font-display text-xl font-bold text-rail-fg">Avoeline</span>
        </Link>

        <nav aria-label="Main" className="flex-1 overflow-y-auto px-4 pb-4 pt-2">
          <p className="px-3 pb-2 text-xs font-medium text-rail-muted">Menu</p>
          <ul className="flex flex-col gap-1">
            {items.map(({ label, href, icon }) => {
              const active = href === activeHref;
              const Icon = icon ? ICONS[icon] : undefined;
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={`relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                      active
                        ? "bg-rail-active text-rail-accent"
                        : "text-rail-muted hover:bg-rail-active/70 hover:text-rail-fg"
                    }`}
                  >
                    {Icon && (
                      <Icon
                        size={18}
                        className={`shrink-0 ${active ? "text-rail-accent" : ""}`}
                        aria-hidden="true"
                      />
                    )}
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="shrink-0 border-t border-rail-fg/10 p-2">
          <div className="rounded-lg bg-rail-fg/[0.04] p-1 ring-1 ring-rail-fg/10">
            {showAccount ? (
              <Link
                href={profile}
                className="flex min-w-0 items-center gap-2.5 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-rail-fg/[0.07] focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                {avatar(true)}
                <span className="min-w-0 flex-1">
                  {name ? (
                    <span className="block truncate text-sm font-medium leading-tight text-rail-fg">
                      {name}
                    </span>
                  ) : null}
                  <span
                    className={`block truncate ${name ? "text-xs text-rail-muted" : "text-sm font-medium text-rail-fg"}`}
                  >
                    View profile
                  </span>
                </span>
              </Link>
            ) : (
              <div className="flex min-w-0 items-center gap-2.5 px-1.5 py-1.5">
                {avatar(true)}
                <span className="min-w-0 truncate text-sm font-medium text-rail-fg">{name}</span>
              </div>
            )}

            <div className="mt-1 flex items-center gap-1 border-t border-rail-fg/10 pt-1">
              <ThemeToggle onInk />
              {showAccount ? (
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-rail-fg/[0.07]">
                  <NotificationBell href={notifications} unreadCount={unreadCount} onInk />
                </span>
              ) : null}
              {/* F8: an offline desk list saved on this device goes with the session. */}
              <form action={signOutAction} className="ml-auto" onSubmit={() => clearDeskLists()}>
                <button
                  type="submit"
                  className="flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium text-rail-muted transition-colors hover:bg-rail-fg/[0.07] hover:text-rail-fg focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  <LogOut className="h-[15px] w-[15px]" aria-hidden="true" />
                  Sign out
                </button>
              </form>
            </div>
          </div>
        </div>
      </aside>

      {/* ── Topbar: below md ────────────────────────────────────────── */}
      <header className="border-b border-line bg-paper md:hidden">
        <div className="flex items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-controls="dashboard-nav"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              className="rounded-lg p-1.5 text-ink-soft transition hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              {menuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>

            <Link
              href={home}
              className="text-xl font-bold text-ink rounded-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Avoeline
            </Link>
          </div>

          <div className="flex items-center gap-3 sm:gap-4">
            <ThemeToggle />
            {showAccount ? (
              <NotificationBell href={notifications} unreadCount={unreadCount} />
            ) : null}

            {/* One link, one accessible name. Previously the avatar was an
                            img with alt="" inside a link whose only other content was a
                            letter, so a screen reader announced a bare initial. */}
            {showAccount ? (
              <Link
                href={profile}
                className="flex items-center gap-2 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                {avatar(false)}
                {name ? (
                  <span className="hidden font-medium text-ink sm:inline">{name}</span>
                ) : null}
                <span className="sr-only">Your profile</span>
              </Link>
            ) : null}

            {/* The rail is hidden below lg, so without this there is no way to
                            sign out on a phone at all. */}
            <form action={signOutAction} onSubmit={() => clearDeskLists()}>
              <button
                type="submit"
                aria-label="Sign out"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-soft transition hover:bg-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <LogOut className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>
            </form>
          </div>
        </div>

        {/* Mobile panel */}
        <nav
          id="dashboard-nav"
          aria-label="Main"
          hidden={!menuOpen}
          className="border-t border-line px-4 pb-3"
        >
          <ul className="flex flex-col">
            {items.map(({ label, href, icon }) => {
              const active = href === activeHref;
              const Icon = icon ? ICONS[icon] : undefined;
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    // The nav stays mounted across a route change, so the
                    // panel is closed here rather than by watching the
                    // pathname from an effect.
                    onClick={() => setMenuOpen(false)}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                      active
                        ? "bg-primary-soft font-semibold text-primary"
                        : "font-medium text-ink-soft hover:bg-muted hover:text-ink"
                    }`}
                  >
                    {Icon && (
                      <Icon
                        className={`h-4 w-4 shrink-0 transition-colors ${
                          active ? "text-primary" : "text-ink-soft"
                        }`}
                        aria-hidden="true"
                      />
                    )}
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </header>
    </>
  );
}
