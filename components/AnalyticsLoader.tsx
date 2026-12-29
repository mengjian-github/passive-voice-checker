"use client";
// The site's own analytics loader. Renders nothing: on a production build it
// appends every tag lib/site-config.json's analyticsTags carries to
// document.head exactly once, with the vendor's bootstrap written as ordinary
// code (never script text). On a preview build it does nothing, so QA's
// browser and the preview stay free of analytics beacons.
import { useEffect } from "react";

export type AnalyticsTags = {
  ga4?: string;
  gtm?: string;
  clarity?: string;
  cloudflare?: string;
  plausible?: { src?: string; domain?: string };
};

declare global {
  interface Window {
    dataLayer: unknown[];
    gtag: (...args: unknown[]) => void;
    clarity: ((...args: unknown[]) => void) & { q?: unknown[] };
  }
}

function addScript(src: string, attrs: Record<string, string> = {}) {
  const script = document.createElement("script");
  script.src = src;
  script.async = true;
  for (const [name, value] of Object.entries(attrs)) script.setAttribute(name, value);
  document.head.appendChild(script);
}

export function AnalyticsLoader({ tags }: { tags?: AnalyticsTags }) {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    if (!tags || document.querySelector("script[data-analytics-loader]")) return;

    // Mark every script this loader adds so a rerun can never duplicate one.
    const guard = (src: string) => `script[src="${CSS.escape(src)}"][data-analytics-loader]`;
    const once = (src: string, attrs: Record<string, string> = {}) => {
      if (document.querySelector(guard(src))) return;
      addScript(src, { ...attrs, "data-analytics-loader": "" });
    };

    if (tags.ga4) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function gtag() {
        window.dataLayer.push(arguments);
      };
      window.gtag("js", new Date());
      window.gtag("config", tags.ga4);
      once(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga4)}`);
    }
    if (tags.gtm) {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      once(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tags.gtm)}`);
    }
    if (tags.clarity) {
      window.clarity =
        window.clarity ||
        function clarity() {
          (window.clarity.q = window.clarity.q || []).push(arguments);
        };
      once(`https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity)}`);
    }
    if (tags.cloudflare) {
      once("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
      });
    }
    if (tags.plausible?.src) {
      let src: URL | null = null;
      try {
        src = new URL(tags.plausible.src);
      } catch {
        src = null;
      }
      if (src && src.protocol === "https:") {
        once(src.toString(), { "data-domain": tags.plausible.domain ?? "" });
      }
    }
  }, []);
  return null;
}
