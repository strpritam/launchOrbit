import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

const paymentSchema = z.object({
  id: z.string().regex(/^pay_[A-Za-z0-9]+$/),
  order_id: z.string().regex(/^order_[A-Za-z0-9]+$/),
  amount: z.number().int().positive(),
  amount_captured: z.number().int().nonnegative().optional(),
  amount_refunded: z.number().int().nonnegative().optional(),
  currency: z.string().length(3),
  status: z.string(),
  captured: z.boolean(),
  created_at: z.number().int().positive(),
  notes: z.unknown().optional(),
});

function verifyWebhookSignature(body: string, receivedSignature: string, secret: string) {
  if (!/^[a-f0-9]{64}$/i.test(receivedSignature)) return false;
  const expected = createHmac("sha256", secret).update(body).digest();
  const received = Buffer.from(receivedSignature, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export async function POST(request: NextRequest) {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  const admin = getSupabaseAdmin();
  const signature = request.headers.get("x-razorpay-signature");
  const eventId = request.headers.get("x-razorpay-event-id");
  if (!webhookSecret || /replace_me|your-razorpay/i.test(webhookSecret) || !admin) return NextResponse.json({ error: "Webhook is not configured." }, { status: 503 });
  if (!signature) return NextResponse.json({ error: "Missing Razorpay signature." }, { status: 400 });
  const rawBody = await request.text();
  if (!verifyWebhookSignature(rawBody, signature, webhookSecret)) return NextResponse.json({ error: "Invalid webhook signature." }, { status: 400 });

  let event: { event?: string; payload?: Record<string, { entity?: Record<string, unknown> }> };
  try { event = JSON.parse(rawBody); }
  catch { return NextResponse.json({ error: "Invalid webhook payload." }, { status: 400 }); }
  if (!event.event || !eventId || eventId.length > 200) return NextResponse.json({ error: "Missing Razorpay event metadata." }, { status: 400 });
  const { data: alreadyProcessed } = await admin.from("razorpay_webhook_events").select("event_id").eq("event_id", eventId).maybeSingle();
  if (alreadyProcessed) return NextResponse.json({ received: true, duplicate: true });

  try {
    if (event.event === "payment.captured") {
      const parsedPayment = paymentSchema.safeParse(event.payload?.payment?.entity);
      if (!parsedPayment.success) throw new Error("Invalid payment.captured entity.");
      const providerPayment = parsedPayment.data;
      if (providerPayment.status !== "captured" || !providerPayment.captured
        || Number(providerPayment.amount_captured ?? providerPayment.amount) !== providerPayment.amount
        || Number(providerPayment.amount_refunded ?? 0) > 0) {
        return NextResponse.json({ received: true });
      }
      const { data: localPayment } = await admin.from("payments").select("id, owner_id, amount_minor, currency, status, provider_order_id")
        .eq("provider_order_id", providerPayment.order_id).maybeSingle();
      if (!localPayment || localPayment.provider_order_id !== providerPayment.order_id
        || Number(localPayment.amount_minor) !== providerPayment.amount
        || localPayment.currency !== providerPayment.currency.toUpperCase()) {
        console.error("Razorpay captured payment did not match a local order", { eventId, orderId: providerPayment.order_id });
        return NextResponse.json({ received: true });
      }
      const notes = providerPayment.notes && typeof providerPayment.notes === "object" && !Array.isArray(providerPayment.notes)
        ? providerPayment.notes as Record<string, unknown> : {};
      if ((notes.launchorbit_payment_id && notes.launchorbit_payment_id !== localPayment.id)
        || (notes.launchorbit_owner_id && notes.launchorbit_owner_id !== localPayment.owner_id)) {
        console.error("Razorpay payment notes failed ownership check", { eventId, orderId: providerPayment.order_id });
        return NextResponse.json({ received: true });
      }
      const { error } = await admin.rpc("record_razorpay_capture", {
        p_payment_id: localPayment.id,
        p_provider_order_id: providerPayment.order_id,
        p_provider_payment_id: providerPayment.id,
        p_captured_minor: providerPayment.amount,
        p_currency: providerPayment.currency.toUpperCase(),
        p_captured_at: new Date(providerPayment.created_at * 1000).toISOString(),
      });
      if (error) throw error;
    } else if (event.event === "payment.failed") {
      const parsedPayment = paymentSchema.safeParse(event.payload?.payment?.entity);
      if (parsedPayment.success) {
        const providerPayment = parsedPayment.data;
        const { data: localPayment } = await admin.from("payments").select("id, status").eq("provider_order_id", providerPayment.order_id).maybeSingle();
        if (localPayment && localPayment.status !== "captured") {
          await admin.from("payments").update({ provider_payment_id: providerPayment.id, status: "failed", eligible: false, updated_at: new Date().toISOString() }).eq("id", localPayment.id).not("status", "in", "(captured,refunded,disputed)");
        }
      }
    } else if (event.event === "refund.processed") {
      const refund = event.payload?.refund?.entity;
      const paymentId = typeof refund?.payment_id === "string" ? refund.payment_id : null;
      const refundStatus = typeof refund?.status === "string" ? refund.status : null;
      if (paymentId && refundStatus === "processed") {
        const { error } = await admin.from("payments").update({ status: "refunded", eligible: false, refunded_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("provider_payment_id", paymentId);
        if (error) throw error;
      }
    } else if (event.event.startsWith("payment.dispute.")) {
      const dispute = event.payload?.["payment.dispute"]?.entity ?? event.payload?.dispute?.entity;
      const paymentId = typeof dispute?.payment_id === "string" ? dispute.payment_id : null;
      if (paymentId) {
        const { error } = await admin.from("payments").update({ status: "disputed", eligible: false, disputed_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("provider_payment_id", paymentId);
        if (error) throw error;
      }
    }
    const { error: eventError } = await admin.from("razorpay_webhook_events").upsert({ event_id: eventId, event_type: event.event }, { onConflict: "event_id", ignoreDuplicates: true });
    if (eventError) throw eventError;
  } catch (error) {
    console.error("Razorpay webhook processing failed", { eventId, error: error instanceof Error ? error.message : "unknown error" });
    return NextResponse.json({ error: "Webhook processing failed." }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}