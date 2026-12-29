import { createClient } from "@/lib/supabase/server";
import { PricingCards } from "@/components/pricing-cards";
import type { Tier } from "@/lib/stripe";
import { getSiteContent } from "@/lib/site-content";

export default async function PricingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const content = await getSiteContent(supabase);
  const blurbs: Partial<Record<Tier, string>> = {
    bronze: content.pricing_bronze_blurb,
    silver: content.pricing_silver_blurb,
    gold: content.pricing_gold_blurb,
  };

  let currentTier: Tier | null = null;
  if (user) {
    const { data: subscription } = await supabase
      .from("subscriptions")
      .select("tier, status")
      .eq("student_id", user.id)
      .maybeSingle();
    if (subscription?.status === "active" || subscription?.status === "trialing") {
      currentTier = subscription.tier as Tier;
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-6 py-20">
      <div className="max-w-2xl">
        <h1 className="font-heading text-4xl font-semibold text-balance">
          Pick a plan, start talking to Novus.
        </h1>
        <p className="mt-4 text-lg text-muted-foreground text-pretty">
          All plans include the same tutor. Pick how often you want to talk
          each week. Billed monthly, cancel any time.
        </p>
      </div>

      <div className="mt-12">
        <PricingCards isLoggedIn={!!user} currentTier={currentTier} blurbs={blurbs} />
      </div>
    </div>
  );
}
