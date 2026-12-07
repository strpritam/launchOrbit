import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { StartupLogo } from "@/components/startup-logo";
import { getDailyLaunches } from "@/lib/startups";

export const metadata: Metadata = { title: "Daily launches", description: "Browse approved startup launches by date and category." };

export default async function LaunchesPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const params = await searchParams;
  const candidateDate = params.date ?? new Date().toISOString().slice(0, 10);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(candidateDate) ? candidateDate : new Date().toISOString().slice(0, 10);
  const startups = await getDailyLaunches(date);
  const previous = new Date(`${date}T12:00:00Z`);
  previous.setUTCDate(previous.getUTCDate() - 1);
  const next = new Date(`${date}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);

  return <div className="site-frame"><SiteHeader /><main className="page-main content-width">
    <div className="page-heading"><div className="section-kicker">Launch calendar</div><h1>Daily launches</h1><p>Meet the products founders submitted for review. Free launches are approved by our team before they appear.</p></div>
    <div className="section-heading">
      <div><h2 className="section-title" style={{ fontSize: 22 }}>{new Date(`${date}T12:00:00Z`).toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })}</h2><p className="section-subtitle">{startups.length} approved {startups.length === 1 ? "launch" : "launches"}</p></div>
      <div style={{ display: "flex", gap: 8 }}><Link className="button-outline" href={`/launches?date=${previous.toISOString().slice(0, 10)}`} aria-label="Previous day"><ArrowLeft size={14} /></Link><Link className="button-outline" href={`/launches?date=${next.toISOString().slice(0, 10)}`} aria-label="Next day"><ArrowRight size={14} /></Link></div>
    </div>
    {startups.length ? <div className="launch-grid">{startups.map((startup) => <Link className="launch-item" href={`/startups/${startup.slug}`} key={startup.id}>
      <div className="launch-meta"><span className="fresh-label">{startup.is_demo ? "DEMO · APPROVED" : "APPROVED LAUNCH"}</span><span>{startup.category}</span></div>
      <div className="launch-title-row"><StartupLogo startup={startup} /><h3>{startup.name}</h3></div>
      <p>{startup.tagline}</p><span className="launch-category">View product <ArrowRight size={11} /></span>
    </Link>)}</div> : <div className="content-panel" style={{ color: "#939bad", fontSize: 11 }}>No approved launches for this date. Check another day or <Link href="/submit" style={{ color: "var(--mint)" }}>submit your product</Link>.</div>}
  </main><SiteFooter /></div>;
}