import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { checkRateLimit, hasTrustedOrigin } from "@/lib/security";

const schema = z.object({
  event_id: z.string().uuid(),
  startup_id: z.string().uuid(),
  event_type: z.enum(["product_view", "outbound_click"]),
});

export async function POST(request: NextRequest) {
  if (!hasTrustedOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const rate = await checkRateLimit(request, "startup-analytics", 120, 60);
  if (!rate.configured) return NextResponse.json({ error: "Analytics are unavailable." }, { status: 503 });
  if (!rate.allowed) return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid event." }, { status: 400 });
  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: "Analytics are unavailable." }, { status: 503 });
  const { data: startup } = await admin.from("startups").select("id").eq("id", parsed.data.startup_id).eq("status", "approved").maybeSingle();
  if (!startup) return NextResponse.json({ error: "Startup not found." }, { status: 404 });
  const { error } = await admin.from("startup_events").upsert(parsed.data, { onConflict: "event_id", ignoreDuplicates: true });
  if (error) return NextResponse.json({ error: "Could not record event." }, { status: 500 });
  return NextResponse.json({ ok: true }, { status: 202 });
}