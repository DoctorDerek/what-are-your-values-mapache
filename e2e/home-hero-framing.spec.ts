import { expect, type Locator } from "@playwright/test"
import { CHARACTER_ART_ROOT } from "#game/data/src/CharacterArtDelivery"
import sharp from "sharp"
import { test } from "./fixtures"

test.use({
  serviceWorkers: "block",
  contextOptions: { reducedMotion: "reduce" },
})

async function visibleHeroBounds(hero: Locator) {
  const image = await hero.screenshot({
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

for (const width of [320, 390, 1440])
  test(`the instant and decoded Home hero occupy the same pixels at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    const pack = Promise.withResolvers<void>()
    await page.route(`**${CHARACTER_ART_ROOT}*.pack`, async (route) => {
      await pack.promise
      await route.continue()
    })
    try {
      await page.goto("/", { waitUntil: "domcontentloaded" })
      await page.getByRole("button", { name: "Start", exact: true }).click()
      await page.mouse.move(0, 0)
      const hero = page.getByRole("button", {
        name: "Your Heroes99 character",
        exact: true,
      })
      await hero.waitFor({ timeout: 15000 })
      await expect(hero.locator("svg image").first()).toBeAttached()
      await hero.locator("svg").evaluate(async (svg) => {
        await Promise.all(
          [...svg.querySelectorAll("image")].map((layer) => {
            const image = new Image()
            image.src = layer.href.baseVal
            return image.decode()
          }),
        )
      })
      const first = await visibleHeroBounds(hero)
      pack.resolve()
      await expect(hero.locator('canvas[data-hero-clip="idle"]')).toBeVisible()
      const decoded = await visibleHeroBounds(hero)
      for (const [index, edge] of first.entries())
        expect(
          Math.abs(edge - decoded[index]!),
          `first ${first}, decoded ${decoded}`,
        ).toBeLessThanOrEqual(1)
    } finally {
      pack.resolve()
    }
  })
