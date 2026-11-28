import type { ReactNode } from "react";
import {
  buildClarityCode,
  buildGtagBootstrapCode,
  buildGtmStandardCode,
  buildLinkedInCode,
  buildMetaPixelCode,
  buildTikTokPixelCode,
  parseCustomHtmlSnippets,
  wrapExcludeAdmin,
} from "@/lib/marketing-tags";
import type { CustomTagSnippet, MarketingSettings } from "@/types/content";

function toReactScriptProps(attrs: Record<string, string | boolean>): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "crossorigin") out.crossOrigin = v;
    else if (k === "nomodule") out.noModule = v;
    else if (k === "referrerpolicy") out.referrerPolicy = v;
    else if (k === "fetchpriority") out.fetchPriority = v;
    else if (k === "charset" || k === "class") continue;
    else out[k] = v;
  }
  return out;
}

function toReactMetaOrLinkProps(attrs: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "http-equiv") out.httpEquiv = v;
    else if (k === "charset") out.charSet = v;
    else if (k === "crossorigin") out.crossOrigin = v;
    else if (k === "referrerpolicy") out.referrerPolicy = v;
    else if (k === "class") out.className = v;
    else out[k] = v;
  }
  return out;
}

function renderCustomNodes(snippets: CustomTagSnippet[], placement: CustomTagSnippet["placement"], includeScripts: boolean, excludeAdminRoutes: boolean): ReactNode[] {
  const nodes: ReactNode[] = [];
  for (const snippet of snippets) {
    if (!snippet.enabled || snippet.placement !== placement || !snippet.code.trim()) continue;
    const parsed = parseCustomHtmlSnippets(snippet.code);
    parsed.forEach((node, idx) => {
      const key = `${snippet.id}-${placement}-${idx}`;
      if (node.kind === "meta" && placement === "head") {
        nodes.push(<meta key={key} {...toReactMetaOrLinkProps(node.attrs)} />);
      } else if (node.kind === "link" && placement === "head") {
        nodes.push(<link key={key} {...toReactMetaOrLinkProps(node.attrs)} />);
      } else if (node.kind === "noscript" && placement !== "head") {
        nodes.push(<noscript key={key} dangerouslySetInnerHTML={{ __html: node.html }} />);
      } else if (node.kind === "script" && includeScripts) {
        const props = toReactScriptProps(node.attrs);
        if (node.inlineCode) {
          nodes.push(
            <script
              key={key}
              {...props}
              dangerouslySetInnerHTML={{ __html: wrapExcludeAdmin(node.inlineCode, excludeAdminRoutes) }}
            />,
          );
        } else if (typeof props.src === "string" && props.src) {
          if (excludeAdminRoutes) {
            const loader = `var s=document.createElement('script');s.src=${JSON.stringify(props.src)};${props.async ? "s.async=true;" : ""}${props.defer ? "s.defer=true;" : ""}document.head.appendChild(s);`;
            nodes.push(<script key={key} dangerouslySetInnerHTML={{ __html: wrapExcludeAdmin(loader, true) }} />);
          } else {
            // Ensure async is set when neither async nor defer is specified to prevent parser blocking.
            nodes.push(<script key={key} async={props.defer ? undefined : true} {...props} />);
          }
        }
      }
    });
  }
  return nodes;
}

/**
 * Renders Google Tag Manager, Google Analytics 4, Google Ads, Meta Pixel,
 * TikTok Pixel, LinkedIn Insight, Microsoft Clarity and custom `<head>` tags.
 *
 * When `requireConsent` is enabled, tracking scripts are deferred to the
 * client-side `<Analytics />` consent loader, while non-tracking `<meta>` / `<link>`
 * tags still render in SSR `<head>`.
 */
export function MarketingHeadTags({ marketing }: { marketing: MarketingSettings }) {
  if (!marketing.enabled) return null;

  const includeScripts = !marketing.requireConsent;
  const excludeAdmin = marketing.excludeAdminRoutes;

  const activeGtm = marketing.gtmTags.filter((t) => t.enabled && t.id.trim());
  const activeGaIds = marketing.gaMeasurementIds.filter((t) => t.enabled && t.id.trim()).map((t) => t.id.trim());
  const activeAdsIds = marketing.googleAdsIds.filter((t) => t.enabled && t.id.trim()).map((t) => t.id.trim());
  const allGtagIds = [...activeGaIds, ...activeAdsIds];
  const activeMetaIds = marketing.metaPixels.filter((t) => t.enabled && t.id.trim()).map((t) => t.id.trim());
  const activeTiktokIds = marketing.tiktokPixels.filter((t) => t.enabled && t.id.trim()).map((t) => t.id.trim());
  const activeLinkedinIds = marketing.linkedinPartnerIds.filter((t) => t.enabled && t.id.trim()).map((t) => t.id.trim());
  const activeClarityIds = marketing.clarityIds.filter((t) => t.enabled && t.id.trim()).map((t) => t.id.trim());

  const primaryGtagId = allGtagIds[0];

  const runtimeFlagScript = excludeAdmin
    ? `window.__jdSkipTracking=/^\\/(admin|dashboard|login|register|forgot-password|reset-password|forbidden)(\\/|$)/.test(location.pathname);`
    : "";

  const consentFlagScript = marketing.requireConsent ? `window.__jdConsentRequired=true;` : "";
  const globalFlags = `${consentFlagScript}${runtimeFlagScript}`;

  return (
    <>
      {globalFlags && <script id="jd-marketing-flags" dangerouslySetInnerHTML={{ __html: globalFlags }} />}

      {/* GA4 & Google Ads (gtag.js) */}
      {includeScripts && primaryGtagId && (
        <>
          {excludeAdmin ? (
            <script
              id="jd-gtag-loader"
              dangerouslySetInnerHTML={{
                __html: wrapExcludeAdmin(
                  `var s=document.createElement('script');s.async=true;s.src=${JSON.stringify(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(primaryGtagId)}`)};document.head.appendChild(s);${buildGtagBootstrapCode(allGtagIds)}`,
                  true,
                ),
              }}
            />
          ) : (
            <>
              <script async src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(primaryGtagId)}`} />
              <script id="jd-gtag-init" dangerouslySetInnerHTML={{ __html: buildGtagBootstrapCode(allGtagIds) }} />
            </>
          )}
        </>
      )}

      {/* Google Tag Manager / Google Tag (gtm.js) */}
      {includeScripts &&
        activeGtm.map((tag) => {
          const cleanId = tag.id.trim();
          if (tag.mode === "gtag") {
            const gtmSrc = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(cleanId)}`;
            const gtagInit = `window.dataLayer = window.dataLayer || [];\nfunction gtag(){dataLayer.push(arguments);}\ngtag('js', new Date());`;
            if (excludeAdmin) {
              return (
                <script
                  key={`gtm-${cleanId}`}
                  id={`jd-gtm-gtag-${cleanId}`}
                  dangerouslySetInnerHTML={{
                    __html: wrapExcludeAdmin(
                      `var s=document.createElement('script');s.async=true;s.src=${JSON.stringify(gtmSrc)};document.head.appendChild(s);${gtagInit}`,
                      true,
                    ),
                  }}
                />
              );
            }
            return (
              <FragmentBlock key={`gtm-${cleanId}`}>
                <script async src={gtmSrc} />
                <script id={`jd-gtm-gtag-${cleanId}`} dangerouslySetInnerHTML={{ __html: gtagInit }} />
              </FragmentBlock>
            );
          }

          return (
            <script
              key={`gtm-${cleanId}`}
              id={`jd-gtm-${cleanId}`}
              dangerouslySetInnerHTML={{ __html: wrapExcludeAdmin(buildGtmStandardCode(cleanId), excludeAdmin) }}
            />
          );
        })}

      {/* Meta / Facebook Pixel */}
      {includeScripts && activeMetaIds.length > 0 && (
        <script
          id="jd-meta-pixel"
          dangerouslySetInnerHTML={{ __html: wrapExcludeAdmin(buildMetaPixelCode(activeMetaIds), excludeAdmin) }}
        />
      )}

      {/* TikTok Pixel */}
      {includeScripts && activeTiktokIds.length > 0 && (
        <script
          id="jd-tiktok-pixel"
          dangerouslySetInnerHTML={{ __html: wrapExcludeAdmin(buildTikTokPixelCode(activeTiktokIds), excludeAdmin) }}
        />
      )}

      {/* LinkedIn Insight Tag */}
      {includeScripts && activeLinkedinIds.length > 0 && (
        <script
          id="jd-linkedin-insight"
          dangerouslySetInnerHTML={{ __html: wrapExcludeAdmin(buildLinkedInCode(activeLinkedinIds), excludeAdmin) }}
        />
      )}

      {/* Microsoft Clarity */}
      {includeScripts && activeClarityIds.length > 0 && (
        <script
          id="jd-clarity"
          dangerouslySetInnerHTML={{ __html: wrapExcludeAdmin(buildClarityCode(activeClarityIds), excludeAdmin) }}
        />
      )}

      {/* Custom head scripts & meta tags */}
      {renderCustomNodes(marketing.customSnippets, "head", includeScripts, excludeAdmin)}
    </>
  );
}

function FragmentBlock({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

/** `<noscript>` pixel/GTM fallbacks + custom `body_start` snippets. */
export function MarketingBodyStartTags({ marketing }: { marketing: MarketingSettings }) {
  if (!marketing.enabled) return null;
  const includeScripts = !marketing.requireConsent;
  const standardGtm = includeScripts ? marketing.gtmTags.filter((t) => t.enabled && t.mode === "standard" && t.id.trim()) : [];
  const activeMeta = includeScripts ? marketing.metaPixels.filter((t) => t.enabled && t.id.trim()) : [];
  const activeLinkedin = includeScripts ? marketing.linkedinPartnerIds.filter((t) => t.enabled && t.id.trim()) : [];

  return (
    <>
      {standardGtm.map((tag) => (
        <noscript key={`ns-gtm-${tag.id}`}>
          <iframe
            src={`https://www.googletagmanager.com/ns.html?id=${encodeURIComponent(tag.id.trim())}`}
            height="0"
            width="0"
            style={{ display: "none", visibility: "hidden" }}
          />
        </noscript>
      ))}
      {activeMeta.map((px) => (
        <noscript key={`ns-meta-${px.id}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            height="1"
            width="1"
            style={{ display: "none" }}
            src={`https://www.facebook.com/tr?id=${encodeURIComponent(px.id.trim())}&ev=PageView&noscript=1`}
            alt=""
          />
        </noscript>
      ))}
      {activeLinkedin.map((li) => (
        <noscript key={`ns-li-${li.id}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            height="1"
            width="1"
            style={{ display: "none" }}
            src={`https://px.ads.linkedin.com/collect/?pid=${encodeURIComponent(li.id.trim())}&fmt=gif`}
            alt=""
          />
        </noscript>
      ))}
      {renderCustomNodes(marketing.customSnippets, "body_start", includeScripts, marketing.excludeAdminRoutes)}
    </>
  );
}

/** Custom `body_end` snippets placed before `</body>`. */
export function MarketingBodyEndTags({ marketing }: { marketing: MarketingSettings }) {
  if (!marketing.enabled) return null;
  const includeScripts = !marketing.requireConsent;
  return <>{renderCustomNodes(marketing.customSnippets, "body_end", includeScripts, marketing.excludeAdminRoutes)}</>;
}
