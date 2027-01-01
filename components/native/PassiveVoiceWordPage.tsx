// Word guide (/passive-voice-word/): approved copy from content/passive-voice-word.json
// rendered verbatim in the same document-page family as /cookies/ (DocPage).
import { Section, Points, Faq, inline, type Point, type FaqEntry } from "@/components/Layout";
import { uiStringsFor } from "@/lib/ui-strings";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import guide from "@/content/passive-voice-word.json";

export default function PassiveVoiceWordPage({ route }: { route?: { path?: string; lastModified?: string } }) {
  const t = uiStringsFor("en");
  const path = route?.path ?? "/passive-voice-word/";
  const updatedAt = route?.lastModified ?? "2026-12-30";

  return (
    <>
      <a className="ss-skip" href="#main">{t.skipToContent}</a>
      <SiteHeader currentPath={path} />
      <main id="main" className="ss-doc pvc-doc pvc-guide">
        <div className="ss-doc-head">
          <h1>{guide.h1}</h1>
          <p className="ss-doc-lead">{guide.heroText}</p>
          <p className="pvc-note pvc-guide-updated">
            Last updated <time dateTime={updatedAt}>{updatedAt}</time>
          </p>
        </div>
        {guide.sections.map((section) => {
          const items = "items" in section && Array.isArray(section.items)
            ? section.items.map((item, index): Point => ({ title: item.title, text: item.body, key: `${index}` }))
            : undefined;
          return (
            <Section key={section.id} id={section.id} title={section.title}>
              {section.body}
              {items && items.length ? <Points items={items} /> : null}
            </Section>
          );
        })}
        {guide.faq.length ? (
          <Section id="questions" title={t.faqHeading}>
            <Faq items={guide.faq.map((entry, index) => ({ question: entry.question, answer: inline(entry.answer), key: `${index}` })) as FaqEntry[]} />
          </Section>
        ) : null}
        <Section id="related-pages" title="Related pages">
          <p>
            Check a paragraph from Word in the <a href="/">Passive Voice Checker</a>, measure how much of a draft is already active in the{" "}
            <a href="/active-voice-checker/">Active Voice Checker</a>, read the <a href="/passive-voice-checker-methodology/">checker methodology</a> for how flags are decided, or tell us about a flag on the <a href="/contact/">contact page</a>.
          </p>
        </Section>
        {guide.ctas && guide.ctas.length ? (
          <div className="pvc-doc-cta">
            {guide.ctas.map((c, i) => (
              <a key={i} className={c.primary ? "ss-btn ss-primary" : "ss-btn"} href={c.href}>{c.label}</a>
            ))}
          </div>
        ) : null}
      </main>
      <SiteFooter />
    </>
  );
}
