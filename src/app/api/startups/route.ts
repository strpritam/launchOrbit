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

function makeSlug(value: string) {
  const stem = value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 58) || "startup";
  return `${stem}-${crypto.randomUUID().slice(0, 8)}`;
}

export async function POST(request: NextRequest) {
  if (!hasTrustedOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const auth = await getSupabaseAuth();
  if (!auth) return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in to submit a startup." }, { status: 401 });
  const rate = await checkRateLimit(request, "startup-submit", 5, 3600);
  if (!rate.configured) return NextResponse.json({ error: "Submission service is temporarily unavailable." }, { status: 503 });
  if (!rate.allowed) return NextResponse.json({ error: "Submission limit reached. Try again later." }, { status: 429 });
  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: "Submission service is not configured." }, { status: 503 });
  const parsed = startupSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the submitted fields." }, { status: 400 });
  const input = parsed.data;
  if (input.website) return NextResponse.json({ ok: true });
  if (input.logo_path && !input.logo_path.startsWith(`${user.id}/`)) return NextResponse.json({ error: "Invalid logo upload." }, { status: 400 });

  const { data, error } = await admin.from("startups").insert({
    owner_id: user.id,
    slug: makeSlug(input.name),
    name: input.name,
    tagline: input.tagline,
    introduction: input.introduction,
    website_url: input.website_url,
    category: input.category,
    logo_path: input.logo_path ?? null,
    logo_text: [...input.name.trim()][0]?.toUpperCase() ?? "L",
    status: "pending",
  }).select("id, slug").single();
  if (error || !data) {
    console.error("Startup submission failed", error?.message);
    return NextResponse.json({ error: error?.code === "23505" ? "A product with that address already exists." : "Could not save your startup." }, { status: 500 });
  }
  return NextResponse.json({ id: data.id, slug: data.slug, status: "pending" }, { status: 201 });
}