import { createHmac, timingSafeEqual } from "node:crypto";
import Razorpay from "razorpay";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseAuth } from "@/lib/supabase/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { checkRateLimit, hasTrustedOrigin } from "@/lib/security";
import { hasRazorpayCredentials } from "@/lib/supabase/config";

const schema = z.object({
  razorpay_order_id: z.string().regex(/^order_[A-Za-z0-9]+$/),
  razorpay_payment_id: z.string().regex(/^pay_[A-Za-z0-9]+$/),
  razorpay_signature: z.string().regex(/^[a-f0-9]{64}$/i),
});

function signaturesMatch(orderId: string, paymentId: string, signature: string, secret: string) {
  const expected = createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest();
  let received: Buffer;
  try { received = Buffer.from(signature, "hex"); } catch { return false; }
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export async function POST(request: NextRequest) {
  if (!hasTrustedOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const auth = await getSupabaseAuth();
  if (!auth) return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const rate = await checkRateLimit(request, "promotion-verify", 20, 3600);
  if (!rate.configured) return NextResponse.json({ error: "Payment verification is unavailable." }, { status: 503 });
  if (!rate.allowed) return NextResponse.json({ error: "Verification limit reached." }, { status: 429 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid Razorpay payment response." }, { status: 400 });
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  const admin = getSupabaseAdmin();
  if (!keyId || !keySecret || !hasRazorpayCredentials() || !admin) return NextResponse.json({ error: "Payment verification is not configured." }, { status: 503 });
  const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = parsed.data;
  if (!signaturesMatch(orderId, paymentId, signature, keySecret)) return NextResponse.json({ error: "Razorpay signature is invalid." }, { status: 400 });

  const { data: localPayment } = await admin.from("payments")
    .select("id, campaign_id, owner_id, amount_minor, currency, status, provider_order_id")
    .eq("provider_order_id", orderId).eq("owner_id", user.id).maybeSingle();
  if (!localPayment || localPayment.provider_order_id !== orderId || ["refunded", "disputed"].includes(localPayment.status)) {
    return NextResponse.json({ error: "Payment order not found or no longer eligible." }, { status: 404 });
  }

  try {
    const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
    const providerPayment = await razorpay.payments.fetch(paymentId) as unknown as {
      id: string; order_id: string; amount: number; amount_captured: number; currency: string;
      status: string; captured: boolean; created_at: number; amount_refunded?: number;
    };
    if (providerPayment.order_id !== orderId || providerPayment.status !== "captured" || !providerPayment.captured
      || Number(providerPayment.amount) !== Number(localPayment.amount_minor)
      || Number(providerPayment.amount_captured) !== Number(localPayment.amount_minor)
      || providerPayment.currency.toUpperCase() !== localPayment.currency
      || Number(providerPayment.amount_refunded ?? 0) > 0) {
      return NextResponse.json({ error: "Razorpay has not confirmed an exact captured payment for this order." }, { status: 409 });
    }
    const { data: eligible, error } = await admin.rpc("record_razorpay_capture", {
      p_payment_id: localPayment.id,
      p_provider_order_id: orderId,
      p_provider_payment_id: paymentId,
      p_captured_minor: providerPayment.amount_captured,
      p_currency: providerPayment.currency.toUpperCase(),
      p_captured_at: new Date(providerPayment.created_at * 1000).toISOString(),
    });
    if (error) throw error;
    return NextResponse.json({ verified: true, eligible: eligible === true });
  } catch (error) {
    console.error("Razorpay payment verification failed", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "Could not verify the payment with Razorpay." }, { status: 502 });
  }
}