import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { checkRateLimit, hasTrustedOrigin } from "@/lib/security";

const subscriptionSchema = z.object({ email: z.string().trim().email().max(254), website: z.string().max(0).optional() });

export async function POST(request: NextRequest) {
  if (!hasTrustedOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const rate = await checkRateLimit(request, "newsletter", 5, 3600);
  if (!rate.configured) return NextResponse.json({ error: "Subscription service is unavailable." }, { status: 503 });
  if (!rate.allowed) return NextResponse.json({ error: "Please try again later." }, { status: 429 });
  const parsed = subscriptionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  if (parsed.data.website) return NextResponse.json({ ok: true });
  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: "Subscription service is unavailable." }, { status: 503 });
  const { error } = await admin.from("newsletter_subscribers").upsert({ email: parsed.data.email.toLowerCase(), unsubscribed_at: null }, { onConflict: "email" });
  if (error) return NextResponse.json({ error: "Could not subscribe right now." }, { status: 500 });
  return NextResponse.json({ ok: true }, { status: 201 });
}