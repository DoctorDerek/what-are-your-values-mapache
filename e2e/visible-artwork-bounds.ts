import { expect, type Locator } from "@playwright/test"
import sharp from "sharp"

export default async function visibleArtworkBounds(artwork: Locator) {
  const image = await artwork.screenshot({
    scale: "css",
    animations: "disabled",
  })
  const { info } = await sharp(image)
    .trim({ threshold: 12 })
    .raw()
    .toBuffer({ resolveWithObject: true })
  expect(info.width).toBeGreaterThan(20)
  expect(info.height).toBeGreaterThan(20)
  return [
    info.trimOffsetLeft ?? 0,
    info.trimOffsetTop ?? 0,
    info.width,
    info.height,
  ] as const
}
