import { NextResponse, type NextRequest } from "next/server";
import { authDisabled, requireAdmin } from "@/lib/server/auth";
import { expireStaleHolds } from "@/lib/server/booking";
import { readStore } from "@/lib/server/store";

/**
 * GET /api/admin/data            → { revision, data }
 * GET /api/admin/data?rev=12     → { revision, changed:false } when nothing changed (cheap polling)
 */
export async function GET(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  await expireStaleHolds();
  const { revision, data, meta } = await readStore();
  const rev = Number(req.nextUrl.searchParams.get("rev"));
  if (rev && rev === revision) return NextResponse.json({ revision, changed: false });
  return NextResponse.json({
    revision,
    changed: true,
    data,
    demo: meta.seeded === "demo" || meta.seeded === "demo-edited",
    authOpen: authDisabled(),
  });
}
