import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";

export interface PaidInvoice {
  id: string;
  amount: number; // pounds
  created: Date;
  customerId: string | null;
  email: string | null;
  name: string | null;
}

// Paid invoices since a date, straight from Stripe, so revenue figures are
// always the real ones. Returns null if Stripe isn't connected.
export async function getPaidInvoices(since: Date): Promise<PaidInvoice[] | null> {
  let stripe: Stripe;
  try {
    stripe = getStripe();
  } catch {
    return null;
  }
  try {
    const invoices = await stripe.invoices
      .list({ status: "paid", created: { gte: Math.floor(since.getTime() / 1000) }, limit: 100 })
      .autoPagingToArray({ limit: 2000 });
    return invoices
      .filter((inv) => inv.amount_paid > 0)
      .map((inv) => ({
        id: inv.id ?? "",
        amount: inv.amount_paid / 100,
        created: new Date(inv.created * 1000),
        customerId: typeof inv.customer === "string" ? inv.customer : (inv.customer?.id ?? null),
        email: inv.customer_email,
        name: inv.customer_name,
      }));
  } catch (err) {
    console.error("[admin-stripe] invoices list failed:", err);
    return null;
  }
}

export function stripeDashboardUrl(path: string) {
  const test = process.env.STRIPE_SECRET_KEY?.startsWith("sk_test");
  return `https://dashboard.stripe.com/${test ? "test/" : ""}${path}`;
}

export const gbp = (n: number, digits = 0) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: digits, minimumFractionDigits: digits }).format(n);
