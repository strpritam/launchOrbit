import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://launchorbit.example"),
  title: { default: "LaunchOrbit | Discover what's launching", template: "%s · LaunchOrbit" },
  description: "Discover independent startups, meet the founders, and see the live verified paid leaderboard.",
  openGraph: {
    title: "LaunchOrbit | Discover what's launching",
    description: "A clearer signal for what's being built.",
    siteName: "LaunchOrbit",
    type: "website",
  },
  twitter: { card: "summary_large_image", title: "LaunchOrbit", description: "Discover what's launching." },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}