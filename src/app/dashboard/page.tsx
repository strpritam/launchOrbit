import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ArrowUpRight, ChartNoAxesCombined, CirclePlus, CreditCard, ExternalLink, Eye, LayoutDashboard, MousePointer2, PackageOpen, Rocket, Store, WalletCards } from "lucide-react";
import { SignOutButton } from "@/components/sign-out-button";
import { PromotionCheckoutForm } from "@/components/promotion-checkout-form";
import { getSupabaseAuth } from "@/lib/supabase/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getPromotionRule } from "@/lib/promotion-rules";
import { formatCurrency } from "@/lib/currency";

export const metadata: Metadata = { title: "Founder dashboard", description: "Manage startup listings, campaigns, and verified payment history." };
export const dynamic = "force-dynamic";

function statusClass(status: string) { return `status-pill status-${status}`; }
export default async function FounderDashboard({ searchParams }: { searchParams: Promise<{ submitted?: string; checkout?: string }> }) {
  const auth = await getSupabaseAuth();
  if (!auth) redirect("/login");
  const { data: { user } } = await auth.auth.getUser();
  if (!user) redirect("/login");
  const { data: account } = await auth.from("profiles").select("role").eq("id", user.id).maybeSingle();
  const admin = getSupabaseAdmin();
  const rule = await getPromotionRule();
  const analyticsSince = new Date(new Date().getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const [startupsResult, paymentsResult, campaignsResult, analyticsResult] = admin ? await Promise.all([
    admin.from("startups").select("id, slug, name, status, created_at, updated_at").eq("owner_id", user.id).order("created_at", { ascending: false }),
    admin.from("payments").select("id, campaign_id, status, eligible, amount_minor, captured_minor, currency, verified_at, created_at").eq("owner_id", user.id).order("created_at", { ascending: false }).limit(50),
    admin.from("campaigns").select("id, startup_id, status, starts_at, expires_at, currency, created_at, startups(name, slug)").eq("owner_id", user.id).order("created_at", { ascending: false }).limit(50),
    admin.from("startup_events").select("startup_id, event_type").gte("created_at", analyticsSince).in("startup_id", await auth.from("startups").select("id").eq("owner_id", user.id).then(({ data }) => (data ?? []).map((item) => item.id))),
  ]) : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }];
  const startups = startupsResult.data ?? [];
  const payments = paymentsResult.data ?? [];
  const campaigns = campaignsResult.data ?? [];
  const analytics = analyticsResult.data ?? [];
  const productViews = analytics.filter((event) => event.event_type === "product_view").length;
  const outboundClicks = analytics.filter((event) => event.event_type === "outbound_click").length;
  const ranks = new Map<string, number>();
  if (admin) {
    const { data } = await admin.from("public_campaign_leaderboard").select("startup_id, rank");
    (data ?? []).forEach((row) => ranks.set(row.startup_id, row.rank));
  }
  const eligibleTotal = payments.filter((payment) => payment.status === "captured" && payment.eligible).reduce((sum, payment) => sum + Number(payment.captured_minor), 0);
  const activeCampaignCount = campaigns.filter((campaign) => campaign.status === "active" && campaign.expires_at && new Date(campaign.expires_at) > new Date()).length;
  const params = await searchParams;
  const accountLabel = user.email?.split("@")[0] ?? "Founder";

  return <div className="founder-frame">
    <header className="founder-bar">
      <Link className="founder-brand" href="/" aria-label="LaunchOrbit home"><span className="founder-brand-mark"><Rocket size={16} /></span><span>launchorbit<span className="founder-brand-divider">/</span><span className="founder-brand-workspace">workspace</span></span></Link>
      <div className="founder-bar-actions"><Link className="founder-site-link" href="/"><ArrowLeft size={14} /> Back to site</Link><SignOutButton /></div>
    </header>
    <main className="founder-main">
      <div className="founder-welcome">
        <div><div className="section-kicker">Founder workspace</div><h1>Good to see you, {accountLabel}.</h1><p>Keep an eye on your launches, audience, and campaign activity.</p></div>
        <Link className="button-primary founder-primary-action" href="/submit"><CirclePlus size={15} /> Add a startup</Link>
      </div>
      {params.submitted && <div className="form-success founder-alert" role="status">Your submission is in review. We&apos;ll update its status here.</div>}
      {params.checkout === "success" && <div className="notice founder-alert">Payment status changes only after Razorpay verification.</div>}
      {params.checkout === "cancelled" && <div className="notice founder-alert">Checkout was closed. No payment has been added to your campaign.</div>}
      <div className="founder-layout">
        <nav className="founder-nav" aria-label="Founder dashboard">
          <div className="founder-nav-label">Workspace</div>
          <a href="#overview" aria-current="page"><LayoutDashboard size={15} /> Overview</a>
          <a href="#startups"><Store size={15} /> My startups</a>
          <a href="#campaigns"><Rocket size={15} /> Campaigns</a>
          <a href="#payments"><CreditCard size={15} /> Payment history</a>
          {account?.role === "admin" && <Link href="/admin"><ChartNoAxesCombined size={15} /> Admin dashboard</Link>}
          <div className="founder-nav-callout"><span className="founder-nav-callout-icon"><PackageOpen size={16} /></span><strong>Building something?</strong><span>Get your product in front of curious founders.</span><Link href="/submit">Create a listing <ArrowUpRight size={12} /></Link></div>
        </nav>
        <div className="founder-content" id="overview">
          <section className="founder-section" aria-labelledby="activity-heading">
            <div className="founder-section-heading"><div><div className="section-kicker">At a glance</div><h2 id="activity-heading">Your activity</h2></div><span className="founder-period">Last 7 days</span></div>
            <div className="founder-metrics">
              <div className="founder-metric"><span className="founder-metric-icon mint"><Store size={16} /></span><span className="founder-metric-label">Your startups</span><strong>{startups.length}</strong><small>Product listings</small></div>
              <div className="founder-metric"><span className="founder-metric-icon blue"><Rocket size={16} /></span><span className="founder-metric-label">Active campaigns</span><strong>{activeCampaignCount}</strong><small>Currently promoted</small></div>
              <div className="founder-metric"><span className="founder-metric-icon gold"><WalletCards size={16} /></span><span className="founder-metric-label">Eligible paid amount</span><strong>{formatCurrency(eligibleTotal, rule.currency)}</strong><small>Verified captured payments</small></div>
              <div className="founder-metric"><span className="founder-metric-icon violet"><Eye size={16} /></span><span className="founder-metric-label">Product views</span><strong>{productViews}</strong><small>Across your listings</small></div>
              <div className="founder-metric"><span className="founder-metric-icon coral"><MousePointer2 size={16} /></span><span className="founder-metric-label">Website clicks</span><strong>{outboundClicks}</strong><small>Visits sent to your site</small></div>
            </div>
          </section>
          <section className="founder-section" id="startups" aria-labelledby="startups-heading">
            <div className="founder-section-heading"><div><div className="section-kicker">Your portfolio</div><h2 id="startups-heading">My startups</h2><p>Edit a listing to resubmit it for review.</p></div><Link className="button-outline founder-secondary-action" href="/submit"><CirclePlus size={14} /> Add startup</Link></div>
            {startups.length ? <div className="founder-table-wrap"><table className="data-table"><thead><tr><th>Startup</th><th>Status</th><th>Current rank</th><th>Updated</th><th></th></tr></thead><tbody>{startups.map((startup) => <tr key={startup.id}><td>{startup.name}</td><td><span className={statusClass(startup.status)}>{startup.status}</span></td><td>{ranks.has(startup.id) ? `#${ranks.get(startup.id)}` : "—"}</td><td>{new Date(startup.updated_at).toLocaleDateString()}</td><td><Link className="text-link" href={`/submit?edit=${startup.id}`}>Edit <ArrowUpRight size={12} /></Link></td></tr>)}</tbody></table></div> : <div className="founder-empty"><span className="founder-empty-icon"><PackageOpen size={20} /></span><div><strong>Your first launch starts here</strong><p>Add a product listing to introduce it to the LaunchOrbit community. Submissions are reviewed before they appear publicly.</p></div><Link className="button-primary" href="/submit"><CirclePlus size={14} /> Create listing</Link></div>}
          </section>
          <section className="founder-section" id="campaigns" aria-labelledby="campaigns-heading">
            <div className="founder-section-heading"><div><div className="section-kicker">Visibility</div><h2 id="campaigns-heading">Promotion campaigns</h2><p>Promote approved products and follow active placements.</p></div></div>
            {startups.filter((startup) => startup.status === "approved").length ? <div className="founder-campaign-list">{startups.filter((startup) => startup.status === "approved").map((startup) => {
          const campaign = campaigns.find((item) => item.startup_id === startup.id && item.status === "active" && item.expires_at && new Date(item.expires_at) > new Date());
          return <div className="founder-campaign" key={startup.id}><div className="founder-campaign-heading"><div><div className="section-kicker">{campaign ? "Active campaign" : "Ready to promote"}</div><h3>{startup.name}</h3></div>{campaign && <span className="status-pill status-active">{ranks.has(startup.id) ? `Rank #${ranks.get(startup.id)}` : "Active"}</span>}</div>
            {campaign && <p className="founder-campaign-end">Ends {new Date(campaign.expires_at!).toLocaleString()}</p>}
            <PromotionCheckoutForm startupId={startup.id} rule={rule} />
          </div>;
        })}</div> : <div className="founder-muted-state">Campaign checkout becomes available once a listing is approved.</div>}
          </section>
          <section className="founder-section" id="payments" aria-labelledby="payments-heading">
            <div className="founder-section-heading"><div><div className="section-kicker">Transactions</div><h2 id="payments-heading">Payment history</h2><p>Payment status is confirmed by the provider.</p></div></div>
            {payments.length ? <div className="founder-table-wrap"><table className="data-table"><thead><tr><th>Date</th><th>Status</th><th>Amount</th><th>Eligible</th></tr></thead><tbody>{payments.map((payment) => <tr key={payment.id}><td>{new Date(payment.created_at).toLocaleDateString()}</td><td><span className={statusClass(payment.status)}>{payment.status}</span></td><td>{formatCurrency(Number(payment.captured_minor || payment.amount_minor), payment.currency)}</td><td>{payment.eligible ? "Yes" : "No"}</td></tr>)}</tbody></table></div> : <div className="founder-muted-state">No payments recorded yet.</div>}
            <p className="founder-footnote"><ExternalLink size={12} /> Product views are session-deduplicated. Website clicks count visits from a product page; listing analytics begin after approval.</p>
          </section>
        </div>
      </div>
    </main>
  </div>;
}