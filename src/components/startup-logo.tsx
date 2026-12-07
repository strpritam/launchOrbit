import type { Startup } from "@/lib/types";

export function StartupLogo({ startup }: { startup: Pick<Startup, "name" | "logo_text" | "accent" | "logo_path"> }) {
  const storageUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const imageUrl = storageUrl && startup.logo_path
    ? `${storageUrl}/storage/v1/object/public/startup-logos/${startup.logo_path.split("/").map(encodeURIComponent).join("/")}`
    : undefined;
  return <span
    className="startup-logo"
    role="img"
    aria-label={`${startup.name} logo`}
    style={{ "--logo-bg": startup.accent, ...(imageUrl ? { backgroundImage: `url("${imageUrl}")`, backgroundSize: "cover", color: "transparent" } : {}) } as React.CSSProperties}
  >{startup.logo_text}</span>;
}