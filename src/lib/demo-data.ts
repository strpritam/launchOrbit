import type { Startup } from "@/lib/types";

export const demoMode = process.env.NODE_ENV !== "production" && process.env.LAUNCHORBIT_DEMO_MODE !== "false";

export const demoStartups: Startup[] = [
  {
    id: "demo-1", slug: "northstar-studio", name: "Northstar Studio", tagline: "A calmer way to build your next big idea.",
    introduction: "Northstar is a thoughtful workspace for small teams to turn scattered research into a clear, shared direction. Bring notes, customer signals and plans together, then move from insight to action without losing the thread.",
    website_url: "https://example.com", logo_text: "N", category: "Productivity", accent: "#456d65", created_at: "2026-11-30T12:00:00.000Z", is_demo: true,
    campaign: { id: "demo-c-1", total_paid_minor: 125000, currency: "USD", expires_at: "2026-12-07T12:00:00.000Z", rank: 1 },
  },
  {
    id: "demo-2", slug: "fieldnotes-ai", name: "Fieldnotes AI", tagline: "Customer conversations, made useful.",
    introduction: "An interview companion that helps research teams find themes across conversations while keeping the original context close.",
    website_url: "https://example.com", logo_text: "F", category: "Research", accent: "#765f4f", created_at: "2026-11-30T10:00:00.000Z", is_demo: true,
    campaign: { id: "demo-c-2", total_paid_minor: 84000, currency: "USD", expires_at: "2026-12-06T10:00:00.000Z", rank: 2 },
  },
  {
    id: "demo-3", slug: "morrow-health", name: "Morrow Health", tagline: "Small steps toward better everyday care.",
    introduction: "A care planning tool that makes it easier for independent clinics to keep patients informed between appointments.",
    website_url: "https://example.com", logo_text: "M", category: "Health", accent: "#4d657b", created_at: "2026-11-29T16:00:00.000Z", is_demo: true,
    campaign: { id: "demo-c-3", total_paid_minor: 51000, currency: "USD", expires_at: "2026-12-05T16:00:00.000Z", rank: 3 },
  },
  {
    id: "demo-4", slug: "common-table", name: "Common Table", tagline: "Make local food easier to find and share.",
    introduction: "A neighborhood directory connecting independent food makers with nearby customers and community kitchens.",
    website_url: "https://example.com", logo_text: "C", category: "Food & Drink", accent: "#76614a", created_at: "2026-11-29T09:00:00.000Z", is_demo: true,
    campaign: { id: "demo-c-4", total_paid_minor: 27500, currency: "USD", expires_at: "2026-12-03T09:00:00.000Z", rank: 4 },
  },
];

export const demoLaunches: Startup[] = [
  { ...demoStartups[1], id: "demo-d-1", slug: "fieldnotes-ai", created_at: "2026-12-01T10:00:00.000Z" },
  { ...demoStartups[2], id: "demo-d-2", slug: "morrow-health", created_at: "2026-12-01T09:00:00.000Z" },
  { ...demoStartups[3], id: "demo-d-3", slug: "common-table", created_at: "2026-12-01T08:00:00.000Z" },
];