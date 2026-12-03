import { characterArtMember } from "@game/data/src/CharacterArtDelivery"
import { afterEach, expect, it, vi } from "vitest"
import createWebCharacterArt, {
  decodeCharacterImage,
} from "@/lib/WebCharacterArt"

vi.mock("@/lib/WaitForCharacterArtPaint", () => ({ default: async () => {} }))
vi.mock("@/lib/RetainedCharacterArt", () => ({
  readRetainedArt: async () => new ArrayBuffer(0),
}))
vi.mock("@/lib/OpenCharacterArt", () => ({
  default: async () => (source: string) => `data:image/webp,${source}`,
}))

afterEach(() => vi.unstubAllGlobals())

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
