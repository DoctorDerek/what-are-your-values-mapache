import type { PrecacheEntry, Serwist } from "serwist"

export const artworkCache = "wayvm-animal-strips-v1"
const MAX_SHELL_DOWNLOADS = 10
const motionCache = "wayvm-arrival-v1"
export const arrivalPosterPath =
  /^\/_next\/static\/(?:immutable\/)?media\/ice-cream\.[\w-]+\.png$/
export function finalizedAfterPrerender(path: string) {
  return path.endsWith("/_ssgManifest.js")
}

type FileEntry = {
  url: string
  key: string
  integrity?: string
  document?: { language: string; assets: ReadonlyMap<string, string> }
}

export function partitionOfflineAssets(
  entries: readonly (string | PrecacheEntry)[],
  origin: string,
) {
  const core: (string | PrecacheEntry)[] = []
  const media = new Map<string, FileEntry>()
  for (const entry of entries) {
    const url = new URL(typeof entry === "string" ? entry : entry.url, origin)
    if (
      url.origin !== origin ||
      !(
        arrivalPosterPath.test(url.pathname) ||
        url.pathname.startsWith("/generated/mapachito/")
      )
    ) {
      core.push(entry)
      continue
    }
    const key = new URL(url)
    if (typeof entry !== "string" && entry.revision)
      key.searchParams.set("revision", entry.revision)
    media.set(url.pathname, {
      url: url.href,
      key: key.href,
      integrity: typeof entry === "string" ? undefined : entry.integrity,
    })
  }
  return { core, media }
}

async function valid(response: Response | undefined, file: FileEntry) {
  if (response?.status !== 200) return false
  if (file.integrity) {
    const hash = await crypto.subtle.digest(
      "SHA-256",
      await response.clone().arrayBuffer(),
    )
    return (
      "sha256-" + btoa(String.fromCharCode(...new Uint8Array(hash))) ===
      file.integrity
    )
  }
  const type = response.headers.get("Content-Type")
  if (finalizedAfterPrerender(new URL(file.url).pathname))
    return (
      type?.includes("javascript") &&
      (await response.clone().text()).includes("self.__SSG_MANIFEST=")
    )
  if (!type?.includes("text/html") || !file.document) return false
  const html = await response.clone().text()
  if (
    !html.includes(`<html lang="${file.document.language}"`) ||
    !html.includes("</html>")
  )
    return false
  const chunks = html.matchAll(
    /(?:src|href)="(\/_next\/static\/[^"?]+\.(?:js|css))["?]/g,
  )
  let hasScript = false
  for (const [, path] of chunks) {
    if (!path || !file.document.assets.has(new URL(path, file.url).href))
      return false
    if (path.endsWith(".js")) hasScript = true
  }
  return hasScript
}

async function reusableMedia(cache: Cache, file: FileEntry) {
  if (!file.integrity || file.key === file.url) return
  const legacy = await cache.match(file.url)
  if (legacy && (await valid(legacy, file))) return legacy
  const buffered = await fetch(file.url, {
    mode: "same-origin",
    cache: "only-if-cached",
  }).catch(() => undefined)
  if (buffered && (await valid(buffered, file))) return buffered
}

async function load(cache: Cache, file: FileEntry, shell = false) {
  const saved = await cache.match(file.key)
  if (saved && (await valid(saved, file))) return saved
  let response = !shell && !saved ? await reusableMedia(cache, file) : undefined
  if (!response) {
    response = await fetch(file.url, {
      integrity: file.integrity,
      cache: saved || file.key !== file.url ? "reload" : "default",
    })
    if (!(await valid(response, file)))
      throw new Error("Invalid offline game resource")
  }
  if (shell) {
    await cache.put(file.key, response.clone())
    await verifyStored(cache, file)
  } else await cache.put(file.key, response.clone()).catch(() => undefined)
  return response
}

async function verifyStored(cache: Cache, file: FileEntry) {
  if (!(await valid(await cache.match(file.key), file)))
    throw new Error("Game resource was not retained")
}

export default function createOfflineGameFiles(
  media: ReadonlyMap<string, FileEntry>,
) {
  const pending = new Map<string, Promise<Response>>()
  const cacheFor = (file: FileEntry) =>
    caches.open(
      arrivalPosterPath.test(new URL(file.url).pathname)
        ? artworkCache
        : motionCache,
    )

  async function serve(file: FileEntry) {
    let task = pending.get(file.key)
    if (!task) {
      task = cacheFor(file)
        .then(
          (cache) => load(cache, file),
          () => fetch(file.url, { integrity: file.integrity }),
        )
        .finally(() => pending.delete(file.key))
      pending.set(file.key, task)
    }
    return (await task).clone()
  }

  async function prepareShell(
    worker: Pick<
      Serwist,
      "getUrlsToPrecacheKeys" | "getIntegrityForPrecacheKey"
    >,
    shellName: string,
    languages: ReadonlyMap<string, string>,
  ) {
    const shell = await caches.open(shellName)
    const assets = worker.getUrlsToPrecacheKeys()
    const remaining = assets.entries()
    async function nextFiles() {
      for (const [url, key] of remaining) {
        const language = languages.get(new URL(url).pathname)
        const file = {
          url,
          key,
          integrity: worker.getIntegrityForPrecacheKey(key),
          document: language ? { language, assets } : undefined,
        }
        await load(shell, file, true)
      }
    }
    const downloads = Array.from(
      { length: Math.min(MAX_SHELL_DOWNLOADS, assets.size) },
      nextFiles,
    )
    const failed = (await Promise.allSettled(downloads)).find(
      (item) => item.status === "rejected",
    )
    if (failed) throw failed.reason
  }

  async function prepareMedia() {
    for (const file of media.values()) {
      await serve(file)
      await verifyStored(await cacheFor(file), file)
    }
  }

  async function retireOldMotion() {
    if (!(await caches.has(motionCache))) return
    const cache = await caches.open(motionCache)
    for (const key of await cache.keys()) {
      const current = media.get(new URL(key.url).pathname)
      if (
        current &&
        current.key !== key.url &&
        (await valid(await cache.match(current.key), current))
      )
        await cache.delete(key)
    }
  }
  return { serve, prepareShell, prepareMedia, retireOldMotion }
}
