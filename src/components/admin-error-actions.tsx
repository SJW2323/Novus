"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function ResolveButton({ id, all }: { id?: string; all?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      size="sm"
      variant={all ? "outline" : "ghost"}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await fetch("/api/admin/errors", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(all ? { all: true } : { id }),
        });
        setBusy(false);
        router.refresh();
      }}
    >
      {all ? "Mark all as dealt with" : "Dealt with"}
    </Button>
  );
}
