import Link from "next/link";
import { ArrowRight, ArrowUpRight, Compass, Layers3, Search, Sparkles, TrendingUp } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { Leaderboard } from "@/components/leaderboard";
import { NewsletterForm } from "@/components/newsletter-form";
import { StartupLogo } from "@/components/startup-logo";
import { getDailyLaunches, getLeaderboard } from "@/lib/startups";
import { demoMode } from "@/lib/demo-data";

export const dynamic = "force-dynamic";

const categories = ["AI & Machine Learning", "Developer tools", "Productivity", "Design", "Finance", "Health", "Climate", "Education"];

export default async function Home() {
  const [leaderboard, launches] = await Promise.all([getLeaderboard(), getDailyLaunches()]);
  const demo = leaderboard.some((item) => item.is_demo) || (demoMode && !process.env.NEXT_PUBLIC_SUPABASE_URL);
  const visibleLaunches = launches.slice(0, 3);

  return (
    <div className="site-frame">
      <SiteHeader />
      <main>
        <section className="hero">
          <div className="content-width hero-grid">
            <div className="reveal">
              <span className="eyebrow"><span className="eyebrow-dot" /> The independent startup index</span>
              <h1>Good ideas deserve <em>their orbit.</em></h1>
              <p className="hero-copy">Meet the people building what&apos;s next. Find useful new products, follow their progress, and see who&apos;s earning the spotlight.</p>
              <form className="hero-search" action="/explore">
                <Search size={16} aria-hidden="true" />
                <input type="search" name="q" placeholder="Search startups, tools, or categories" aria-label="Search startups" />
                <button className="button-quiet" type="submit">Explore <ArrowRight size={13} /></button>
              </form>
            </div>
            <aside className="hero-aside reveal delay-1" aria-label="Live leaderboard status">
              <div>
                <div className="aside-label">Active placements</div>
                <div className="aside-value">{leaderboard.length.toString().padStart(2, "0")}</div>
                <div className="aside-note">Campaigns ranked by verified promotion</div>
              </div>
              <div className="aside-separator" />
              <div>
                <div className="live-inline"><span className="live-pulse" /> LIVE BOARD</div>
                <div className="aside-note" style={{ marginTop: 7 }}>{demo ? "Design preview · demo data" : "Payments verified server-side"}</div>
              </div>
            </aside>
          </div>
        </section>

        <section className="section content-width" id="leaderboard">
          <div className="section-heading">
            <div><div className="section-kicker">The paid leaderboard</div><h2 className="section-title">Who&apos;s leading today</h2><p className="section-subtitle">Every placement is sponsored. Ranks reflect eligible captured payments, not votes.</p></div>
            <Link href="/pricing" className="text-link">Promote your launch <ArrowUpRight size={14} /></Link>
          </div>
          <Leaderboard startups={leaderboard} />
        </section>

        <section className="section content-width">
          <div className="section-heading">
            <div><div className="section-kicker">Fresh from the community</div><h2 className="section-title">Daily launches</h2><p className="section-subtitle">New products, submitted by founders and reviewed by our team.</p></div>
            <Link href="/launches" className="text-link">Browse launches <ArrowUpRight size={14} /></Link>
          </div>
          {visibleLaunches.length ? <div className="launch-grid">
            {visibleLaunches.map((startup) => <Link className="launch-item" href={`/startups/${startup.slug}`} key={startup.id}>
              <div className="launch-meta"><span className="fresh-label">{startup.is_demo ? "DEMO · NEW" : "NEW TODAY"}</span><span>{new Date(startup.created_at).toLocaleDateString("en", { month: "short", day: "numeric" })}</span></div>
              <div className="launch-title-row"><StartupLogo startup={startup} /><h3>{startup.name}</h3></div>
              <p>{startup.tagline}</p><span className="launch-category">{startup.category} <ArrowUpRight size={11} /></span>
            </Link>)}
          </div> : <div className="content-panel" style={{ color: "#939bad", fontSize: 11 }}>No approved launches are scheduled for today yet. <Link href="/submit" style={{ color: "var(--mint)" }}>Submit a free launch <ArrowRight size={12} /></Link></div>}
        </section>

        <section className="section content-width">
          <div className="section-heading"><div><div className="section-kicker">Worth a closer look</div><h2 className="section-title">Trending startups</h2><p className="section-subtitle">Recently approved products to discover.</p></div><Link href="/explore" className="text-link">Explore all <ArrowUpRight size={14} /></Link></div>
          {visibleLaunches.length ? <div className="trend-grid">{visibleLaunches.slice(0, 4).map((startup) => <Link href={`/startups/${startup.slug}`} className="trend-item" key={startup.id}>
            <div className="launch-meta"><span className="trend-up"><TrendingUp size={12} /> DISCOVER</span>{startup.is_demo && <span className="board-demo">DEMO</span>}</div>
            <div className="launch-title-row"><StartupLogo startup={startup} /><h3>{startup.name}</h3></div>
            <p>{startup.tagline}</p>
          </Link>)}</div> : <div className="content-panel" style={{ color: "#939bad", fontSize: 11 }}>Explore approved products as founders add them to LaunchOrbit.</div>}
        </section>

        <section className="section content-width">
          <div className="section-heading"><div><div className="section-kicker">Find your corner</div><h2 className="section-title">Browse by category</h2></div><Link href="/explore" className="text-link"><Compass size={13} /> All categories</Link></div>
          <div className="category-strip">{categories.map((category) => <Link key={category} href={`/explore?category=${encodeURIComponent(category)}`} className="category-chip"><Layers3 size={12} />{category}</Link>)}</div>
        </section>

        <section className="section content-width">
          <div className="newsletter"><div><div className="eyebrow"><Sparkles size={12} /> The LaunchOrbit dispatch</div><h2 style={{ marginTop: 10 }}>A little signal in your inbox.</h2><p>One thoughtful digest of new launches. No noise, unsubscribe any time.</p></div><NewsletterForm /></div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}