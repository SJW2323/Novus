import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import { DiscountToggle, NewDiscountForm } from "@/components/admin-discounts";
import { PageHeader, Panel, shortDate } from "@/components/admin-ui";

function describe(coupon: Stripe.Coupon | null) {
  if (!coupon) return "—";
  const off = coupon.percent_off ? `${coupon.percent_off}% off` : coupon.amount_off ? `£${(coupon.amount_off / 100).toFixed(coupon.amount_off % 100 ? 2 : 0)} off` : "";
  const when =
    coupon.duration === "once" ? "first month" : coupon.duration === "forever" ? "every month" : `${coupon.duration_in_months} months`;
  return `${off}, ${when}`;
}

export default async function AdminDiscountsPage() {
  let codes: Stripe.PromotionCode[] | null = null;
  let problem: string | null = null;
  try {
    const list = await getStripe().promotionCodes.list({ limit: 100, expand: ["data.promotion.coupon"] });
    codes = list.data;
  } catch (err) {
    problem = err instanceof Error ? err.message : "Couldn't reach Stripe.";
  }
  const now = new Date().getTime() / 1000;

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-8 sm:px-8">
      <PageHeader title="Discounts" subtitle="Codes students type at checkout. They're created in Stripe, so they work straight away." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Your codes" className="lg:col-span-2">
          {problem ? (
            <p className="text-sm text-destructive">{problem}</p>
          ) : !codes?.length ? (
            <p className="text-sm text-muted-foreground">No codes yet. Make your first one on the right, e.g. JANUARY50 for the launch.</p>
          ) : (
            <div className="-mx-5 -my-5 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-border/60 bg-secondary/30 text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-5 py-2 font-medium">Code</th>
                    <th className="px-5 py-2 font-medium">Discount</th>
                    <th className="px-5 py-2 font-medium">Used</th>
                    <th className="hidden px-5 py-2 font-medium sm:table-cell">Ends</th>
                    <th className="px-5 py-2 font-medium"></th>
                  </tr>
                </thead>
                <tbody>
                  {codes.map((c) => {
                    const coupon = typeof c.promotion.coupon === "object" ? c.promotion.coupon : null;
                    const expired = !!c.expires_at && c.expires_at < now;
                    const usedUp = !!c.max_redemptions && c.times_redeemed >= c.max_redemptions;
                    const live = c.active && !expired && !usedUp;
                    return (
                      <tr key={c.id} className="border-b border-border/50 last:border-0">
                        <td className="px-5 py-2.5">
                          <span className="font-mono font-medium">{c.code}</span>
                          <span className={`ml-2 rounded-full px-1.5 text-[10px] ${live ? "bg-emerald-500/15 text-emerald-400" : "bg-secondary text-muted-foreground"}`}>
                            {live ? "Live" : expired ? "Expired" : usedUp ? "Used up" : "Off"}
                          </span>
                          {c.restrictions.first_time_transaction && <span className="block text-xs text-muted-foreground">New customers only</span>}
                        </td>
                        <td className="px-5 py-2.5 text-muted-foreground">{describe(coupon)}</td>
                        <td className="px-5 py-2.5 tabular-nums">
                          {c.times_redeemed}
                          {c.max_redemptions ? ` / ${c.max_redemptions}` : ""}
                        </td>
                        <td className="hidden px-5 py-2.5 text-muted-foreground sm:table-cell">{c.expires_at ? shortDate(new Date(c.expires_at * 1000)) : "Never"}</td>
                        <td className="px-5 py-2.5 text-right">{!expired && !usedUp && <DiscountToggle id={c.id} active={c.active} />}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
        <Panel title="New code">
          <NewDiscountForm />
        </Panel>
      </div>
    </div>
  );
}
