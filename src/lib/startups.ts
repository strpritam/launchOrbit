import { demoLaunches, demoMode, demoStartups } from "@/lib/demo-data";
import { getSupabaseServer } from "@/lib/supabase/server";
import type { Startup } from "@/lib/types";

export async function getLeaderboard(): Promise<Startup[]> {
  const supabase = getSupabaseServer();
  if (!supabase) return demoMode ? demoStartups : [];

  const { data, error } = await supabase
    .from("public_campaign_leaderboard")
    .select("startup_id, slug, name, tagline, introduction, website_url, logo_path, logo_text, category, accent, created_at, campaign_id, total_paid_minor, currency, expires_at, rank")
    .order("rank", { ascending: true })
    .limit(20);

  if (error) {
    console.error("Unable to load public campaign leaderboard", error.message);
    return [];
  }

  return (data ?? []).map((row) => ({
    id: row.startup_id,
    slug: row.slug,
    name: row.name,
    tagline: row.tagline,
    introduction: row.introduction,
    website_url: row.website_url,
    logo_path: row.logo_path,
    logo_text: row.logo_text,
    category: row.category,
    accent: row.accent,
    created_at: row.created_at,
    campaign: {
      id: row.campaign_id,
      total_paid_minor: Number(row.total_paid_minor),
      currency: row.currency,
      expires_at: row.expires_at,
      rank: row.rank,
    },
  }));
}

export async function getDailyLaunches(launchDate = new Date().toISOString().slice(0, 10)): Promise<Startup[]> {
  const supabase = getSupabaseServer();
  if (!supabase) return demoMode && launchDate === "2026-12-01" ? demoLaunches : [];
  const { data, error } = await supabase
    .from("launch_collections")
    .select("launches:launch_collection_items(startups(id, slug, name, tagline, introduction, website_url, logo_path, logo_text, category, accent, created_at))")
    .eq("launch_date", launchDate)
    .eq("status", "published")
    .maybeSingle();
  if (error || !data) return [];
  return (data.launches ?? []).flatMap((item) => item.startups ? [item.startups as unknown as Startup] : []);
}

export async function getStartupBySlug(slug: string): Promise<Startup | null> {
  const supabase = getSupabaseServer();
  if (!supabase) return demoMode ? [...demoStartups, ...demoLaunches].find((item) => item.slug === slug) ?? null : null;
  const { data, error } = await supabase.from("startups")
    .select("id, slug, name, tagline, introduction, website_url, logo_path, logo_text, category, accent, created_at")
    .eq("slug", slug).eq("status", "approved").maybeSingle();
  if (error || !data) return null;
  return data as Startup;
}

export async function getExploreStartups(query = "", category = ""): Promise<Startup[]> {
  const supabase = getSupabaseServer();
  const normalizedQuery = query.trim().slice(0, 80);
  if (!supabase) {
    if (!demoMode) return [];
    return [...demoStartups, ...demoLaunches]
      .filter((item, index, list) => list.findIndex((entry) => entry.slug === item.slug) === index)
      .filter((item) => (!category || item.category.toLowerCase() === category.toLowerCase()) && (!normalizedQuery || `${item.name} ${item.tagline} ${item.category}`.toLowerCase().includes(normalizedQuery.toLowerCase())));
  }
  let request = supabase.from("startups")
    .select("id, slug, name, tagline, introduction, website_url, logo_path, logo_text, category, accent, created_at")
    .eq("status", "approved").order("created_at", { ascending: false }).limit(60);
  if (category) request = request.ilike("category", category.slice(0, 60));
  if (!normalizedQuery) {
    const { data, error } = await request;
    if (error) {
      console.error("Unable to load public startup listings", error.message);
      return [];
    }
    return (data ?? []) as Startup[];
  }
  const search = `%${normalizedQuery.replace(/[\\%_]/g, "\\$&")}%`;
  const [names, taglines, categories] = await Promise.all([
    request.ilike("name", search),
    supabase.from("startups").select("id, slug, name, tagline, introduction, website_url, logo_path, logo_text, category, accent, created_at").eq("status", "approved").ilike("tagline", search).limit(60),
    supabase.from("startups").select("id, slug, name, tagline, introduction, website_url, logo_path, logo_text, category, accent, created_at").eq("status", "approved").ilike("category", search).limit(60),
  ]);
  if (names.error || taglines.error || categories.error) {
    console.error("Unable to search public startup listings", names.error?.message ?? taglines.error?.message ?? categories.error?.message);
    return [];
  }
  const unique = new Map<string, Startup>();
  for (const row of [...(names.data ?? []), ...(taglines.data ?? []), ...(categories.data ?? [])]) {
    if (!category || row.category.toLowerCase() === category.toLowerCase()) unique.set(row.id, row as Startup);
  }
  return [...unique.values()].slice(0, 60);
}