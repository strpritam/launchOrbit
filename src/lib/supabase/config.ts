export function getSupabasePublicConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key || /your-project|replace_me|your-supabase/i.test(`${url} ${key}`)) return null;
  try {
    const parsedUrl = new URL(url);
    if (parsedUrl.protocol !== "https:") return null;
    return { url: parsedUrl.origin, key };
  } catch {
    return null;
  }
}

export function getSupabaseServiceConfig() {
  const publicConfig = getSupabasePublicConfig();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!publicConfig || !serviceKey || /replace_me|your-supabase/i.test(serviceKey)) return null;
  return { ...publicConfig, serviceKey };
}

export function hasRazorpayCredentials() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  return Boolean(keyId && /^rzp_(test|live)_[A-Za-z0-9]+$/.test(keyId) && keySecret && !/replace_me|your-razorpay/i.test(keySecret));
}