import { expect, type Locator } from "@playwright/test"
import type { ValueRankMedalColor } from "#game/data/src/ValueRankMedal"
import sharp, { type Region } from "sharp"

export async function expectRankMedalImage(
  image: Locator,
  color: ValueRankMedalColor,
) {
  await expect
    .poll(() =>
      image.evaluate(async (element: HTMLImageElement) => {
        const src = element.currentSrc
        if (!src || !element.complete || !element.naturalWidth) return ""
        try {
          await element.decode()
        } catch (error) {
          if (error instanceof DOMException && error.name === "EncodingError")
            return ""
          throw error
        }
        return element.isConnected && element.currentSrc === src
          ? new URL(src).pathname
          : ""
      }),
    )
    .toMatch(new RegExp(`/${color}(?:\\.[^/.]+)?\\.png$`))
}

export async function expectSavedRankMedal(
  card: string,
  color: ValueRankMedalColor,
  region: Region,
) {
  const [actual, reference] = await Promise.all([
    sharp(card).extract(region).ensureAlpha().raw().toBuffer(),
    sharp(`packages/data/assets/fluent-medals/${color}.png`)
      .resize(region.width, region.height)
      .ensureAlpha()
      .raw()
      .toBuffer(),
  ])
  let opaquePixels = 0
  let colorDifference = 0
  for (let offset = 0; offset < reference.length; offset += 4) {
    if (reference[offset + 3] !== 255) continue
    opaquePixels++
    for (let channel = 0; channel < 3; channel++) {
      const index = offset + channel
      colorDifference += Math.abs(actual[index]! - reference[index]!)
    }
  }
  expect(opaquePixels).toBeGreaterThan(0)
  expect(colorDifference / (3 * opaquePixels)).toBeLessThan(8)
}
