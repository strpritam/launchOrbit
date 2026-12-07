"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, LoaderCircle } from "lucide-react";
import type { PromotionRule } from "@/lib/types";
import { minorToMajorString } from "@/lib/currency";

type RazorpayResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayOptions = {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill: { email: string };
  theme: { color: string };
  handler: (response: RazorpayResponse) => void;
  modal: { ondismiss: () => void };
};
type RazorpayInstance = { open: () => void; on: (event: string, handler: (event: { error?: { description?: string } }) => void) => void };
type RazorpayConstructor = new (options: RazorpayOptions) => RazorpayInstance;

declare global {
  interface Window { Razorpay?: RazorpayConstructor }
}

function loadRazorpayCheckout() {
  return new Promise<void>((resolve, reject) => {
    if (window.Razorpay) { resolve(); return; }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Could not load Razorpay Checkout."));
    document.body.appendChild(script);
  });
}

export function PromotionCheckoutForm({ startupId, rule }: { startupId: string; rule: PromotionRule }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    const formData = new FormData(event.currentTarget);
    const response = await fetch("/api/promotions/checkout", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ startup_id: startupId, amount_major: String(formData.get("amount_major")) }),
    });
    const result = await response.json();
    if (!response.ok || !result.order?.id || !result.key_id) {
      setLoading(false);
      setError(result.error ?? "Could not start checkout.");
      return;
    }
    try {
      await loadRazorpayCheckout();
      if (!window.Razorpay) throw new Error("Razorpay Checkout did not initialize.");
      const checkout = new window.Razorpay({
        key: result.key_id,
        amount: result.order.amount,
        currency: result.order.currency,
        name: "LaunchOrbit",
        description: `${result.startup_name} sponsored placement`,
        order_id: result.order.id,
        prefill: result.prefill,
        theme: { color: "#83e0bb" },
        handler: async (paymentResponse) => {
          setMessage("Verifying payment with Razorpay…");
          const verification = await fetch("/api/promotions/verify", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(paymentResponse),
          });
          const verificationResult = await verification.json();
          setLoading(false);
          if (!verification.ok) {
            setError(verificationResult.error ?? "Payment verification is still pending. Check your dashboard shortly.");
            setMessage("");
            return;
          }
          setMessage(verificationResult.eligible
            ? "Payment verified. Your campaign is live."
            : "Payment verified. This payment is recorded but is not eligible for the current campaign ranking.");
          router.refresh();
        },
        modal: { ondismiss: () => setLoading(false) },
      });
      checkout.on("payment.failed", (failure) => {
        setLoading(false);
        setError(failure.error?.description ?? "Razorpay could not complete this payment. You can try again.");
      });
      checkout.open();
    } catch (checkoutError) {
      setLoading(false);
      setError(checkoutError instanceof Error ? checkoutError.message : "Could not open Razorpay Checkout.");
    }
  }

  return <form onSubmit={submit}>
    <div className="section-kicker">Start a sponsored campaign</div>
    <p className="field-hint" style={{ margin: "8px 0 15px" }}>Choose your promotion amount. Only successful captured payments will count toward your rank.</p>
    <div style={{ display: "flex", alignItems: "end", gap: 10, flexWrap: "wrap" }}>
      <label className="field" style={{ flex: "1 1 155px" }}>Amount ({rule.currency})<input name="amount_major" type="number" min={minorToMajorString(rule.minimum_amount_minor, rule.currency)} step={minorToMajorString(1, rule.currency)} defaultValue={minorToMajorString(rule.minimum_amount_minor, rule.currency)} required /></label>
      <button className="button-primary" type="submit" disabled={loading || !rule.enabled}>{loading ? <LoaderCircle size={14} /> : null}Pay securely with Razorpay <ArrowRight size={13} /></button>
    </div>
    {error && <div className="form-error" role="alert" style={{ marginTop: 10 }}>{error}</div>}
    {message && <div className="form-success" role="status" style={{ marginTop: 10 }}>{message}</div>}
  </form>;
}