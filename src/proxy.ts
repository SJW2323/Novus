import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED_PREFIXES = ["/dashboard", "/tutor", "/profile", "/flashcards", "/quizzes", "/past-papers", "/admin"];

// Paths that work the same on admin.novustutor.com as on the main site.
const ADMIN_HOST_PASSTHROUGH = ["/admin", "/api", "/login", "/auth", "/forgot-password", "/reset-password", "/_next", "/icon", "/apple-icon"];

// admin.novustutor.com shows the back office: "/" is the admin home and
// "/customers" is /admin/customers. Everything else is the normal site.
function adminHostRewrite(request: NextRequest) {
  const host = (request.headers.get("host") ?? "").toLowerCase();
  if (!host.startsWith("admin.")) return null;
  const { pathname } = request.nextUrl;
  if (ADMIN_HOST_PASSTHROUGH.some((p) => pathname === p || pathname.startsWith(`${p}/`) || pathname.startsWith(`${p}.`))) {
    return null;
  }
  const url = request.nextUrl.clone();
  url.pathname = pathname === "/" ? "/admin" : `/admin${pathname}`;
  return url;
}

export async function proxy(request: NextRequest) {
  const adminUrl = adminHostRewrite(request);
  const pathname = adminUrl?.pathname ?? request.nextUrl.pathname;
  const nextResponse = () => (adminUrl ? NextResponse.rewrite(adminUrl, { request }) : NextResponse.next({ request }));
  let response = nextResponse();

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = nextResponse();
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isProtected = PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  if (isProtected && !user) {
    const redirectUrl = new URL("/login", request.url);
    redirectUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(redirectUrl);
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
