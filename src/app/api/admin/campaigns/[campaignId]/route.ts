import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAdminContext } from "@/lib/admin-auth";
import { checkRateLimit, hasTrustedOrigin } from "@/lib/security";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ campaignId: string }> }) {
  if (!hasTrustedOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const context = await getAdminContext();
  if (context.error || !context.admin) return context.error;
  const rate = await checkRateLimit(request, "admin-campaign", 40, 3600);
  if (!rate.configured) return NextResponse.json({ error: "Admin service is unavailable." }, { status: 503 });
  if (!rate.allowed) return NextResponse.json({ error: "Action limit reached." }, { status: 429 });
  const parsed = z.object({ status: z.enum(["active", "paused", "canceled"]) }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid campaign status." }, { status: 400 });
  const { campaignId } = await params;
  const { data: campaign } = await context.admin.from("campaigns").select("id, status, expires_at").eq("id", campaignId).maybeSingle();
  if (!campaign) return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
  if (parsed.data.status === "active" && (!campaign.expires_at || new Date(campaign.expires_at) <= new Date())) return NextResponse.json({ error: "Expired campaigns cannot be reactivated." }, { status: 409 });
  const { error } = await context.admin.from("campaigns").update({ status: parsed.data.status, updated_at: new Date().toISOString() }).eq("id", campaignId);
  if (error) return NextResponse.json({ error: "Could not update campaign." }, { status: 500 });
  return NextResponse.json({ ok: true });
}