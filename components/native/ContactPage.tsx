// The contact page: a working form the site's Worker stores in its own D1
// database, styled in the site's system, placed where the eye lands.
"use client";

import { useState } from "react";
import DocPage from "./DocPage";
import contact from "@/content/contact.json";
import { uiStringsFor } from "@/lib/ui-strings";

type ContactStatus = "idle" | "sending" | "sent" | "error";

export default function ContactPage() {
  const t = uiStringsFor("en");
  const [status, setStatus] = useState<ContactStatus>("idle");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "").trim();
    const message = String(data.get("message") ?? "").trim();
    if (!email || !message || status === "sending") return;
    setStatus("sending");
    try {
      const res = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          message,
          path: window.location.pathname,
          website: String(data.get("website") ?? ""),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean };
      if (res.ok && body.ok) {
        setStatus("sent");
        form.reset();
      } else {
        setStatus("error");
      }
    } catch {
      setStatus("error");
    }
  }

  const statusText =
    status === "sending"
      ? t.contactStatusSending
      : status === "sent"
        ? t.contactStatusSent
        : status === "error"
          ? t.contactErrorLabel
          : t.contactIdleLabel;

  const form = (
    <section id="send-a-message" className="ss-section pvc-contact-section" aria-labelledby="send-a-message-title">
      <div className="pvc-contact-box">
        <h2 id="send-a-message-title">{t.contactFormTitle}</h2>
        <form data-shipsite-contact onSubmit={onSubmit} className="pvc-contact-form">
          <p aria-hidden="true" className="pvc-hp" style={{ position: "absolute", left: "-9999px", width: 1, height: 1, overflow: "hidden" }}>
            <label htmlFor="pvc-contact-website">Website</label>
            <input id="pvc-contact-website" type="text" name="website" tabIndex={-1} autoComplete="off" />
          </p>
          <div className="pvc-field">
            <label htmlFor="pvc-contact-email">{t.contactEmailLabel}</label>
            <input
              id="pvc-contact-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              maxLength={320}
              placeholder={t.contactEmailPlaceholder}
            />
          </div>
          <div className="pvc-field">
            <label htmlFor="pvc-contact-message">{t.contactMessageLabel}</label>
            <textarea
              id="pvc-contact-message"
              name="message"
              required
              minLength={10}
              maxLength={8000}
              rows={6}
              placeholder={t.contactMessagePlaceholder}
            />
          </div>
          <div className="pvc-contact-actions">
            <button type="submit" className="ss-btn ss-primary" disabled={status === "sending"}>
              {status === "sending" ? t.contactSendingLabel : t.contactSubmitLabel}
            </button>
          </div>
          <p className="pvc-contact-status" data-shipsite-status role="status" aria-live="polite" data-status={status}>
            {statusText}
          </p>
        </form>
      </div>
    </section>
  );

  return <DocPage copy={contact as never}>{form}</DocPage>;
}
