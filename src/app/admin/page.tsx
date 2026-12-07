import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { AdminCampaignAction, AdminRefundAction, AdminReviewAction, AdminRuleForm, AdminUserRole } from "@/components/admin-actions";
import { getSupabaseAuth } from "@/lib/supabase/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getPromotionRule } from "@/lib/promotion-rules";
import { formatCurrency } from "@/lib/currency";

export const metadata: Metadata = { title: "Admin dashboard", description: "Moderate listings and manage LaunchOrbit payments and campaign rules." };
export const dynamic = "force-dynamic";

function pill(status: string) { return <span className={`status-pill status-${status}`}>{status}</span>; }

export default async function AdminPage() {
  const auth = await getSupabaseAuth();
  if (!auth) redirect("/login");
  const { data: { user } } = await auth.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await auth.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin") redirect("/dashboard");
  const admin = getSupabaseAdmin();
  if (!admin) return <div className="site-frame"><SiteHeader /><main className="page-main content-width"><div className="notice">Admin service configuration is incomplete.</div></main><SiteFooter /></div>;
  const [pendingResult, paymentResult, userResult, campaignResult, rule] = await Promise.all([
    admin.from("startups").select("id, name, slug, tagline, category, created_at").eq("status", "pending").order("created_at", { ascending: true }).limit(100),
    admin.from("payments").select("id, owner_id, provider, status, amount_minor, captured_minor, currency, created_at").order("created_at", { ascending: false }).limit(100),
    admin.from("profiles").select("id, email, display_name, role, created_at").order("created_at", { ascending: false }).limit(100),
    admin.from("campaigns").select("id, startup_id, status, expires_at, currency, startups(name)").order("created_at", { ascending: false }).limit(100),
    getPromotionRule(),
  ]);
  const pending = pendingResult.data ?? [];
  const payments = paymentResult.data ?? [];
  const users = userResult.data ?? [];
  const campaigns = campaignResult.data ?? [];
  const captured = payments.filter((payment) => payment.status === "captured");
  const activeCampaigns = campaigns.filter((campaign) => campaign.status === "active" && campaign.expires_at && new Date(campaign.expires_at) > new Date());

  return <div className="site-frame"><SiteHeader /><main className="page-main content-width">
    <div className="page-heading"><div className="section-kicker">Platform operations</div><h1>Admin dashboard</h1><p>Moderate the directory, manage paid campaigns, review payment status, and set promotion rules.</p></div>
    <div className="metric-grid"><div className="metric-card"><span>PENDING REVIEWS</span><strong>{pending.length}</strong></div><div className="metric-card"><span>ACTIVE CAMPAIGNS</span><strong>{activeCampaigns.length}</strong></div><div className="metric-card"><span>CAPTURED TRANSACTIONS</span><strong>{captured.length}</strong></div></div>
    <AdminRuleForm rule={rule} />
    <section className="section" style={{ paddingBottom: 8 }}><div className="section-heading"><div><div className="section-kicker">Editorial queue</div><h2 className="section-title" style={{ fontSize: 23 }}>Listing approvals</h2></div></div>
      {pending.length ? <div className="table-wrap content-panel"><table className="data-table"><thead><tr><th>Startup</th><th>Category</th><th>Submitted</th><th>Review</th></tr></thead><tbody>{pending.map((startup) => <tr key={startup.id}><td><strong>{startup.name}</strong><br /><span className="field-hint">{startup.tagline}</span></td><td>{startup.category}</td><td>{new Date(startup.created_at).toLocaleDateString()}</td><td><AdminReviewAction startupId={startup.id} /></td></tr>)}</tbody></table></div> : <div className="content-panel" style={{ color: "#939bad", fontSize: 11 }}>No listings awaiting review.</div>}
    </section>
    <section className="section" style={{ paddingBottom: 8 }}><div className="section-heading"><div><div className="section-kicker">Sponsored placements</div><h2 className="section-title" style={{ fontSize: 23 }}>Campaign management</h2></div></div>
      {campaigns.length ? <div className="table-wrap content-panel"><table className="data-table"><thead><tr><th>Startup</th><th>Status</th><th>Ends</th><th>Action</th></tr></thead><tbody>{campaigns.map((campaign) => { const joinedStartup = campaign.startups as unknown as { name: string } | { name: string }[] | null; const name = Array.isArray(joinedStartup) ? joinedStartup[0]?.name : joinedStartup?.name; const effectiveStatus = campaign.status === "active" && campaign.expires_at && new Date(campaign.expires_at) <= new Date() ? "expired" : campaign.status; return <tr key={campaign.id}><td>{name ?? campaign.startup_id}</td><td>{pill(effectiveStatus)}</td><td>{campaign.expires_at ? new Date(campaign.expires_at).toLocaleDateString() : "—"}</td><td><AdminCampaignAction campaignId={campaign.id} status={effectiveStatus} /></td></tr>; })}</tbody></table></div> : <div className="content-panel" style={{ color: "#939bad", fontSize: 11 }}>No campaigns have been created.</div>}
    </section>
    <section className="section" style={{ paddingBottom: 8 }}><div className="section-heading"><div><div className="section-kicker">Provider records</div><h2 className="section-title" style={{ fontSize: 23 }}>Payments and refunds</h2></div></div>
      {payments.length ? <div className="table-wrap content-panel"><table className="data-table"><thead><tr><th>Date</th><th>Payment</th><th>Provider</th><th>Status</th><th>Amount</th><th>Action</th></tr></thead><tbody>{payments.map((payment) => <tr key={payment.id}><td>{new Date(payment.created_at).toLocaleDateString()}</td><td>{payment.id.slice(0, 8)}</td><td>{payment.provider}</td><td>{pill(payment.status)}</td><td>{formatCurrency(Number(payment.captured_minor || payment.amount_minor), payment.currency)}</td><td>{payment.status === "captured" && payment.provider === "razorpay" ? <AdminRefundAction paymentId={payment.id} /> : "—"}</td></tr>)}</tbody></table></div> : <div className="content-panel" style={{ color: "#939bad", fontSize: 11 }}>No payments are recorded.</div>}
    </section>
    <section className="section"><div className="section-heading"><div><div className="section-kicker">Access management</div><h2 className="section-title" style={{ fontSize: 23 }}>Users</h2></div></div>
      <div className="table-wrap content-panel"><table className="data-table"><thead><tr><th>Account</th><th>Joined</th><th>Role</th><th>Change role</th></tr></thead><tbody>{users.map((item) => <tr key={item.id}><td>{item.display_name || item.email}<br /><span className="field-hint">{item.email}</span></td><td>{new Date(item.created_at).toLocaleDateString()}</td><td>{pill(item.role)}</td><td><AdminUserRole userId={item.id} role={item.role} /></td></tr>)}</tbody></table></div>
    </section>
  </main><SiteFooter /></div>;
}