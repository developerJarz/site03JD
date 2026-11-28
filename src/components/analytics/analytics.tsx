"use client";

import Link from "next/link";
import Script from "next/script";
import { useEffect, useState, useSyncExternalStore } from "react";
import { CONSENT_EVENT, GA_ID, GTM_ID, analyticsEnabled, readConsent, saveConsent, track, type Consent } from "@/lib/analytics";
import {
  buildClarityCode,
  buildGtagBootstrapCode,
  buildGtmStandardCode,
  buildLinkedInCode,
  buildMetaPixelCode,
  buildTikTokPixelCode,
} from "@/lib/marketing-tags";
import type { MarketingSettings } from "@/types/content";

const OPEN_EVENT = "jd:consent-open";

/** Consent lives in localStorage; "pending" on the server so the banner never renders into static HTML. */
function subscribeConsent(onChange: () => void) {
  window.addEventListener(CONSENT_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CONSENT_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/**
 * Click tracking (phone & WhatsApp) + optional consent banner and deferred
 * tag loading when `marketing.requireConsent` or env-only analytics is enabled.
 */
export function Analytics({ marketing }: { marketing?: MarketingSettings }) {
  const consent = useSyncExternalStore<Consent | null | "pending">(subscribeConsent, readConsent, () => "pending");
  const [reopened, setReopened] = useState(false);

  const hasCmsTags = Boolean(
    marketing?.enabled &&
      (marketing.gtmTags.some((t) => t.enabled && t.id.trim()) ||
        marketing.gaMeasurementIds.some((t) => t.enabled && t.id.trim()) ||
        marketing.googleAdsIds.some((t) => t.enabled && t.id.trim()) ||
        marketing.metaPixels.some((t) => t.enabled && t.id.trim()) ||
        marketing.tiktokPixels.some((t) => t.enabled && t.id.trim()) ||
        marketing.linkedinPartnerIds.some((t) => t.enabled && t.id.trim()) ||
        marketing.clarityIds.some((t) => t.enabled && t.id.trim()) ||
        marketing.customSnippets.some((s) => s.enabled && s.code.trim())),
  );

  const consentModeActive = Boolean((marketing?.enabled && marketing.requireConsent && hasCmsTags) || (!hasCmsTags && analyticsEnabled));
  const listenersActive = Boolean(hasCmsTags || analyticsEnabled);
  const asking = consentModeActive && (consent === null || reopened);

  useEffect(() => {
    if (!consentModeActive) return;
    const onOpen = () => setReopened(true);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, [consentModeActive]);

  // One listener covers every phone and WhatsApp link on the site.
  useEffect(() => {
    if (!listenersActive) return;
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      const href = a?.getAttribute("href") ?? "";
      const where = { page_path: location.pathname };
      if (href.startsWith("tel:")) track("click_call", { ...where, phone: href.slice(4) });
      else if (/^https?:\/\/(wa\.me|api\.whatsapp\.com)\//.test(href)) track("click_whatsapp", where);
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, [listenersActive]);

  if (!consentModeActive) return null;

  const choose = (value: Consent) => {
    saveConsent(value);
    setReopened(false);
    // A withdrawn consent stops Google tags that are already running on this page.
    if (value === "denied") {
      (window as Window & { gtag?: (...a: unknown[]) => void }).gtag?.("consent", "update", {
        analytics_storage: "denied",
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied",
      });
    }
  };

  return (
    <>
      {consent === "granted" && <ConsentedTags marketing={hasCmsTags ? marketing : undefined} />}
      {asking && (
        <section
          aria-label="Cookie preferences"
          className="theme-dark fixed inset-x-4 bottom-4 z-[70] rounded-3xl border border-white/10 bg-ink-900 p-5 text-sm text-white/75 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.7)] sm:right-auto sm:max-w-sm"
        >
          <p className="font-medium text-white">Help us improve the site?</p>
          <p className="mt-1.5 leading-relaxed">
            With your OK we use analytics cookies to see which pages are useful and to count enquiries. Nothing is loaded unless you allow it.{" "}
            <Link href="/privacy-policy" className="text-brand-300 underline underline-offset-2 hover:text-white">
              Privacy policy
            </Link>
          </p>
          <div className="mt-4 flex gap-2">
            <button type="button" onClick={() => choose("granted")} className="rounded-full bg-brand-500 px-4 py-2 font-medium text-ink-950 transition-colors hover:bg-brand-400">
              Allow analytics
            </button>
            <button type="button" onClick={() => choose("denied")} className="rounded-full border border-white/20 px-4 py-2 font-medium text-white transition-colors hover:border-white">
              No thanks
            </button>
          </div>
        </section>
      )}
    </>
  );
}

/** Reopens the consent banner (footer "Cookie settings"). */
export function CookieSettingsButton({ className }: { className?: string }) {
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))} className={className}>
      Cookie settings
    </button>
  );
}

/** Loaded only after consent when consent mode is enabled. */
function ConsentedTags({ marketing }: { marketing?: MarketingSettings }) {
  if (marketing) {
    const activeGtm = marketing.gtmTags.filter((t) => t.enabled && t.id.trim());
    const activeGaIds = marketing.gaMeasurementIds.filter((t) => t.enabled && t.id.trim()).map((t) => t.id.trim());
    const activeAdsIds = marketing.googleAdsIds.filter((t) => t.enabled && t.id.trim()).map((t) => t.id.trim());
    const allGtagIds = [...activeGaIds, ...activeAdsIds];
    const activeMetaIds = marketing.metaPixels.filter((t) => t.enabled && t.id.trim()).map((t) => t.id.trim());
    const activeTiktokIds = marketing.tiktokPixels.filter((t) => t.enabled && t.id.trim()).map((t) => t.id.trim());
    const activeLinkedinIds = marketing.linkedinPartnerIds.filter((t) => t.enabled && t.id.trim()).map((t) => t.id.trim());
    const activeClarityIds = marketing.clarityIds.filter((t) => t.enabled && t.id.trim()).map((t) => t.id.trim());
    const primaryGtagId = allGtagIds[0];

    return (
      <>
        {primaryGtagId && (
          <>
            <Script id="consent-gtag-init" strategy="afterInteractive">
              {buildGtagBootstrapCode(allGtagIds)}
            </Script>
            <Script src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(primaryGtagId)}`} strategy="afterInteractive" />
          </>
        )}
        {activeGtm.map((tag) =>
          tag.mode === "gtag" ? (
            <Script key={`consent-gtm-${tag.id}`} id={`consent-gtm-gtag-${tag.id}`} strategy="afterInteractive">
              {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());var s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tag.id.trim())}';document.head.appendChild(s);`}
            </Script>
          ) : (
            <Script key={`consent-gtm-${tag.id}`} id={`consent-gtm-${tag.id}`} strategy="afterInteractive">
              {buildGtmStandardCode(tag.id.trim())}
            </Script>
          ),
        )}
        {activeMetaIds.length > 0 && (
          <Script id="consent-meta-pixel" strategy="afterInteractive">
            {buildMetaPixelCode(activeMetaIds)}
          </Script>
        )}
        {activeTiktokIds.length > 0 && (
          <Script id="consent-tiktok-pixel" strategy="afterInteractive">
            {buildTikTokPixelCode(activeTiktokIds)}
          </Script>
        )}
        {activeLinkedinIds.length > 0 && (
          <Script id="consent-linkedin-insight" strategy="afterInteractive">
            {buildLinkedInCode(activeLinkedinIds)}
          </Script>
        )}
        {activeClarityIds.length > 0 && (
          <Script id="consent-clarity" strategy="afterInteractive">
            {buildClarityCode(activeClarityIds)}
          </Script>
        )}
      </>
    );
  }

  const consentDefaults = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});`;
  if (GTM_ID) {
    return (
      <Script id="gtm" strategy="afterInteractive">
        {`${consentDefaults}dataLayer.push({'gtm.start':Date.now(),event:'gtm.js'});var s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(GTM_ID)}';document.head.appendChild(s);`}
      </Script>
    );
  }
  return (
    <>
      <Script id="ga-init" strategy="afterInteractive">
        {`${consentDefaults}gtag('js',new Date());gtag('config','${encodeURIComponent(GA_ID)}');`}
      </Script>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`} strategy="afterInteractive" />
    </>
  );
}
