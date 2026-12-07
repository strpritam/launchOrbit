"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, BadgeCheck, Clock3, Sparkles } from "lucide-react";
import { createBrowserClient } from "@supabase/ssr";
import type { Startup } from "@/lib/types";
import { StartupLogo } from "@/components/startup-logo";
import { getSupabasePublicConfig } from "@/lib/supabase/config";

function amount(value: number, currency: string) {
  return new Intl.NumberFormat("en", { style: "currency", currency, maximumFractionDigits: 0 }).format(value / 100);
}

function remaining(expiresAt: string) {
  const hours = Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 3_600_000));
  if (hours >= 24) return `${Math.ceil(hours / 24)} days left`;
  if (hours > 0) return `${hours} hours left`;
  return "Ending soon";
}

export function Leaderboard({ startups }: { startups: Startup[] }) {
  const router = useRouter();
  const isDemo = startups.some((item) => item.is_demo);

  useEffect(() => {
    const config = getSupabasePublicConfig();
    if (!config || isDemo) return;
    const supabase = createBrowserClient(config.url, config.key);
    const channel = supabase.channel("public-campaign-leaderboard")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "leaderboard_signals", filter: "id=eq.1" }, () => router.refresh())
      .subscribe();
    const refreshTimer = window.setInterval(() => router.refresh(), 30_000);
    return () => { window.clearInterval(refreshTimer); void supabase.removeChannel(channel); };
  }, [isDemo, router]);

  return (
    <div className="leaderboard-shell">
      <div className="leaderboard-topline">
        <span className="board-live"><span className="live-pulse" /> LIVE PAID RANKING</span>
        {isDemo ? <span className="board-demo">DEMO DATA · NOT REAL PAYMENTS</span> : <span>Verified campaign totals · updates live</span>}
      </div>
      {startups.length === 0 ? (
        <div className="empty-board"><strong>The board is open.</strong>Be the first founder to earn a sponsored position.<div style={{ marginTop: 14 }}><Link className="button-primary" href="/submit">Submit your startup <ArrowUpRight size={14} /></Link></div></div>
      ) : startups.map((startup, index) => {
        const campaign = startup.campaign;
        const rank = campaign?.rank ?? index + 1;
        return (
          <article className={`board-row rank-row-${Math.min(rank, 5)}${rank === 1 ? " leader-row" : ""}`} key={startup.id}>
            <div className="rank-number">#{rank.toString().padStart(2, "0")}</div>
            <div className="startup-main">
              <StartupLogo startup={startup} />
              <div className="startup-copy">
                <div className="startup-name-line">
                  <Link className="startup-name" href={`/startups/${startup.slug}`}>{startup.name}</Link>
                  <span className="status-pill status-active"><span className="live-pulse" style={{ width: 5, height: 5 }} /> LIVE</span>
                  {rank === 1 && <span className="startup-tag">TOP SPONSORED</span>}
                  {startup.is_demo && <span className="demo-ribbon">Demo</span>}
                </div>
                <div className="startup-category">{startup.category}</div>
                <p className="startup-description">{rank === 1 ? startup.introduction : startup.tagline}</p>
                {rank === 1 && <span className="sponsored-label"><Sparkles size={11} /> Sponsored placement <BadgeCheck size={11} /></span>}
              </div>
            </div>
            <div className="startup-stats">
              <div><div className="amount-label">{startup.is_demo ? "DEMO PROMOTION TOTAL" : "VERIFIED PROMOTION"}</div><div className="amount-value">{campaign ? amount(campaign.total_paid_minor, campaign.currency) : "—"}</div></div>
              <div><div className="amount-label">TIME LEFT</div><div className="time-value"><Clock3 size={10} style={{ verticalAlign: "-2px", marginRight: 4 }} />{campaign ? remaining(campaign.expires_at) : "—"}</div></div>
            </div>
          </article>
        );
      })}
      <p className="board-footnote">Sponsored rankings include only eligible captured payments. Refunds, disputes and expired campaigns are excluded.</p>
    </div>
  );
}