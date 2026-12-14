import { characterArtMember } from "@game/data/src/CharacterArtDelivery"
import { afterEach, expect, it, vi } from "vitest"
import acquireCharacterArt from "@/lib/AcquireCharacterArt"
import openCharacterArt from "@/lib/OpenCharacterArt"
import { readRetainedArt, retainCharacterArt } from "@/lib/RetainedCharacterArt"
import createWebCharacterArt, {
  decodeCharacterImage,
} from "@/lib/WebCharacterArt"

vi.mock("@/lib/WaitForCharacterArtPaint", () => ({ default: async () => {} }))
vi.mock("@/lib/RetainedCharacterArt", () => ({
  readRetainedArt: vi.fn<typeof readRetainedArt>(
    async () => new ArrayBuffer(0),
  ),
  retainCharacterArt: vi.fn<typeof retainCharacterArt>(),
}))
vi.mock("@/lib/OpenCharacterArt", () => ({
  default: vi.fn(async () => (source: string) => `data:image/webp,${source}`),
}))

afterEach(() => vi.unstubAllGlobals())

it("serves one cold pack while retention is pending and after a failed write", async () => {
  const retention = Promise.withResolvers<void>()
  vi.mocked(readRetainedArt).mockResolvedValueOnce(undefined)
  vi.mocked(retainCharacterArt).mockReturnValueOnce(retention.promise)
  const bytes = new Uint8Array([1, 2, 3]).buffer
  const fetchPack = vi.fn(async () => new Response(bytes))
  vi.stubGlobal("fetch", fetchPack)
  vi.stubGlobal(
    "Image",
    class {
      decode = () => Promise.resolve()
    },
  )
  const art = createWebCharacterArt({ digest: "fixture", count: 2 })
  const notified = vi.fn()
  art.subscribe(notified)
  const hero = characterArtMember("heroes", "wand")
  const animal = characterArtMember("animals", "fox")
  const preparing = art.prepare()
  const dressing = art.loadImage(hero)
  await vi.waitFor(() => expect(art.status()).toBe("ready"))
  await preparing
  await expect(dressing).resolves.toHaveProperty("src", art.url(hero))
  expect(retainCharacterArt).toHaveBeenCalledExactlyOnceWith("fixture", bytes)

  retention.reject(new Error("Storage quota exceeded"))
  await expect(art.loadImage(animal)).resolves.toHaveProperty(
    "src",
    art.url(animal),
  )
  expect(art.status()).toBe("ready")
  expect(notified).toHaveBeenCalledOnce()
  expect(fetchPack).toHaveBeenCalledOnce()
})

it.each([true, false])(
  "coalesces reconnects during a failed fetch while the provider is mounted (%s)",
  async (mounted) => {
    vi.mocked(readRetainedArt).mockResolvedValueOnce(undefined)
    if (mounted) {
      vi.mocked(readRetainedArt).mockResolvedValueOnce(undefined)
      vi.mocked(retainCharacterArt).mockResolvedValueOnce(undefined)
    }
    const first = Promise.withResolvers<Response>()
    const fetchPack = vi
      .fn(async () => new Response(Uint8Array.of(1)))
      .mockReturnValueOnce(first.promise)
    vi.stubGlobal("fetch", fetchPack)
    const art = createWebCharacterArt({ digest: "fixture", count: 1 })
    const initial = art.prepare()
    await vi.waitFor(() => expect(fetchPack).toHaveBeenCalledOnce())
    const reconnect = () => art.retryOnReconnect(() => mounted)
    const recoveries = [reconnect(), reconnect()]
    first.reject(new Error("offline"))
    await expect(initial).rejects.toThrow("offline")
    await Promise.all(recoveries)

    if (mounted) await reconnect()
    expect(art.status()).toBe(mounted ? "ready" : "failed")
    expect(fetchPack).toHaveBeenCalledTimes(mounted ? 2 : 1)
  },
)

it("shares one packed image decode across callers and gives each live caller its own bitmap", async () => {
  const gate = Promise.withResolvers<void>()
  const decode = vi.fn(() => gate.promise)
  vi.stubGlobal(
    "Image",
    class {
      decode = decode
    },
  )
  const makeBitmap = vi.fn(async () => ({ close: vi.fn() }))
  vi.stubGlobal("createImageBitmap", makeBitmap)
  const art = createWebCharacterArt({ digest: "fixture", count: 1 })
  const wand = characterArtMember("heroes", "wand")
  const first = new AbortController()
  const second = new AbortController()
  const abandoned = decodeCharacterImage(wand, first.signal, art)
  const displayed = decodeCharacterImage(wand, second.signal, art)
  await vi.waitFor(() => expect(decode).toHaveBeenCalledOnce())
  first.abort()
  gate.resolve()
  await expect(abandoned).rejects.toThrow("abort")
  const bitmap = await displayed
  bitmap.close()
  const restored = await decodeCharacterImage(wand, second.signal, art)
  expect(restored).not.toBe(bitmap)
  expect(decode).toHaveBeenCalledOnce()
  expect(makeBitmap).toHaveBeenCalledTimes(2)
  restored.close()
})

it("retries a failed decode without replacing other ready members", async () => {
  const decode = vi
    .fn<() => Promise<void>>()
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error("decode failed"))
    .mockResolvedValueOnce(undefined)
  vi.stubGlobal(
    "Image",
    class {
      decode = decode
    },
  )
  const art = createWebCharacterArt({ digest: "fixture", count: 2 })
  const purple = characterArtMember("heroes", "purple")
  const red = characterArtMember("heroes", "red")
  const saved = await art.loadImage(purple)
  await expect(art.loadImage(red)).rejects.toThrow("decode failed")
  expect(await art.loadImage(red)).not.toBe(saved)
  expect(await art.loadImage(purple)).toBe(saved)
  expect(decode).toHaveBeenCalledTimes(3)
})

it("keeps a reopened member when an evicted decode rejects late", async () => {
  const first = Promise.withResolvers<void>()
  const decode = vi
    .fn<() => Promise<void>>()
    .mockReturnValueOnce(first.promise)
    .mockResolvedValue(undefined)
  vi.stubGlobal(
    "Image",
    class {
      decode = decode
    },
  )
  const art = createWebCharacterArt({ digest: "fixture", count: 128 })
  const wand = characterArtMember("heroes", "wand")
  const evicted = art.loadImage(wand)
  for (let index = 1; index < 128; index++)
    await art.loadImage(characterArtMember("heroes", String(index)))
  const restored = await art.loadImage(wand)
  first.reject(new Error("superseded decode"))
  await expect(evicted).rejects.toThrow("superseded decode")
  expect(await art.loadImage(wand)).toBe(restored)
})

it("rejects incomplete offline storage even after the live game has usable art", async () => {
  const bytes = Uint8Array.of(1).buffer
  vi.mocked(readRetainedArt)
    .mockResolvedValueOnce(undefined)
    .mockResolvedValueOnce(undefined)
  vi.mocked(retainCharacterArt).mockResolvedValueOnce(undefined)
  vi.stubGlobal("fetch", async () => new Response(bytes))
  await expect(
    acquireCharacterArt({ count: 1, digest: "lost" }),
  ).rejects.toThrow("not retained")
})

it("makes an installed window wait for the website write before reading the same release", async () => {
  const bytes = Uint8Array.of(1).buffer
  const committed = Promise.withResolvers<void>()
  let tail = Promise.resolve()
  const locks = {
    request: vi.fn(
      (_key: string, run: () => Promise<void>) => (tail = tail.then(run)),
    ),
  }
  vi.stubGlobal("navigator", { locks })
  vi.mocked(readRetainedArt)
    .mockResolvedValueOnce(undefined)
    .mockResolvedValueOnce(bytes)
  vi.mocked(retainCharacterArt).mockReturnValueOnce(committed.promise)
  const request = vi.fn(async () => new Response(bytes))
  vi.stubGlobal("fetch", request)
  const release = { count: 1, digest: "concurrent" }
  const art = createWebCharacterArt(release)
  await art.prepare()
  const installed = acquireCharacterArt(release)
  expect(locks.request).toHaveBeenCalledTimes(2)
  expect(art.status()).toBe("ready")
  committed.resolve()
  await installed
  expect(request).toHaveBeenCalledOnce()
})

it("recovers a damaged stored release and validates the exact committed bytes before finishing", async () => {
  const broken = Uint8Array.of(0).buffer
  const saved = Uint8Array.of(1).buffer
  vi.mocked(readRetainedArt)
    .mockResolvedValueOnce(broken)
    .mockResolvedValueOnce(saved)
  vi.mocked(openCharacterArt).mockRejectedValueOnce(new Error("invalid index"))
  vi.mocked(retainCharacterArt).mockResolvedValueOnce(undefined)
  const fetchFile = vi.fn(async () => new Response(saved))
  vi.stubGlobal("fetch", fetchFile)
  await acquireCharacterArt({ digest: "damaged", count: 1 })
  expect(fetchFile).toHaveBeenCalledExactlyOnceWith(
    expect.stringContaining("/damaged.pack"),
    { cache: "reload" },
  )
  expect(vi.mocked(openCharacterArt).mock.lastCall?.[0]).toBe(saved)
})

it("keeps an empty release local and rejects partial delivery when the database is unavailable", async () => {
  const request = vi.fn(async () => new Response("incomplete", { status: 206 }))
  vi.stubGlobal("fetch", request)
  const empty = { digest: "empty", count: 0 }
  const art = createWebCharacterArt(empty)
  await art.prepare()
  expect(art.status()).toBe("ready")
  await acquireCharacterArt(empty)
  expect(request).not.toHaveBeenCalled()
  vi.mocked(readRetainedArt).mockRejectedValueOnce(new Error("blocked"))
  await expect(
    acquireCharacterArt({ digest: "current", count: 1 }),
  ).rejects.toThrow("could not be loaded")
  expect(request).toHaveBeenCalledOnce()
})
