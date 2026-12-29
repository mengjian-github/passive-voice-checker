// The site's shared header and footer. Each page renders them; the kit's
// Header and Footer carry the geometry, this file carries the site's nav,
// links and look (styles for the chrome live in app/globals.css).

"use client";

import { usePathname } from "next/navigation";
import { Brand, Footer, Header } from "@/components/Layout";
import siteConfig from "@/lib/site-config.json";

type SiteConfig = typeof siteConfig;

function navLinks(config: SiteConfig, current: string | null) {
  return config.nav.map((item: { label: string; href: string }) => (
    <a
      key={item.href}
      href={item.href}
      aria-current={
        current === item.href || (item.href !== "/" && current !== null && current.startsWith(item.href))
          ? "page"
          : undefined
      }
    >
      {item.label}
    </a>
  ));
}

export function SiteHeader({ config, currentPath }: { config?: SiteConfig; currentPath?: string }) {
  const pathname = usePathname();
  const current = currentPath ?? pathname;
  const active = config ?? siteConfig;
  const logoSrc = config && config.brandLogo ? config.brandLogo : siteConfig.brandLogo;
  return (
    <Header
      brand={
        <Brand name="Passive Voice Checker" logo={<img className="brand-logo" src={logoSrc} alt="" width={32} height={32} />} />
      }
      links={navLinks(active, current)}
      menuLabel="Menu"
    />
  );
}

export function SiteFooter({ config }: { config?: SiteConfig }) {
  const active = config ?? siteConfig;
  const groups = config ? config.footerGroups : siteConfig.footerGroups;
  return (
    <Footer
      smallprint={<p>{active.footerNote}</p>}
    >
      {groups.map((group: { title: string; links: { label: string; href: string }[] }) => (
        <div key={group.title} className="ss-footer-group">
          <h2>{group.title}</h2>
          <ul>
            {group.links.map((link) => (
              <li key={link.href}>
                <a href={link.href}>{link.label}</a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </Footer>
  );
}
