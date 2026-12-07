import { NextResponse, type NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { getSupabaseAuth } from "@/lib/supabase/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { checkRateLimit, hasTrustedOrigin } from "@/lib/security";

export const runtime = "nodejs";
const maxBytes = 2 * 1024 * 1024;

function imageType(bytes: Uint8Array) {
  if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return { mime: "image/png", extension: "png" };
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { mime: "image/jpeg", extension: "jpg" };
  if (bytes.length > 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return { mime: "image/webp", extension: "webp" };
  return null;
}

export async function POST(request: NextRequest) {
  if (!hasTrustedOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const auth = await getSupabaseAuth();
  if (!auth) return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in before uploading a logo." }, { status: 401 });
  const rate = await checkRateLimit(request, "startup-logo", 12, 3600);
  if (!rate.configured) return NextResponse.json({ error: "Upload service is temporarily unavailable." }, { status: 503 });
  if (!rate.allowed) return NextResponse.json({ error: "Upload limit reached. Try again later." }, { status: 429 });
  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size < 1 || file.size > maxBytes) return NextResponse.json({ error: "Choose an image under 2 MB." }, { status: 400 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = imageType(bytes);
  if (!type || file.type !== type.mime) return NextResponse.json({ error: "Use a valid PNG, JPG, or WebP image." }, { status: 400 });
  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: "Upload service is not configured." }, { status: 503 });
  const path = `${user.id}/${randomUUID()}.${type.extension}`;
  const { error } = await admin.storage.from("startup-logos").upload(path, bytes, { contentType: type.mime, upsert: false, cacheControl: "31536000" });
  if (error) {
    console.error("Startup logo upload failed", error.message);
    return NextResponse.json({ error: "Could not upload the logo." }, { status: 500 });
  }
  return NextResponse.json({ logo_path: path }, { status: 201 });
}