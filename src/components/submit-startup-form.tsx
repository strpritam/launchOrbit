"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, LoaderCircle } from "lucide-react";
import type { Startup } from "@/lib/types";

const categories = ["AI & Machine Learning", "Developer tools", "Productivity", "Design", "Finance", "Health", "Climate", "Education", "Other"];

export function SubmitStartupForm({ startup }: { startup?: Startup }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const editing = Boolean(startup?.id);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const form = event.currentTarget;
    const formData = new FormData(form);
    let logoPath = startup?.logo_path ?? "";
    const logo = formData.get("logo");
    if (logo instanceof File && logo.size > 0) {
      const uploadData = new FormData();
      uploadData.set("file", logo);
      const uploadResponse = await fetch("/api/startups/logo", { method: "POST", body: uploadData });
      const uploaded = await uploadResponse.json();
      if (!uploadResponse.ok) {
        setError(uploaded.error ?? "Logo upload failed.");
        setLoading(false);
        return;
      }
      logoPath = uploaded.logo_path;
    }
    const payload = {
      name: String(formData.get("name")),
      tagline: String(formData.get("tagline")),
      introduction: String(formData.get("introduction")),
      website_url: String(formData.get("website_url")),
      category: String(formData.get("category")),
      logo_path: logoPath || null,
      website: String(formData.get("company_website")),
    };
    const endpoint = editing ? `/api/startups/${startup?.id}` : "/api/startups";
    const response = await fetch(endpoint, { method: editing ? "PATCH" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
    const result = await response.json();
    setLoading(false);
    if (!response.ok) {
      setError(result.error ?? "Could not save your startup.");
      return;
    }
    router.push("/dashboard?submitted=1");
    router.refresh();
  }

  return <form className="content-panel" onSubmit={submit}>
    <div className="form-grid">
      <label className="field">Product name<input name="name" defaultValue={startup?.name} minLength={2} maxLength={80} required /></label>
      <label className="field">Website URL<input name="website_url" type="url" inputMode="url" placeholder="https://yourproduct.com" defaultValue={startup?.website_url} maxLength={2048} required /></label>
      <label className="field field-full">One-line introduction<input name="tagline" defaultValue={startup?.tagline} minLength={8} maxLength={140} required /><span className="field-hint">A clear sentence that tells people what your product does.</span></label>
      <label className="field field-full">Product introduction<textarea name="introduction" defaultValue={startup?.introduction} minLength={30} maxLength={3000} required /><span className="field-hint">Share who it is for, what it helps them do, and what makes it useful.</span></label>
      <label className="field">Category<select name="category" defaultValue={startup?.category ?? categories[0]} required>{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
      <label className="field">Logo<input name="logo" type="file" accept="image/png,image/jpeg,image/webp" /><span className="field-hint">Optional. PNG, JPG or WebP, up to 2 MB.</span></label>
      <label className="field" style={{ position: "absolute", left: "-10000px" }} aria-hidden="true">Company website<input name="company_website" tabIndex={-1} autoComplete="off" /></label>
      {error && <div className="form-error field-full" role="alert">{error}</div>}
      <div className="field-full" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 18, flexWrap: "wrap", marginTop: 4 }}>
        <span className="field-hint">Free daily launches are reviewed before publishing. Promotions are optional and paid separately.</span>
        <button className="button-primary" type="submit" disabled={loading}>{loading ? <LoaderCircle size={14} /> : null}{editing ? "Save changes" : "Submit for review"}<ArrowRight size={13} /></button>
      </div>
    </div>
  </form>;
}