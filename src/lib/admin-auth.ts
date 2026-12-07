import { NextResponse } from "next/server";
import { getSupabaseAuth } from "@/lib/supabase/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export async function getAdminContext() {
  const auth = await getSupabaseAuth();
  if (!auth) return { auth: null, user: null, admin: null, error: NextResponse.json({ error: "Supabase is not configured." }, { status: 503 }) };
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return { auth, user: null, admin: null, error: NextResponse.json({ error: "Sign in required." }, { status: 401 }) };
  const { data: profile } = await auth.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin") return { auth, user, admin: null, error: NextResponse.json({ error: "Admin access required." }, { status: 403 }) };
  const admin = getSupabaseAdmin();
  if (!admin) return { auth, user, admin: null, error: NextResponse.json({ error: "Admin service is not configured." }, { status: 503 }) };
  return { auth, user, admin, error: null };
}