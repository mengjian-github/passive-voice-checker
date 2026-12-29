// Shared page shell for the site's document and contact pages: the approved
// copy rendered on the content column, sections in content order.
import { Section, Points, Closing, Faq, inline, type Point, type FaqEntry } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";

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
    heroText?: string;
    sections: SectionJson[];
    faq?: { question: string; answer: string }[];
  };
  children?: React.ReactNode;
}) {
  const sections = copy.sections;
  const regular = sections;
  return (
    <>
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
          <Section id="questions" title="Questions">
            <Faq items={copy.faq.map((f, i) => ({ question: f.question, answer: inline(f.answer), key: `${i}` })) as FaqEntry[]} />
          </Section>
        ) : null}
      </main>
      <SiteFooter />
    </>
  );
}
