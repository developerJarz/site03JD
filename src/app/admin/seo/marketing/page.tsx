import type { Metadata } from "next";
import { MarketingSeoPanel } from "@/components/admin/marketing-seo-panel";
import { PageHeader } from "@/components/admin/ui";
import { ButtonLink } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth/session";
import { getSiteSettings } from "@/lib/data/public";

export const metadata: Metadata = { title: "Marketing & SEO tags" };

export default async function MarketingSeoPage() {
  await requirePermission("seo:global");
  const settings = await getSiteSettings();

  return (
    <>
      <PageHeader
        title="Marketing & SEO tags"
        description="Control Google Tag Manager, Google Analytics 4, Google Ads, Meta Pixel, TikTok Pixel, Search Console verifications and custom head/body scripts without editing code."
        crumbs={[{ label: "Dashboard", href: "/admin" }, { label: "SEO", href: "/admin/seo" }, { label: "Marketing & tags" }]}
        actions={
          <>
            <ButtonLink href="/admin/seo" variant="outline" size="sm">
              Global SEO
            </ButtonLink>
            <ButtonLink href="/admin/seo/pages" variant="outline" size="sm">
              Page SEO
            </ButtonLink>
          </>
        }
      />

      <MarketingSeoPanel
        initialMarketing={settings.marketing}
        initialGoogleVerification={settings.seo.googleVerification ?? ""}
        initialBingVerification={settings.seo.bingVerification ?? ""}
      />
    </>
  );
}
