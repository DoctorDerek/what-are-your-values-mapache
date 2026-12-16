import { DEFAULT_HEROES99_APPEARANCE } from "@game/data/src/Heroes99Appearance"
import { getLocaleCatalog } from "@game/data/src/LocalizationCatalog"
import {
  readValuesCardPalette,
  type ValuesCardModel,
} from "@game/data/src/ValuesCard"
import { valuesCardShareMachine } from "@game/machines/src/ValuesCardShareMachine"
import { encodeGif } from "@game/utils/src/EncodeGif"
import sharp from "sharp"
import { afterEach, assert, beforeEach, describe, expect, it, vi } from "vitest"
import { createActor, waitFor } from "xstate"
import { prepareNativeValuesCard } from "./NativeValuesCardExport"

const native = vi.hoisted(() => {
  const dispose = vi.fn()
  const paragraphs: { value: string; dispose: ReturnType<typeof vi.fn> }[] = []
  const sample = { width: 2, height: 1 }
  const canvas = {
    drawRect: vi.fn(),
    drawImageRectOptions: vi.fn(),
    readPixels: vi.fn<() => Uint8Array | null>(
      () => new Uint8Array(sample.width * sample.height * 4),
    ),
  }
  const snapshot = {
    encodeToBytes: vi.fn(() => new Uint8Array([137, 80, 78, 71])),
    dispose: vi.fn(),
  }
  const surface = {
    getCanvas: () => canvas,
    flush: vi.fn(),
    makeImageSnapshot: () => snapshot,
    dispose: vi.fn(),
  }
  const makeOffscreen = vi.fn(() => surface)
  const fromURI = vi.fn(async (_uri: string) => ({ dispose }))
  const decode = vi.fn(() => ({ dispose }))
  const createBuilder = vi.fn((style: { textStyle: { fontSize: number } }) => {
    let value = ""
    return {
      addText(text: string) {
        value = text
        return this
      },
      build() {
        const paragraph = {
          value,
          dispose: vi.fn(),
          layout: vi.fn(),
          getMaxIntrinsicWidth: () =>
            value.length * style.textStyle.fontSize * 0.5,
          getLineMetrics: () => [{ baseline: style.textStyle.fontSize }],
          paint: vi.fn(),
        }
        paragraphs.push(paragraph)
        return paragraph
      },
      dispose: vi.fn(),
    }
  })
  const files = new Map<string, Uint8Array>()
  const directories = new Set<string>()
  const copy = vi.fn(async (source: string, target: string) => {
    files.set(target, files.get(source)!)
  })
  class Directory {
    uri: string
    constructor(parent: string | { uri: string }, name = "") {
      this.uri = `${typeof parent === "string" ? parent : parent.uri}/${name}`
    }
    get exists() {
      return directories.has(this.uri)
    }
    create() {
      directories.add(this.uri)
    }
    delete() {
      directories.delete(this.uri)
      for (const path of files.keys())
        if (path.startsWith(this.uri)) files.delete(path)
    }
    static pickDirectoryAsync = vi.fn(
      async () => new Directory("file:///saved"),
    )
  }
  class File {
    uri: string
    name: string
    constructor(directory: Directory, name: string) {
      this.name = name
      this.uri = `${directory.uri}/${name}`
    }
    get exists() {
      return files.has(this.uri)
    }
    write(data: Uint8Array) {
      files.set(this.uri, data)
    }
    async copy(target: File) {
      await copy(this.uri, target.uri)
    }
  }
  const share = vi.fn<(uri: string, options: unknown) => Promise<void>>(
    async () => undefined,
  )
  const available = vi.fn(async () => true)
  const compose = vi.fn(async () => ({
    source: { uri: "data:image/png;base64,hero" },
    width: 20,
    height: 30,
  }))
  return {
    sample,
    canvas,
    snapshot,
    surface,
    makeOffscreen,
    fromURI,
    decode,
    createBuilder,
    paragraphs,
    dispose,
    files,
    directories,
    copy,
    Directory,
    File,
    share,
    available,
    compose,
  }
})

vi.mock("expo-file-system", () => ({
  Directory: native.Directory,
  File: native.File,
  Paths: { cache: "file:///cache" },
}))
vi.mock("expo-sharing", () => ({
  isAvailableAsync: native.available,
  shareAsync: native.share,
}))
vi.mock("react-native", () => ({
  Image: {
    resolveAssetSource: (source: number) => ({ uri: `asset:${source}` }),
  },
  Platform: { OS: "android" },
}))
vi.mock("@/generated/heroes99/Heroes99Assets", () => ({
  HEROES99_ASSETS: { layers: {} },
}))
vi.mock("@/lib/FluentMedalArtwork", () => ({
  FLUENT_MEDAL_ARTWORK: { gold: 201, silver: 202, bronze: 203 },
}))
vi.mock("./ComposeNativeHeroes99", () => ({
  composeNativeHeroes99: native.compose,
}))
vi.mock("@game/utils/src/EncodeGif", async (importOriginal) => {
  const codec =
    await importOriginal<typeof import("@game/utils/src/EncodeGif")>()
  return {
    encodeGif: vi.fn((options: Parameters<typeof codec.encodeGif>[0]) =>
      codec.encodeGif({ ...options, ...native.sample }),
    ),
  }
})
vi.mock("@shopify/react-native-skia", () => ({
  AlphaType: { Unpremul: 0 },
  ColorType: { RGBA_8888: 0 },
  ImageFormat: { PNG: 0 },
  FilterMode: { Nearest: 0, Linear: 1 },
  MipmapMode: { None: 0 },
  Skia: {
    Surface: { MakeOffscreen: native.makeOffscreen },
    Paint: () => ({ dispose: native.dispose, setColor: vi.fn() }),
    Color: (color: string) => color,
    XYWHRect: (x: number, y: number, width: number, height: number) => ({
      x,
      y,
      width,
      height,
    }),
    Data: { fromURI: native.fromURI },
    Image: { MakeImageFromEncoded: native.decode },
    ParagraphBuilder: { Make: native.createBuilder },
  },
}))

const model: ValuesCardModel<number> = {
  title: "My Top Five Values",
  invitation: getLocaleCatalog().card.invitation,
  copy: getLocaleCatalog().card,
  hasComparisons: true,
  appearance: DEFAULT_HEROES99_APPEARANCE,
  values: [
    {
      name: "Creativity 🦝 创造力",
      level: 14,
      levelLabel: "Level 14",
      rankLabel: "#1",
      medal: "gold",
      animal: {
        kind: "character",
        animalId: "bat",
        animationId: "idle",
        relativePath: "idle.png",
        asset: 1,
        frameCount: 8,
        frameWidth: 32,
        frameHeight: 32,
        visibleBounds: { left: 0, top: 0, width: 20, height: 20 },
      },
    },
  ],
}
const palette = readValuesCardPalette([
  "#009dae",
  "#71dfe7",
  "#c2fff9",
  "#ffe652",
  "#18233e",
  "#384873",
  "#1e1e1e",
  "#ffffff",
])
const prepare = (
  includeHero = false,
  format: "gif" | "png" = "png",
  signal = new AbortController().signal,
  includeLevels = true,
) =>
  prepareNativeValuesCard(model, palette, {
    includeHero,
    includeLevels,
    format,
    signal,
  })

function startCardShare() {
  return createActor(valuesCardShareMachine, {
    input: {
      prepare: (options) => prepareNativeValuesCard(model, palette, options),
    },
  }).start()
}

beforeEach(() => {
  vi.stubGlobal(
    "AbortController",
    class extends AbortController {
      constructor() {
        super()
        Object.defineProperties(this.signal, {
          throwIfAborted: { value: undefined },
          reason: { value: undefined },
        })
      }
    },
  )
  vi.clearAllMocks()
  native.files.clear()
  native.directories.clear()
  native.paragraphs.length = 0
  native.available.mockResolvedValue(true)
  native.copy.mockImplementation(async (source, target) => {
    native.files.set(target, native.files.get(source)!)
  })
})

afterEach(() => vi.unstubAllGlobals())

describe("native values-card files", () => {
  it("prepares PNG through the share machine when a pending GIF is replaced on Android", async () => {
    const loading = Promise.withResolvers<void>()
    const release = vi.fn()
    native.fromURI.mockImplementationOnce(async () => {
      await loading.promise
      return { dispose: release }
    })
    const actor = startCardShare()
    expect(native.fromURI).toHaveBeenCalledWith("asset:1")
    actor.send({ type: "CARD_SHARE.FORMAT", format: "png" })
    const ready = await waitFor(actor, (state) => state.matches("Ready"))
    const card = ready.context.artifact
    assert.isNotNull(card)
    expect(card.format).toBe("png")
    expect(native.files.get(card.previewUri)).toEqual(
      new Uint8Array([137, 80, 78, 71]),
    )
    loading.resolve()
    await vi.waitFor(() => expect(release).toHaveBeenCalledOnce())
    expect(native.canvas.readPixels).not.toHaveBeenCalled()
    expect(actor.getSnapshot().context.artifact).toBe(card)
    expect(native.copy).not.toHaveBeenCalled()
    expect(native.share).not.toHaveBeenCalled()
    actor.send({ type: "CARD_SHARE.CLOSE" })
    expect(native.directories.size).toBe(0)
  })

  it("stops before creating a file when PNG preparation is cancelled", async () => {
    const controller = new AbortController()
    native.snapshot.encodeToBytes.mockImplementationOnce(() => {
      controller.abort()
      return new Uint8Array()
    })
    await expect(
      prepare(false, "png", controller.signal),
    ).rejects.toMatchObject({
      name: "AbortError",
    })
    expect(native.available).not.toHaveBeenCalled()
    expect(native.files.size).toBe(0)
    expect(native.directories.size).toBe(0)
  })

  it("reports a GIF read failure without staging a partial file", async () => {
    native.canvas.readPixels.mockReturnValueOnce(null)
    const actor = startCardShare()
    const failed = await waitFor(actor, (state) => state.matches("Failed"))
    expect(failed.context.error).toBe("Card pixels could not be read")
    expect(failed.context.artifact).toBeNull()
    expect(native.files.size).toBe(0)
    expect(native.surface.dispose).toHaveBeenCalledOnce()
    actor.send({ type: "CARD_SHARE.CLOSE" })
  })

  it("discards the temporary PNG if cancelled while checking share availability", async () => {
    const controller = new AbortController()
    native.available.mockImplementationOnce(async () => {
      expect(native.files.size).toBe(1)
      controller.abort()
      return true
    })
    await expect(
      prepare(false, "png", controller.signal),
    ).rejects.toMatchObject({
      name: "AbortError",
    })
    expect(native.files.size).toBe(0)
    expect(native.directories.size).toBe(0)
  })

  it("omits level text without mutating saved content or blocking file delivery", async () => {
    const original = structuredClone(model.values)
    const card = await prepare(
      false,
      "png",
      new AbortController().signal,
      false,
    )
    const painted = native.paragraphs.map(({ value }) => value)
    expect(painted).not.toContain(model.values[0].levelLabel)
    expect(painted).toContain(model.values[0].name)
    expect(model.values).toEqual(original)
    expect(await card.share()).toBe("handed-off")
    card.dispose()
  })
  it("uses the selected card language for the native share sheet", async () => {
    const spanish = getLocaleCatalog("es-MX")
    const card = await prepareNativeValuesCard(
      {
        ...model,
        title: spanish.hub.rankedTitle,
        invitation: spanish.card.invitation,
        copy: spanish.card,
      },
      palette,
      {
        includeHero: false,
        includeLevels: false,
        format: "png",
        signal: new AbortController().signal,
      },
    )
    expect(await card.share()).toBe("handed-off")
    expect(native.share).toHaveBeenCalledWith(
      card.previewUri,
      expect.objectContaining({
        dialogTitle: "Compartir mi tarjeta de valores",
      }),
    )
    card.dispose()
  })

  it("passes exact names to native font fallback and copies prepared PNG bytes without overwriting an existing file", async () => {
    const card = await prepare()
    expect(native.fromURI).toHaveBeenCalledWith("asset:1")
    expect(native.fromURI).toHaveBeenCalledWith("asset:201")
    expect(native.canvas.drawImageRectOptions).toHaveBeenCalledWith(
      expect.anything(),
      { x: 0, y: 0, width: 256, height: 256 },
      expect.objectContaining({ width: 72, height: 72 }),
      1,
      0,
    )
    expect(native.canvas.drawImageRectOptions).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ width: 20, height: 20 }),
      expect.anything(),
      0,
      0,
    )
    expect(native.paragraphs.map(({ value }) => value)).toContain(
      "Creativity 🦝 创造力",
    )
    expect(native.compose).not.toHaveBeenCalled()
    expect(card.previewUri).toBe(card.stillPreviewUri)
    expect(native.files.get(card.previewUri)).toEqual(
      new Uint8Array([137, 80, 78, 71]),
    )
    expect(await card.save()).toBe("saved")
    expect(await card.save()).toBe("saved")
    expect(native.copy.mock.calls[0][1]).toMatch(/my-values-card.png$/)
    expect(native.copy.mock.calls[1][1]).toMatch(/my-values-card-1.png$/)
    card.dispose()
    expect(native.files.has(card.previewUri)).toBe(false)
    expect(native.files.size).toBe(2)
    expect(
      native.paragraphs.every(
        (paragraph) => paragraph.dispose.mock.calls.length === 1,
      ),
    ).toBe(true)
    expect(native.surface.dispose).toHaveBeenCalledTimes(1)
  })

  it("uses the shared GIF loop and keeps its native still preview until sharing has finished", async () => {
    const actor = startCardShare()
    const ready = await waitFor(actor, (state) => state.matches("Ready"))
    const card = ready.context.artifact
    assert.isNotNull(card)
    expect(card.format).toBe("gif")
    expect(native.compose).toHaveBeenCalledWith(
      model.appearance,
      expect.anything(),
      expect.any(AbortSignal),
    )
    expect(encodeGif).toHaveBeenCalledWith(
      expect.objectContaining({
        width: 1600,
        height: 900,
        frameCount: 24,
        frameDurationMs: 160,
      }),
    )
    const metadata = await sharp(native.files.get(card.previewUri), {
      animated: true,
    }).metadata()
    expect(metadata).toMatchObject({
      format: "gif",
      width: native.sample.width,
      pageHeight: native.sample.height,
      pages: 24,
      delay: Array(24).fill(160),
    })
    expect(card.previewUri).not.toBe(card.stillPreviewUri)
    let complete: () => void = () => undefined
    native.share.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          complete = resolve
        }),
    )
    const delivery = card.share()
    actor.send({ type: "CARD_SHARE.CLOSE" })
    expect(native.files.has(card.previewUri)).toBe(true)
    complete()
    expect(await delivery).toBe("handed-off")
    expect(native.share).toHaveBeenCalledWith(
      card.previewUri,
      expect.objectContaining({ mimeType: "image/gif" }),
    )
    expect(native.files.size).toBe(0)
  })

  it("treats picker cancellation as cancellation and retains the card after an actionable save failure", async () => {
    const card = await prepare()
    native.Directory.pickDirectoryAsync.mockRejectedValueOnce({
      code: "ERR_FILE_PICKING_CANCELLED",
    })
    expect(await card.save()).toBe("cancelled")
    native.copy.mockRejectedValueOnce(new Error("Storage full"))
    await expect(card.save()).rejects.toThrow("Storage full")
    expect(native.files.has(card.previewUri)).toBe(true)
    expect(await card.save()).toBe("saved")
    card.dispose()
  })

  it("releases renderer resources on an asset failure or an interrupted preparation", async () => {
    native.fromURI.mockRejectedValueOnce(new Error("Missing asset"))
    await expect(prepare()).rejects.toThrow("Missing asset")
    expect(native.surface.dispose).toHaveBeenCalledTimes(1)
    const controller = new AbortController()
    controller.abort()
    await expect(prepare(false, "png", controller.signal)).rejects.toThrow()
    expect(native.directories.size).toBe(0)
    expect(native.dispose).toHaveBeenCalled()
  })
})
