import { expect } from "@playwright/test"
import { getLocaleCatalog } from "#game/data/src/LocalizationCatalog"
import { test } from "./fixtures"
import observeArrival, { expectContinuousArrival } from "./observeArrival"

test.use({ serviceWorkers: "block" })

for (const viewport of [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 1440, height: 900 },
]) {
  test(`first arrival uses full-width bands and reachable language and Start controls at ${viewport.width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(viewport)
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto("/")
    const start = page.getByRole("button", { name: "Start", exact: true })
    const language = page.getByRole("combobox", { name: "Language" })
    const body = page.getByTestId("information-panel-body")
    const title = page.getByRole("heading", {
      name: "What Are Your Values, Mapache?",
      exact: true,
    })
    await expect(title).toBeVisible()
    await expect(start).toBeEnabled()
    await page.evaluate(() => document.fonts.ready)
    const expectedTitleLines = viewport.width >= 1280 ? 1 : 2
    const titleGeometry = await title.evaluate((element) => {
      const bounds = element.getBoundingClientRect()
      const style = getComputedStyle(element)
      return {
        left: bounds.left,
        right: bounds.right,
        height: bounds.height,
        lineHeight: Number.parseFloat(style.lineHeight),
        letterSpacing: style.letterSpacing,
      }
    })
    expect(titleGeometry.left).toBeGreaterThanOrEqual(0)
    expect(titleGeometry.right).toBeLessThanOrEqual(viewport.width)
    expect(titleGeometry.height).toBeCloseTo(
      titleGeometry.lineHeight * expectedTitleLines,
      0,
    )
    expect(titleGeometry.letterSpacing).toMatch(/^(normal|0px)$/)
    await expect(start).toBeInViewport({ ratio: 1 })
    await expect(language).toBeInViewport({ ratio: 1 })
    const frame = page.getByRole("region", {
      name: "What Are Your Values, Mapache?",
      exact: true,
    })
    const bounds = await frame.boundingBox()
    expect(bounds!.x).toBe(0)
    expect(bounds!.width).toBe(viewport.width)
    expect(bounds!.height).toBeCloseTo(viewport.height, 1)
    const startBounds = await start.boundingBox()
    const languageBounds = await language.boundingBox()
    const link = page.getByRole("link", {
      name: "DoctorDerek.com",
      exact: true,
    })
    await expect(link).toBeInViewport({ ratio: 1 })
    const linkBounds = await link.boundingBox()
    if (viewport.width === 844) {
      expect(startBounds!.x).toBeGreaterThan(
        languageBounds!.x + languageBounds!.width,
      )
      expect((await body.boundingBox())!.height).toBeGreaterThanOrEqual(100)
    } else {
      expect(startBounds!.y).toBeGreaterThan(
        languageBounds!.y + languageBounds!.height,
      )
      expect(startBounds!.x + startBounds!.width / 2).toBeCloseTo(
        viewport.width / 2,
        1,
      )
    }
    expect(linkBounds!.y).toBeGreaterThan(startBounds!.y + startBounds!.height)
    expect(startBounds!.width).toBeLessThanOrEqual(576)
    await body.evaluate((element) => {
      element.scrollTop = element.scrollHeight
    })
    expect(await start.boundingBox()).toEqual(startBounds)
    await body.evaluate((element) => {
      element.scrollTop = 0
    })
    await page.screenshot({ path: testInfo.outputPath("first-arrival.png") })
    await language.selectOption("es-MX")
    const spanishTitle = page.getByRole("heading", {
      name: "¿Cuáles son tus valores, Mapache?",
      exact: true,
    })
    const spanishTitleBounds = await spanishTitle.boundingBox()
    expect(spanishTitleBounds!.x).toBeGreaterThanOrEqual(0)
    expect(
      spanishTitleBounds!.x + spanishTitleBounds!.width,
    ).toBeLessThanOrEqual(viewport.width)
    expect(spanishTitleBounds!.height).toBeCloseTo(titleGeometry.height, 1)
    await page.evaluate(() => document.fonts.load('400 32px "WAYVM Condensed"'))
    await spanishTitle.evaluate((element) => {
      element.style.fontFamily = '"WAYVM Condensed"'
    })
    const fallbackTitleBounds = await spanishTitle.boundingBox()
    expect(fallbackTitleBounds!.height).toBeCloseTo(titleGeometry.height, 1)
    expect(fallbackTitleBounds!.x).toBeGreaterThanOrEqual(0)
    expect(
      fallbackTitleBounds!.x + fallbackTitleBounds!.width,
    ).toBeLessThanOrEqual(viewport.width)
    await expect(
      page.getByRole("button", { name: "Empezar", exact: true }),
    ).toBeInViewport({ ratio: 1 })
    await expect(link).toBeInViewport({ ratio: 1 })
    await page.screenshot({
      path: testInfo.outputPath("first-arrival-spanish.png"),
    })
    await page.getByRole("button", { name: "Empezar", exact: true }).click()
    await expect(
      page.getByRole("button", { name: "Combatir", exact: true }),
    ).toBeVisible()
  })
}

for (const locale of ["en", "es-MX"] as const) {
  test(`${locale} first arrival keeps every reading band and Start reachable with enlarged text`, async ({
    page,
  }, testInfo) => {
    const copy = getLocaleCatalog(locale)
    await page.setViewportSize({ width: 320, height: 568 })
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto(copy.metadata.webPath)
    const start = page.getByRole("button", {
      name: copy.introduction.startAction,
      exact: true,
    })
    await expect(start).toBeVisible()
    await page.addStyleTag({ content: "html { font-size: 200%; }" })
    const header = page
      .getByRole("heading", {
        name: copy.introduction.title,
        exact: true,
      })
      .locator("..")
    const body = page.getByTestId("information-panel-body")
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    for (const region of [header, body]) {
      const text = region.locator("h1 > span, p")
      expect((await region.boundingBox())!.height).toBeGreaterThan(100)
      await region.focus()
      await expect(region).toBeFocused()
      const overflows = await region.evaluate(
        (element) => element.scrollHeight > element.clientHeight + 1,
      )
      if (overflows) await region.press("End")
      await expect(text.last()).toBeInViewport({ ratio: 1 })
      if (overflows) await region.press("Home")
      await expect(text.first()).toBeInViewport()
      await expect
        .poll(async () => {
          const first = (await text.first().boundingBox())!
          const band = (await region.boundingBox())!
          return first.y >= band.y
        })
        .toBe(true)
    }
    const language = page.getByRole("combobox")
    await language.focus()
    await expect(language).toBeInViewport({ ratio: 1 })
    await page.keyboard.press("Tab")
    await expect(start).toBeFocused()
    await expect(start).toBeInViewport({ ratio: 1 })
    const creator = page.getByRole("link", {
      name: "DoctorDerek.com",
      exact: true,
    })
    await creator.focus()
    await expect(creator).toBeInViewport({ ratio: 1 })
    await page.screenshot({
      path: testInfo.outputPath("first-arrival-enlarged-reachable.png"),
    })
    await start.click()
    await expect(
      page.getByRole("button", {
        name: copy.hub.battle,
        exact: true,
      }),
    ).toBeVisible()
  })
}

test("startup preserves its viewport while client code waits and opens the saved destination", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const scriptsReady = Promise.withResolvers<void>()
  const fontsReady = Promise.withResolvers<void>()
  let scriptsAreDelayed = true
  await page.route(/\.woff2(?:\?|$)/, async (route) => {
    await fontsReady.promise
    await route.continue()
  })
  await page.route(/\.js(?:\?|$)/, async (route) => {
    if (scriptsAreDelayed) await scriptsReady.promise
    await route.continue()
  })

  try {
    await page.goto("/", { waitUntil: "commit" })
    const game = page.locator("#game")
    const intro = game.getByRole("heading", {
      name: "What Are Your Values, Mapache?",
    })
    const pending = game.getByRole("main")
    await expect(pending).toBeVisible()
    await expect(pending).toHaveAttribute("aria-busy", "true")
    await expect(pending).toBeEmpty()
    await expect(page.locator("article")).toBeHidden()
    await expect(intro).toHaveCount(0)
    await expect(game.getByRole("combobox")).toHaveCount(0)
    await expect(
      game.getByRole("button", { name: "Start", exact: true }),
    ).toHaveCount(0)
    await expect(game.locator("noscript")).toBeHidden()
    await page.addStyleTag({
      content:
        '#game { --font-arrival-title: "WAYVM Condensed", sans-serif; --font-home-title: "WAYVM Condensed", sans-serif; }',
    })
    const beforeStartup = await game.boundingBox()
    await page.evaluate(observeArrival, "first" as const)

    scriptsAreDelayed = false
    scriptsReady.resolve()
    await expect(
      game.getByRole("button", { name: "Start", exact: true }),
    ).toBeVisible()
    const afterStartup = await game.boundingBox()
    expect(afterStartup).toEqual(beforeStartup)
    fontsReady.resolve()
    await page.evaluate(async () => {
      await document.fonts.ready
    })
    await expectContinuousArrival(page)
    await expect(intro).toBeVisible()
    await expect(
      game.getByRole("link", { name: "DoctorDerek.com" }),
    ).toBeVisible()
    await expect(page.getByRole("article")).toBeVisible()
    const language = game.getByRole("combobox", { name: "Language" })
    await expect(language).toHaveValue("en")
    await expect(language.getByRole("option")).toHaveText([
      "English (US)",
      "Español (México)",
    ])
    const titleHeight = await intro.evaluate(
      (element) => element.getBoundingClientRect().height,
    )
    await language.selectOption("es-MX")
    const spanishTitle = game.getByRole("heading", {
      name: "¿Cuáles son tus valores, Mapache?",
      exact: true,
    })
    await expect(spanishTitle).toBeVisible()
    expect(
      await spanishTitle.evaluate(
        (element) => element.getBoundingClientRect().height,
      ),
    ).toBeCloseTo(titleHeight, 1)
    await game.getByRole("combobox", { name: "Idioma" }).selectOption("en")
    await Promise.all([
      page.waitForEvent("framenavigated"),
      game.getByRole("button", { name: "Start", exact: true }).click(),
    ])
    await expect(
      game.getByRole("heading", {
        name: /^My (?:Top Five Life )?Values$/,
        exact: true,
      }),
    ).toBeVisible()

    await page.reload()
    await expect(
      game.getByRole("heading", {
        name: /^My (?:Top Five Life )?Values$/,
        exact: true,
      }),
    ).toBeVisible()
    await expect(page.locator("article")).toBeHidden()
    await expect(
      game.getByRole("button", { name: "Start", exact: true }),
    ).toHaveCount(0)
    await game.getByRole("button", { name: "Menu", exact: true }).click()
    await page
      .getByRole("dialog", { name: "Menu", exact: true })
      .getByRole("button", { name: "Settings", exact: true })
      .click()
    await expect(game.getByRole("combobox", { name: "Language" })).toHaveValue(
      "en",
    )
    await expect(page.locator("html")).toHaveAttribute("lang", "en-US")
  } finally {
    scriptsReady.resolve()
    fontsReady.resolve()
    await page.unrouteAll({ behavior: "wait" })
  }
})

for (const width of [390, 1440]) {
  test(`the running raccoon never widens the introduction at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto("/")
    const crossing = page.getByTestId("arrival-raccoon")
    await crossing.waitFor({ state: "attached", timeout: 20_000 })
    const maxOverflow = await crossing.evaluate(async (runner) => {
      const scrollport = runner.closest("header")
      if (!scrollport) throw new Error("Missing introduction scrollport")
      let excess = scrollport.scrollWidth - scrollport.clientWidth
      // Exercise a narrower scrollport even when the browser overlays its scrollbars.
      scrollport.style.maxInlineSize = "calc(100% - 1rem)"
      while (runner.isConnected) {
        excess = Math.max(
          excess,
          scrollport.scrollWidth - scrollport.clientWidth,
        )
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => resolve()),
        )
      }
      return excess
    })
    expect(maxOverflow).toBe(0)
  })
}

test("first arrival uses the wide composition and completes a full raccoon crossing", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.addInitScript(() => {
    let furthestX: number | undefined
    function sampleCrossing() {
      const sprite = document.querySelector(
        '[data-testid="arrival-raccoon"] [data-animal-id]',
      )
      if (sprite) {
        const x = sprite.getBoundingClientRect().x
        if (furthestX === undefined)
          performance.mark("raccoon-entry", { detail: x })
        furthestX = Math.max(furthestX ?? x, x)
      } else if (furthestX !== undefined) {
        performance.mark("raccoon-exit", { detail: furthestX })
        return
      }
      requestAnimationFrame(sampleCrossing)
    }
    requestAnimationFrame(sampleCrossing)
  })
  await page.goto("/")
  const start = page.getByRole("button", { name: "Start", exact: true })
  await expect(start).toBeVisible()
  const startBefore = await start.boundingBox()
  const title = page.getByRole("heading", {
    name: "What Are Your Values, Mapache?",
    exact: true,
  })
  const titleGeometry = await title.evaluate((element) => ({
    height: element.getBoundingClientRect().height,
    lineHeight: Number.parseFloat(getComputedStyle(element).lineHeight),
  }))
  expect(titleGeometry.height).toBeCloseTo(titleGeometry.lineHeight, 1)
  const poster = page.locator('img[src*="ice-cream."]')
  await expect(poster).toBeVisible()
  await poster.evaluate((image: HTMLImageElement) => image.decode())
  expect((await poster.boundingBox())!.width).toBeLessThanOrEqual(400)
  const creditLines = await page
    .getByRole("link", { name: "DoctorDerek.com" })
    .evaluate((link) =>
      Array.from(
        link.parentElement!.children,
        (line) => line.getBoundingClientRect().top,
      ),
    )
  expect(creditLines[1] - creditLines[0]).toBeCloseTo(
    creditLines[2] - creditLines[1],
    1,
  )

  const crossingX = (mark: string) =>
    page.evaluate((name) => {
      const [entry] = performance.getEntriesByName(name)
      return entry instanceof PerformanceMark ? Number(entry.detail) : 0
    }, mark)
  await expect
    .poll(() => crossingX("raccoon-entry"), { timeout: 15_000 })
    .toBeLessThan(0)
  await expect
    .poll(() => crossingX("raccoon-exit"), {
      timeout: 6000,
      intervals: [100],
    })
    .toBeGreaterThan(1920 * 0.9)
  await expect(page.getByTestId("arrival-raccoon")).toHaveCount(0)
  expect(await start.boundingBox()).toEqual(startBefore)
  await start.click()
  await expect(
    page.getByRole("heading", { name: /^My (?:Top Five Life )?Values$/ }),
  ).toBeVisible()
})
