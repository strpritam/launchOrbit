import Link from "next/link";
import { Rocket } from "lucide-react";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="content-width footer-inner">
        <div>
          <Link className="brand" href="/"><span className="brand-symbol"><Rocket size={14} /></span><span>launchorbit</span></Link>
          <div className="footer-note" style={{ marginTop: 10 }}>A clearer signal for what&apos;s being built.</div>
        </div>
        <nav className="footer-links" aria-label="Footer navigation">
          <Link href="/launches">Launches</Link><Link href="/explore">Explore</Link><Link href="/pricing">Pricing</Link><Link href="/submit">Submit</Link>
        </nav>
        <span className="footer-note">© {new Date().getFullYear()} LaunchOrbit</span>
      </div>
    </footer>
  );
}