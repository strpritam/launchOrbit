import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BadgeCheck, ShieldCheck } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { getPromotionRule } from "@/lib/promotion-rules";
import { formatCurrency } from "@/lib/currency";

export const metadata: Metadata = { title: "Promotion pricing", description: "Learn how LaunchOrbit sponsored startup placements work." };
export const dynamic = "force-dynamic";

export default async function PricingPage() {
  const rule = await getPromotionRule();
  const floor = formatCurrency(rule.minimum_amount_minor, rule.currency);
  return <div className="site-frame"><SiteHeader /><main className="page-main content-width">
    <div className="page-heading"><div className="section-kicker">Transparent by design</div><h1>Earn your place in the orbit.</h1><p>Paid placements are ranked by verified eligible campaign spend. A higher total can move you up; a refund, dispute, or expiry removes a campaign from the board.</p></div>
    <div className="pricing-grid">
      <article className="price-card"><div className="section-kicker">Community launch</div><h2>Free listing</h2><div className="price-amount">$0</div><p>Submit for a date-based daily launch collection. Every listing is reviewed before publishing.</p><ul><li>Product detail page</li><li>Category and search discovery</li><li>Editorial approval required</li></ul><Link className="button-outline" href="/submit">Submit for review <ArrowRight size={13} /></Link></article>
      <article className="price-card featured"><div className="section-kicker">Sponsored placement</div><h2>Paid leaderboard</h2><div className="price-amount">{floor}<span style={{ color: "#8992a6", fontSize: 12 }}>+ </span></div><p>Choose your promotion amount. Your verified total determines your live rank for the configured campaign duration.</p><ul><li>Configurable minimum: {floor}</li><li>{rule.duration_days} day campaign duration</li><li>Live position based on eligible captured amount</li><li>Clearly labeled sponsored placement</li></ul><Link className="button-primary" href="/dashboard">Start a campaign <ArrowRight size={13} /></Link></article>
      <article className="price-card"><div className="section-kicker">Verification</div><h2>Trust the board</h2><div className="price-amount"><ShieldCheck size={30} color="var(--mint)" /></div><p>Provider webhooks, not browser redirects, decide when funds count toward a campaign.</p><ul><li>Captured payments only</li><li>Refunds and disputes excluded</li><li>Earliest verified payment breaks ties</li></ul><span className="status-pill status-captured"><BadgeCheck size={11} style={{ marginRight: 5 }} /> Server verified</span></article>
    </div>
    <p className="section-subtitle" style={{ marginTop: 20 }}>Currency: {rule.currency}. Campaign terms and availability are set by the platform and shown again before checkout.</p>
  </main><SiteFooter /></div>;
}