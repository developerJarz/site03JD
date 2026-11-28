import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { GlobalSeoForm } from "@/components/admin/seo-form";
import { Card, PageHeader } from "@/components/admin/ui";
import { requirePermission } from "@/lib/auth/session";
import { getSiteSettings } from "@/lib/data/public";
import { locationOffices, officePath } from "@/lib/seo/locations";

export const metadata: Metadata = { title: "Global SEO" };

const FILES = [
  { href: "/sitemap.xml", desc: "XML sitemap — rebuilt automatically when content changes" },
  { href: "/robots.txt", desc: "Crawler rules — admin, dashboard and APIs are disallowed" },
  { href: "/blog/rss.xml", desc: "RSS feed for Insights" },
  { href: "/opengraph-image", desc: "Default social share image" },
];

export default async function GlobalSeoPage() {
  await requirePermission("seo:global");
  const settings = await getSiteSettings();
  return (
    <>
      <PageHeader title="Global SEO" description="Defaults used when a page has no SEO overrides." crumbs={[{ label: "Dashboard", href: "/admin" }, { label: "SEO" }]} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card title="Defaults">
          <GlobalSeoForm initial={settings.seo} />
        </Card>
        <div className="space-y-6">
          <Card title="Marketing & tracking tags">
            <p className="text-sm text-mist-600">Manage Google Tag Manager, GA4, Google Ads, Meta Pixel, TikTok Pixel, Search Console and custom head/body scripts in one place.</p>
            <Link href="/admin/seo/marketing" className="mt-4 inline-block text-sm font-medium text-brand-700 hover:underline">
              Open Marketing &amp; tags panel →
            </Link>
          </Card>
          <Card title="Generated files">
            <ul className="space-y-3 text-sm">
              {FILES.map((f) => (
                <li key={f.href}>
                  <a href={f.href} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 font-medium text-brand-700 hover:underline">
                    {f.href} <ExternalLink className="size-3.5" aria-hidden />
                  </a>
                  <p className="text-xs text-mist-500">{f.desc}</p>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Local SEO">
            <p className="text-sm text-mist-600">Each office has its own location page with address, map, services and FAQ — plus LocalBusiness data for Google.</p>
            <ul className="mt-3 space-y-1.5 text-sm">
              {locationOffices(settings).map((o) => (
                <li key={o.code}>
                  <a href={officePath(o)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 font-medium text-brand-700 hover:underline">
                    {officePath(o)} <ExternalLink className="size-3.5" aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
            <Link href="/admin/settings?tab=offices" className="mt-4 inline-block text-sm font-medium text-brand-700 hover:underline">
              Edit offices &amp; addresses →
            </Link>
          </Card>
          <Card title="Structured data">
            <p className="text-sm text-mist-600">
              Organization (with contact points per office), WebSite, ProfessionalService per office, Service, BlogPosting, FAQPage, BreadcrumbList and CreativeWork schema are generated from your content automatically.
            </p>
            <Link href="/admin/seo/pages" className="mt-4 inline-block text-sm font-medium text-brand-700 hover:underline">
              Review page-level SEO →
            </Link>
          </Card>
        </div>
      </div>
    </>
  );
}
