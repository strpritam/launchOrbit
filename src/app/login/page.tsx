import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { AuthForm } from "@/components/auth-form";
import { getSupabaseAuth } from "@/lib/supabase/auth";

export const metadata: Metadata = { title: "Founder sign in", description: "Sign in to manage LaunchOrbit startup listings and promotion campaigns." };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const supabase = await getSupabaseAuth();
  if (supabase) {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) redirect("/dashboard");
  }
  const params = await searchParams;
  const mode = params.mode === "signup" ? "signup" : "login";
  return <div className="site-frame"><SiteHeader /><main className="page-main"><div className="auth-layout"><Link className="text-link" href="/">← Back to LaunchOrbit</Link><div style={{ marginTop: 17 }}><AuthForm mode={mode} /></div></div></main><SiteFooter /></div>;
}