"use client";

import { useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";
import { LogOut } from "lucide-react";
import { getSupabasePublicConfig } from "@/lib/supabase/config";

export function SignOutButton() {
  const router = useRouter();
  async function signOut() {
    const config = getSupabasePublicConfig();
    if (config) await createBrowserClient(config.url, config.key).auth.signOut();
    router.replace("/");
    router.refresh();
  }
  return <button className="button-outline" onClick={signOut} type="button"><LogOut size={13} /> Sign out</button>;
}