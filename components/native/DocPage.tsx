// Shared page shell for the site's document and contact pages: the approved
// copy rendered on the content column, sections in content order.
import { Section, Points, Closing, Faq, inline, type Point, type FaqEntry } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";

type SectionJson = {
  id: string;
  title: string;
  body?: string;
  items?: { title?: string; text?: string }[];
};

export function DocPage({
  copy,
  children,
}: {
  copy: {
    h1: string;
    ctas?: { label: string; href: string; primary?: boolean }[];
    heroText?: string;
    sections: SectionJson[];
    faq?: { question: string; answer: string }[];
  };
  ctas?: { label: string; href: string; primary?: boolean }[];
  children?: React.ReactNode;
}) {
  const sections = copy.sections;
  const regular = sections;
  const t = uiStringsFor("en");
  return (
    <>
      <a className="ss-skip" href="#main">{t.skipToContent}</a>
      <SiteHeader />
      <main id="main" className="ss-doc pvc-doc">
        <div className="ss-doc-head">
          <h1>{copy.h1}</h1>
          {copy.heroText ? <p className="ss-doc-lead">{copy.heroText}</p> : null}
        </div>
        {children}
        {regular.map((s) => (
          <Section key={s.id} id={s.id} title={s.title} lead={s.body ? inline(s.body) : undefined}>
            {s.items && s.items.length ? (
              <Points
                items={s.items.map((item, i) => ({ title: item.title, text: item.text, key: `${i}` })) as Point[]}
              />
            ) : null}
          </Section>
        ))}
        {copy.faq && copy.faq.length ? (
          <Section id="questions" title={t.faqHeading}>
            <Faq items={copy.faq.map((f, i) => ({ question: f.question, answer: inline(f.answer), key: `${i}` })) as FaqEntry[]} />
          </Section>
        ) : null}
        {copy.ctas && copy.ctas.length ? (
          <div className="pvc-doc-cta">
            {copy.ctas.map((c, i) => (
              <a key={i} className={c.primary ? "ss-btn ss-primary" : "ss-btn"} href={c.href}>{c.label}</a>
            ))}
          </div>
        ) : null}
      </main>
      <SiteFooter />
    </>
  );
}

export default DocPage;
