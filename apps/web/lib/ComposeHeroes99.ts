import {
  getHeroes99LayerPaths,
  type Heroes99Appearance,
} from "@game/data/src/Heroes99Appearance"
import {
  getHeroes99MotionBounds,
  getHeroes99PresentationFrames,
  HEROES99_PACKED_STRIP,
  type Heroes99PresentationMode,
} from "@game/data/src/Heroes99Presentation"
import {
  unionHeroes99Bounds,
  type Heroes99RuntimeAssets,
} from "@game/data/src/Heroes99RuntimeAssets"
import type { StaticImageData } from "next/image"
import {
  decodeCharacterImage,
  type WebCharacterArt,
} from "@/lib/WebCharacterArt"

export async function composeHeroes99(
  appearance: Heroes99Appearance,
  assets: Heroes99RuntimeAssets<StaticImageData>,
  signal: AbortSignal,
  mode: Heroes99PresentationMode = "idle",
  art?: WebCharacterArt,
) {
  const layers = getHeroes99LayerPaths(appearance).map((path) => {
    const layer = assets.layers[path]
    if (!layer) throw new Error("Hero layers are unavailable")
    return layer
  })
  const { width, height } = layers[0]!.source
  const layout =
    width === HEROES99_PACKED_STRIP.width &&
    height === HEROES99_PACKED_STRIP.height
      ? "strip"
      : "sheet"
  const idleBounds = unionHeroes99Bounds(
    layers.flatMap((layer) => (layer.bounds.width > 0 ? [layer.bounds] : [])),
  )
  const sheet = document.createElement("canvas")
  sheet.width = width
  sheet.height = height
  const context = sheet.getContext("2d")
  if (!context) throw new Error("Hero canvas is unavailable")
  context.imageSmoothingEnabled = false
  const loaded = await Promise.allSettled(
    layers.map((layer) => decodeCharacterImage(layer.source.src, signal, art)),
  )
  try {
    signal.throwIfAborted()
    for (const result of loaded) {
      if (result.status === "rejected")
        throw new Error("Hero layer could not be loaded")
      context.drawImage(result.value, 0, 0)
    }
  } finally {
    for (const result of loaded)
      if (result.status === "fulfilled") result.value.close()
  }
  const frames = getHeroes99PresentationFrames(mode, layout)
  const bounds =
    mode === "home"
      ? getHeroes99MotionBounds(
          context.getImageData(0, 0, width, height).data,
          layout,
        )
      : idleBounds
  const strip = document.createElement("canvas")
  strip.width = bounds.width * frames.length
  strip.height = bounds.height
  const stripContext = strip.getContext("2d")
  if (!stripContext) throw new Error("Hero preview is unavailable")
  stripContext.imageSmoothingEnabled = false
  for (const [index, frame] of frames.entries())
    stripContext.drawImage(
      sheet,
      frame.x + bounds.left,
      frame.y + bounds.top,
      bounds.width,
      bounds.height,
      index * bounds.width,
      0,
      bounds.width,
      bounds.height,
    )
  signal.throwIfAborted()
  return {
    bounds,
    idleBounds,
    canvas: strip,
    width: bounds.width,
    height: bounds.height,
  }
}
