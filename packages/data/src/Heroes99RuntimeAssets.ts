export type Heroes99Bounds = Readonly<{
  left: number
  top: number
  width: number
  height: number
}>
export type Heroes99RuntimeAssets<Source> = Readonly<{
  layers: Readonly<
    Record<string, Readonly<{ source: Source; bounds: Heroes99Bounds }>>
  >
  thumbnailAtlas: Source | null
  thumbnailIndexByChoiceId: Readonly<Record<string, number>>
  palettes: Readonly<Record<string, readonly string[]>>
}>

export const HEROES99_THUMBNAIL = Object.freeze({
  width: 64,
  height: 80,
  columns: 8,
})

export function unionHeroes99Bounds(
  bounds: readonly Heroes99Bounds[],
): Heroes99Bounds {
  const left = Math.min(...bounds.map((item) => item.left))
  const top = Math.min(...bounds.map((item) => item.top))
  const right = Math.max(...bounds.map((item) => item.left + item.width))
  const bottom = Math.max(...bounds.map((item) => item.top + item.height))
  return { left, top, width: right - left, height: bottom - top }
}

export function heroes99ThumbnailClip(
  idle: Heroes99Bounds,
  motion: Heroes99Bounds,
  portrait: boolean,
) {
  const { width, height } = HEROES99_THUMBNAIL
  const crop = portrait ? Math.min(17, idle.height) : idle.height
  const scale = Math.max(
    1,
    Math.floor(Math.min((width - 4) / idle.width, (height - 8) / crop)),
  )
  const left = Math.floor((width - idle.width * scale) / 2)
  const top = Math.floor((height - crop * scale) / 2)
  return {
    scale,
    left: left + (motion.left - idle.left) * scale,
    top: top + (motion.top - idle.top) * scale,
    cropTop: top,
    cropBottom: height - top - crop * scale,
  }
}
