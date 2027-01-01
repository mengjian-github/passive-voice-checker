// Methodology article (/passive-voice-checker-methodology/): approved copy from
// content/passive-voice-checker-methodology.json rendered verbatim in the same
// document-page family as /passive-voice-word/ (DocPage).
import { Section, Points, Faq, inline, type Point, type FaqEntry } from "@/components/Layout";
import { uiStringsFor } from "@/lib/ui-strings";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import guide from "@/content/passive-voice-checker-methodology.json";

type SectionJson = {
  id: string;
  title: string;
  body?: string;
  items?: { title?: string; body?: string }[];
};

export default function PassiveVoiceCheckerMethodologyPage({ route }: { route?: { path?: string; lastModified?: string } }) {
  const t = uiStringsFor("en");
  const path = route?.path ?? "/passive-voice-checker-methodology/";
  const updatedAt = route?.lastModified ?? "2026-12-30";
  const sections = guide.sections as SectionJson[];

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
        {sections.map((section) => {
          const items = Array.isArray(section.items)
            ? section.items.map((item, index): Point => ({ title: item.title ?? "", text: item.body ?? "", key: `${index}` }))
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
            Check a paragraph with the <a href="/">Passive Voice Checker</a>, read the word-level guide on{" "}
            <a href="/passive-voice-word/">passive voice words</a>, measure how much of a draft is already active in the{" "}
            <a href="/active-voice-checker/">Active Voice Checker</a>, or tell us about a flag on the{" "}
            <a href="/contact/">contact page</a>.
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
