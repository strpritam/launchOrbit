import type { Metadata } from "next";
import Link from "next/link";
import { Search, ArrowUpRight } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { StartupLogo } from "@/components/startup-logo";
import { getExploreStartups } from "@/lib/startups";

export const metadata: Metadata = { title: "Explore startups", description: "Search independent startups by product, category, or idea." };
const categories = ["AI & Machine Learning", "Developer tools", "Productivity", "Design", "Finance", "Health", "Climate", "Education"];

export default async function ExplorePage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string }> }) {
  const params = await searchParams;
  const query = params.q?.slice(0, 80) ?? "";
  const category = params.category?.slice(0, 60) ?? "";
  const startups = await getExploreStartups(query, category);
  return <div className="site-frame"><SiteHeader /><main className="page-main content-width">
    <div className="page-heading"><div className="section-kicker">The startup index</div><h1>Explore what&apos;s next.</h1><p>Browse founder-submitted products and discover tools made by independent teams.</p></div>
    <form className="hero-search" action="/explore" style={{ margin: "0 0 16px", maxWidth: "none" }}><Search size={16} /><input type="search" name="q" defaultValue={query} placeholder="Search startups, tools, or categories" aria-label="Search startups" /><button className="button-quiet" type="submit">Search</button></form>
    <div className="category-strip" style={{ marginBottom: 22 }}><Link href="/explore" className="category-chip">All products</Link>{categories.map((item) => <Link className="category-chip" key={item} href={`/explore?category=${encodeURIComponent(item)}`}>{item}</Link>)}</div>
    <div className="section-heading"><div><div className="section-kicker">{category || "All categories"}</div><h2 className="section-title" style={{ fontSize: 22 }}>{query ? `Results for “${query}”` : "Approved startups"}</h2><p className="section-subtitle">{startups.length} {startups.length === 1 ? "product" : "products"}</p></div></div>
    {startups.length ? <div className="launch-grid">{startups.map((startup) => <Link className="launch-item" href={`/startups/${startup.slug}`} key={startup.id}>
      <div className="launch-meta"><span className="launch-category" style={{ margin: 0 }}>{startup.category}</span>{startup.is_demo && <span className="board-demo">DEMO DATA</span>}</div>
      <div className="launch-title-row"><StartupLogo startup={startup} /><h3>{startup.name}</h3></div>
      <p>{startup.tagline}</p><span className="launch-category">View product <ArrowUpRight size={11} /></span>
    </Link>)}</div> : <div className="content-panel" style={{ color: "#939bad", fontSize: 11 }}>No approved products match that search yet.</div>}
  </main><SiteFooter /></div>;
}