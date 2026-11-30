import {
  getHeroes99PresentationFrames,
  HEROES99_PACKED_STRIP,
} from "#game/data/src/Heroes99Presentation"
import { HEROES99_SPATIAL_ARCHITECTURE } from "#game/data/src/Heroes99SpatialArchitecture"
import sharp from "sharp"

const channels = 4

function packHeroFrames(pixels: Buffer, width: number, height: number) {
  const grid = HEROES99_SPATIAL_ARCHITECTURE.grid_metrics
  if (width !== grid.sheet_width_px || height !== grid.sheet_height_px)
    throw new Error("Unexpected Heroes99 source sheet dimensions")
  const strip = Buffer.alloc(
    HEROES99_PACKED_STRIP.width * HEROES99_PACKED_STRIP.height * channels,
  )
  const destinations = getHeroes99PresentationFrames("home", "strip")
  for (const [index, frame] of getHeroes99PresentationFrames(
    "home",
  ).entries()) {
    const target = destinations[index]!
    for (let row = 0; row < grid.frame_height_px; row++) {
      const start = ((frame.y + row) * width + frame.x) * channels
      const destination =
        ((target.y + row) * HEROES99_PACKED_STRIP.width + target.x) * channels
      pixels.copy(
        strip,
        destination,
        start,
        start + grid.frame_width_px * channels,
      )
    }
  }
  return strip
}

export default async function encodeWebCharacterImage(
  png: Buffer,
  heroLayer: boolean,
) {
  const source = await sharp(png)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const { width, height } = heroLayer ? HEROES99_PACKED_STRIP : source.info
  const pixels = heroLayer
    ? packHeroFrames(source.data, source.info.width, source.info.height)
    : source.data
  const input = heroLayer
    ? sharp(pixels, { raw: { width, height, channels } })
    : sharp(png)
  const encoded = await input.webp({ lossless: true, exact: true }).toBuffer()
  const restored = await sharp(encoded)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  if (
    restored.info.width !== width ||
    restored.info.height !== height ||
    !pixels.equals(restored.data)
  )
    throw new Error("Character artwork changed during WebP encoding")
  return encoded
}
