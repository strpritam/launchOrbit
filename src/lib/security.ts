import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export async function checkRateLimit(request: NextRequest, action: string, limit: number, windowSeconds: number) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { allowed: false, configured: false };
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const address = request.headers.get("x-real-ip") ?? forwarded ?? "unknown";
  const fingerprint = createHash("sha256").update(`${action}:${address}`).digest("hex");
  const { data, error } = await supabase.rpc("consume_rate_limit", {
    p_fingerprint: fingerprint,
    p_action: action,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) {
    console.error("Rate limit check failed", error.message);
    return { allowed: false, configured: false };
  }
  return { allowed: data === true, configured: true };
}

export function hasTrustedOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin || !process.env.NEXT_PUBLIC_SITE_URL) return false;
  try {
    const expected = new URL(process.env.NEXT_PUBLIC_SITE_URL).origin;
    return new URL(origin).origin === expected;
  } catch {
    return false;
  }
}