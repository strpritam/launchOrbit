import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, BadgeCheck } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { StartupLogo } from "@/components/startup-logo";
import { StartupTracking, TrackedWebsiteLink } from "@/components/startup-tracking";
import { getStartupBySlug } from "@/lib/startups";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const startup = await getStartupBySlug(slug);
  if (!startup) return { title: "Startup not found" };
  return { title: startup.name, description: startup.tagline, openGraph: { title: startup.name, description: startup.tagline, type: "website" } };
}

export default async function StartupPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const startup = await getStartupBySlug(slug);
  if (!startup) notFound();
  return <div className="site-frame"><SiteHeader /><main className="page-main content-width">
    <div className="section-kicker"><Link href="/explore">Explore</Link> / {startup.category}</div>
    <div className="product-header" style={{ marginTop: 18 }}>
      <StartupLogo startup={startup} />
      <div><h1>{startup.name}</h1><p>{startup.tagline}</p></div>
      <TrackedWebsiteLink startupId={startup.id} href={startup.website_url} enabled={!startup.is_demo}>Visit website <ArrowUpRight size={13} /></TrackedWebsiteLink>
    </div>
    <StartupTracking startupId={startup.id} enabled={!startup.is_demo} />
    {startup.is_demo && <div style={{ marginBottom: 15 }}><span className="demo-ribbon">Development demo content</span></div>}
    <div className="product-details">
      <article className="content-panel"><div className="section-kicker">About this product</div><p className="product-copy" style={{ marginBottom: 0 }}>{startup.introduction}</p></article>
      <aside className="content-panel product-stats"><div className="section-kicker">Product details</div><div className="stat-line"><span>Category</span><strong>{startup.category}</strong></div><div className="stat-line"><span>Listing</span><strong><BadgeCheck size={12} style={{ color: "var(--mint)", verticalAlign: "-2px" }} /> Approved</strong></div><div className="stat-line"><span>Launch date</span><strong>{new Date(startup.created_at).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" })}</strong></div><Link className="button-primary" href="/dashboard">Promote this startup <ArrowUpRight size={13} /></Link></aside>
    </div>
  </main><SiteFooter /></div>;
}