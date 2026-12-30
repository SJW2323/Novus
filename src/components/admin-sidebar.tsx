"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  CreditCard,
  ExternalLink,
  Gauge,
  Home,
  Menu,
  PenSquare,
  Tag,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/admin", label: "Home", icon: Home },
  { href: "/admin/customers", label: "Customers", icon: Users },
  { href: "/admin/subscriptions", label: "Subscriptions", icon: CreditCard },
  { href: "/admin/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/admin/discounts", label: "Discounts", icon: Tag },
  { href: "/admin/usage", label: "Usage & limits", icon: Gauge },
  { href: "/admin/resources", label: "Library", icon: BookOpen },
  { href: "/admin/content", label: "Site content", icon: PenSquare },
  { href: "/admin/errors", label: "Error log", icon: AlertTriangle },
];

export function AdminSidebar({ name, openErrors }: { name: string; openErrors: number }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // On admin.novustutor.com the address bar shows /customers, not /admin/customers.
  const current = pathname.startsWith("/admin") ? pathname : `/admin${pathname === "/" ? "" : pathname}`;
  const isActive = (href: string) => (href === "/admin" ? current === "/admin" : current.startsWith(href));

  const links = (
    <nav className="flex flex-col gap-0.5 p-3 text-sm">
      {NAV.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          onClick={() => setOpen(false)}
          className={cn(
            "flex items-center gap-3 rounded-lg px-3 py-2 transition-colors",
            isActive(href) ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
          )}
        >
          <Icon className="size-4" />
          <span className="flex-1">{label}</span>
          {href === "/admin/errors" && openErrors > 0 && (
            <span className="rounded-full bg-destructive/20 px-2 text-xs text-destructive">{openErrors}</span>
          )}
        </Link>
      ))}
      <div className="my-3 border-t border-border/60" />
      <a href="https://novustutor.com" target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-lg px-3 py-2 text-muted-foreground hover:text-foreground">
        <ExternalLink className="size-4" /> View site
      </a>
    </nav>
  );

  return (
    <>
      {/* Top bar */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-border/70 bg-[#0b0f17] px-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary lg:hidden"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="size-5" />
          </button>
          <Link href="/admin" className="font-heading text-base font-semibold">
            Novus <span className="font-normal text-muted-foreground">admin</span>
          </Link>
        </div>
        <span className="flex size-8 items-center justify-center rounded-full bg-primary/20 text-xs font-semibold text-primary" title={name}>
          {name.slice(0, 1).toUpperCase()}
        </span>
      </header>

      {/* Desktop sidebar */}
      <aside className="fixed top-14 bottom-0 left-0 z-30 hidden w-60 overflow-y-auto border-r border-border/70 bg-[#0b0f17] lg:block">
        {links}
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" className="absolute inset-0 bg-black/60" aria-label="Close menu" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 overflow-y-auto bg-[#0b0f17] shadow-xl">
            <div className="flex h-14 items-center justify-between border-b border-border/70 px-4">
              <span className="font-heading font-semibold">Novus admin</span>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="rounded-lg p-1.5 hover:bg-secondary">
                <X className="size-5" />
              </button>
            </div>
            {links}
          </aside>
        </div>
      )}
    </>
  );
}
