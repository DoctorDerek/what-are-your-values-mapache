import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { CHARACTER_ART_ROOT } from "@game/data/src/CharacterArtDelivery"
import { SHIPPED_LOCALES } from "@game/data/src/LocaleRegistry"
import { getLocaleCatalog } from "@game/data/src/LocalizationCatalog"
import { createSerwistRoute } from "@serwist/turbopack"
import { finalizedAfterPrerender } from "@/lib/OfflineGameFiles"
import { createWebManifest } from "@/lib/WebManifest"
import { createWebMetadata } from "@/lib/WebMetadata"

const serviceWorkerFileName = "sw.js" as const
const generatedServiceWorkerRoute = createSerwistRoute({
  globIgnores: ["**/node_modules/**/*", `public${CHARACTER_ART_ROOT}**/*`],
  manifestTransforms: [
    async (entries) => ({
      manifest: await Promise.all(
        entries.map(async (entry) =>
          finalizedAfterPrerender(entry.url)
            ? entry
            : {
                ...entry,
                integrity:
                  "sha256-" +
                  createHash("sha256")
                    .update(await readFile(entry.url))
                    .digest("base64"),
              },
        ),
      ),
      warnings: [],
    }),
  ],
  additionalPrecacheEntries: SHIPPED_LOCALES.map((locale) => ({
    url: getLocaleCatalog(locale).metadata.webPath,
    revision: process.env.VERCEL_GIT_COMMIT_SHA ?? "development",
  })),
  swSrc: "app/sw.ts",
  useNativeEsbuild: true,
  esbuildOptions: {
    sourcemap: false,
    define: {
      INSTALLED_MANIFESTS: JSON.stringify(
        Object.fromEntries(
          SHIPPED_LOCALES.map((locale) => [
            createWebMetadata(process.env.VERCEL_ENV, locale).manifest,
            createWebManifest(locale),
          ]),
        ),
      ),
    },
  },
})

export const dynamic = "force-static"
export const revalidate = false
export const GET = (request: Request) =>
  generatedServiceWorkerRoute.GET(request, {
    params: Promise.resolve({ path: serviceWorkerFileName }),
  })
