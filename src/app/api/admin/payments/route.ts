import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/server/auth";
import { confirmManualPayment, rejectManualPayment } from "@/lib/server/booking";
import { readStore } from "@/lib/server/store";

/** POST { bookingId, action: "paid" | "not-received" } — owner confirms or rejects a Lipa Namba / bank payment. */
export async function POST(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const body = (await req.json().catch(() => ({}))) as { bookingId?: string; action?: string };
  const id = String(body.bookingId ?? "");
  const r =
    body.action === "paid" ? await confirmManualPayment(id) : body.action === "not-received" ? await rejectManualPayment(id) : { error: "Unknown action." };
  if ("error" in r && r.error) return NextResponse.json({ error: r.error }, { status: 400 });
  const { revision } = await readStore();
  return NextResponse.json({ ok: true, revision });
}
