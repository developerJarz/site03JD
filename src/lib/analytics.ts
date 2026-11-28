/**
 * Conversion & click event dispatcher.
 *
 * Works with both admin-managed tags (GTM, GA4, Google Ads, Meta Pixel,
 * TikTok Pixel) and optional env-only tags (`NEXT_PUBLIC_GA_ID` /
 * `NEXT_PUBLIC_GTM_ID`). When consent mode is active, events are dropped until
 * the visitor accepts analytics cookies.
 */
export const GA_ID = process.env.NEXT_PUBLIC_GA_ID?.trim() || "";
export const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID?.trim() || "";
export const analyticsEnabled = Boolean(GA_ID || GTM_ID);

export const CONSENT_KEY = "jd-analytics-consent";
export const CONSENT_EVENT = "jd:consent";
export type Consent = "granted" | "denied";

type Params = Record<string, string | number | boolean | undefined>;
type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  fbq?: (...args: unknown[]) => void;
  ttq?: { track?: (event: string, data?: Params) => void };
  __jdConsentRequired?: boolean;
  __jdSkipTracking?: boolean;
};

export function readConsent(): Consent | null {
  try {
    const v = localStorage.getItem(CONSENT_KEY);
    return v === "granted" || v === "denied" ? v : null;
  } catch {
    return null;
  }
}

export function saveConsent(value: Consent) {
  try {
    localStorage.setItem(CONSENT_KEY, value);
  } catch {
    /* storage blocked — the choice lasts for this page view only */
  }
  window.dispatchEvent(new CustomEvent<Consent>(CONSENT_EVENT, { detail: value }));
}

/** Sends a conversion event: `generate_lead`, `click_call`, `click_whatsapp`… */
export function track(event: string, params: Params = {}) {
  if (typeof window === "undefined") return;
  const w = window as AnalyticsWindow;
  if (w.__jdSkipTracking) return;

  const consentRequired = w.__jdConsentRequired ?? analyticsEnabled;
  if (consentRequired && readConsent() !== "granted") return;

  const hasTargets = Boolean(analyticsEnabled || w.dataLayer || w.gtag || w.fbq || w.ttq);
  if (!hasTargets) return;

  const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== ""));

  if (GTM_ID || (Array.isArray(w.dataLayer) && !w.gtag)) {
    (w.dataLayer ??= []).push({ event, ...clean });
  } else if (w.gtag) {
    w.gtag("event", event, clean);
  } else if (w.dataLayer) {
    w.dataLayer.push({ event, ...clean });
  }

  if (w.fbq) {
    if (event === "generate_lead") w.fbq("track", "Lead", clean);
    else if (event === "click_call" || event === "click_whatsapp") w.fbq("track", "Contact", clean);
    else w.fbq("trackCustom", event, clean);
  }

  if (w.ttq?.track) {
    if (event === "generate_lead") w.ttq.track("SubmitForm", clean);
    else if (event === "click_call" || event === "click_whatsapp") w.ttq.track("Contact", clean);
    else w.ttq.track(event, clean);
  }
}
