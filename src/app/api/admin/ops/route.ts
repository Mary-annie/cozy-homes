import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/server/auth";
import { applyOps, isValidOp, readStore } from "@/lib/server/store";

/** POST { ops: Op[] } — applies portal edits atomically, in order. */
export async function POST(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const body = (await req.json().catch(() => null)) as { ops?: unknown[] } | null;
  const ops = body?.ops;
  if (!Array.isArray(ops) || !ops.length || ops.length > 500 || !ops.every(isValidOp)) {
    return NextResponse.json({ error: "invalid-ops" }, { status: 400 });
  }
  await applyOps(ops);
  const { revision } = await readStore();
  return NextResponse.json({ ok: true, revision });
}
