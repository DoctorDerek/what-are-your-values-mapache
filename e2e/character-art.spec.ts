import { expect, type Page } from "@playwright/test"
import { CHARACTER_ART_ROOT } from "#game/data/src/CharacterArtDelivery"
import { test } from "./fixtures"

test.use({
  serviceWorkers: "block",
  contextOptions: { reducedMotion: "reduce" },
})

async function battleAndExport(page: Page) {
  await page.getByRole("button", { name: "Battle", exact: true }).click()
  await page
    .getByRole("button", { name: /^Choose / })
    .first()
    .click()
  await expect(
    page.getByRole("button", { name: "Undo", exact: true }),
  ).toBeEnabled()
  await page.getByRole("button", { name: "Stop", exact: true }).click()
  await page.getByRole("button", { name: "See my values", exact: true }).click()
  await page
    .getByRole("button", { name: "Share my values card", exact: true })
    .click()
  const dialog = page.getByRole("dialog", { name: "Share my values card" })
  await dialog.getByRole("button", { name: "PNG · Still", exact: true }).click()
  const savePng = dialog.getByRole("button", { name: "Save PNG", exact: true })
  await expect(savePng).toBeEnabled({ timeout: 30_000 })
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.setViewportSize({ width: 320, height: 720 })
  const animals = dialog
    .getByRole("button")
    .filter({ has: page.locator("[data-hub-active-clip]") })
  const animal = animals.first()
  await expect(animal).toBeVisible()
  const rows = await animals.evaluateAll((buttons) =>
    buttons.map((button) => {
      const { width, top, bottom } = button.getBoundingClientRect()
      return { width, top, bottom }
    }),
  )
  for (const [index, row] of rows.entries()) {
    expect(row.width).toBeGreaterThanOrEqual(44)
    const previous = rows[index - 1]
    if (previous) expect(row.top).toBeGreaterThanOrEqual(previous.bottom - 1)
  }
  const frame = animal.locator(
    "[data-hub-active-clip=true] [data-playback-mode]",
  )
  await expect(frame).toHaveAttribute("data-playback-mode", "static")
  await animal.hover({ position: { x: rows[0]!.width - 4, y: 4 } })
  await expect(frame).not.toHaveAttribute("data-playback-mode", "static")
  await expect(frame).toHaveAttribute("data-playback-mode", "static")
  await animal.click()
  await expect(frame).not.toHaveAttribute("data-playback-mode", "static")
  const downloading = page.waitForEvent("download")
  await savePng.click()
  expect((await downloading).suggestedFilename()).toMatch(/\.png$/)
}

test("one post-paint character pack dresses, battles and exports across a fresh page", async ({
  context,
  page,
}) => {
  test.slow(true, "Runs two complete battles and card exports in fresh pages.")
  const acquisitions: string[] = []
  context.on("request", (request) => {
    if (!request.url().startsWith("http")) return
    const path = new URL(request.url()).pathname
    if (
      path.startsWith(CHARACTER_ART_ROOT) ||
      /\/(?:[^/]+_strip\d+|choices|skin_c\d+|face_c\d+|[mf]\d+_c\d+_(?:top|bot)|cloth\d+_c\d+_(?:top|bot)|weapon\d+(?:_c\d+)?_(?:top|bot))(?:\.[^/]+)?\.(?:png|webp)$/i.test(
        path,
      )
    )
      acquisitions.push(path)
  })
  const [packResponse, posterResponse] = await Promise.all([
    page.waitForResponse((res) =>
      new URL(res.url()).pathname.startsWith(CHARACTER_ART_ROOT),
    ),
    process.env.PLAYWRIGHT_PREVIEW_DEPLOYMENT_URL
      ? page.waitForResponse(/\/ice-cream\.[\w-]+\.png(?:\?|$)/)
      : undefined,
    page.goto("/"),
  ])
  await packResponse.finished()
  if (posterResponse) {
    for (const asset of [packResponse, posterResponse]) {
      const policy = await asset.headerValue("cache-control")
      expect(asset.status(), asset.url()).toBe(200)
      expect(policy, asset.url()).toMatch(/\bpublic\b/i)
      expect(policy, asset.url()).toMatch(/(?:^|,)\s*max-age=[1-9]\d*\b/i)
      expect(policy, asset.url()).toMatch(/\bimmutable\b/i)
      expect(policy, asset.url()).not.toMatch(
        /\b(?:private|no-store|no-cache)\b/i,
      )
    }
  }
  await page.waitForFunction(
    (root) =>
      performance
        .getEntriesByType("resource")
        .some((entry) => new URL(entry.name).pathname.startsWith(root)),
    CHARACTER_ART_ROOT,
  )
  const timing = await page.evaluate((root) => {
    const pack = performance
      .getEntriesByType("resource")
      .find((e) => new URL(e.name).pathname.startsWith(root))
    return {
      start: pack?.startTime,
      visibility: document.visibilityState,
      visibilityChanges:
        typeof PerformanceObserver !== "undefined" &&
        PerformanceObserver.supportedEntryTypes?.includes("visibility-state")
          ? performance
              .getEntriesByType("visibility-state")
              .map(({ name, startTime }) => ({ name, startTime }))
          : undefined,
      paint: performance.getEntriesByName("first-contentful-paint", "paint")[0]
        ?.startTime,
    }
  }, CHARACTER_ART_ROOT)
  test.info().annotations.push({
    type: "character-art-timing",
    description: JSON.stringify(timing),
  })
  expect(timing.start).toBeDefined()
  if (timing.paint !== undefined)
    expect(timing.start!).toBeGreaterThanOrEqual(timing.paint)
  else
    test.info().annotations.push({
      type: "verification-limit",
      description: "This browser exposed no first-contentful-paint timestamp.",
    })
  await page.getByRole("button", { name: "Start", exact: true }).click()
  await page.getByRole("button", { name: "Customize my values card" }).click()
  const dressingHero = page.getByRole("button", {
    name: "Your Heroes99 character",
    exact: true,
  })
  const strip = dressingHero.locator("canvas")
  await expect(strip).toBeVisible()
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await dressingHero.hover()
  await expect(strip).toHaveAttribute("data-hero-clip", "attack_1")
  await expect(strip).toHaveAttribute("data-hero-clip", "idle")
  await dressingHero.click()
  await expect(strip).toHaveAttribute("data-hero-clip", "attack_2")
  await page.getByRole("button", { name: "Skin 6", exact: true }).click()
  await page.getByRole("button", { name: "Weapon", exact: true }).click()
  const equippedPixelScale = async (name: "Axe" | "None") => {
    const previous = await strip.getAttribute("width")
    await page.getByRole("button", { name, exact: true }).click()
    await expect.poll(() => strip.getAttribute("width")).not.toBe(previous)
    return strip.evaluate(
      (canvas) =>
        canvas.getBoundingClientRect().width /
        Number(canvas.getAttribute("width")),
    )
  }
  const poleaxeScale = await equippedPixelScale("Axe")
  expect(await equippedPixelScale("None")).toBeCloseTo(poleaxeScale, 2)
  await page.getByRole("button", { name: "Dagger", exact: true }).click()
  await expect(page.getByRole("group", { name: "Weapon palette" })).toHaveCount(
    0,
  )
  const wand = page.getByRole("button", { name: "Wand", exact: true })
  await wand.click()
  await expect(
    page.getByRole("button", { name: "Palette 1", exact: true }),
  ).toHaveAttribute("aria-pressed", "true")
  await page.getByRole("button", { name: "Palette 4", exact: true }).click()
  await expect(wand).toHaveAttribute("aria-pressed", "true")
  await wand.click()
  await expect(
    page.getByRole("button", { name: "Palette 4", exact: true }),
  ).toHaveAttribute("aria-pressed", "true")
  await expect(
    page
      .getByRole("button", { name: "Your Heroes99 character" })
      .locator("canvas"),
  ).toBeVisible()
  await page
    .getByRole("button", { name: "Save appearance", exact: true })
    .click()
  await battleAndExport(page)
  expect(acquisitions).toHaveLength(1)
  expect(acquisitions[0]).toMatch(/\/[a-f0-9]{64}\.pack$/)
  const next = await context.newPage()
  const url = page.url()
  await page.close()
  await next.goto(url)
  await next.getByRole("button", { name: "Customize my values card" }).click()
  await expect(
    next.getByRole("button", { name: "Skin 6", exact: true }),
  ).toHaveAttribute("aria-pressed", "true")
  await next.getByRole("button", { name: "Weapon", exact: true }).click()
  await expect(
    next.getByRole("button", { name: "Palette 4", exact: true }),
  ).toHaveAttribute("aria-pressed", "true")
  const hero = next
    .getByRole("button", { name: "Your Heroes99 character" })
    .locator("canvas")
  await expect(hero).toBeVisible()
  const pixels = () =>
    hero.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())
  const savedWand = await pixels()
  await context.setOffline(true)
  const red = next.getByRole("button", { name: "Palette 1", exact: true })
  const purple = next.getByRole("button", { name: "Palette 4", exact: true })
  await red.click()
  await expect(red).toHaveAttribute("aria-pressed", "true")
  await expect.poll(pixels).not.toBe(savedWand)
  const releaseDecode = await next.evaluateHandle(() => {
    const decode = HTMLImageElement.prototype.decode
    const gate = Promise.withResolvers<void>()
    HTMLImageElement.prototype.decode = function () {
      return this.src.startsWith("data:image/webp")
        ? gate.promise.then(() => decode.call(this))
        : decode.call(this)
    }
    return () => {
      HTMLImageElement.prototype.decode = decode
      gate.resolve()
    }
  })
  try {
    await purple.click()
    await expect(purple).toHaveAttribute("aria-pressed", "true")
    await expect.poll(pixels).toBe(savedWand)
  } finally {
    await releaseDecode.evaluate((release) => release())
    await releaseDecode.dispose()
  }
  await context.setOffline(false)
  await next.getByRole("button", { name: "Back", exact: true }).click()
  await battleAndExport(next)
  expect(acquisitions).toHaveLength(1)
})
