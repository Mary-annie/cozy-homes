import { NextResponse, type NextRequest } from "next/server";
import { isAdmin, isCrossSiteWrite } from "@/lib/server/auth";

/**
 * Keeps the owner portal private. The public website, its booking API and
 * payment callbacks stay open; everything under /admin and the admin APIs
 * requires the owner to be logged in. Changes sent from another website
 * (cross-site request forgery) are refused, including the login itself.
 */
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/api/") && isCrossSiteWrite(req)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  if (pathname === "/admin/login" || pathname.startsWith("/api/admin/login")) return NextResponse.next();
  if (isAdmin(req)) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const url = new URL("/admin/login", req.url);
  if (pathname !== "/admin") url.searchParams.set("next", pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/admin", "/admin/:path*", "/api/admin/:path*", "/api/gmail/:path*"],
};
