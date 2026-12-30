import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { getStripe } from "@/lib/stripe";

interface CreateBody {
  code?: string;
  kind?: "percent" | "amount";
  value?: number;
  duration?: "once" | "repeating" | "forever";
  months?: number;
  expiresAt?: string | null;
  maxUses?: number | null;
  firstTimeOnly?: boolean;
}

// Creates a discount code in Stripe (a coupon plus the code people type at
// checkout), so it works straight away and Stripe counts the uses.
export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "Not authorized" }, { status: 403 });

  const b = (await request.json().catch(() => ({}))) as CreateBody;
  const code = (b.code ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9]{3,20}$/.test(code)) {
    return NextResponse.json({ error: "Codes are 3–20 letters or numbers, no spaces." }, { status: 400 });
  }
  const value = Number(b.value);
  if (b.kind === "percent" ? !(value > 0 && value <= 100) : !(value > 0 && value <= 500)) {
    return NextResponse.json({ error: b.kind === "percent" ? "Pick a percentage between 1 and 100." : "Pick an amount between £1 and £500." }, { status: 400 });
  }
  const duration = b.duration === "repeating" || b.duration === "forever" ? b.duration : "once";
  const months = Math.round(Number(b.months));
  if (duration === "repeating" && !(months >= 1 && months <= 24)) {
    return NextResponse.json({ error: "Pick between 1 and 24 months." }, { status: 400 });
  }
  let expiresAt: number | undefined;
  if (b.expiresAt) {
    // End of the chosen day, UK time is close enough to UTC for a date picker.
    expiresAt = Math.floor(new Date(`${b.expiresAt}T23:59:59Z`).getTime() / 1000);
    if (!Number.isFinite(expiresAt) || expiresAt * 1000 <= Date.now()) {
      return NextResponse.json({ error: "The end date has to be in the future." }, { status: 400 });
    }
  }
  const maxUses = b.maxUses ? Math.round(Number(b.maxUses)) : undefined;
  if (maxUses !== undefined && !(maxUses >= 1 && maxUses <= 100000)) {
    return NextResponse.json({ error: "Usage limit must be a whole number." }, { status: 400 });
  }

  try {
    const stripe = getStripe();
    const coupon = await stripe.coupons.create({
      name: code,
      ...(b.kind === "percent" ? { percent_off: value } : { amount_off: Math.round(value * 100), currency: "gbp" }),
      duration,
      ...(duration === "repeating" ? { duration_in_months: months } : {}),
      metadata: { created_by: admin.id },
    });
    const promo = await stripe.promotionCodes.create({
      promotion: { type: "coupon", coupon: coupon.id },
      code,
      ...(expiresAt ? { expires_at: expiresAt } : {}),
      ...(maxUses ? { max_redemptions: maxUses } : {}),
      ...(b.firstTimeOnly ? { restrictions: { first_time_transaction: true } } : {}),
    });
    return NextResponse.json({ ok: true, id: promo.id });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Stripe didn't accept that.";
    return NextResponse.json(
      { error: /already exists/i.test(message) ? "That code already exists. Pick another." : message },
      { status: 400 },
    );
  }
}

// Switch a code on or off.
export async function PATCH(request: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const { id, active } = (await request.json().catch(() => ({}))) as { id?: string; active?: boolean };
  if (!id || !/^promo_[A-Za-z0-9]+$/.test(id) || typeof active !== "boolean") {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  try {
    await getStripe().promotionCodes.update(id, { active });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Stripe error" }, { status: 400 });
  }
}
