import type { SerwistOptions } from "serwist"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

type ArtworkCacheOptions = {
  cacheName: string
  plugins: {
    cacheKeyWillBeUsed(input: { request: Request }): Promise<Request | string>
  }[]
}

const { createSerwist, createCacheFirst, precacheKeys } = vi.hoisted(() => {
  const precacheKeys = vi.fn(() => new Map<string, string>())
  return {
    precacheKeys,
    createSerwist: vi.fn(function (_options: SerwistOptions) {
      return {
        getUrlsToPrecacheKeys: precacheKeys,
        getIntegrityForPrecacheKey: () => undefined,
        precacheStrategy: { cacheName: "serwist-precache-v2" },
        handleActivate: vi.fn(),
        handleFetch: vi.fn(),
        handleCache: vi.fn(),
      }
    }),
    createCacheFirst: vi.fn(function (_options: ArtworkCacheOptions) {}),
  }
})

vi.mock("serwist", () => ({
  Serwist: createSerwist,
  CacheFirst: createCacheFirst,
}))

const origin = "https://whatareyourvaluesmapache.com"
const posterPath = "/_next/static/media/ice-cream.poster-hash.png"
const deployedPosterPath =
  "/_next/static/immutable/media/ice-cream.poster_hash-2.png"
const animalPath = "/_next/static/media/bat_attack_strip7.contenthash.png"
const existingPath = "/_next/static/media/bat_hurt_strip5.otherhash.png"
const missingPath = "/_next/static/media/bat_idle_strip4.missinghash.png"
const legacyRequest = new Request(`${origin}${animalPath}?__WB_REVISION__=old`)
const artwork = new Response("previously downloaded artwork", { status: 200 })
const requestedUrl = (key: string | Request) =>
  typeof key === "string" ? key : key.url
const runtimeMatch = vi.fn(
  async (_url: string | Request): Promise<Response | undefined> => undefined,
)
const runtimePut = vi.fn(async (_url: string, _response: Response) => {})
const legacyMatch = vi.fn(
  async (request: Request): Promise<Response | undefined> =>
    request.url === legacyRequest.url ? artwork : undefined,
)
const installListeners: ((event: {
  waitUntil: (promise: Promise<unknown>) => void
}) => void)[] = []

const activateListeners: typeof installListeners = []

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  installListeners.length = 0
  activateListeners.length = 0
  runtimeMatch.mockImplementation(async (url) =>
    requestedUrl(url).endsWith(existingPath) ? artwork : undefined,
  )
  runtimePut.mockResolvedValue(undefined)
  vi.stubGlobal("INSTALLED_MANIFESTS", {})
  vi.stubGlobal("self", {
    location: new URL(`${origin}/sw.js`),
    __SW_MANIFEST: [
      "/",
      { url: animalPath, revision: null },
      { url: "/_next/static/media/skin_c1.herohash.png", revision: null },
      { url: "/_next/static/media/m4_c4_top.herohash.png", revision: null },
      {
        url: "/_next/static/media/cloth14_c4_bot.herohash.png",
        revision: null,
      },
      { url: "/_next/static/media/face_c2.herohash.png", revision: null },
      { url: "/_next/static/media/weapon1_top.herohash.png", revision: null },
      {
        url: "/_next/static/media/weapon5_c4_bot.herohash.png",
        revision: null,
      },
      `${origin}${existingPath}`,
      "/icons/icon-192.png",
      { url: posterPath, revision: null },
      { url: deployedPosterPath, revision: null },
      "/_next/static/media/ice-cream.png",
      "/_next/static/immutable/media/ice-cream.png",
      "https://other.example" + posterPath,
      "/generated/mapachito/ice-cream.riv",
      "/generated/mapachito/rive.wasm",
      "/generated/mapachito/rive_fallback.wasm",
      `https://other.example${animalPath}`,
    ],
    addEventListener: (
      type: string,
      listener: (typeof installListeners)[number],
    ) => {
      if (type === "install") installListeners.push(listener)
      if (type === "activate") activateListeners.push(listener)
    },
  })
  vi.stubGlobal("caches", {
    has: async () => false,
    keys: async () => [
      "serwist-precache-v2",
      "wayvm-animal-strips-v1",
      "unrelated-cache",
    ],
    open: async (name: string) =>
      name === "wayvm-animal-strips-v1"
        ? {
            keys: async () => [new Request(`${origin}${animalPath}?dpl=older`)],
            match: runtimeMatch,
            put: runtimePut,
          }
        : {
            keys: async () => [
              legacyRequest,
              new Request(`${origin}${existingPath}`),
              new Request(`${origin}${missingPath}`),
              new Request(`${origin}/icons/icon-192.png`),
            ],
            match: legacyMatch,
          },
  })
})

afterEach(() => vi.unstubAllGlobals())

async function installWorker() {
  await import("@/app/sw")
  const pending: Promise<unknown>[] = []
  for (const listener of installListeners)
    listener({ waitUntil: (promise) => pending.push(promise) })
  return Promise.all(pending)
}

describe("offline artwork cache lifecycle", () => {
  it("loads the hashed poster, animal strips and selected hero layers on demand", async () => {
    await installWorker()
    expect(createSerwist.mock.calls[0]?.[0].precacheEntries).toEqual([
      "/",
      "/icons/icon-192.png",
      "/_next/static/media/ice-cream.png",
      "/_next/static/immutable/media/ice-cream.png",
      "https://other.example" + posterPath,
      `https://other.example${animalPath}`,
    ])
    expect(createCacheFirst).toHaveBeenCalledWith({
      cacheName: "wayvm-animal-strips-v1",
      plugins: [
        expect.objectContaining({ cacheKeyWillBeUsed: expect.any(Function) }),
      ],
    })
    expect(precacheKeys).toHaveBeenCalledOnce()
  })

  it("preserves revisioned artwork without overwriting already cached strips", async () => {
    await installWorker()
    expect(runtimePut).toHaveBeenCalledExactlyOnceWith(
      `${origin}${animalPath}`,
      artwork,
    )
    expect(await runtimePut.mock.calls[0]?.[1].text()).toBe(
      "previously downloaded artwork",
    )
  })

  it("uses the content hash across deployments and preserves other query fields", async () => {
    await installWorker()
    const { plugins } = createCacheFirst.mock.calls[0]![0]
    const key = (path: string) =>
      plugins[0]!.cacheKeyWillBeUsed({ request: new Request(origin + path) })
    expect(await key(animalPath + "?dpl=after&variant=two")).toBe(
      origin + animalPath + "?variant=two",
    )
    expect(await key(existingPath + "?dpl=after")).toBe(origin + existingPath)
    expect(await key(posterPath + "?dpl=after&variant=two")).toBe(
      origin + posterPath + "?variant=two",
    )
    expect(((await key(animalPath)) as Request).url).toBe(origin + animalPath)
  })

  it("carries an on-demand strip acquired under an old deployment into the canonical cache", async () => {
    runtimeMatch.mockImplementation(async (url) =>
      requestedUrl(url).endsWith("?dpl=older")
        ? new Response("cached strip")
        : undefined,
    )
    await installWorker()
    runtimePut.mockClear()
    const activated: Promise<unknown>[] = []
    for (const listener of activateListeners)
      listener({ waitUntil: (task) => activated.push(task) })
    await Promise.all(activated)
    expect(runtimePut).toHaveBeenCalledWith(
      origin + animalPath,
      expect.any(Response),
    )
  })

  it("settles a failed shell installation so a later candidate can retry", async () => {
    const document = origin + "/"
    precacheKeys.mockReturnValueOnce(
      new Map([[document, document + "?__WB_REVISION__=next"]]),
    )
    const request = vi.fn(async () => new Response("offline", { status: 503 }))
    vi.stubGlobal("fetch", request)
    await expect(installWorker()).rejects.toThrow(
      "Invalid offline game resource",
    )
    expect(request).toHaveBeenCalledOnce()
  })

  it("rejects installation when preserving existing artwork fails", async () => {
    runtimePut.mockRejectedValue(
      new DOMException("Storage full", "QuotaExceededError"),
    )
    await expect(installWorker()).rejects.toThrow("Storage full")
  })
})
