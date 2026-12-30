import Link from "next/link";
import { cn } from "@/lib/utils";

// Small building blocks shared by the back office pages.

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-heading text-2xl font-semibold">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Panel({ title, action, children, className }: { title?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl border border-border/70 bg-card", className)}>
      {title && (
        <div className="flex items-center justify-between border-b border-border/60 px-5 py-3">
          <h2 className="text-sm font-semibold">{title}</h2>
          {action}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function StatCard({ label, value, change, hint, href }: { label: string; value: string; change?: number | null; hint?: string; href?: string }) {
  const body = (
    <div className="h-full rounded-2xl border border-border/70 bg-card p-4 transition-colors hover:border-border">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1.5 font-heading text-2xl font-semibold tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">
        {change !== undefined && change !== null && Number.isFinite(change) && (
          <span className={cn("mr-1 font-medium", change >= 0 ? "text-emerald-400" : "text-rose-400")}>
            {change >= 0 ? "↑" : "↓"} {Math.abs(Math.round(change))}%
          </span>
        )}
        {hint}
      </p>
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

// A plain bar chart drawn on the server. Each bar shows its value on hover.
export function BarChart({
  data,
  format = (n) => String(n),
  height = 160,
  color = "var(--color-primary)",
}: {
  data: { label: string; value: number }[];
  format?: (n: number) => string;
  height?: number;
  color?: string;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const every = Math.max(1, Math.ceil(data.length / 6));
  return (
    <div>
      <div className="flex items-end gap-[3px]" style={{ height }}>
        {data.map((d, i) => (
          <div key={i} className="group relative flex h-full flex-1 items-end">
            <div
              className="w-full rounded-t-[3px] opacity-85 transition-opacity group-hover:opacity-100"
              style={{ height: `${Math.max(d.value > 0 ? 3 : 1, (d.value / max) * 100)}%`, background: d.value > 0 ? color : "var(--color-border)" }}
              title={`${d.label}: ${format(d.value)}`}
            />
            <span className="pointer-events-none absolute -top-7 left-1/2 z-10 hidden -translate-x-1/2 rounded-md bg-foreground px-2 py-0.5 text-[11px] whitespace-nowrap text-background group-hover:block">
              {d.label}: {format(d.value)}
            </span>
          </div>
        ))}
      </div>
      <div className="relative mt-2 h-4 text-[10px] text-muted-foreground">
        {data.map((d, i) =>
          i % every === 0 ? (
            <span
              key={i}
              className="absolute -translate-x-1/2 whitespace-nowrap"
              style={{ left: `${((i + 0.5) / data.length) * 100}%` }}
            >
              {d.label}
            </span>
          ) : null,
        )}
      </div>
    </div>
  );
}

export function StatusBadge({ status }: { status: string | null | undefined }) {
  const s = status ?? "none";
  const styles: Record<string, string> = {
    active: "bg-emerald-500/15 text-emerald-400",
    trialing: "bg-sky-500/15 text-sky-400",
    past_due: "bg-amber-500/15 text-amber-400",
    unpaid: "bg-rose-500/15 text-rose-400",
    canceled: "bg-secondary text-muted-foreground",
    incomplete: "bg-secondary text-muted-foreground",
    none: "bg-secondary text-muted-foreground",
  };
  const labels: Record<string, string> = { past_due: "Payment due", canceled: "Cancelled", none: "No plan", trialing: "Trial" };
  return (
    <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", styles[s] ?? styles.none)}>
      {labels[s] ?? s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, " ")}
    </span>
  );
}

export function timeAgo(date: Date | string, now = new Date()) {
  const d = typeof date === "string" ? new Date(date) : date;
  const mins = Math.round((now.getTime() - d.getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export const shortDate = (d: Date | string) =>
  new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });

export const dayKey = (d: Date) => d.toISOString().slice(0, 10);

// The last n days as chart buckets, oldest first.
export function lastDays(n: number, now = new Date()) {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(now);
    d.setUTCHours(0, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() - (n - 1 - i));
    return { key: dayKey(d), label: d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) };
  });
}

export function pctChange(current: number, previous: number) {
  // Nothing to compare against yet, so show no arrow.
  if (previous === 0) return null;
  return ((current - previous) / previous) * 100;
}

export function minutesBetween(start: string, end: string | null) {
  if (!end) return 0;
  return Math.max(0, Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60000));
}

export const gbpFormat = (n: number) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 2 }).format(n);
