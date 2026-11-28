"use client";

import { Activity, Code2, Globe, Plus, ShieldCheck, Sparkles, Trash2, Wand2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Card, StatCard } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { controlClass } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { saveMarketingSeoAction } from "@/lib/actions/admin";
import {
  ADS_ID_RE,
  CLARITY_ID_RE,
  GA_ID_RE,
  GTM_ID_RE,
  LINKEDIN_ID_RE,
  META_PIXEL_RE,
  TIKTOK_PIXEL_RE,
  countMarketingTags,
  detectMarketingTags,
  extractMetaContent,
  parseCustomHtmlSnippets,
} from "@/lib/marketing-tags";
import { cn } from "@/lib/utils";
import type { CustomTagSnippet, MarketingGtmTag, MarketingSettings, MarketingTagItem } from "@/types/content";

type TabKey = "overview" | "google" | "pixels" | "verifications" | "custom";

const TABS: { key: TabKey; label: string; desc: string }[] = [
  { key: "overview", label: "Overview & controls", desc: "Global switches & tag inventory" },
  { key: "google", label: "Google (GTM · GA4 · Ads)", desc: "Containers & measurement IDs" },
  { key: "pixels", label: "Meta, TikTok & Pixels", desc: "Social ads & behavior tracking" },
  { key: "verifications", label: "Search Console & Verify", desc: "Ownership meta tags" },
  { key: "custom", label: "Custom head & body scripts", desc: "Any third-party script or meta" },
];

type ArrayFieldKey = "gaMeasurementIds" | "googleAdsIds" | "metaPixels" | "tiktokPixels" | "linkedinPartnerIds" | "clarityIds";

const PIXEL_PLATFORMS: {
  key: ArrayFieldKey;
  title: string;
  subtitle: string;
  idLabel: string;
  placeholder: string;
  defaultLabel: string;
  regex: RegExp;
  hint: string;
}[] = [
  {
    key: "metaPixels",
    title: "Meta / Facebook Pixel",
    subtitle: "Tracks PageView, Lead (forms), and Contact (phone & WhatsApp clicks) via fbq().",
    idLabel: "Pixel ID",
    placeholder: "1495151632642019",
    defaultLabel: "Meta Pixel",
    regex: META_PIXEL_RE,
    hint: "Numeric ID from Meta Events Manager (e.g. 1495151632642019).",
  },
  {
    key: "tiktokPixels",
    title: "TikTok Pixel",
    subtitle: "Loads TikTok Events JS and automatically tracks Page, SubmitForm, and Contact events.",
    idLabel: "TikTok Pixel ID",
    placeholder: "CXXXXXXXXXXXXXXX",
    defaultLabel: "TikTok Pixel",
    regex: TIKTOK_PIXEL_RE,
    hint: "Pixel ID from TikTok Ads Manager → Assets → Events.",
  },
  {
    key: "linkedinPartnerIds",
    title: "LinkedIn Insight Tag",
    subtitle: "Enables LinkedIn Campaign Manager retargeting and conversion tracking.",
    idLabel: "Partner ID",
    placeholder: "1234567",
    defaultLabel: "LinkedIn Insight",
    regex: LINKEDIN_ID_RE,
    hint: "Numeric Partner ID found inside _linkedin_partner_id.",
  },
  {
    key: "clarityIds",
    title: "Microsoft Clarity",
    subtitle: "Free heatmaps and session replays via clarity.ms.",
    idLabel: "Project ID",
    placeholder: "abc123def4",
    defaultLabel: "Microsoft Clarity",
    regex: CLARITY_ID_RE,
    hint: "Project ID from Clarity → Settings → Setup.",
  },
];

const GOOGLE_MEASUREMENT_PLATFORMS: {
  key: ArrayFieldKey;
  title: string;
  subtitle: string;
  idLabel: string;
  placeholder: string;
  defaultLabel: string;
  regex: RegExp;
  hint: string;
}[] = [
  {
    key: "gaMeasurementIds",
    title: "Google Analytics 4 (gtag.js)",
    subtitle: "Loads Google tag (gtag.js) in <head> and tracks pageviews plus lead/click events.",
    idLabel: "Measurement ID",
    placeholder: "G-WSFGCFJPEC",
    defaultLabel: "Google Analytics 4",
    regex: GA_ID_RE,
    hint: "Starts with G- (found in GA4 → Admin → Data Streams).",
  },
  {
    key: "googleAdsIds",
    title: "Google Ads Conversion Tracking",
    subtitle: "Links Google Ads conversion tracking via gtag('config', 'AW-...').",
    idLabel: "Conversion ID",
    placeholder: "AW-123456789",
    defaultLabel: "Google Ads",
    regex: ADS_ID_RE,
    hint: "Starts with AW- (found in Google Ads → Goals → Conversions).",
  },
];

const VERIFICATION_FIELDS: {
  key: "google" | "bing" | "metaDomain" | "pinterest" | "yandex" | "tiktok";
  label: string;
  metaName: string;
  placeholder: string;
  help: string;
}[] = [
  {
    key: "google",
    label: "Google Search Console",
    metaName: "google-site-verification",
    placeholder: "Paste token or full <meta name=\"google-site-verification\" ...>",
    help: "Synced with Global SEO. Accepts either the content code or the full <meta> tag.",
  },
  {
    key: "bing",
    label: "Bing Webmaster Tools",
    metaName: "msvalidate.01",
    placeholder: "Paste msvalidate.01 token or <meta> tag",
    help: "Synced with Global SEO.",
  },
  {
    key: "metaDomain",
    label: "Meta / Facebook Domain Verification",
    metaName: "facebook-domain-verification",
    placeholder: "Paste facebook-domain-verification token or <meta> tag",
    help: "Used in Meta Business Suite → Brand Safety → Domains.",
  },
  {
    key: "pinterest",
    label: "Pinterest Domain Verification",
    metaName: "p:domain_verify",
    placeholder: "Paste p:domain_verify token or <meta> tag",
    help: "Used in Pinterest Business → Claimed accounts.",
  },
  {
    key: "yandex",
    label: "Yandex Webmaster",
    metaName: "yandex-verification",
    placeholder: "Paste yandex-verification token or <meta> tag",
    help: "Used in Yandex Webmaster → Site verification.",
  },
  {
    key: "tiktok",
    label: "TikTok Site Verification",
    metaName: "tiktok-developers-site-verification",
    placeholder: "Paste TikTok verification token or <meta> tag",
    help: "Used for TikTok Business / Developer domain verification.",
  },
];

function Switch({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-4 rounded-xl border border-mist-200 bg-white px-4 py-3 text-left transition-colors hover:border-mist-300"
    >
      <span className="min-w-0">
        <span className="block text-sm font-medium text-ink-900">{label}</span>
        {description && <span className="mt-0.5 block text-xs text-mist-500">{description}</span>}
      </span>
      <span className={cn("relative h-6 w-10 shrink-0 rounded-full transition-colors", checked ? "bg-brand-500" : "bg-mist-200")}>
        <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-transform", checked ? "translate-x-[18px]" : "translate-x-0.5")} />
      </span>
    </button>
  );
}

function MiniSwitch({ checked, onChange, ariaLabel }: { checked: boolean; onChange: (v: boolean) => void; ariaLabel: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onChange(!checked)}
      className={cn("relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors", checked ? "bg-brand-500" : "bg-mist-200")}
    >
      <span className={cn("inline-block size-4 rounded-full bg-white shadow transition-transform", checked ? "translate-x-[18px]" : "translate-x-0.5")} />
    </button>
  );
}

function TagListSection({
  title,
  subtitle,
  idLabel,
  placeholder,
  defaultLabel,
  hint,
  regex,
  items,
  onChange,
}: {
  title: string;
  subtitle: string;
  idLabel: string;
  placeholder: string;
  defaultLabel: string;
  hint: string;
  regex: RegExp;
  items: MarketingTagItem[];
  onChange: (next: MarketingTagItem[]) => void;
}) {
  return (
    <Card
      title={title}
      action={
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onChange([...items, { id: "", label: `${defaultLabel} ${items.length + 1}`, enabled: true }])}
        >
          <Plus className="size-3.5" aria-hidden /> Add ID
        </Button>
      }
    >
      <p className="mb-4 text-sm text-mist-600">{subtitle}</p>
      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-mist-200 bg-mist-25 px-4 py-6 text-center text-sm text-mist-500">
          No {title} IDs added yet. Click <strong>Add ID</strong> or paste the tag snippet in the Quick Paste bar above.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item, idx) => {
            const valid = !item.id.trim() || regex.test(item.id.trim());
            return (
              <div key={idx} className="rounded-xl border border-mist-200 bg-mist-25 p-3.5">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-[170px] flex-1">
                    <label className="mb-1 block text-xs font-medium text-mist-600">Label</label>
                    <input
                      value={item.label ?? ""}
                      onChange={(e) => onChange(items.map((x, j) => (j === idx ? { ...x, label: e.target.value } : x)))}
                      placeholder={defaultLabel}
                      className={controlClass(false, "h-10")}
                    />
                  </div>
                  <div className="min-w-[200px] flex-[1.3]">
                    <label className="mb-1 block text-xs font-medium text-mist-600">{idLabel}</label>
                    <input
                      value={item.id}
                      onChange={(e) => onChange(items.map((x, j) => (j === idx ? { ...x, id: e.target.value } : x)))}
                      placeholder={placeholder}
                      className={controlClass(!valid, "h-10 font-mono text-sm")}
                    />
                  </div>
                  <div className="flex items-center gap-3 pt-5">
                    <MiniSwitch
                      checked={item.enabled}
                      onChange={(v) => onChange(items.map((x, j) => (j === idx ? { ...x, enabled: v } : x)))}
                      ariaLabel={`Enable ${item.label || item.id || title}`}
                    />
                    <Badge tone={item.enabled ? "success" : "neutral"}>{item.enabled ? "On" : "Off"}</Badge>
                    <button
                      type="button"
                      onClick={() => onChange(items.filter((_, j) => j !== idx))}
                      className="rounded-lg p-1.5 text-mist-400 hover:bg-white hover:text-danger-500"
                      aria-label="Remove tag"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </div>
                {!valid && <p className="mt-1.5 text-xs text-danger-500">{hint}</p>}
              </div>
            );
          })}
        </div>
      )}
      <p className="mt-3 text-xs text-mist-500">{hint}</p>
    </Card>
  );
}

function mergeUniqueById<T extends { id: string }>(existing: T[], incoming: T[]): { next: T[]; added: number } {
  const next = [...existing];
  let added = 0;
  for (const item of incoming) {
    if (!next.some((x) => x.id.trim().toUpperCase() === item.id.trim().toUpperCase())) {
      next.push(item);
      added++;
    }
  }
  return { next, added };
}

export function MarketingSeoPanel({
  initialMarketing,
  initialGoogleVerification,
  initialBingVerification,
}: {
  initialMarketing: MarketingSettings;
  initialGoogleVerification: string;
  initialBingVerification: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState<TabKey>("overview");
  const [marketing, setMarketing] = useState<MarketingSettings>(initialMarketing);
  const [googleVerification, setGoogleVerification] = useState(initialGoogleVerification);
  const [bingVerification, setBingVerification] = useState(initialBingVerification);
  const [savedSnapshot, setSavedSnapshot] = useState(() =>
    JSON.stringify({ marketing: initialMarketing, googleVerification: initialGoogleVerification, bingVerification: initialBingVerification }),
  );
  const [pasteInput, setPasteInput] = useState("");
  const [pending, start] = useTransition();

  const dirty = useMemo(
    () => JSON.stringify({ marketing, googleVerification, bingVerification }) !== savedSnapshot,
    [marketing, googleVerification, bingVerification, savedSnapshot],
  );

  const stats = useMemo(
    () => countMarketingTags(marketing, { googleVerification, bingVerification }),
    [marketing, googleVerification, bingVerification],
  );

  const handleQuickDetect = () => {
    const raw = pasteInput.trim();
    if (!raw) {
      toast.error("Paste a script, pixel code, or verification tag first.");
      return;
    }

    const detected = detectMarketingTags(raw);
    if (detected.hasUnmatchedHtml) {
      const id = `snip_${Date.now().toString(36)}`;
      setMarketing((prev) => ({
        ...prev,
        customSnippets: [
          ...prev.customSnippets,
          { id, name: `Custom tag ${prev.customSnippets.length + 1}`, placement: "head", code: raw, enabled: true },
        ],
      }));
      setPasteInput("");
      setTab("custom");
      toast.success("Added as a custom <head> script", "Review its name and placement, then save.");
      return;
    }

    const gtm = mergeUniqueById(marketing.gtmTags, detected.gtmTags);
    const ga = mergeUniqueById(marketing.gaMeasurementIds, detected.gaMeasurementIds);
    const ads = mergeUniqueById(marketing.googleAdsIds, detected.googleAdsIds);
    const meta = mergeUniqueById(marketing.metaPixels, detected.metaPixels);
    const tiktok = mergeUniqueById(marketing.tiktokPixels, detected.tiktokPixels);
    const linkedin = mergeUniqueById(marketing.linkedinPartnerIds, detected.linkedinPartnerIds);
    const clarity = mergeUniqueById(marketing.clarityIds, detected.clarityIds);

    let addedCount = gtm.added + ga.added + ads.added + meta.added + tiktok.added + linkedin.added + clarity.added;

    setMarketing((prev) => ({
      ...prev,
      gtmTags: gtm.next,
      gaMeasurementIds: ga.next,
      googleAdsIds: ads.next,
      metaPixels: meta.next,
      tiktokPixels: tiktok.next,
      linkedinPartnerIds: linkedin.next,
      clarityIds: clarity.next,
      verifications: {
        ...prev.verifications,
        ...(detected.verifications.metaDomain ? { metaDomain: detected.verifications.metaDomain } : {}),
        ...(detected.verifications.pinterest ? { pinterest: detected.verifications.pinterest } : {}),
        ...(detected.verifications.yandex ? { yandex: detected.verifications.yandex } : {}),
        ...(detected.verifications.tiktok ? { tiktok: detected.verifications.tiktok } : {}),
      },
    }));

    if (detected.verifications.google && detected.verifications.google !== googleVerification) {
      setGoogleVerification(detected.verifications.google);
      addedCount++;
    }
    if (detected.verifications.bing && detected.verifications.bing !== bingVerification) {
      setBingVerification(detected.verifications.bing);
      addedCount++;
    }
    if (detected.verifications.metaDomain && detected.verifications.metaDomain !== marketing.verifications.metaDomain) addedCount++;
    if (detected.verifications.pinterest && detected.verifications.pinterest !== marketing.verifications.pinterest) addedCount++;
    if (detected.verifications.yandex && detected.verifications.yandex !== marketing.verifications.yandex) addedCount++;
    if (detected.verifications.tiktok && detected.verifications.tiktok !== marketing.verifications.tiktok) addedCount++;

    setPasteInput("");
    if (addedCount > 0) {
      toast.success(`Detected & added ${addedCount} tag${addedCount > 1 ? "s" : ""}`, "Click Save changes to publish.");
    } else {
      toast.info("All detected IDs are already in your list.");
    }
  };

  const handleSave = () => {
    const cleanedGoogle = extractMetaContent(googleVerification);
    const cleanedBing = extractMetaContent(bingVerification);
    const cleanedMarketing: MarketingSettings = {
      ...marketing,
      gtmTags: marketing.gtmTags.map((t) => ({ ...t, id: t.id.trim().toUpperCase(), label: t.label?.trim() ?? "" })).filter((t) => t.id),
      gaMeasurementIds: marketing.gaMeasurementIds.map((t) => ({ ...t, id: t.id.trim().toUpperCase(), label: t.label?.trim() ?? "" })).filter((t) => t.id),
      googleAdsIds: marketing.googleAdsIds.map((t) => ({ ...t, id: t.id.trim().toUpperCase(), label: t.label?.trim() ?? "" })).filter((t) => t.id),
      metaPixels: marketing.metaPixels.map((t) => ({ ...t, id: t.id.trim(), label: t.label?.trim() ?? "" })).filter((t) => t.id),
      tiktokPixels: marketing.tiktokPixels.map((t) => ({ ...t, id: t.id.trim().toUpperCase(), label: t.label?.trim() ?? "" })).filter((t) => t.id),
      linkedinPartnerIds: marketing.linkedinPartnerIds.map((t) => ({ ...t, id: t.id.trim(), label: t.label?.trim() ?? "" })).filter((t) => t.id),
      clarityIds: marketing.clarityIds.map((t) => ({ ...t, id: t.id.trim(), label: t.label?.trim() ?? "" })).filter((t) => t.id),
      verifications: {
        metaDomain: extractMetaContent(marketing.verifications.metaDomain ?? ""),
        pinterest: extractMetaContent(marketing.verifications.pinterest ?? ""),
        yandex: extractMetaContent(marketing.verifications.yandex ?? ""),
        tiktok: extractMetaContent(marketing.verifications.tiktok ?? ""),
      },
      customSnippets: marketing.customSnippets.filter((s) => s.code.trim() || s.name.trim()),
    };

    start(async () => {
      const res = await saveMarketingSeoAction({
        marketing: cleanedMarketing,
        googleVerification: cleanedGoogle,
        bingVerification: cleanedBing,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setMarketing(cleanedMarketing);
      setGoogleVerification(cleanedGoogle);
      setBingVerification(cleanedBing);
      setSavedSnapshot(JSON.stringify({ marketing: cleanedMarketing, googleVerification: cleanedGoogle, bingVerification: cleanedBing }));
      toast.success("Marketing & SEO tags published", "Live <head> and tracking scripts updated across the site.");
      router.refresh();
    });
  };

  const verificationValue = (k: (typeof VERIFICATION_FIELDS)[number]["key"]) => {
    if (k === "google") return googleVerification;
    if (k === "bing") return bingVerification;
    return marketing.verifications[k] ?? "";
  };

  const setVerificationValue = (k: (typeof VERIFICATION_FIELDS)[number]["key"], val: string) => {
    if (k === "google") setGoogleVerification(val);
    else if (k === "bing") setBingVerification(val);
    else setMarketing((prev) => ({ ...prev, verifications: { ...prev.verifications, [k]: val } }));
  };

  const inventoryRows = useMemo(() => {
    const rows: { group: string; label: string; id: string; enabled: boolean; toggle: () => void }[] = [];
    marketing.gtmTags.forEach((t, i) =>
      rows.push({
        group: t.mode === "gtag" ? "GTM (gtm.js)" : "GTM Container",
        label: t.label || "Google Tag Manager",
        id: t.id,
        enabled: t.enabled,
        toggle: () => setMarketing((p) => ({ ...p, gtmTags: p.gtmTags.map((x, j) => (j === i ? { ...x, enabled: !x.enabled } : x)) })),
      }),
    );
    const addArrayRows = (group: string, key: ArrayFieldKey, fallback: string) => {
      marketing[key].forEach((t, i) =>
        rows.push({
          group,
          label: t.label || fallback,
          id: t.id,
          enabled: t.enabled,
          toggle: () => setMarketing((p) => ({ ...p, [key]: p[key].map((x, j) => (j === i ? { ...x, enabled: !x.enabled } : x)) })),
        }),
      );
    };
    addArrayRows("GA4", "gaMeasurementIds", "Google Analytics 4");
    addArrayRows("Google Ads", "googleAdsIds", "Google Ads");
    addArrayRows("Meta Pixel", "metaPixels", "Meta Pixel");
    addArrayRows("TikTok Pixel", "tiktokPixels", "TikTok Pixel");
    addArrayRows("LinkedIn", "linkedinPartnerIds", "LinkedIn Insight");
    addArrayRows("Clarity", "clarityIds", "Microsoft Clarity");
    marketing.customSnippets.forEach((s, i) =>
      rows.push({
        group: `Custom (${s.placement})`,
        label: s.name,
        id: `${parseCustomHtmlSnippets(s.code).length} tag(s)`,
        enabled: s.enabled,
        toggle: () =>
          setMarketing((p) => ({
            ...p,
            customSnippets: p.customSnippets.map((x, j) => (j === i ? { ...x, enabled: !x.enabled } : x)),
          })),
      }),
    );
    return rows;
  }, [marketing]);

  return (
    <div className="space-y-6">
      {/* Live Status Summary */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          tone={marketing.enabled ? "brand" : "default"}
          label="Active tracking tags"
          value={stats.totalActiveScripts}
          hint={marketing.enabled ? "Master switch ON · Live in <head>" : "Master switch PAUSED"}
          icon={<Activity className="size-4" />}
        />
        <StatCard label="Google tags" value={stats.googleCount} hint="GTM, GA4 & Google Ads" icon={<Globe className="size-4" />} />
        <StatCard label="Social & Clarity pixels" value={stats.socialCount + stats.clarityCount} hint="Meta, TikTok, LinkedIn, Clarity" icon={<Sparkles className="size-4" />} />
        <StatCard label="Verified properties" value={stats.verifications} hint="Search Console, Bing, Meta, etc." icon={<ShieldCheck className="size-4" />} />
      </div>

      {/* Smart Paste Detector */}
      <Card
        title={
          <span className="flex items-center gap-2">
            <Wand2 className="size-4 text-brand-700" aria-hidden />
            Quick paste &amp; auto-detect any tag
          </span>
        }
        action={<Badge tone={marketing.enabled ? "success" : "warning"} dot>{marketing.enabled ? "Tags active" : "Tags paused"}</Badge>}
      >
        <p className="mb-3 text-sm text-mist-600">
          Paste any <code className="rounded bg-mist-100 px-1.5 py-0.5 text-xs">&lt;script&gt;</code> or <code className="rounded bg-mist-100 px-1.5 py-0.5 text-xs">&lt;meta&gt;</code> snippet from Google Tag Manager, GA4, Google Ads, Facebook/Meta, TikTok, LinkedIn, Clarity, or Search Console — we’ll extract and organize all IDs automatically (or add unrecognized scripts as a custom tag).
        </p>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <textarea
            rows={3}
            value={pasteInput}
            onChange={(e) => setPasteInput(e.target.value)}
            placeholder='<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-XXXXXX"></script> or <meta name="google-site-verification" content="..." />'
            className={controlClass(false, "min-h-[76px] flex-1 py-2.5 font-mono text-xs")}
          />
          <Button type="button" variant="dark" size="md" onClick={handleQuickDetect} className="shrink-0">
            <Wand2 className="size-4" aria-hidden /> Detect &amp; add
          </Button>
        </div>
      </Card>

      {/* Main Tabbed Editor */}
      <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        <nav aria-label="Marketing & SEO sections" className="scrollbar-none flex gap-1.5 overflow-x-auto lg:flex-col">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              aria-current={tab === t.key ? "page" : undefined}
              className={cn(
                "shrink-0 rounded-xl px-3.5 py-2.5 text-left transition-colors",
                tab === t.key ? "bg-white text-ink-900 shadow-sm ring-1 ring-mist-200" : "text-mist-600 hover:bg-white/70",
              )}
            >
              <span className="block text-sm font-medium">{t.label}</span>
              <span className="hidden text-xs text-mist-500 lg:block">{t.desc}</span>
            </button>
          ))}
        </nav>

        <div className="space-y-6">
          {tab === "overview" && (
            <>
              <Card title="Global tag controls">
                <div className="space-y-3">
                  <Switch
                    checked={marketing.enabled}
                    onChange={(v) => setMarketing((p) => ({ ...p, enabled: v }))}
                    label="Enable all marketing & analytics tags"
                    description="Turn off to temporarily pause all GTM, GA4, Meta, TikTok and custom scripts across the entire website."
                  />
                  <Switch
                    checked={marketing.excludeAdminRoutes}
                    onChange={(v) => setMarketing((p) => ({ ...p, excludeAdminRoutes: v }))}
                    label="Skip tracking inside Admin & Client Portal"
                    description="Prevents pageviews and ad pixel events from firing on /admin, /dashboard, and sign-in routes."
                  />
                  <Switch
                    checked={marketing.requireConsent}
                    onChange={(v) => setMarketing((p) => ({ ...p, requireConsent: v }))}
                    label="Require cookie consent banner before loading scripts"
                    description="When ON, tracking scripts wait until the visitor clicks “Allow analytics”. When OFF, tags load immediately in <head>."
                  />
                </div>
              </Card>

              <Card title="Configured tags & pixels" padded={false}>
                {inventoryRows.length === 0 ? (
                  <p className="px-5 py-8 text-center text-sm text-mist-500">No tracking tags configured yet.</p>
                ) : (
                  <ul className="divide-y divide-mist-100">
                    {inventoryRows.map((row, idx) => (
                      <li key={`${row.group}-${row.id}-${idx}`} className="flex items-center justify-between gap-4 px-5 py-3.5">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge tone="neutral">{row.group}</Badge>
                            <span className="truncate text-sm font-medium text-ink-900">{row.label}</span>
                          </div>
                          <p className="mt-1 truncate font-mono text-xs text-mist-500">{row.id || "Pending ID"}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <Badge tone={row.enabled && marketing.enabled ? "success" : "neutral"} dot>
                            {row.enabled && marketing.enabled ? "Active" : row.enabled ? "Paused globally" : "Off"}
                          </Badge>
                          <MiniSwitch checked={row.enabled} onChange={row.toggle} ariaLabel={`Toggle ${row.label}`} />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </>
          )}

          {tab === "google" && (
            <>
              <Card
                title="Google Tag Manager & Google Tag (gtm.js)"
                action={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setMarketing((p) => ({
                        ...p,
                        gtmTags: [...p.gtmTags, { id: "", label: `GTM Container ${p.gtmTags.length + 1}`, mode: "gtag", enabled: true }],
                      }))
                    }
                  >
                    <Plus className="size-3.5" aria-hidden /> Add GTM tag
                  </Button>
                }
              >
                <p className="mb-4 text-sm text-mist-600">
                  Supports multiple GTM containers side-by-side. Choose <strong>Direct gtm.js + gtag</strong> for tags like{" "}
                  <code className="rounded bg-mist-100 px-1 text-xs">&lt;script async src=&quot;https://www.googletagmanager.com/gtm.js?id=GTM-...&quot;&gt;</code>, or{" "}
                  <strong>Standard GTM</strong> for the classic container snippet + <code className="rounded bg-mist-100 px-1 text-xs">&lt;noscript&gt;</code> iframe.
                </p>
                <div className="space-y-3">
                  {marketing.gtmTags.map((tag: MarketingGtmTag, idx: number) => {
                    const valid = !tag.id.trim() || GTM_ID_RE.test(tag.id.trim().toUpperCase());
                    return (
                      <div key={idx} className="rounded-xl border border-mist-200 bg-mist-25 p-4">
                        <div className="grid gap-3 sm:grid-cols-12 sm:items-end">
                          <div className="sm:col-span-4">
                            <label className="mb-1 block text-xs font-medium text-mist-600">Label</label>
                            <input
                              value={tag.label ?? ""}
                              onChange={(e) =>
                                setMarketing((p) => ({
                                  ...p,
                                  gtmTags: p.gtmTags.map((x, j) => (j === idx ? { ...x, label: e.target.value } : x)),
                                }))
                              }
                              placeholder="Primary GTM"
                              className={controlClass(false, "h-10")}
                            />
                          </div>
                          <div className="sm:col-span-4">
                            <label className="mb-1 block text-xs font-medium text-mist-600">Container ID</label>
                            <input
                              value={tag.id}
                              onChange={(e) =>
                                setMarketing((p) => ({
                                  ...p,
                                  gtmTags: p.gtmTags.map((x, j) => (j === idx ? { ...x, id: e.target.value } : x)),
                                }))
                              }
                              placeholder="GTM-XXXXXXX"
                              className={controlClass(!valid, "h-10 font-mono text-sm")}
                            />
                          </div>
                          <div className="sm:col-span-4">
                            <label className="mb-1 block text-xs font-medium text-mist-600">Embed mode</label>
                            <select
                              value={tag.mode}
                              onChange={(e) =>
                                setMarketing((p) => ({
                                  ...p,
                                  gtmTags: p.gtmTags.map((x, j) => (j === idx ? { ...x, mode: e.target.value as "standard" | "gtag" } : x)),
                                }))
                              }
                              className={controlClass(false, "h-10 text-sm")}
                            >
                              <option value="gtag">Direct gtm.js + gtag init</option>
                              <option value="standard">Standard GTM + noscript</option>
                            </select>
                          </div>
                        </div>
                        <div className="mt-3 flex items-center justify-between gap-3">
                          {!valid ? (
                            <p className="text-xs text-danger-500">Must start with GTM- (e.g. GTM-P6QCBGS6).</p>
                          ) : (
                            <span className="font-mono text-xs text-mist-500">
                              {tag.mode === "gtag" ? `<script async src=".../gtm.js?id=${tag.id || "GTM-..."}">` : `dataLayer container (${tag.id || "GTM-..."}) + <noscript>`}
                            </span>
                          )}
                          <div className="flex items-center gap-3">
                            <MiniSwitch
                              checked={tag.enabled}
                              onChange={(v) =>
                                setMarketing((p) => ({
                                  ...p,
                                  gtmTags: p.gtmTags.map((x, j) => (j === idx ? { ...x, enabled: v } : x)),
                                }))
                              }
                              ariaLabel={`Toggle ${tag.id || "GTM"}`}
                            />
                            <Badge tone={tag.enabled ? "success" : "neutral"}>{tag.enabled ? "On" : "Off"}</Badge>
                            <button
                              type="button"
                              onClick={() => setMarketing((p) => ({ ...p, gtmTags: p.gtmTags.filter((_, j) => j !== idx) }))}
                              className="rounded-lg p-1.5 text-mist-400 hover:bg-white hover:text-danger-500"
                              aria-label="Remove GTM tag"
                            >
                              <Trash2 className="size-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>

              {GOOGLE_MEASUREMENT_PLATFORMS.map(({ key: fieldKey, ...cfg }) => (
                <TagListSection
                  key={fieldKey}
                  {...cfg}
                  items={marketing[fieldKey]}
                  onChange={(next) => setMarketing((p) => ({ ...p, [fieldKey]: next }))}
                />
              ))}
            </>
          )}

          {tab === "pixels" && (
            <>
              {PIXEL_PLATFORMS.map(({ key: fieldKey, ...cfg }) => (
                <TagListSection
                  key={fieldKey}
                  {...cfg}
                  items={marketing[fieldKey]}
                  onChange={(next) => setMarketing((p) => ({ ...p, [fieldKey]: next }))}
                />
              ))}
            </>
          )}

          {tab === "verifications" && (
            <Card title="Search Console & webmaster domain verifications">
              <p className="mb-5 text-sm text-mist-600">
                Paste either the verification code token or the full <code className="rounded bg-mist-100 px-1 text-xs">&lt;meta name=&quot;...&quot; content=&quot;...&quot; /&gt;</code> tag — we automatically extract the content value and inject it cleanly into <code className="rounded bg-mist-100 px-1 text-xs">&lt;head&gt;</code> on every page.
              </p>
              <div className="space-y-4">
                {VERIFICATION_FIELDS.map((f) => {
                  const raw = verificationValue(f.key);
                  const cleaned = extractMetaContent(raw);
                  return (
                    <div key={f.key} className="rounded-xl border border-mist-200 bg-mist-25 p-4">
                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                        <label className="text-sm font-medium text-ink-900">{f.label}</label>
                        <code className="rounded bg-white px-2 py-0.5 text-xs text-mist-600 ring-1 ring-mist-200">{f.metaName}</code>
                      </div>
                      <input
                        value={raw}
                        onChange={(e) => setVerificationValue(f.key, e.target.value)}
                        onBlur={() => setVerificationValue(f.key, cleaned)}
                        placeholder={f.placeholder}
                        className={controlClass(false, "h-10 font-mono text-sm")}
                      />
                      <p className="mt-1.5 text-xs text-mist-500">{f.help}</p>
                      {cleaned && (
                        <p className="mt-2 truncate rounded-lg bg-ink-900 px-3 py-1.5 font-mono text-xs text-brand-300">
                          {`<meta name="${f.metaName}" content="${cleaned}" />`}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          {tab === "custom" && (
            <Card
              title={
                <span className="flex items-center gap-2">
                  <Code2 className="size-4 text-brand-700" aria-hidden />
                  Custom &lt;head&gt; &amp; &lt;body&gt; snippets
                </span>
              }
              action={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setMarketing((p) => ({
                      ...p,
                      customSnippets: [
                        ...p.customSnippets,
                        {
                          id: `snip_${Date.now().toString(36)}`,
                          name: `Custom snippet ${p.customSnippets.length + 1}`,
                          placement: "head",
                          code: "",
                          enabled: true,
                        },
                      ],
                    }))
                  }
                >
                  <Plus className="size-3.5" aria-hidden /> Add custom script
                </Button>
              }
            >
              <p className="mb-4 text-sm text-mist-600">
                Add any other tracking tag, chat widget, heatmap, or verification tag (Hotjar, Snapchat, HubSpot, Crisp, custom <code className="rounded bg-mist-100 px-1 text-xs">&lt;meta&gt;</code> or <code className="rounded bg-mist-100 px-1 text-xs">&lt;script&gt;</code>).
              </p>

              {marketing.customSnippets.length === 0 ? (
                <div className="rounded-xl border border-dashed border-mist-200 bg-mist-25 px-4 py-8 text-center text-sm text-mist-500">
                  No custom snippets yet. Click <strong>Add custom script</strong> to inject HTML/JS into <code className="rounded bg-mist-100 px-1 text-xs">&lt;head&gt;</code> or <code className="rounded bg-mist-100 px-1 text-xs">&lt;body&gt;</code>.
                </div>
              ) : (
                <div className="space-y-4">
                  {marketing.customSnippets.map((snippet: CustomTagSnippet, idx: number) => {
                    const parsedNodes = parseCustomHtmlSnippets(snippet.code);
                    return (
                      <div key={snippet.id} className="rounded-xl border border-mist-200 bg-mist-25 p-4">
                        <div className="mb-3 grid gap-3 sm:grid-cols-12 sm:items-end">
                          <div className="sm:col-span-5">
                            <label className="mb-1 block text-xs font-medium text-mist-600">Snippet name</label>
                            <input
                              value={snippet.name}
                              onChange={(e) =>
                                setMarketing((p) => ({
                                  ...p,
                                  customSnippets: p.customSnippets.map((x, j) => (j === idx ? { ...x, name: e.target.value } : x)),
                                }))
                              }
                              placeholder="e.g. Hotjar Tracking"
                              className={controlClass(false, "h-10")}
                            />
                          </div>
                          <div className="sm:col-span-4">
                            <label className="mb-1 block text-xs font-medium text-mist-600">Placement</label>
                            <select
                              value={snippet.placement}
                              onChange={(e) =>
                                setMarketing((p) => ({
                                  ...p,
                                  customSnippets: p.customSnippets.map((x, j) =>
                                    j === idx ? { ...x, placement: e.target.value as CustomTagSnippet["placement"] } : x,
                                  ),
                                }))
                              }
                              className={controlClass(false, "h-10 text-sm")}
                            >
                              <option value="head">Inside &lt;head&gt;</option>
                              <option value="body_start">After &lt;body&gt; open</option>
                              <option value="body_end">Before &lt;/body&gt; close</option>
                            </select>
                          </div>
                          <div className="flex items-center justify-end gap-3 sm:col-span-3">
                            <MiniSwitch
                              checked={snippet.enabled}
                              onChange={(v) =>
                                setMarketing((p) => ({
                                  ...p,
                                  customSnippets: p.customSnippets.map((x, j) => (j === idx ? { ...x, enabled: v } : x)),
                                }))
                              }
                              ariaLabel={`Toggle ${snippet.name}`}
                            />
                            <Badge tone={snippet.enabled ? "success" : "neutral"}>{snippet.enabled ? "On" : "Off"}</Badge>
                            <button
                              type="button"
                              onClick={() =>
                                setMarketing((p) => ({
                                  ...p,
                                  customSnippets: p.customSnippets.filter((_, j) => j !== idx),
                                }))
                              }
                              className="rounded-lg p-1.5 text-mist-400 hover:bg-white hover:text-danger-500"
                              aria-label="Remove custom snippet"
                            >
                              <Trash2 className="size-4" />
                            </button>
                          </div>
                        </div>
                        <textarea
                          rows={4}
                          value={snippet.code}
                          onChange={(e) =>
                            setMarketing((p) => ({
                              ...p,
                              customSnippets: p.customSnippets.map((x, j) => (j === idx ? { ...x, code: e.target.value } : x)),
                            }))
                          }
                          placeholder="<script async src='https://...'></script>"
                          className={controlClass(false, "min-h-24 py-2 font-mono text-xs")}
                        />
                        <p className="mt-1.5 text-xs text-mist-500">
                          {parsedNodes.length > 0
                            ? `Parsed ${parsedNodes.length} element${parsedNodes.length > 1 ? "s" : ""} (${parsedNodes.map((n) => n.kind).join(", ")}).`
                            : "Paste <script>, <meta>, <link> or <noscript> HTML tags (or raw JavaScript)."}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          )}

          {/* Save Bar */}
          <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-mist-200 bg-white/95 px-5 py-3.5 shadow-soft backdrop-blur">
            <div className="flex items-center gap-2 text-sm">
              <Badge tone={dirty ? "warning" : "success"} dot>
                {dirty ? "Unsaved changes" : "All changes saved"}
              </Badge>
              <span className="hidden text-xs text-mist-500 sm:inline">Publishes immediately to all marketing pages.</span>
            </div>
            <Button type="button" variant="dark" size="sm" loading={pending} onClick={handleSave}>
              Save marketing &amp; SEO tags
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
