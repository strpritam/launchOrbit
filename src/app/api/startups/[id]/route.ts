import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseAuth } from "@/lib/supabase/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { checkRateLimit, hasTrustedOrigin } from "@/lib/security";

const startupSchema = z.object({
  name: z.string().trim().min(2).max(80),
  tagline: z.string().trim().min(8).max(140),
  introduction: z.string().trim().min(30).max(3000),
  website_url: z.string().url().max(2048).refine((value) => new URL(value).protocol === "https:"),
  category: z.string().trim().min(2).max(60),
  logo_path: z.string().max(240).nullable().optional(),
  website: z.string().max(0).optional(),
});

type Context = { params: Promise<{ id: string }> };

async function getOwner() {
  const auth = await getSupabaseAuth();
  if (!auth) return { auth: null, user: null, response: NextResponse.json({ error: "Supabase is not configured." }, { status: 503 }) };
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return { auth, user: null, response: NextResponse.json({ error: "Sign in required." }, { status: 401 }) };
  return { auth, user, response: null };
}

export async function GET(request: NextRequest, { params }: Context) {
  const { auth, user, response } = await getOwner();
  if (response || !auth || !user) return response;
  const { id } = await params;
  const { data, error } = await auth.from("startups").select("id, slug, name, tagline, introduction, website_url, logo_path, logo_text, category, accent, created_at, status").eq("id", id).eq("owner_id", user.id).maybeSingle();
  if (error || !data) return NextResponse.json({ error: "Startup not found." }, { status: 404 });
  return NextResponse.json(data);
}

export async function PATCH(request: NextRequest, { params }: Context) {
  if (!hasTrustedOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const { user, response } = await getOwner();
  if (response || !user) return response;
  const rate = await checkRateLimit(request, "startup-edit", 20, 3600);
  if (!rate.configured) return NextResponse.json({ error: "Submission service is temporarily unavailable." }, { status: 503 });
  if (!rate.allowed) return NextResponse.json({ error: "Edit limit reached. Try again later." }, { status: 429 });
  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: "Submission service is not configured." }, { status: 503 });
  const { id } = await params;
  const parsed = startupSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the submitted fields." }, { status: 400 });
  const input = parsed.data;
  if (input.website) return NextResponse.json({ ok: true });
  if (input.logo_path && !input.logo_path.startsWith(`${user.id}/`)) return NextResponse.json({ error: "Invalid logo upload." }, { status: 400 });
  const { data: existing } = await admin.from("startups").select("status").eq("id", id).eq("owner_id", user.id).maybeSingle();
  if (!existing || existing.status === "suspended") return NextResponse.json({ error: "Startup not found or unavailable for editing." }, { status: 404 });
  const { error } = await admin.from("startups").update({
    name: input.name, tagline: input.tagline, introduction: input.introduction,
    website_url: input.website_url, category: input.category, logo_path: input.logo_path ?? null,
    logo_text: [...input.name.trim()][0]?.toUpperCase() ?? "L", status: "pending",
    moderation_note: null, reviewed_by: null, reviewed_at: null, updated_at: new Date().toISOString(),
  }).eq("id", id).eq("owner_id", user.id);
  if (error) return NextResponse.json({ error: "Could not update your startup." }, { status: 500 });
  return NextResponse.json({ id, status: "pending" });
}