import { createHash } from "node:crypto"
import { afterEach, expect, it, vi } from "vitest"
import createOfflineGameFiles, {
  partitionOfflineAssets,
} from "@/lib/OfflineGameFiles"

const origin = "https://game.example"
const path = "/generated/mapachito/rive.wasm"
const content = "local motion"
const integrity =
  "sha256-" + createHash("sha256").update(content).digest("base64")

function cacheFiles() {
  const entries = new Map<string, Response>()
  const put = vi.fn(async (key: string, response: Response) => {
    entries.set(key, response)
  })
  const cache = { match: async (key: string) => entries.get(key)?.clone(), put }
  vi.stubGlobal("caches", { open: async () => cache })
  const { media } = partitionOfflineAssets(
    [{ url: path, revision: "release", integrity }],
    origin,
  )
  return {
    entries,
    put,
    file: media.get(path)!,
    ...createOfflineGameFiles(media),
  }
}

afterEach(() => vi.unstubAllGlobals())

it("isolates versions of mutable motion paths and keeps the hashed poster address", () => {
  const poster = "/_next/static/media/ice-cream.hash.png"
  const { core, media } = partitionOfflineAssets(
    ["/", poster, { url: path, revision: "next", integrity }, "/icon.svg"],
    origin,
  )
  expect(core).toEqual(["/", "/icon.svg"])
  expect(media.get(poster)?.key).toBe(origin + poster)
  expect(media.get(path)?.key).toBe(origin + path + "?revision=next")
})

it("coalesces a runtime request with preparation, repairs corruption, then reads locally", async () => {
  const { entries, file, serve } = cacheFiles()
  entries.set(file.key, new Response("damaged"))
  const request = vi.fn(async () => new Response(content))
  vi.stubGlobal("fetch", request)
  const responses = await Promise.all([serve(file), serve(file)])
  expect(await Promise.all(responses.map((r) => r.text()))).toEqual([
    content,
    content,
  ])
  expect(await (await serve(file)).text()).toBe(content)
  expect(request).toHaveBeenCalledOnce()
})

it("reuses an existing unversioned response only when its bytes match", async () => {
  const { file, entries, serve } = cacheFiles()
  entries.set(file.url, new Response(content))
  const request = vi.fn()
  vi.stubGlobal("fetch", request)
  expect(await (await serve(file)).text()).toBe(content)
  expect(await entries.get(file.key)?.text()).toBe(content)
  expect(request).not.toHaveBeenCalled()
})

it("leaves an interrupted replacement retryable without replacing last good motion", async () => {
  const { entries, file, serve } = cacheFiles()
  const old = file.url + "?revision=prior"
  entries.set(old, new Response("previous release"))
  const request = vi
    .fn(async () => new Response(content))
    .mockResolvedValueOnce(new Response("<html>wrong file</html>"))
  vi.stubGlobal("fetch", (_url: string, init: RequestInit) =>
    init.cache === "only-if-cached"
      ? Promise.reject(new TypeError("empty"))
      : request(),
  )
  await expect(serve(file)).rejects.toThrow("Invalid offline")
  expect(entries.has(file.key)).toBe(false)
  expect(await entries.get(old)?.text()).toBe("previous release")
  expect(await (await serve(file)).text()).toBe(content)
  expect(request).toHaveBeenCalledTimes(2)
})

it("uses identical motion from the first visit without a second network transfer", async () => {
  const { file, entries, serve } = cacheFiles()
  const request = vi.fn(async () => new Response(content))
  vi.stubGlobal("fetch", request)
  expect(await (await serve(file)).text()).toBe(content)
  expect(request).toHaveBeenCalledExactlyOnceWith(file.url, {
    mode: "same-origin",
    cache: "only-if-cached",
  })
  expect(await entries.get(file.key)?.text()).toBe(content)
})

it("checks the language and build of cached documents and rejects failed writes", async () => {
  const { entries, put } = cacheFiles()
  const asset = "/_next/static/chunks/current.js"
  const body = (language: string, path: string) =>
    new Response(
      `<html lang="${language}"><script src="${path}?dpl=abc"></script></html>`,
      { headers: { "Content-Type": "text/html" } },
    )
  const page = origin + "/"
  const key = page + "?revision=B"
  const script = origin + asset
  entries.set(script, new Response(content))
  const files = createOfflineGameFiles(new Map())
  const prepare = () =>
    files.prepareShell(
      {
        getUrlsToPrecacheKeys: () =>
          new Map([
            [page, key],
            [script, script],
          ]),
        getIntegrityForPrecacheKey: (k) =>
          k === script ? integrity : undefined,
      },
      "shell",
      new Map([["/", "en-US"]]),
    )
  const request = vi.fn(async () => body("en-US", asset))
  vi.stubGlobal("fetch", request)
  entries.set(key, body("es-MX", asset))
  put.mockRejectedValueOnce(new DOMException("full", "QuotaExceededError"))
  await expect(prepare()).rejects.toThrow("full")
  entries.set(key, body("en-US", "/_next/static/chunks/old.js"))
  await prepare()
  await prepare()
  expect(request).toHaveBeenCalledTimes(2)
  expect(await entries.get(key)?.text()).toContain(asset)
})

it("keeps playback usable if the cache is full but cannot finish offline preparation", async () => {
  const { file, serve, prepareMedia, put } = cacheFiles()
  put.mockRejectedValue(new DOMException("full", "QuotaExceededError"))
  vi.stubGlobal("fetch", async () => new Response(content))
  expect(await (await serve(file)).text()).toBe(content)
  await expect(prepareMedia()).rejects.toThrow("not retained")
})
