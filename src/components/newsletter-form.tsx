"use client";

import { FormEvent, useState } from "react";
import { ArrowRight, Check } from "lucide-react";

export function NewsletterForm() {
  const [status, setStatus] = useState<"idle" | "success" | "error">("idle");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("idle");
    const form = event.currentTarget;
    const formData = new FormData(event.currentTarget);
    const response = await fetch("/api/newsletter", { method: "POST", body: JSON.stringify({ email: formData.get("email"), website: formData.get("website") }), headers: { "content-type": "application/json" } });
    setStatus(response.ok ? "success" : "error");
    if (response.ok) form.reset();
  }

  return (
    <form className="newsletter-form" onSubmit={submit}>
      <input type="email" name="email" placeholder="you@company.com" aria-label="Email address" required />
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: "absolute", left: "-10000px" }} />
      <button className="button-quiet" type="submit">{status === "success" ? <><Check size={13} /> You&apos;re in</> : <>Join the list <ArrowRight size={13} /></>}</button>
      {status === "error" && <span className="form-error">Could not subscribe. Try again shortly.</span>}
    </form>
  );
}