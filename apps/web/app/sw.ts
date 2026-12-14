/// <reference lib="esnext" />
/// <reference lib="webworker" />

import type { PrecacheEntry, SerwistGlobalConfig } from "serwist"
import { CacheFirst, Serwist } from "serwist"
import acquireCharacterArt from "@/lib/AcquireCharacterArt"
import { PREPARE_INSTALLED_GAME } from "@/lib/InstalledGame"
import createOfflineGameFiles, {
  artworkCache as animalCacheName,
  arrivalPosterPath,
  partitionOfflineAssets,
} from "@/lib/OfflineGameFiles"
import { getPrecachedDeploymentAsset } from "@/lib/PrecachedDeploymentAsset"
import release from "../generated/character-art/release.json"

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined
  }
}

declare const INSTALLED_MANIFESTS: Readonly<
  Record<string, { lang: string; start_url: string }>
>
declare const self: ServiceWorkerGlobalScope

const animalStripPath = /^\/_next\/static\/media\/[^/]+_strip\d+\.[^/]+\.png$/
const heroLayerPath =
  /^\/_next\/static\/media\/(?:skin_c\d+|face_c\d+|[mf]\d+_c\d+_(?:top|bot)|cloth\d+_c\d+_(?:top|bot)|weapon\d+(?:_c\d+)?_(?:top|bot))\.[^/]+\.png$/

function isOnDemandArtwork(url: URL) {
  return (
    url.origin === self.location.origin &&
    (arrivalPosterPath.test(url.pathname) ||
      animalStripPath.test(url.pathname) ||
      heroLayerPath.test(url.pathname))
  )
}

async function preserveCachedAnimalStrips(source: "install" | "activate") {
  const animalCache = await caches.open(animalCacheName)
  const cacheNames =
    source === "activate"
      ? [animalCacheName]
      : (await caches.keys()).filter((name) =>
          name.startsWith("serwist-precache"),
        )
  for (const cacheName of cacheNames) {
    const precache =
      cacheName === animalCacheName ? animalCache : await caches.open(cacheName)
    for (const request of await precache.keys()) {
      const url = new URL(request.url)
      if (!isOnDemandArtwork(url)) continue
      url.searchParams.delete("__WB_REVISION__")
      url.searchParams.delete("dpl")
      if (
        (cacheName === animalCacheName && url.href === request.url) ||
        (await animalCache.match(url.href))
      )
        continue
      const response = await precache.match(request)
      if (response?.ok) await animalCache.put(url.href, response)
    }
  }
}

const { core, media } = partitionOfflineAssets(
  self.__SW_MANIFEST ?? [],
  self.location.origin,
)
const appIcon = core
  .map(
    (entry) =>
      new URL(
        typeof entry === "string" ? entry : entry.url,
        self.location.origin,
      ),
  )
  .find(
    (url) =>
      url.origin === self.location.origin &&
      /^\/_next\/static\/(?:immutable\/)?media\/icon\.[\w-]+\.svg$/.test(
        url.pathname,
      ),
  )
const files = createOfflineGameFiles(media)
const serwist = new Serwist({
  precacheEntries: core.filter(
    (entry) =>
      !isOnDemandArtwork(
        new URL(
          typeof entry === "string" ? entry : entry.url,
          self.location.href,
        ),
      ),
  ),
  runtimeCaching: [
    {
      matcher: ({ url }) =>
        url.origin === self.location.origin &&
        Object.hasOwn(INSTALLED_MANIFESTS, url.pathname),
      handler: async ({ url }) =>
        Response.json(INSTALLED_MANIFESTS[url.pathname], {
          headers: { "Content-Type": "application/manifest+json" },
        }),
    },
    {
      matcher: ({ url }) =>
        url.origin === self.location.origin &&
        media.has(url.pathname) &&
        [...url.searchParams.keys()].every((key) => key === "dpl"),
      handler: ({ url }) => files.serve(media.get(url.pathname)!),
    },
    {
      matcher: ({ url }) => isOnDemandArtwork(url),
      handler: new CacheFirst({
        cacheName: animalCacheName,
        plugins: [
          {
            cacheKeyWillBeUsed: async ({ request }) =>
              getPrecachedDeploymentAsset({ url: new URL(request.url) })[0]
                ?.href ?? request,
          },
        ],
      }),
    },
  ],
  precacheOptions: {
    cleanupOutdatedCaches: true,
    navigateFallback: "/",
    urlManipulation: ({ url }) =>
      appIcon &&
      url.origin === self.location.origin &&
      url.pathname === "/icon.svg"
        ? [appIcon]
        : getPrecachedDeploymentAsset({ url }),
  },
  skipWaiting: false,
  clientsClaim: false,
  navigationPreload: false,
  disableDevLogs: true,
})

const installationIntent = "wayvm-installed-app"
function prepareShell() {
  const languages = new Map(
    Object.values(INSTALLED_MANIFESTS).map((manifest) => [
      manifest.start_url,
      manifest.lang,
    ]),
  )
  return files.prepareShell(
    serwist,
    serwist.precacheStrategy.cacheName,
    languages,
  )
}

let preparing: Promise<void> | undefined
function prepareInstalledGame() {
  preparing ??= (async () => {
    await caches.open(installationIntent)
    await prepareShell()
    await files.prepareMedia()
    await acquireCharacterArt(release)
  })().finally(() => {
    preparing = undefined
  })
  return preparing
}

async function installRelease() {
  // ONE-TIME EXCEPTION: Serwist 9.5.12 leaves its install queue pending on a failed fetch. Reject incomplete candidates so the next update can retry.
  const installed = await caches.has(installationIntent)
  await Promise.all([
    preserveCachedAnimalStrips("install"),
    installed ? prepareInstalledGame() : prepareShell(),
  ])
}
self.addEventListener("install", (event) => event.waitUntil(installRelease()))
self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      preserveCachedAnimalStrips("activate"),
      files.retireOldMotion(),
      serwist.handleActivate(event),
    ]),
  )
})
self.addEventListener("fetch", serwist.handleFetch)
self.addEventListener("message", serwist.handleCache)
self.addEventListener("message", (event) => {
  if (
    event.origin !== self.location.origin ||
    event.data !== PREPARE_INSTALLED_GAME
  )
    return
  event.waitUntil(prepareInstalledGame())
})
