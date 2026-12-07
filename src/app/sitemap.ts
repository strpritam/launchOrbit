import type { MetadataRoute } from "next";
import { getExploreStartups } from "@/lib/startups";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://launchorbit.example";
  const startups = await getExploreStartups();
  return [
    { url: baseUrl, changeFrequency: "daily", priority: 1 },
    { url: `${baseUrl}/launches`, changeFrequency: "daily", priority: 0.8 },
    { url: `${baseUrl}/explore`, changeFrequency: "daily", priority: 0.8 },
    { url: `${baseUrl}/pricing`, changeFrequency: "monthly", priority: 0.5 },
    ...startups.map((startup) => ({ url: `${baseUrl}/startups/${startup.slug}`, lastModified: new Date(startup.created_at), changeFrequency: "weekly" as const, priority: 0.6 })),
  ];
}