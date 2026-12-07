"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, LoaderCircle, ShieldAlert } from "lucide-react";
import { minorToMajorString } from "@/lib/currency";

type Rule = { minimum_amount_minor: number; currency: string; duration_days: number; enabled: boolean };

export function AdminReviewAction({ startupId }: { startupId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function review(status: "approved" | "rejected") {
    setBusy(true); setError("");
    const response = await fetch(`/api/admin/startups/${startupId}/review`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ status, launch_date: new Date().toISOString().slice(0, 10) }) });
    const result = await response.json();
    setBusy(false);
    if (!response.ok) { setError(result.error ?? "Action failed."); return; }
    router.refresh();
  }
  return <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
    <button className="button-primary" type="button" disabled={busy} onClick={() => review("approved")}>{busy ? <LoaderCircle size={12} /> : <Check size={12} />} Approve</button>
    <button className="button-outline" type="button" disabled={busy} onClick={() => review("rejected")}>Reject</button>
    {error && <span className="form-error">{error}</span>}
  </div>;
}

export function AdminRuleForm({ rule }: { rule: Rule }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    const data = new FormData(event.currentTarget);
    const response = await fetch("/api/admin/promotion-rules", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ minimum_amount_major: data.get("minimum_amount_major"), currency: data.get("currency"), duration_days: data.get("duration_days"), enabled: data.get("enabled") === "on" }) });
    const result = await response.json(); setBusy(false);
    if (!response.ok) { setError(result.error ?? "Could not save settings."); return; }
    setMessage("Rules updated."); router.refresh();
  }
  return <form className="content-panel" onSubmit={save}>
    <div className="section-heading"><div><div className="section-kicker">Board configuration</div><h2 className="section-title" style={{ fontSize: 22 }}>Promotion rules</h2></div></div>
    <div className="form-grid">
      <label className="field">Minimum amount<input name="minimum_amount_major" type="number" min={minorToMajorString(1, rule.currency)} step={minorToMajorString(1, rule.currency)} defaultValue={minorToMajorString(rule.minimum_amount_minor, rule.currency)} required /></label>
      <label className="field">Currency<input name="currency" minLength={3} maxLength={3} defaultValue={rule.currency} required /></label>
      <label className="field">Campaign duration (days)<input name="duration_days" type="number" min="1" max="90" defaultValue={rule.duration_days} required /></label>
      <label className="field" style={{ alignContent: "end" }}>Campaigns enabled <span style={{ display: "flex", alignItems: "center", gap: 9, minHeight: 40 }}><input name="enabled" type="checkbox" defaultChecked={rule.enabled} style={{ width: 16, height: 16, accentColor: "#83e0bb" }} />Accept new paid campaigns</span></label>
      {error && <div className="field-full form-error" role="alert">{error}</div>}
      {message && <div className="field-full form-success" role="status">{message}</div>}
      <div className="field-full"><button className="button-primary" disabled={busy} type="submit">{busy ? <LoaderCircle size={13} /> : null}Save rules</button></div>
    </div>
    <p className="field-hint" style={{ margin: "14px 0 0" }}><ShieldAlert size={11} style={{ verticalAlign: "-2px", marginRight: 4 }} />Currency can change only when no active campaigns remain, keeping rankings comparable.</p>
  </form>;
}

export function AdminRefundAction({ paymentId }: { paymentId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function refund() {
    if (!window.confirm("Request a full refund through Razorpay? The campaign will leave the leaderboard after Razorpay confirms the refund.")) return;
    setBusy(true); setError("");
    const response = await fetch(`/api/admin/refunds/${paymentId}`, { method: "POST" });
    const result = await response.json(); setBusy(false);
    if (!response.ok) { setError(result.error ?? "Refund request failed."); return; }
    router.refresh();
  }
  return <div><button className="button-outline" type="button" disabled={busy} onClick={refund}>{busy ? <LoaderCircle size={12} /> : null}Request refund</button>{error && <div className="form-error">{error}</div>}</div>;
}

export function AdminUserRole({ userId, role }: { userId: string; role: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  async function update(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    const roleValue = new FormData(event.currentTarget).get("role");
    const response = await fetch(`/api/admin/users/${userId}/role`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ role: roleValue }) });
    const result = await response.json();
    if (!response.ok) { setError(result.error ?? "Could not update role."); return; }
    router.refresh();
  }
  return <form onSubmit={update} style={{ display: "flex", alignItems: "center", gap: 6 }}>
    <select className="auth-input" name="role" defaultValue={role} aria-label={`Role for ${userId}`} style={{ width: 110, padding: "7px 8px" }}><option value="founder">Founder</option><option value="admin">Admin</option></select>
    <button className="button-outline" type="submit">Save</button>{error && <span className="form-error">{error}</span>}
  </form>;
}

export function AdminCampaignAction({ campaignId, status }: { campaignId: string; status: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  async function update(nextStatus: "paused" | "active" | "canceled") {
    setError("");
    const response = await fetch(`/api/admin/campaigns/${campaignId}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: nextStatus }) });
    const result = await response.json();
    if (!response.ok) { setError(result.error ?? "Could not update campaign."); return; }
    router.refresh();
  }
  return <div><div style={{ display: "flex", gap: 6 }}>{status === "active" ? <button className="button-outline" type="button" onClick={() => update("paused")}>Pause</button> : status === "paused" ? <button className="button-outline" type="button" onClick={() => update("active")}>Resume</button> : null}{!["canceled", "expired"].includes(status) && <button className="button-outline" type="button" onClick={() => update("canceled")}>Cancel</button>}</div>{error && <span className="form-error">{error}</span>}</div>;
}