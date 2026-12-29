// The home page: the checker itself is the first screen; the approved copy
// sits below it in the order content/home.json gives, ending back at the tool.
import { HeroTool, Section, Points, Closing, Faq, inline, type Point, type FaqEntry } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import PassiveChecker from "./PassiveChecker";
import { uiStringsFor } from "@/lib/ui-strings";
import home from "@/content/home.json";

type SectionJson = {
  id: string;
  title: string;
  body?: string;
  items?: { title?: string; text?: string }[];
  steps?: { title?: string; body?: string }[];
};

function points(list: { title?: string; text?: string }[] | undefined): Point[] | undefined {
  if (!list || !list.length) return undefined;
  return list.map((item, i) => ({ title: item.title, text: item.text, key: `${i}` }));
}

export default function HomePage() {
  const t = uiStringsFor("en");
  const sections = home.sections as SectionJson[];
  const regular = sections.slice(0, -1);
  const last = sections[sections.length - 1];
  return (
    <>
      <a className="ss-skip" href="#main">{t.skipToContent}</a>
      <SiteHeader />
      <main id="main">
        <HeroTool id="tool" title={home.h1} intro={home.heroText}>
          <PassiveChecker t={t} />
        </HeroTool>
        {regular.map((s) => (
          <Section key={s.id} id={s.id} title={s.title} lead={s.body ? inline(s.body) : undefined}>
            {points(s.items) ? <Points items={points(s.items)!} /> : null}
            {s.steps && s.steps.length ? (
              <Points
                ordered
                items={s.steps.map((st, i) => ({ title: st.title, text: st.body, key: `${i}` }))}
              />
            ) : null}
          </Section>
        ))}
        {home.faq.length ? (
          <Section id="questions" title={t.faqHeading}>
            <Faq items={home.faq.map((f, i) => ({ question: f.question, answer: inline(f.answer), key: `${i}` })) as FaqEntry[]} />
          </Section>
        ) : null}
        {last ? (
          <Closing id={last.id} title={last.title} line={inline(last.body ?? "")} action={<a href="#tool">{t.closingCta}</a>} />
        ) : null}
      </main>
      <SiteFooter />
    </>
  );
}
