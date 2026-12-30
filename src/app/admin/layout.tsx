import type { Metadata, Viewport } from "next";
import { redirect } from "next/navigation";
import { getAdminGate } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { AdminMfaGate } from "@/components/admin-mfa-gate";
import { AdminSidebar } from "@/components/admin-sidebar";

export const metadata: Metadata = {
  title: "Novus Admin",
  manifest: "/admin.webmanifest",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Novus Admin", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { themeColor: "#0b0f17" };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const gate = await getAdminGate();
  if (gate.state === "none") redirect("/dashboard");
  if (gate.state !== "ok") return <AdminMfaGate mode={gate.state} email={gate.email} />;

  let openErrors = 0;
  try {
    const { count } = await createAdminClient()
      .from("error_events")
      .select("id", { count: "exact", head: true })
      .eq("resolved", false);
    openErrors = count ?? 0;
  } catch {
    openErrors = 0;
  }

  return (
    <div className="flex min-h-full flex-1 flex-col bg-[#0d121b]">
      <AdminSidebar name={gate.fullName ?? gate.email ?? "Admin"} openErrors={openErrors} />
      <main className="flex-1 lg:pl-60">{children}</main>
    </div>
  );
}
