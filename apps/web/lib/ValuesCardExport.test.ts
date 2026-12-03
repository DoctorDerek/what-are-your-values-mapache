import { DEFAULT_HEROES99_APPEARANCE } from "@game/data/src/Heroes99Appearance"
import { getLocaleCatalog } from "@game/data/src/LocalizationCatalog"
import {
  VALUES_CARD_COLOR_VARIABLES,
  type ValuesCardModel,
  type ValuesCardPreview,
} from "@game/data/src/ValuesCard"
import { getValuesCardCharacterControlBounds } from "@game/data/src/ValuesCardValueLayout"
import { encodeGif } from "@game/utils/src/EncodeGif"
import type { StaticImageData } from "next/image"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { createTestClip } from "@/components/SeethingSwarmBattleStage.test-fixture"
import { composeHeroes99 } from "@/lib/ComposeHeroes99"
import { prepareWebValuesCard } from "@/lib/ValuesCardExport"
import { decodeCharacterImage } from "@/lib/WebCharacterArt"

vi.mock("@/lib/ComposeHeroes99", () => ({ composeHeroes99: vi.fn() }))
vi.mock("@/lib/WebCharacterArt", () => ({ decodeCharacterImage: vi.fn() }))
vi.mock("@game/utils/src/EncodeGif", () => ({ encodeGif: vi.fn() }))

const animal = createTestClip("catset/cat04_light_gray", "idle")
const row = {
  name: "Curiosity",
  level: 3,
  levelLabel: "Level 3",
  rankLabel: "#1",
  medal: "gold",
  animal,
} as const
const model: ValuesCardModel<StaticImageData> = {
  title: "My values",
  invitation: "Explore these values",
  copy: getLocaleCatalog().card,
  hasComparisons: true,
  appearance: DEFAULT_HEROES99_APPEARANCE,
  values: [
    row,
    { ...row, name: "Kindness", rankLabel: "#2", medal: null, animal: null },
  ],
}
const canvasPrototype = HTMLCanvasElement.prototype
const originalContext = Object.getOwnPropertyDescriptor(
  canvasPrototype,
  "getContext",
)!
const originalFonts = Object.getOwnPropertyDescriptor(document, "fonts")
const drawImage =
  vi.fn<(image: CanvasImageSource, ...coordinates: number[]) => void>()
const bitmap = () => ({ width: 32, height: 32, close: vi.fn() })

beforeEach(() => {
  drawImage.mockClear()
  vi.stubGlobal(
    "Image",
    class {
      src = ""
      decode = () => Promise.resolve()
    },
  )
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: { ready: Promise.resolve() },
  })
  for (const token of VALUES_CARD_COLOR_VARIABLES)
    document.documentElement.style.setProperty(token, "#334455")
  Object.defineProperty(canvasPrototype, "getContext", {
    configurable: true,
    value: () => ({
      drawImage,
      fillRect: vi.fn(),
      fillText: vi.fn(),
      measureText: (text: string) => ({ width: text.length * 8 }),
      getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    }),
  })
  vi.spyOn(canvasPrototype, "toBlob").mockImplementation((accept, type) =>
    accept(new Blob(["still"], { type })),
  )
})
afterEach(() => {
  Object.defineProperty(canvasPrototype, "getContext", originalContext)
  if (originalFonts) Object.defineProperty(document, "fonts", originalFonts)
  else Reflect.deleteProperty(document, "fonts")
  for (const token of VALUES_CARD_COLOR_VARIABLES)
    document.documentElement.style.removeProperty(token)
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it("publishes a decoded first frame before the GIF encoder finishes", async () => {
  const encoded = Promise.withResolvers<Uint8Array<ArrayBuffer>>()
  const encodingStarted = Promise.withResolvers<void>()
  const onPreview = vi.fn<(preview: ValuesCardPreview) => void>()
  vi.mocked(encodeGif).mockImplementation(() => {
    expect(onPreview).toHaveBeenCalledOnce()
    encodingStarted.resolve()
    return encoded.promise
  })
  vi.spyOn(URL, "createObjectURL")
    .mockReturnValueOnce("blob:first-frame")
    .mockReturnValueOnce("blob:animation")
    .mockReturnValueOnce("blob:still")
  const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {})
  const prepared = prepareWebValuesCard(
    { ...model, hasComparisons: false, values: [] },
    {
      format: "gif",
      includeHero: false,
      includeLevels: false,
      signal: new AbortController().signal,
      onPreview,
    },
  )
  await encodingStarted.promise
  expect(onPreview).toHaveBeenCalledWith(
    expect.objectContaining({
      stillPreviewUri: "blob:first-frame",
      characterTargets: [],
    }),
  )
  encoded.resolve(new Uint8Array([1, 2, 3]))
  const file = await prepared
  expect(file.previewUri).toBe("blob:animation")
  onPreview.mock.calls[0]![0].dispose()
  file.dispose()
  expect(revoke.mock.calls.flat()).toEqual([
    "blob:first-frame",
    "blob:animation",
    "blob:still",
  ])
})

it.each(["decode fails", "the player leaves"] as const)(
  "decodes the still image for Reduced Motion and releases both GIF URLs when %s",
  async (reason) => {
    const decoding = Promise.withResolvers<void>()
    const started = Promise.withResolvers<string>()
    vi.stubGlobal(
      "Image",
      class {
        src = ""
        decode() {
          started.resolve(this.src)
          return decoding.promise
        }
      },
    )
    vi.mocked(encodeGif).mockResolvedValue(new Uint8Array([1, 2, 3]))
    vi.spyOn(URL, "createObjectURL")
      .mockReturnValueOnce("blob:animated")
      .mockReturnValueOnce("blob:still")
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {})
    const controller = new AbortController()
    const card = prepareWebValuesCard(
      { ...model, hasComparisons: false, values: [] },
      {
        format: "gif",
        includeHero: false,
        includeLevels: false,
        reducedMotion: true,
        signal: controller.signal,
      },
    )
    expect(await started.promise).toBe("blob:still")
    const failure = new Error(reason)
    const rejected = expect(card).rejects.toBe(failure)
    if (reason === "decode fails") decoding.reject(failure)
    else controller.abort(failure)
    await rejected
    decoding.resolve()
    expect(revoke.mock.calls.flat()).toEqual(["blob:animated", "blob:still"])
  },
)

it("releases a rejected first frame before starting the animation", async () => {
  const error = new Error("The browser rejected the first frame")
  vi.stubGlobal(
    "Image",
    class {
      decode = () => Promise.reject(error)
    },
  )
  vi.mocked(encodeGif).mockClear()
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:first-frame")
  const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {})
  const onPreview = vi.fn()
  await expect(
    prepareWebValuesCard(
      { ...model, hasComparisons: false, values: [] },
      {
        format: "gif",
        includeHero: false,
        includeLevels: false,
        signal: new AbortController().signal,
        onPreview,
      },
    ),
  ).rejects.toBe(error)
  expect(onPreview).not.toHaveBeenCalled()
  expect(encodeGif).not.toHaveBeenCalled()
  expect(revoke.mock.calls.flat()).toEqual(["blob:first-frame"])
})

it.each(["canvas", "PNG"] as const)(
  "reports unavailable %s preparation without publishing an empty card",
  async (failure) => {
    if (failure === "canvas")
      Object.defineProperty(canvasPrototype, "getContext", {
        configurable: true,
        value: () => null,
      })
    else
      vi.spyOn(canvasPrototype, "toBlob").mockImplementationOnce((accept) =>
        accept(null),
      )
    const urls = vi.spyOn(URL, "createObjectURL")
    await expect(
      prepareWebValuesCard(
        { ...model, hasComparisons: false, values: [] },
        {
          format: "png",
          includeHero: false,
          includeLevels: false,
          signal: new AbortController().signal,
        },
      ),
    ).rejects.toThrow(
      failure === "canvas"
        ? "Card rendering is unavailable"
        : "The PNG could not be encoded",
    )
    expect(urls).not.toHaveBeenCalled()
  },
)

it("keeps the finished GIF downloadable after the sharing provider cancels or rejects it", async () => {
  const denied = new DOMException("File sharing denied", "NotAllowedError")
  const share = vi
    .fn<(data: ShareData) => Promise<void>>()
    .mockRejectedValueOnce(new DOMException("Cancelled", "AbortError"))
    .mockRejectedValueOnce(denied)
    .mockResolvedValue(undefined)
  const canShare = vi.fn(() => true)
  vi.stubGlobal("navigator", { share, canShare })
  vi.mocked(encodeGif).mockResolvedValue(new Uint8Array([1, 2, 3]))
  vi.spyOn(URL, "createObjectURL")
    .mockReturnValueOnce("blob:animated")
    .mockReturnValueOnce("blob:still")
  const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {})
  const card = await prepareWebValuesCard(
    { ...model, hasComparisons: false, values: [] },
    {
      format: "gif",
      includeHero: false,
      includeLevels: false,
      reducedMotion: true,
      signal: new AbortController().signal,
    },
  )
  expect(card.stillPreviewUri).toBe("blob:still")
  expect(card.canShare).toBe(true)
  expect(await card.share()).toBe("cancelled")
  await expect(card.share()).rejects.toBe(denied)
  expect(await card.share()).toBe("handed-off")
  const payload = share.mock.calls[0]![0]
  expect(payload.files?.[0]).toMatchObject({
    name: "my-values-card.gif",
    type: "image/gif",
  })
  expect(canShare).toHaveBeenCalledWith(payload)
  expect(share.mock.calls[1]![0]).toBe(payload)
  const download = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.isConnected).toBe(true)
      expect(this.href).toBe(card.previewUri)
      expect(this.download).toBe("my-values-card.gif")
    })
  expect(await card.save()).toBe("download-started")
  expect(download).toHaveBeenCalledOnce()
  expect(document.querySelector("a[download]")).toBeNull()
  expect(revoke).not.toHaveBeenCalled()
  card.dispose()
  expect(revoke.mock.calls.flat()).toEqual(["blob:animated", "blob:still"])
})

it.each(["gif", "png"] as const)(
  "registers each interactive %s target exactly where its exported art is painted",
  async (format) => {
    const cat = bitmap()
    const medal = bitmap()
    vi.mocked(decodeCharacterImage).mockImplementation(async (source) =>
      source === animal.asset.src ? cat : medal,
    )
    const canvas = document.createElement("canvas")
    const bounds = { left: 1, top: 5, width: 40, height: 70 }
    vi.mocked(composeHeroes99).mockResolvedValue({
      canvas,
      bounds,
      idleBounds: bounds,
      width: 40,
      height: 70,
    })
    vi.mocked(encodeGif).mockImplementation(async ({ render }) => {
      render(1)
      render(2)
      return new Uint8Array([1, 2, 3])
    })
    vi.spyOn(URL, "createObjectURL")
      .mockReturnValueOnce("blob:export")
      .mockReturnValueOnce("blob:still")
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {})
    const includeHero = format === "gif"
    const card = await prepareWebValuesCard(model, {
      format,
      includeHero,
      includeLevels: true,
      signal: new AbortController().signal,
    })
    expect(card.characterTargets.map(({ key }) => key)).toEqual(
      includeHero ? ["hero", 0] : [0],
    )
    for (const target of card.characterTargets) {
      const sprite = target.key === "hero" ? canvas : cat
      const painted = drawImage.mock.calls.filter(([image]) => image === sprite)
      expect(painted.length).toBe(includeHero ? 3 : 1)
      for (const call of painted)
        expect(call.slice(5)).toEqual([
          target.x,
          target.y,
          target.width,
          target.height,
        ])
      const control = getValuesCardCharacterControlBounds(target)
      expect(control.x).toBe(target.x)
      expect(control.y).toBeLessThanOrEqual(target.y)
      expect(control.y + control.height).toBeGreaterThanOrEqual(
        target.y + target.height,
      )
      if (target.key === "hero") expect(control).toEqual(target)
      else expect(control.width).toBeGreaterThan(target.width)
      expect(target.width).toBeGreaterThan(0)
      expect(target.height).toBeGreaterThan(0)
    }
    expect(drawImage.mock.calls.some(([image]) => image === medal)).toBe(true)
    if (includeHero)
      expect(vi.mocked(composeHeroes99).mock.lastCall?.[3]).toBe("idle")
    expect(card.stillPreviewUri).toBe(
      includeHero ? "blob:still" : card.previewUri,
    )
    expect(cat.close).toHaveBeenCalledOnce()
    expect(medal.close).toHaveBeenCalledOnce()
    card.dispose()
    expect(revoke.mock.calls.flat()).toEqual(
      includeHero ? ["blob:export", "blob:still"] : ["blob:export"],
    )
  },
)
