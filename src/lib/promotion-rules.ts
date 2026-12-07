import { getSupabaseServer } from "@/lib/supabase/server";
import type { PromotionRule } from "@/lib/types";

const fallbackRule: PromotionRule = {
  minimum_amount_minor: Number(process.env.PROMOTION_MINIMUM_MINOR ?? 2500),
  currency: (process.env.PROMOTION_CURRENCY ?? "INR").toUpperCase(),
  duration_days: Number(process.env.PROMOTION_DURATION_DAYS ?? 7),
  enabled: true,
};

export async function getPromotionRule(): Promise<PromotionRule> {
  const supabase = getSupabaseServer();
  if (!supabase) return fallbackRule;
  const { data, error } = await supabase.from("promotion_rules")
    .select("minimum_amount_minor, currency, duration_days, enabled")
    .eq("id", "default").maybeSingle();
  if (error || !data) return fallbackRule;
  return {
    minimum_amount_minor: Number(data.minimum_amount_minor),
    currency: data.currency,
    duration_days: data.duration_days,
    enabled: data.enabled,
  };
}