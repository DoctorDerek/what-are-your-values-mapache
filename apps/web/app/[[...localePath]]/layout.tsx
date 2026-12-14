import { readFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import "@/app/globals.css"
import { getLocaleCatalog } from "@game/data/src/LocalizationCatalog"
import { SerwistProvider } from "@serwist/turbopack/react"
import type { Metadata, Viewport } from "next"
import InstalledGamePreparation from "@/components/InstalledGamePreparation"
import WebsiteAnalytics from "@/components/WebsiteAnalytics"
import {
  getStaticLocaleRouteParams,
  getWebRouteLocale,
} from "@/lib/WebDistribution"
import { getWebEntryRedirect } from "@/lib/WebEntryRedirects"
import { createWebMetadata } from "@/lib/WebMetadata"

export function generateStaticParams() {
  return getStaticLocaleRouteParams()
}

export async function generateMetadata({
  params,
}: {
  readonly params: Promise<{ localePath?: string[] }>
}): Promise<Metadata> {
  return createWebMetadata(
    process.env.VERCEL_ENV,
    getWebRouteLocale((await params).localePath),
  )
}

export const viewport: Viewport = {
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
}

export default async function RootLayout({
  children,
  params,
}: {
  children: React.ReactNode
  readonly params: Promise<{ localePath?: string[] }>
}) {
  const { localePath = [] } = await params
  const locale = getWebRouteLocale(localePath)
  const language = getLocaleCatalog(locale).metadata.languageTag
  const redirect = getWebEntryRedirect(`/${localePath.join("/")}`)
  if (redirect)
    return (
      <html lang={language}>
        <head>
          <meta httpEquiv="refresh" content={`0;url=${redirect.to}`} />
        </head>
        <body>{children}</body>
      </html>
    )

  const condensedFont = await readFile(
    join(
      dirname(fileURLToPath(import.meta.url)),
      "../../public/fonts/Anton-Latin.woff2",
    ),
    "base64",
  )
  const serviceWorkerIsDisabled =
    process.env.NODE_ENV !== "production" ||
    process.env.VERCEL_ENV === "preview"

  return (
    <html lang={language}>
      <head>
        <style>{`@font-face {
          font-family: "WAYVM Condensed";
          src: url("data:font/woff2;base64,${condensedFont}") format("woff2");
          font-display: block;
        }`}</style>
      </head>
      <body className="min-h-screen antialiased">
        <SerwistProvider
          swUrl="/sw.js"
          disable={serviceWorkerIsDisabled}
          cacheOnNavigation={false}
          reloadOnOnline={false}
        >
          {children}
          {!serviceWorkerIsDisabled && <InstalledGamePreparation />}
        </SerwistProvider>
        {process.env.VERCEL_ENV === "production" && <WebsiteAnalytics />}
      </body>
    </html>
  )
}
