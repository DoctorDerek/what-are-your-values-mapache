import { expect } from "@playwright/test"
import { CHARACTER_ART_ROOT } from "#game/data/src/CharacterArtDelivery"
import { iPhone13, iPhoneSE, macBookAir13 } from "./device-viewports"
import { test } from "./fixtures"
import visibleArtworkBounds from "./visible-artwork-bounds"

test.use({
  serviceWorkers: "block",
  contextOptions: { reducedMotion: "reduce" },
})

for (const viewport of [iPhoneSE, iPhone13, macBookAir13])
  test(`the instant and decoded Home hero occupy the same pixels at ${viewport.width}×${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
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
      const first = await visibleArtworkBounds(hero)
      pack.resolve()
      await expect(hero.locator('canvas[data-hero-clip="idle"]')).toBeVisible()
      const decoded = await visibleArtworkBounds(hero)
      for (const [index, edge] of first.entries())
        expect(
          Math.abs(edge - decoded[index]!),
          `first ${first}, decoded ${decoded}`,
        ).toBeLessThanOrEqual(1)
    } finally {
      pack.resolve()
    }
  })
