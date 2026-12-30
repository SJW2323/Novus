import { ProductNav } from "@/components/product-nav";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { createClient } from "@/lib/supabase/server";

// The library is open to everyone (free pages help people find Novus), so it
// sits outside the logged-in area: students see the app's menu, visitors see
// the public site's header and footer.
export default async function ResourcesLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    const { data: profile } = await supabase.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
    return (
      <div className="flex min-h-full flex-1 flex-col">
        <ProductNav isAdmin={profile?.is_admin ?? false} />
        <main className="flex-1 bg-secondary/20">{children}</main>
      </div>
    );
  }

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}
