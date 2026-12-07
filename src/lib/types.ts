export type Startup = {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  introduction: string;
  website_url: string;
  logo_path?: string | null;
  logo_text: string;
  category: string;
  accent: string;
  created_at: string;
  is_demo?: boolean;
  campaign?: {
    id: string;
    total_paid_minor: number;
    currency: string;
    expires_at: string;
    rank?: number;
  };
};

export type PromotionRule = {
  minimum_amount_minor: number;
  currency: string;
  duration_days: number;
  enabled: boolean;
};