"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Tier } from "@/lib/stripe";

const TIER_COPY: Record<
  Tier,
  { label: string; price: number; blurb: string; features: string[]; featured?: boolean }
> = {
  bronze: {
    label: "Bronze",
    price: 20,
    blurb: "A weekly check-in to keep you on track.",
    features: ["Live diagrams as Novus explains", "A quick quiz after every call", "Quizzes on any topic"],
  },
  silver: {
    label: "Silver",
    price: 40,
    blurb: "Steady, regular tutoring through the term.",
    features: ["Everything in Bronze", "Flashcards from your latest call", "Smart review of what's due"],
    featured: true,
  },
  gold: {
    label: "Gold",
    price: 60,
    blurb: "The most time with Novus: longer calls, most days.",
    features: ["Everything in Silver", "Flashcards from every call", "Practice papers built on your weak spots"],
  },
};

export function PricingCards({
  isLoggedIn,
  currentTier,
  blurbs,
  minutes,
}: {
  isLoggedIn: boolean;
  currentTier: Tier | null;
  blurbs?: Partial<Record<Tier, string>>;
  minutes: Record<Tier, { weekly: number; daily: number | null }>;
}) {
  const router = useRouter();
  const [loadingTier, setLoadingTier] = useState<Tier | null>(null);

  async function handleSelect(tier: Tier) {
    if (!isLoggedIn) {
      router.push("/signup");
      return;
    }

    setLoadingTier(tier);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tier }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (data.url) {
        window.location.href = data.url;
      }
    } finally {
      setLoadingTier(null);
    }
  }

  return (
    <div className="grid gap-6 sm:grid-cols-3">
      {(Object.keys(TIER_COPY) as Tier[]).map((tier) => {
        const copy = TIER_COPY[tier];
        const isCurrent = currentTier === tier;
        return (
          <Card
            key={tier}
            className={cn(
              "flex flex-col border-border/70 p-6",
              copy.featured && "border-primary/60 ring-1 ring-primary/30",
            )}
          >
            <h2 className="font-heading text-xl font-semibold">{copy.label}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {blurbs?.[tier] ?? copy.blurb}
            </p>
            <p className="mt-6 text-3xl font-semibold">
              £{copy.price}
              <span className="text-base font-normal text-muted-foreground">
                /month
              </span>
            </p>
            <p className="mt-2 text-sm font-medium">
              {minutes[tier].weekly} minutes with Novus a week
              {minutes[tier].daily ? ` (up to ${minutes[tier].daily} a day)` : ""}
            </p>
            <ul className="mt-4 mb-8 flex-1 space-y-2 text-sm text-muted-foreground">
              {copy.features.map((feature) => (
                <li key={feature} className="flex gap-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                  {feature}
                </li>
              ))}
            </ul>

            <Button
              size="lg"
              className="mt-auto"
              variant={copy.featured ? "default" : "outline"}
              disabled={loadingTier !== null || isCurrent}
              onClick={() => handleSelect(tier)}
            >
              {isCurrent
                ? "Current plan"
                : loadingTier === tier
                  ? "Redirecting…"
                  : isLoggedIn
                    ? "Choose plan"
                    : "Sign up to subscribe"}
            </Button>
          </Card>
        );
      })}
    </div>
  );
}
