import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAdminContext } from "@/lib/admin-auth";
import { checkRateLimit, hasTrustedOrigin } from "@/lib/security";
import { majorToMinor } from "@/lib/currency";

const schema = z.object({ minimum_amount_major: z.string().trim().min(1).max(16).regex(/^\d+(?:\.\d{1,3})?$/), currency: z.string().trim().length(3).regex(/^[A-Za-z]{3}$/), duration_days: z.coerce.number().int().min(1).max(90), enabled: z.boolean() });

export async function PUT(request: NextRequest) {
  if (!hasTrustedOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const context = await getAdminContext();
  if (context.error || !context.admin || !context.user) return context.error;
  const rate = await checkRateLimit(request, "admin-rules", 20, 3600);
  if (!rate.configured) return NextResponse.json({ error: "Admin service is unavailable." }, { status: 503 });
  if (!rate.allowed) return NextResponse.json({ error: "Action limit reached." }, { status: 429 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid promotion rules." }, { status: 400 });
  const currency = parsed.data.currency.toUpperCase();
  let minimum: number;
  try { minimum = majorToMinor(parsed.data.minimum_amount_major, currency); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid currency or amount." }, { status: 400 }); }
  if (minimum > 99_999_999) return NextResponse.json({ error: "Minimum amount must be within Razorpay's supported range." }, { status: 400 });
  const { data: current } = await context.admin.from("promotion_rules").select("currency").eq("id", "default").maybeSingle();
  if (current && current.currency !== currency) {
    const { count } = await context.admin.from("campaigns").select("id", { count: "exact", head: true }).in("status", ["pending", "active"]);
    if ((count ?? 0) > 0) return NextResponse.json({ error: "Wait until active campaigns end before changing the board currency." }, { status: 409 });
  }
  const { error } = await context.admin.from("promotion_rules").update({ minimum_amount_minor: minimum, currency, duration_days: parsed.data.duration_days, enabled: parsed.data.enabled, updated_by: context.user.id, updated_at: new Date().toISOString() }).eq("id", "default");
  if (error) return NextResponse.json({ error: "Could not update promotion rules." }, { status: 500 });
  return NextResponse.json({ ok: true });
}