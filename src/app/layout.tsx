import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Space_Grotesk } from "next/font/google";
import { MotionProvider } from "@/components/animations";
import { RevealObserver } from "@/components/animations/reveal-observer";
import { MarketingBodyEndTags, MarketingBodyStartTags, MarketingHeadTags } from "@/components/analytics/marketing-tags";
import { ToastProvider } from "@/components/ui/toast";
import { getSiteSettings } from "@/lib/data/public";
import { SITE_URL } from "@/lib/seo";
import "./globals.css";

const geist = Geist({ variable: "--font-geist", subsets: ["latin"], display: "swap" });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], display: "swap" });
const spaceGrotesk = Space_Grotesk({ variable: "--font-space-grotesk", subsets: ["latin"], display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  const { seo, general, marketing } = settings;
  const extraVerifications: Record<string, string> = {};
  if (seo.bingVerification) extraVerifications["msvalidate.01"] = seo.bingVerification;
  if (marketing.verifications.metaDomain) extraVerifications["facebook-domain-verification"] = marketing.verifications.metaDomain;
  if (marketing.verifications.pinterest) extraVerifications["p:domain_verify"] = marketing.verifications.pinterest;
  if (marketing.verifications.tiktok) extraVerifications["tiktok-developers-site-verification"] = marketing.verifications.tiktok;

  return {
    metadataBase: new URL(SITE_URL),
    title: { default: seo.defaultTitle, template: seo.titleTemplate },
    description: seo.defaultDescription,
    applicationName: general.siteName,
    authors: [{ name: general.siteName, url: SITE_URL }],
    creator: general.siteName,
    publisher: general.siteName,
    formatDetection: { telephone: false },
    // No site-wide canonical or og:url: each page sets its own (see buildMetadata),
    // so a page that forgets one can't be canonicalised to the homepage.
    openGraph: {
      type: "website",
      siteName: general.siteName,
      locale: "en_US",
      title: seo.defaultTitle,
      description: seo.defaultDescription,
    },
    twitter: { card: "summary_large_image", title: seo.defaultTitle, description: seo.defaultDescription },
    verification: {
      ...(seo.googleVerification ? { google: seo.googleVerification } : {}),
      ...(marketing.verifications.yandex ? { yandex: marketing.verifications.yandex } : {}),
      ...(Object.keys(extraVerifications).length ? { other: extraVerifications } : {}),
    },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#060b13" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const settings = await getSiteSettings();
  const { marketing } = settings;

  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable} ${spaceGrotesk.variable}`} suppressHydrationWarning>
      <head>
        <MarketingHeadTags marketing={marketing} />
      </head>
      <body className="min-h-dvh bg-background antialiased">
        <MarketingBodyStartTags marketing={marketing} />

        <MotionProvider>
          <ToastProvider>{children}</ToastProvider>
        </MotionProvider>
        <RevealObserver />

        <MarketingBodyEndTags marketing={marketing} />
      </body>
    </html>
  );
}
