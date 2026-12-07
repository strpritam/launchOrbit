import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://launchorbit.example";
  return {
    rules: [{ userAgent: "*", allow: ["/", "/launches", "/explore", "/startups/", "/pricing"], disallow: ["/api/", "/admin", "/dashboard", "/login", "/submit"] }],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}