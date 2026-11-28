import assert from "node:assert/strict";
import test from "node:test";
import { detectMarketingTags, extractMetaContent, parseCustomHtmlSnippets } from "./marketing-tags";

test("detectMarketingTags extracts both pasted gtm.js tags in gtag mode", () => {
  const pasted = `
<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-P6QCBGS6"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
</script>

<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-KQDGK9MR"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
</script>`;

  const detected = detectMarketingTags(pasted);
  assert.deepEqual(
    detected.gtmTags.map((t) => ({ id: t.id, mode: t.mode })),
    [
      { id: "GTM-P6QCBGS6", mode: "gtag" },
      { id: "GTM-KQDGK9MR", mode: "gtag" },
    ],
  );
  assert.equal(detected.hasUnmatchedHtml, false);
});

test("detectMarketingTags extracts classic GTM, GA4, Meta, TikTok, and Search Console verification", () => {
  const pasted = `
    <script>(function(w,d,s,l,i){})(window,document,'script','dataLayer','GTM-PVM7Q3F7');</script>
    <script async src="https://www.googletagmanager.com/gtag/js?id=G-WSFGCFJPEC"></script>
    <script>fbq('init', '1495151632642019');</script>
    <script>ttq.load('C1234567890ABCDEF');</script>
    <meta name="google-site-verification" content="verify-token-123" />
    <meta name="facebook-domain-verification" content="fb-domain-456" />
  `;

  const detected = detectMarketingTags(pasted);
  assert.equal(detected.gtmTags[0]?.id, "GTM-PVM7Q3F7");
  assert.equal(detected.gtmTags[0]?.mode, "standard");
  assert.equal(detected.gaMeasurementIds[0]?.id, "G-WSFGCFJPEC");
  assert.equal(detected.metaPixels[0]?.id, "1495151632642019");
  assert.equal(detected.tiktokPixels[0]?.id, "C1234567890ABCDEF");
  assert.equal(detected.verifications.google, "verify-token-123");
  assert.equal(detected.verifications.metaDomain, "fb-domain-456");
});

test("extractMetaContent handles both raw token and full meta tag", () => {
  assert.equal(extractMetaContent("abc123"), "abc123");
  assert.equal(extractMetaContent('<meta name="google-site-verification" content="xyz-789" />'), "xyz-789");
  assert.equal(extractMetaContent("  "), "");
});

test("parseCustomHtmlSnippets parses async external scripts, inline scripts, meta, link and noscript", () => {
  const snippet = `
    <!-- Hotjar Tracking -->
    <script async src="https://static.hotjar.com/c/hotjar-123.js?sv=6"></script>
    <script>window.hj = window.hj || function(){};</script>
    <meta name="p:domain_verify" content="pin123" />
    <noscript><img src="https://example.com/pixel.gif" alt="" /></noscript>
  `;

  const nodes = parseCustomHtmlSnippets(snippet);
  assert.equal(nodes.length, 4);
  assert.deepEqual(nodes[0], {
    kind: "script",
    attrs: { async: true, src: "https://static.hotjar.com/c/hotjar-123.js?sv=6" },
  });
  assert.deepEqual(nodes[1], {
    kind: "script",
    attrs: {},
    inlineCode: "window.hj = window.hj || function(){};",
  });
  assert.deepEqual(nodes[2], {
    kind: "meta",
    attrs: { name: "p:domain_verify", content: "pin123" },
  });
  assert.deepEqual(nodes[3], {
    kind: "noscript",
    html: '<img src="https://example.com/pixel.gif" alt="" />',
  });
});
