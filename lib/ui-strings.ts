// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.
//
// How a page uses it: the page (a server component) knows its language
// (the resolved locale's code, or siteConfig.language) and passes
// `uiStringsFor(language)` to its "use client" tool as a prop; the tool
// renders `t.someKey`. This module imports nothing, so a client component
// that does import it ships only these strings, never lib/site-config.json.

/** Every string the site's code uses, in the primary language. */
const primary = {
  toolTitle: "Passive voice checker",
  draftLabel: "Your draft",
  draftPlaceholder: "Paste the draft you want checked. Nothing leaves your browser.",
  draftHint: "English text. Nothing is uploaded — the check runs entirely on this page.",
  checkReady: "Check my draft",
  checkNotReady: "Write or paste a draft to check",
  sampleLabel: "Try a sample",
  clearLabel: "Clear",
  statusAnalysed: "Checked {sentences} sentences — {passive} passive, {percent}% of the draft.",
  statusEmpty: "No draft to check yet.",
  statusNoPassives: "No passive constructions found — this draft reads in the active voice.",
  summaryLabel: "Passive share",
  summaryLine: "{passive} passive of {sentences} sentences",
  markedHeading: "Marked draft",
  markedLegend: "Amber marks a likely passive; a dotted mark means the participle may be an adjective.",
  flagsHeading: "Passive verbs found",
  reasonNone: "Nothing to rewrite — every sentence reads in the active voice.",
  rewriteLabel: "Full sentence",
  verbOnlyLabel: "Edit just the marked words",
  verbEditLabel: "Replacement for the marked words",
  verbEditHint: "Keep the surrounding words. Enter only the replacement for the highlight.",
  sentenceEditHint: "Enter a complete sentence. Leave this blank to keep the original.",
  multipleHint: "Several marks share this sentence. Edit just this highlight here or change the whole sentence in Your draft.",
  needsEdit: "Complete the wording or switch to the marked words before applying.",
  rewriteEditLabel: "Edit the rewrite before accepting it",
  acceptLabel: "Use rewrite",
  acceptedLabel: "Used",
  cleanHeading: "Clean draft",
  cleanHint: "Your draft with every rewrite you accepted applied.",
  copyLabel: "Copy clean draft",
  copiedLabel: "Copied",
  downloadLabel: "Download .txt",
  resetLabel: "Start over",
  confidenceLikely: "Likely passive",
  confidencePossible: "Possible passive",
  resultHeading: "Result",
  errorGeneric: "Something went wrong while checking. Your draft is unchanged — try again.",
  skipToContent: "Skip to content",
  undoSampleLabel: "Undo sample",
  sampleBadge: "Sample text — edit the draft or undo to go back to your own words.",
  faqHeading: "Questions people ask",
  closingCta: "Check my draft now",
    contactEmailPlaceholder: "you@example.com",
  contactMessagePlaceholder: "Tell me what you found and where it happened.",
  contactFormTitle: "Send a message",
    contactNameLabel: "Name (optional)",
    contactEmailLabel: "Your email",
    contactMessageLabel: "Message",
    contactSubmitLabel: "Send message",
    contactSendingLabel: "Sending…",
    contactErrorLabel: "Could not send right now. Please try again, or email us directly.",
    contactIdleLabel: "We reply to the email address you give above.",
    contactStatusSending: "Sending your message…",
    contactStatusSent: "Thanks — your message was stored. We will reply to your email.",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). Written
 * for that market, not translated word for word: its examples, units and
 * genres are the ones its visitors know. A key left out shows the primary
 * text, which QA reports on that locale's pages. */
const translations: Record<string, Partial<UiStrings>> = {
};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.toolErrorTooLarge, { limit: "50 MB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
