import { NextResponse, type NextRequest } from "next/server";
import { getAdminContext } from "@/lib/admin-auth";
import { checkRateLimit, hasTrustedOrigin } from "@/lib/security";
import { hasRazorpayCredentials } from "@/lib/supabase/config";

export async function POST(request: NextRequest, { params }: { params: Promise<{ paymentId: string }> }) {
  if (!hasTrustedOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const context = await getAdminContext();
  if (context.error || !context.admin) return context.error;
  const rate = await checkRateLimit(request, "admin-refund", 20, 3600);
  if (!rate.configured) return NextResponse.json({ error: "Admin service is unavailable." }, { status: 503 });
  if (!rate.allowed) return NextResponse.json({ error: "Action limit reached." }, { status: 429 });
  const { paymentId } = await params;
  const { data: payment } = await context.admin.from("payments").select("id, provider, status, provider_payment_id").eq("id", paymentId).maybeSingle();
  if (!payment || payment.provider !== "razorpay" || payment.status !== "captured" || !payment.provider_payment_id) return NextResponse.json({ error: "Only captured Razorpay payments can be refunded through this dashboard." }, { status: 409 });
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret || !hasRazorpayCredentials()) return NextResponse.json({ error: "Razorpay is not configured." }, { status: 503 });
  try {
    const response = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(payment.provider_payment_id)}/refund`, {
      method: "POST",
      headers: {
        authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ notes: { launchorbit_payment_id: payment.id } }),
      cache: "no-store",
    });
    const result = await response.json() as { id?: string; status?: string; error?: { description?: string } };
    if (!response.ok) return NextResponse.json({ error: result.error?.description ?? "Razorpay could not create the refund." }, { status: 502 });
    return NextResponse.json({ ok: true, refund_id: result.id, refund_status: result.status, message: "Leaderboard changes after Razorpay confirms the refund webhook." });
  } catch (error) {
    console.error("Razorpay refund request failed", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "Razorpay refund request failed." }, { status: 502 });
  }
}