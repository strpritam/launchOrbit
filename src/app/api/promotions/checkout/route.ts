import Razorpay from "razorpay";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseAuth } from "@/lib/supabase/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { checkRateLimit, hasTrustedOrigin } from "@/lib/security";
import { formatCurrency, majorToMinor } from "@/lib/currency";
import { hasRazorpayCredentials } from "@/lib/supabase/config";

const checkoutSchema = z.object({
  startup_id: z.string().uuid(),
  amount_major: z.string().trim().min(1).max(16).regex(/^\d+(?:\.\d{1,3})?$/),
});

export async function POST(request: NextRequest) {
  if (!hasTrustedOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const auth = await getSupabaseAuth();
  if (!auth) return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in to start a campaign." }, { status: 401 });
  const rate = await checkRateLimit(request, "promotion-checkout", 8, 3600);
  if (!rate.configured) return NextResponse.json({ error: "Checkout is temporarily unavailable." }, { status: 503 });
  if (!rate.allowed) return NextResponse.json({ error: "Checkout limit reached. Try again later." }, { status: 429 });
  const parsed = checkoutSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Choose a valid startup and promotion amount." }, { status: 400 });
  const admin = getSupabaseAdmin();
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (!admin || !keyId || !keySecret || !hasRazorpayCredentials() || !siteUrl) return NextResponse.json({ error: "Payments are not configured yet." }, { status: 503 });
  try { new URL(siteUrl); } catch { return NextResponse.json({ error: "Site URL configuration is invalid." }, { status: 503 }); }

  const { data: rule } = await admin.from("promotion_rules").select("minimum_amount_minor, currency, duration_days, enabled").eq("id", "default").maybeSingle();
  if (!rule?.enabled) return NextResponse.json({ error: "Promotions are temporarily unavailable." }, { status: 503 });
  let amountMinor: number;
  try { amountMinor = majorToMinor(parsed.data.amount_major, rule.currency); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid amount." }, { status: 400 }); }
  if (amountMinor < Number(rule.minimum_amount_minor)) return NextResponse.json({ error: `The minimum promotion amount is ${formatCurrency(Number(rule.minimum_amount_minor), rule.currency)}.` }, { status: 400 });
  const { data: startup } = await admin.from("startups").select("id, name").eq("id", parsed.data.startup_id).eq("owner_id", user.id).eq("status", "approved").maybeSingle();
  if (!startup) return NextResponse.json({ error: "Only your approved startups can be promoted." }, { status: 404 });

  const { error: expirationError } = await admin.rpc("expire_campaigns");
  if (expirationError) return NextResponse.json({ error: "Campaign service is temporarily unavailable." }, { status: 503 });
  const { data: existingCampaign } = await admin.from("campaigns").select("id, status, expires_at").eq("startup_id", startup.id).eq("owner_id", user.id).in("status", ["pending", "active"]).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (existingCampaign?.status === "active" && existingCampaign.expires_at && new Date(existingCampaign.expires_at).getTime() < Date.now() + 45 * 60_000) {
    return NextResponse.json({ error: "This campaign is near expiry. Start a new campaign after it ends." }, { status: 409 });
  }
  let campaignId = existingCampaign?.id;
  let createdCampaign = false;
  if (!campaignId) {
    const { data: campaign, error } = await admin.from("campaigns").insert({ startup_id: startup.id, owner_id: user.id, status: "pending", currency: rule.currency, duration_days: rule.duration_days }).select("id").single();
    if (error || !campaign) return NextResponse.json({ error: "Could not start a campaign." }, { status: 500 });
    campaignId = campaign.id;
    createdCampaign = true;
  }

  const { data: payment, error: paymentError } = await admin.from("payments").insert({
    campaign_id: campaignId, owner_id: user.id, provider: "razorpay", status: "pending", amount_minor: amountMinor,
    captured_minor: 0, currency: rule.currency, eligible: false,
  }).select("id").single();
  if (paymentError || !payment) {
    if (createdCampaign) await admin.from("campaigns").update({ status: "canceled" }).eq("id", campaignId);
    return NextResponse.json({ error: "Could not prepare your payment." }, { status: 500 });
  }

  const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
  try {
    const order = await razorpay.orders.create({
      amount: amountMinor,
      currency: rule.currency.toUpperCase(),
      receipt: payment.id.replaceAll("-", "").slice(0, 40),
      notes: { launchorbit_payment_id: payment.id, launchorbit_campaign_id: campaignId, launchorbit_owner_id: user.id },
    });
    const { error: updateError } = await admin.from("payments").update({ provider_order_id: order.id }).eq("id", payment.id);
    if (updateError) throw new Error("Could not save the Razorpay order.");
    return NextResponse.json({
      key_id: keyId,
      order: { id: order.id, amount: order.amount, currency: order.currency },
      payment_id: payment.id,
      startup_name: startup.name,
      prefill: { email: user.email ?? "" },
    });
  } catch (error) {
    console.error("Razorpay order creation failed", error instanceof Error ? error.message : "unknown error");
    await admin.from("payments").update({ status: "failed" }).eq("id", payment.id);
    if (createdCampaign) await admin.from("campaigns").update({ status: "canceled" }).eq("id", campaignId);
    return NextResponse.json({ error: "Could not start secure checkout. No payment has been added." }, { status: 502 });
  }
}