// Active Voice Checker (/active-voice-checker/): approved copy from
// content/active-voice-checker.json, rendered verbatim in the same
// document/tool family as the home checker and /passive-voice-word/.
import { HeroTool, Section, Points, Closing, Faq, inline, type Point, type FaqEntry } from "@/components/Layout";
import { uiStringsFor } from "@/lib/ui-strings";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import PassiveChecker from "./PassiveChecker";
import guide from "@/content/active-voice-checker.json";

type SectionJson = {
  id: string;
  title: string;
  body?: string;
  items?: { title?: string; body?: string }[];
};

export default function ActiveVoiceCheckerPage({ route }: { route?: { path?: string; lastModified?: string } }) {
  const t = uiStringsFor("en");
  const path = route?.path ?? "/active-voice-checker/";
  const updatedAt = route?.lastModified ?? "2026-12-31";
  const sections = guide.sections as SectionJson[];
  const closingIndex = sections.findIndex((s) => s.id === "check-your-draft");
  const closing = closingIndex >= 0 ? sections[closingIndex] : null;
  const body = sections.filter((_, i) => i !== closingIndex);

  return (
    <>
      <a className="ss-skip" href="#main">{t.skipToContent}</a>
      <SiteHeader currentPath={path} />
      <main id="main">
        <HeroTool id="tool" title={guide.h1} intro={guide.heroText}>
          <PassiveChecker t={t} />
        </HeroTool>
        <div className="ss-doc pvc-doc pvc-guide">
          <p className="pvc-note pvc-guide-updated">
            Last updated <time dateTime={updatedAt}>{updatedAt}</time>
          </p>
          {body.map((section) => {
            const items = Array.isArray(section.items)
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
              For the opposite pass, sentence by sentence, open the <a href="/passive-voice-word/">guide to checking passive voice in Word</a>,
              the main <a href="/">Passive Voice Checker</a>, read the <a href="/passive-voice-checker-methodology/">checker methodology</a> for how flags are decided, or tell us about a flag on the <a href="/contact/">contact page</a>.
            </p>
          </Section>
          {closing ? (
            <Closing
              id={closing.id}
              title={closing.title}
              line={inline(closing.body ?? "")}
              action={<a href="#tool">{t.closingCta}</a>}
            />
          ) : null}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
