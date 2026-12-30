import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe, tierFromPriceId } from "@/lib/stripe";
import { logError } from "@/lib/log-error";

export async function POST(request: Request) {
  const body = await request.text();
  const signature = request.headers.get("stripe-signature");

  if (!signature) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(
      body,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!,
    );
  } catch (err) {
    return NextResponse.json(
      { error: `Webhook signature verification failed: ${err instanceof Error ? err.message : "unknown"}` },
      { status: 400 },
    );
  }

  const admin = createAdminClient();

  async function syncSubscription(subscription: Stripe.Subscription) {
    const studentId = subscription.metadata?.studentId;
    if (!studentId) return;

    const priceId = subscription.items.data[0]?.price.id;
    const tier = priceId ? tierFromPriceId(priceId) : null;
    const item = subscription.items.data[0];

    const { error } = await admin.from("subscriptions").upsert(
      {
        student_id: studentId,
        stripe_customer_id: subscription.customer as string,
        stripe_subscription_id: subscription.id,
        tier,
        status: subscription.status,
        current_period_start: item
          ? new Date(item.current_period_start * 1000).toISOString()
          : null,
        current_period_end: item
          ? new Date(item.current_period_end * 1000).toISOString()
          : null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "student_id" },
    );
    // Throwing makes the handler answer 500, so Stripe retries the event
    // instead of the student's plan silently going out of date.
    if (error) throw new Error(`subscriptions upsert failed: ${error.message}`);
  }

  // Rewards the referrer with a bonus session the first time their
  // referred friend actually subscribes - tied to a checkout completing
  // (not just signing up) so the reward can't be farmed with fake accounts.
  async function rewardReferrerIfNeeded(studentId: string) {
    const { data: profile } = await admin
      .from("profiles")
      .select("referred_by, referral_reward_granted")
      .eq("id", studentId)
      .maybeSingle();

    if (!profile?.referred_by || profile.referral_reward_granted) return;

    // Stripe can redeliver the same event (retries, timeouts), so the grant
    // itself has to be the atomic gate - claim it with a conditional update
    // before touching the referrer's balance, or two concurrent deliveries
    // could both pass the check above and double-grant the bonus session.
    const { data: claimed } = await admin
      .from("profiles")
      .update({ referral_reward_granted: true })
      .eq("id", studentId)
      .eq("referral_reward_granted", false)
      .select("id")
      .maybeSingle();

    if (!claimed) return;

    const { data: referrer } = await admin
      .from("profiles")
      .select("bonus_sessions")
      .eq("id", profile.referred_by)
      .maybeSingle();

    if (!referrer) return;

    await admin
      .from("profiles")
      .update({ bonus_sessions: referrer.bonus_sessions + 1 })
      .eq("id", profile.referred_by);
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.subscription) {
          const subscription = await getStripe().subscriptions.retrieve(
            session.subscription as string,
          );
          await syncSubscription(subscription);
          const studentId = subscription.metadata?.studentId;
          if (studentId) await rewardReferrerIfNeeded(studentId);
        }
        break;
      }
      case "customer.subscription.updated":
      case "customer.subscription.created": {
        await syncSubscription(event.data.object as Stripe.Subscription);
        break;
      }
      case "customer.subscription.deleted": {
        const subscription = event.data.object as Stripe.Subscription;
        const studentId = subscription.metadata?.studentId;
        if (studentId) {
          await admin
            .from("subscriptions")
            .update({ status: "canceled", updated_at: new Date().toISOString() })
            .eq("student_id", studentId);
        }
        break;
      }
      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice;
        const customerId = typeof invoice.customer === "string" ? invoice.customer : invoice.customer?.id;
        const { data: sub } = customerId
          ? await admin.from("subscriptions").select("student_id").eq("stripe_customer_id", customerId).maybeSingle()
          : { data: null };
        await logError(
          "payments",
          `A payment of £${(invoice.amount_due / 100).toFixed(2)} failed${invoice.customer_email ? ` for ${invoice.customer_email}` : ""}. Stripe will retry and email them.`,
          { detail: { invoice: invoice.id, attempt: invoice.attempt_count }, studentId: sub?.student_id ?? null },
        );
        break;
      }
      default:
        break;
    }
  } catch (err) {
    await logError("billing/webhook", `Couldn't process Stripe event ${event.type}; Stripe will retry`, { detail: err });
    return NextResponse.json({ error: "Webhook handler failed" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
