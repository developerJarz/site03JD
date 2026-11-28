import type { CustomTagSnippet, MarketingGtmTag, MarketingSettings, MarketingTagItem } from "@/types/content";

export const GTM_ID_RE = /^GTM-[A-Z0-9]{4,20}$/;
export const GA_ID_RE = /^G-[A-Z0-9]{4,20}$/;
export const ADS_ID_RE = /^AW-[0-9]{5,18}$/;
export const META_PIXEL_RE = /^[0-9]{5,25}$/;
export const TIKTOK_PIXEL_RE = /^[A-Z0-9_-]{6,40}$/;
export const LINKEDIN_ID_RE = /^[0-9]{4,18}$/;
export const CLARITY_ID_RE = /^[a-z0-9]{5,24}$/i;

export function normalizeUpperId(raw: string): string {
  return raw.trim().toUpperCase();
}

export function normalizeDigitsId(raw: string): string {
  return raw.trim().replace(/[^0-9]/g, "");
}

/**
 * Accepts either a plain verification token (`abc123`) or a full HTML meta tag
 * (`<meta name="google-site-verification" content="abc123" />`) and returns
 * only the token value.
 */
export function extractMetaContent(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const m = trimmed.match(/content\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
  if (m) return (m[1] ?? m[2] ?? m[3] ?? "").trim();
  return trimmed;
}

export interface DetectedMarketingTags {
  gtmTags: MarketingGtmTag[];
  gaMeasurementIds: MarketingTagItem[];
  googleAdsIds: MarketingTagItem[];
  metaPixels: MarketingTagItem[];
  tiktokPixels: MarketingTagItem[];
  linkedinPartnerIds: MarketingTagItem[];
  clarityIds: MarketingTagItem[];
  verifications: {
    google?: string;
    bing?: string;
    metaDomain?: string;
    pinterest?: string;
    yandex?: string;
    tiktok?: string;
  };
  hasUnmatchedHtml: boolean;
}

function pushUnique<T extends { id: string }>(list: T[], item: T) {
  if (!list.some((x) => x.id.toUpperCase() === item.id.toUpperCase())) list.push(item);
}

/**
 * Inspects pasted HTML snippets, script tags, meta verification tags or bare IDs
 * and extracts recognized tracking IDs across Google, Meta, TikTok, LinkedIn,
 * Microsoft Clarity and webmaster verification tools.
 */
export function detectMarketingTags(input: string): DetectedMarketingTags {
  const result: DetectedMarketingTags = {
    gtmTags: [],
    gaMeasurementIds: [],
    googleAdsIds: [],
    metaPixels: [],
    tiktokPixels: [],
    linkedinPartnerIds: [],
    clarityIds: [],
    verifications: {},
    hasUnmatchedHtml: false,
  };

  const text = input.trim();
  if (!text) return result;

  // Bare ID pasted directly without surrounding HTML
  if (!/[<>]/.test(text) && !/\s/.test(text)) {
    const upper = normalizeUpperId(text);
    if (GTM_ID_RE.test(upper)) {
      result.gtmTags.push({ id: upper, label: "Google Tag Manager", mode: "standard", enabled: true });
      return result;
    }
    if (GA_ID_RE.test(upper)) {
      result.gaMeasurementIds.push({ id: upper, label: "Google Analytics 4", enabled: true });
      return result;
    }
    if (ADS_ID_RE.test(upper)) {
      result.googleAdsIds.push({ id: upper, label: "Google Ads", enabled: true });
      return result;
    }
  }

  // GTM / Google Tag (gtm.js)
  const gtmUsesGtagStyle = /googletagmanager\.com\/gtm\.js\?id=GTM-/i.test(text) && !/gtm\.start/i.test(text);
  for (const m of text.matchAll(/(?:gtm\.js\?id=|ns\.html\?id=|['"])(GTM-[A-Z0-9]{4,20})/gi)) {
    const id = normalizeUpperId(m[1]);
    pushUnique(result.gtmTags, {
      id,
      label: gtmUsesGtagStyle ? "Google Tag (gtm.js)" : "Google Tag Manager",
      mode: gtmUsesGtagStyle ? "gtag" : "standard",
      enabled: true,
    });
  }

  // GA4 measurement IDs
  for (const m of text.matchAll(/(?:gtag\/js\?id=|gtag\(\s*['"]config['"]\s*,\s*['"])(G-[A-Z0-9]{4,20})/gi)) {
    pushUnique(result.gaMeasurementIds, { id: normalizeUpperId(m[1]), label: "Google Analytics 4", enabled: true });
  }

  // Google Ads conversion IDs
  for (const m of text.matchAll(/(?:gtag\/js\?id=|gtag\(\s*['"]config['"]\s*,\s*['"])(AW-[0-9]{5,18})/gi)) {
    pushUnique(result.googleAdsIds, { id: normalizeUpperId(m[1]), label: "Google Ads", enabled: true });
  }

  // Meta / Facebook Pixel
  for (const m of text.matchAll(/(?:fbq\(\s*['"]init['"]\s*,\s*['"]|facebook\.com\/tr\?id=)([0-9]{5,25})/gi)) {
    pushUnique(result.metaPixels, { id: m[1], label: "Meta / Facebook Pixel", enabled: true });
  }

  // TikTok Pixel
  for (const m of text.matchAll(/(?:ttq\.load\(\s*['"]|analytics\.tiktok\.com[^"']*sdkid=)([A-Z0-9_-]{6,40})/gi)) {
    pushUnique(result.tiktokPixels, { id: normalizeUpperId(m[1]), label: "TikTok Pixel", enabled: true });
  }

  // LinkedIn Insight Tag
  for (const m of text.matchAll(/(?:_linkedin_partner_id\s*=\s*['"]|px\.ads\.linkedin\.com\/collect\/\?pid=)([0-9]{4,18})/gi)) {
    pushUnique(result.linkedinPartnerIds, { id: m[1], label: "LinkedIn Insight Tag", enabled: true });
  }

  // Microsoft Clarity
  for (const m of text.matchAll(/(?:clarity\.ms\/tag\/|['"]clarity['"]\s*,\s*['"]script['"]\s*,\s*['"])([a-z0-9]{5,24})/gi)) {
    pushUnique(result.clarityIds, { id: m[1].trim(), label: "Microsoft Clarity", enabled: true });
  }

  // Site / domain verification meta tags
  for (const m of text.matchAll(/<meta\b([^>]*?)\/?>/gi)) {
    const attrs = parseHtmlAttributes(m[1]);
    const name = String(attrs.name || "").toLowerCase();
    const content = typeof attrs.content === "string" ? attrs.content.trim() : "";
    if (!content) continue;
    if (name === "google-site-verification") result.verifications.google = content;
    else if (name === "msvalidate.01") result.verifications.bing = content;
    else if (name === "facebook-domain-verification") result.verifications.metaDomain = content;
    else if (name === "p:domain_verify") result.verifications.pinterest = content;
    else if (name === "yandex-verification") result.verifications.yandex = content;
    else if (name === "tiktok-developers-site-verification") result.verifications.tiktok = content;
  }

  const matchedAny =
    result.gtmTags.length > 0 ||
    result.gaMeasurementIds.length > 0 ||
    result.googleAdsIds.length > 0 ||
    result.metaPixels.length > 0 ||
    result.tiktokPixels.length > 0 ||
    result.linkedinPartnerIds.length > 0 ||
    result.clarityIds.length > 0 ||
    Object.keys(result.verifications).length > 0;

  if (!matchedAny) {
    result.hasUnmatchedHtml = true;
  }
  return result;
}

export type ParsedSnippetNode =
  | { kind: "script"; attrs: Record<string, string | boolean>; inlineCode?: string }
  | { kind: "meta"; attrs: Record<string, string> }
  | { kind: "link"; attrs: Record<string, string> }
  | { kind: "noscript"; html: string };

const ATTR_RE = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

export function parseHtmlAttributes(attrText: string): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (const m of attrText.matchAll(ATTR_RE)) {
    const rawKey = m[1];
    if (!rawKey) continue;
    const key = rawKey.toLowerCase();
    const val = m[2] ?? m[3] ?? m[4];
    out[key] = val === undefined ? true : val;
  }
  return out;
}

function toStringAttrs(attrs: Record<string, string | boolean>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(attrs)) {
    if (typeof v === "string") out[k] = v;
  }
  return out;
}

/**
 * Parses raw HTML tracking snippets (`<script>`, `<meta>`, `<link>`, `<noscript>`)
 * into structured nodes so Next.js/React can render them safely inside `<head>`
 * or `<body>` without injecting wrapper elements.
 */
export function parseCustomHtmlSnippets(raw: string): ParsedSnippetNode[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  const nodes: ParsedSnippetNode[] = [];
  const tokenRe = /<!--[\s\S]*?-->|<script\b([^>]*)>([\s\S]*?)<\/script>|<noscript\b[^>]*>([\s\S]*?)<\/noscript>|<meta\b([^>]*?)\/?>|<link\b([^>]*?)\/?>/gi;
  let foundTag = false;

  for (const m of trimmed.matchAll(tokenRe)) {
    if (m[0].startsWith("<!--")) {
      foundTag = true;
      continue;
    }
    if (m[1] !== undefined) {
      foundTag = true;
      const attrs = parseHtmlAttributes(m[1]);
      const inlineCode = (m[2] ?? "").trim();
      nodes.push({ kind: "script", attrs, ...(inlineCode ? { inlineCode } : {}) });
    } else if (m[3] !== undefined) {
      foundTag = true;
      const html = m[3].trim();
      if (html) nodes.push({ kind: "noscript", html });
    } else if (m[4] !== undefined) {
      foundTag = true;
      const attrs = toStringAttrs(parseHtmlAttributes(m[4]));
      if (Object.keys(attrs).length) nodes.push({ kind: "meta", attrs });
    } else if (m[5] !== undefined) {
      foundTag = true;
      const attrs = toStringAttrs(parseHtmlAttributes(m[5]));
      if (Object.keys(attrs).length) nodes.push({ kind: "link", attrs });
    }
  }

  // If the admin pasted bare JS without <script> tags, wrap it as an inline script.
  if (!foundTag && !trimmed.startsWith("<")) {
    nodes.push({ kind: "script", attrs: {}, inlineCode: trimmed });
  }

  return nodes;
}

/** Counts total active tags and verification codes for dashboard summaries. */
export function countMarketingTags(marketing: MarketingSettings, seo?: { googleVerification?: string; bingVerification?: string }) {
  const activeGtm = marketing.gtmTags.filter((x) => x.enabled && x.id.trim());
  const activeGa = marketing.gaMeasurementIds.filter((x) => x.enabled && x.id.trim());
  const activeAds = marketing.googleAdsIds.filter((x) => x.enabled && x.id.trim());
  const activeMeta = marketing.metaPixels.filter((x) => x.enabled && x.id.trim());
  const activeTiktok = marketing.tiktokPixels.filter((x) => x.enabled && x.id.trim());
  const activeLinkedin = marketing.linkedinPartnerIds.filter((x) => x.enabled && x.id.trim());
  const activeClarity = marketing.clarityIds.filter((x) => x.enabled && x.id.trim());
  const activeCustom = marketing.customSnippets.filter((x) => x.enabled && x.code.trim());
  const verifications = [
    seo?.googleVerification,
    seo?.bingVerification,
    marketing.verifications.metaDomain,
    marketing.verifications.pinterest,
    marketing.verifications.yandex,
    marketing.verifications.tiktok,
  ].filter((v) => Boolean(v?.trim())).length;

  const totalActiveScripts =
    activeGtm.length +
    activeGa.length +
    activeAds.length +
    activeMeta.length +
    activeTiktok.length +
    activeLinkedin.length +
    activeClarity.length +
    activeCustom.length;

  return {
    totalActiveScripts,
    googleCount: activeGtm.length + activeGa.length + activeAds.length,
    socialCount: activeMeta.length + activeTiktok.length + activeLinkedin.length,
    clarityCount: activeClarity.length,
    customCount: activeCustom.length,
    verifications,
  };
}

export function buildGtagBootstrapCode(ids: string[]): string {
  const safeIds = ids.map((id) => JSON.stringify(id));
  const configs = safeIds.map((id) => `gtag('config',${id});`).join("");
  return `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('js',new Date());${configs}`;
}

export function buildGtmStandardCode(id: string): string {
  const safeId = JSON.stringify(id);
  return `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer',${safeId});`;
}

export function buildMetaPixelCode(pixelIds: string[]): string {
  const inits = pixelIds.map((id) => `fbq('init',${JSON.stringify(id)});`).join("");
  return `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');${inits}fbq('track','PageView');`;
}

export function buildTikTokPixelCode(pixelIds: string[]): string {
  const loads = pixelIds.map((id) => `ttq.load(${JSON.stringify(id)});`).join("");
  return `!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie","holdConsent","revokeConsent","grantConsent"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e},ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js",o=n&&n.partner;ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=r,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};n=document.createElement("script");n.type="text/javascript",n.async=!0,n.src=r+"?sdkid="+e+"&lib="+t;e=document.getElementsByTagName("script")[0];e.parentNode.insertBefore(n,e)};${loads}ttq.page();}(window,document,'ttq');`;
}

export function buildLinkedInCode(partnerIds: string[]): string {
  const primary = partnerIds[0];
  const extras = partnerIds.map((id) => `window._linkedin_data_partner_ids.push(${JSON.stringify(id)});`).join("");
  return `_linkedin_partner_id=${JSON.stringify(primary)};window._linkedin_data_partner_ids=window._linkedin_data_partner_ids||[];${extras}(function(l){if(!l){window.lintrk=function(a,b){window.lintrk.q.push([a,b])};window.lintrk.q=[]}var s=document.getElementsByTagName("script")[0];var b=document.createElement("script");b.type="text/javascript";b.async=true;b.src="https://snap.licdn.com/li.lms-analytics/insight.min.js";s.parentNode.insertBefore(b,s);})(window.lintrk);`;
}

export function buildClarityCode(clarityIds: string[]): string {
  return clarityIds
    .map(
      (id) =>
        `(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script",${JSON.stringify(id)});`,
    )
    .join("");
}

export function wrapExcludeAdmin(code: string, excludeAdminRoutes: boolean): string {
  if (!excludeAdminRoutes) return code;
  return `if(!/^\\/(admin|dashboard|login|register|forgot-password|reset-password|forbidden)(\\/|$)/.test(location.pathname)){${code}}`;
}

export type { CustomTagSnippet };
