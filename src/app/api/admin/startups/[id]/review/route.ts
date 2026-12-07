import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAdminContext } from "@/lib/admin-auth";
import { checkRateLimit, hasTrustedOrigin } from "@/lib/security";

const schema = z.object({ status: z.enum(["approved", "rejected", "suspended"]), launch_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), moderation_note: z.string().max(1000).optional() });

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!hasTrustedOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const context = await getAdminContext();
  if (context.error || !context.admin || !context.user) return context.error;
  const rate = await checkRateLimit(request, "admin-review", 60, 3600);
  if (!rate.configured) return NextResponse.json({ error: "Admin service is unavailable." }, { status: 503 });
  if (!rate.allowed) return NextResponse.json({ error: "Action limit reached." }, { status: 429 });
  const { id } = await params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid review action." }, { status: 400 });
  const launchDate = parsed.data.launch_date ?? new Date().toISOString().slice(0, 10);
  const { data, error } = await context.admin.rpc("review_startup", {
    p_startup_id: id, p_status: parsed.data.status, p_launch_date: launchDate,
    p_moderation_note: parsed.data.moderation_note ?? "", p_admin_id: context.user.id,
  });
  if (error || data !== true) return NextResponse.json({ error: "Could not apply the moderation action." }, { status: 500 });
  return NextResponse.json({ ok: true, status: parsed.data.status });
}