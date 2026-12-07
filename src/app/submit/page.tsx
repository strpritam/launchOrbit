import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { SubmitStartupForm } from "@/components/submit-startup-form";
import { getSupabaseAuth } from "@/lib/supabase/auth";
import type { Startup } from "@/lib/types";

export const metadata: Metadata = { title: "Submit a startup", description: "Submit your startup for a free LaunchOrbit daily listing." };
export const dynamic = "force-dynamic";

export default async function SubmitPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const supabase = await getSupabaseAuth();
  if (!supabase) redirect("/login");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const params = await searchParams;
  let startup: Startup | undefined;
  if (params.edit && /^[0-9a-f-]{36}$/i.test(params.edit)) {
    const { data } = await supabase.from("startups").select("id, slug, name, tagline, introduction, website_url, logo_path, logo_text, category, accent, created_at").eq("id", params.edit).eq("owner_id", user.id).maybeSingle();
    if (data) startup = data as Startup;
  }
  return <div className="site-frame"><SiteHeader /><main className="page-main content-width">
    <div className="page-heading"><div className="section-kicker">Founder submission</div><h1>{startup ? "Edit your product." : "Put your product out there."}</h1><p>Every free listing is reviewed by our team before it joins the daily launch collection. You can add a paid promotion after approval.</p></div>
    <SubmitStartupForm startup={startup} />
  </main><SiteFooter /></div>;
}