"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getSupabasePublicConfig } from "@/lib/supabase/config";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    const formData = new FormData(event.currentTarget);
    const config = getSupabasePublicConfig();
    if (!config) {
      setError("Authentication is not configured yet. Add the Supabase public URL and anon key to your environment.");
      setLoading(false);
      return;
    }
    const supabase = createBrowserClient(config.url, config.key);
    const email = String(formData.get("email")).trim().toLowerCase();
    const password = String(formData.get("password"));
    const result = mode === "signup"
      ? await supabase.auth.signUp({ email, password, options: { data: { display_name: String(formData.get("name")).trim() } } })
      : await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (result.error) {
      setError(result.error.message);
      return;
    }
    if (mode === "signup" && !result.data.session) {
      setMessage("Check your inbox to confirm your email, then sign in.");
      return;
    }
    router.replace("/dashboard");
    router.refresh();
  }

  return (
    <div className="auth-panel">
      <div className="section-kicker">Founder account</div>
      <h1>{mode === "signup" ? "Join LaunchOrbit." : "Welcome back."}</h1>
      <p>{mode === "signup" ? "Create an account to submit products and manage promotions." : "Sign in to manage your launches and campaigns."}</p>
      <form className="auth-form" onSubmit={submit}>
        {mode === "signup" && <label className="field">Your name<input className="auth-input" name="name" autoComplete="name" minLength={2} maxLength={80} required /></label>}
        <label className="field">Email<input className="auth-input" name="email" type="email" autoComplete="email" maxLength={254} required /></label>
        <label className="field">Password<input className="auth-input" name="password" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={8} maxLength={128} required /></label>
        {error && <div className="form-error" role="alert">{error}</div>}
        {message && <div className="form-success" role="status">{message}</div>}
        <Button type="submit" disabled={loading}>{loading ? <LoaderCircle size={14} /> : null}{mode === "signup" ? "Create account" : "Sign in"}<ArrowRight size={13} /></Button>
      </form>
      <p className="auth-toggle">{mode === "signup" ? "Already have an account?" : "New to LaunchOrbit?"} <Link href={mode === "signup" ? "/login" : "/login?mode=signup"}>{mode === "signup" ? "Sign in" : "Create an account"}</Link></p>
    </div>
  );
}