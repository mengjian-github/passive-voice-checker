// The contact page: a working form the site's Worker stores in its own D1
// database, styled in the site's system, with the address line the eye lands on.
"use client";

import { useState } from "react";
import { Section } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import contact from "@/content/contact.json";

export default function ContactPage() {
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setStatus(null);
    try {
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: (form.elements.namedItem("email") as HTMLInputElement).value,
          message: (form.elements.namedItem("message") as HTMLTextAreaElement).value,
        }),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (response.ok && data?.ok) {
        setStatus("Your message was sent. Thank you — a reply goes to the email you left.");
        form.reset();
      } else {
        setStatus(data?.error || "Your message could not be sent just now. Please try again.");
      }
    } catch {
      setStatus("Your message could not be sent just now. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <SiteHeader />
      <main id="main" className="ss-doc">
        <div className="ss-doc-head">
          <h1>{contact.h1}</h1>
          {contact.heroText ? <p className="ss-doc-lead">{contact.heroText}</p> : null}
        </div>
        <Section id="send" title="Send a message">
          <form data-shipsite-contact onSubmit={submit} className="pvc-contact-form pvc-workbench">
            <label className="pvc-field">
              <span className="pvc-field-label">Your email</span>
              <input type="email" name="email" required autoComplete="email" placeholder="you@example.com" />
            </label>
            <label className="pvc-field">
              <span className="pvc-field-label">Message</span>
              <textarea name="message" required rows={6} placeholder="What is this about?" />
            </label>
            <button type="submit" className="pvc-btn-primary" disabled={busy} aria-busy={busy}>
              {busy ? "Sending…" : "Send message"}
            </button>
            <p data-shipsite-status role="status" aria-live="polite" className="pvc-status">
              {status ?? "Your message stays between you and the site operator."}
            </p>
          </form>
        </Section>
        {(contact.sections as { id: string; title: string; body?: string; items?: { title?: string; text?: string }[] }[]).map((s) => (
          <Section key={s.id} id={s.id} title={s.title} lead={s.body}>
            {s.items && s.items.length ? (
              <ul className="ss-points">
                {s.items.map((item, i) => (
                  <li key={i}>
                    {item.title ? <strong>{item.title}</strong> : null}
                    {item.title && item.text ? " — " : ""}
                    {item.text}
                  </li>
                ))}
              </ul>
            ) : null}
          </Section>
        ))}
      </main>
      <SiteFooter />
    </>
  );
}
