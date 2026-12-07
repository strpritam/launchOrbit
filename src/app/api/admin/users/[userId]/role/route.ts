import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAdminContext } from "@/lib/admin-auth";
import { checkRateLimit, hasTrustedOrigin } from "@/lib/security";

export async function PUT(request: NextRequest, { params }: { params: Promise<{ userId: string }> }) {
  if (!hasTrustedOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const context = await getAdminContext();
  if (context.error || !context.admin || !context.user) return context.error;
  const rate = await checkRateLimit(request, "admin-role", 30, 3600);
  if (!rate.configured) return NextResponse.json({ error: "Admin service is unavailable." }, { status: 503 });
  if (!rate.allowed) return NextResponse.json({ error: "Action limit reached." }, { status: 429 });
  const parsed = z.object({ role: z.enum(["founder", "admin"]) }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid role." }, { status: 400 });
  const { userId } = await params;
  if (context.user.id === userId && parsed.data.role === "founder") {
    const { count } = await context.admin.from("profiles").select("id", { count: "exact", head: true }).eq("role", "admin");
    if ((count ?? 0) < 2) return NextResponse.json({ error: "Promote another administrator before removing your own access." }, { status: 409 });
  }
  const { error } = await context.admin.from("profiles").update({ role: parsed.data.role, updated_at: new Date().toISOString() }).eq("id", userId);
  if (error) return NextResponse.json({ error: "Could not update user role." }, { status: 500 });
  return NextResponse.json({ ok: true });
}