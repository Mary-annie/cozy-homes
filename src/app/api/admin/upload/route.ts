import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/server/auth";
import { DATA_DIR } from "@/lib/server/store";

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX = 6 * 1024 * 1024;

/** POST multipart/form-data with field "file" → { url } */
export async function POST(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file received." }, { status: 400 });
  const ext = TYPES[file.type];
  if (!ext) return NextResponse.json({ error: "Use a JPG, PNG or WebP photo." }, { status: 400 });
  if (file.size > MAX) return NextResponse.json({ error: "Photos must be under 6 MB." }, { status: 400 });

  const buf = Buffer.from(await file.arrayBuffer());
  // check the file really is the image type it claims to be
  const sig = buf.subarray(0, 12);
  const ok =
    (ext === "jpg" && sig[0] === 0xff && sig[1] === 0xd8) ||
    (ext === "png" && sig.toString("hex", 0, 4) === "89504e47") ||
    (ext === "webp" && sig.toString("ascii", 0, 4) === "RIFF" && sig.toString("ascii", 8, 12) === "WEBP");
  if (!ok) return NextResponse.json({ error: "That file doesn't look like a photo." }, { status: 400 });

  const dir = path.join(DATA_DIR, "uploads");
  await mkdir(dir, { recursive: true });
  const name = `${Date.now().toString(36)}-${randomBytes(6).toString("hex")}.${ext}`;
  await writeFile(path.join(dir, name), buf);
  return NextResponse.json({ url: `/api/media/${name}` });
}
