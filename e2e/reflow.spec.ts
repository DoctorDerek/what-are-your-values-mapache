import { expect, type Page } from "@playwright/test"
import { getLocaleCatalog } from "#game/data/src/LocalizationCatalog"
import { test } from "./fixtures"

test.use({ viewport: { width: 320, height: 720 } })

test("Report a Problem remains inside its support card with enlarged text", async ({
  page,
}) => {
  await page.goto("/")
  await page.addStyleTag({ content: "html { font-size: 200%; }" })
  const report = page.getByRole("link", {
    name: "Report a Problem",
    exact: true,
  })
  await report.scrollIntoViewIfNeeded()
  await expect(report).toBeVisible()
  await expect(report).toHaveAttribute(
    "href",
    "mailto:derekraustin+wayvm@gmail.com",
  )
  const bounds = await report.evaluate((element) => {
    const link = element.getBoundingClientRect()
    const parent = element.parentElement!.getBoundingClientRect()
    return {
      left: link.left,
      right: link.right,
      parentLeft: parent.left,
      parentRight: parent.right,
      width: element.clientWidth,
      content: element.scrollWidth,
    }
  })
  expect(bounds.left).toBeGreaterThanOrEqual(bounds.parentLeft)
  expect(bounds.right).toBeLessThanOrEqual(bounds.parentRight)
  expect(bounds.content).toBeLessThanOrEqual(bounds.width)
  await page.screenshot({
    path: test.info().outputPath("report-320-large.png"),
  })
})

for (const width of [390, 1440]) {
  test(`Hub inline creation remains usable with enlarged text at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await startAtHub(page)
    await page
      .getByRole("button", { name: "Browse All Values", exact: true })
      .click()
    await page
      .getByRole("searchbox", { name: "Search All Values", exact: true })
      .fill("Resourceful experimentation")
    await expect(
      page.getByText("0 Values Shown", { exact: true }),
    ).toBeVisible()
    await page.getByRole("button", { name: "Add value", exact: true }).click()
    await expect(page.getByLabel("Value name", { exact: true })).toHaveValue(
      "Resourceful experimentation",
    )
    await page.addStyleTag({ content: "html { font-size: 200%; }" })
    await page
      .getByLabel("Definition", { exact: true })
      .fill("to explore practical solutions through experiments")
    await page.getByRole("button", { name: "Back", exact: true }).click()
    await page
      .getByRole("button", { name: "Keep editing", exact: true })
      .click()
    await expect(page.getByLabel("Definition", { exact: true })).toHaveValue(
      "to explore practical solutions through experiments",
    )
    const editor = page.getByRole("form", {
      name: "Add Custom Value",
      exact: true,
    })
    const dimensions = await editor.evaluate((element) => ({
      width: element.clientWidth,
      content: element.scrollWidth,
    }))
    expect(dimensions.content).toBeLessThanOrEqual(dimensions.width)
    await expect(editor).toBeVisible()
    await expect(page.getByText(/clears Undo and Redo/).first()).toBeVisible()
    await Promise.all([
      page.waitForEvent("framenavigated"),
      page.getByRole("button", { name: "Save", exact: true }).click(),
    ])
    await expect(
      page.getByText("Your Custom Values are saved and ready to battle.", {
        exact: true,
      }),
    ).toBeVisible()
    await page.reload()
    await page
      .getByRole("button", { name: "Browse All Values", exact: true })
      .click()
    await page
      .getByRole("searchbox", { name: "Search All Values", exact: true })
      .fill("Resourceful experimentation")
    await expect(page.getByText("1 Value Shown", { exact: true })).toBeVisible()
    await expect(
      page.getByRole("heading", { name: "Custom Value Builder", exact: true }),
    ).toHaveCount(0)
  })
}

for (const width of [390, 1440]) {
  test(`All Values animals retain identity and respond without shifting at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.emulateMedia({ reducedMotion: "no-preference" })
    await startAtHub(page)
    const hubRow = page
      .getByRole("region", { name: "Included values" })
      .getByRole("listitem")
      .first()
    const hubAnimal = hubRow.locator('[data-hub-active-clip="true"] img')
    await expect(hubAnimal).toBeVisible()
    const source = await hubAnimal.getAttribute("src")
    await page
      .getByRole("button", { name: "Browse All Values", exact: true })
      .click()
    const row = page.getByRole("main").getByRole("listitem").first()
    const active = row.locator('[data-hub-active-clip="true"]')
    await page.mouse.move(0, 0)
    await page.getByRole("button", { name: "Back", exact: true }).focus()
    await expect(active.locator("img")).toHaveAttribute("src", source!)
    await expect(active.locator('[data-playback-ready="true"]')).toHaveCount(1)
    await row.scrollIntoViewIfNeeded()
    const readDocumentBounds = () =>
      row.evaluate((element) => {
        const { x, y, width, height } = element.getBoundingClientRect()
        return { x: x + scrollX, y: y + scrollY, width, height }
      })
    const bounds = await readDocumentBounds()
    await row.hover()
    await expect
      .poll(() => active.locator("img").getAttribute("src"))
      .not.toBe(source)
    await expect(active.locator("img")).toBeVisible()
    expect(await readDocumentBounds()).toEqual(bounds)
    await row.focus()
    await page.mouse.move(0, 0)
    await expect(row).toBeFocused()
    await expect(active.locator("img")).toBeVisible()
    await page.getByRole("button", { name: "Back", exact: true }).focus()
    await expect(active.locator("img")).toHaveAttribute("src", source!)
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.reload()
    await page
      .getByRole("button", { name: "Browse All Values", exact: true })
      .click()
    await row.focus()
    await expect(active.locator('[data-playback-mode="static"]')).toHaveCount(1)
    await page.addStyleTag({ content: "html { font-size: 200%; }" })
    const size = await row.evaluate((element) => ({
      width: element.clientWidth,
      content: element.scrollWidth,
    }))
    expect(size.content).toBeLessThanOrEqual(size.width)
  })
}

test("Hub attention displays each authored frame for one complete interval", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await startAtHub(page)
  const row = page
    .getByRole("region", { name: "Included values" })
    .getByRole("listitem")
    .first()
  await row.hover()
  const image = row.locator(
    '[data-hub-active-clip="true"] [data-playback-mode="one-shot"][data-playback-ready="true"] img',
  )
  await expect(image).toBeVisible()
  const sampledFrames = await image.evaluate((element) => {
    const animation = element.getAnimations()[0]
    animation.pause()
    const style = getComputedStyle(element)
    const duration = Number.parseFloat(style.animationDuration) * 1000
    const frameWidth = Number.parseFloat(
      style.getPropertyValue("--animal-frame-width"),
    )
    const frameCount = Number(
      element.closest("[data-frame-count]")?.getAttribute("data-frame-count"),
    )
    const frames = Array.from({ length: frameCount }, (_, frameIndex) => {
      const offsets = [0.1, 0.5, 0.9].map((progress) => {
        animation.currentTime =
          ((frameIndex + progress) * duration) / frameCount
        return new DOMMatrixReadOnly(getComputedStyle(element).transform).m41
      })
      return { offsets, expectedOffset: -frameIndex * frameWidth }
    })
    animation.currentTime = 0
    animation.play()
    return frames
  })
  expect(sampledFrames.length).toBeGreaterThan(1)
  for (const frame of sampledFrames) {
    for (const offset of frame.offsets) {
      expect(offset).toBeCloseTo(frame.expectedOffset)
    }
  }
})

test("Hub hover completions retain the final authored frame across repeated attention entries", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await startAtHub(page)
  const row = page
    .getByRole("region", { name: "Included values" })
    .getByRole("listitem")
    .first()
  const active = row.locator('[data-hub-active-clip="true"]')
  await expect(active.locator('[data-playback-ready="true"]')).toHaveCount(1)
  const calmSource = await active.locator("img").getAttribute("src")

  for (let entry = 0; entry < 3; entry += 1) {
    const completion = row.evaluate(
      (element) =>
        new Promise<{
          terminalOffset: number
          finalFrameOffset: number
          frameWidth: number
          stripWidth: number
          isLoaded: boolean
        }>((resolve) => {
          const captureCompletion = (event: Event) => {
            const image = event.target
            if (
              !(image instanceof HTMLImageElement) ||
              !image.closest('[data-hub-active-clip="true"]')
            )
              return
            const style = getComputedStyle(image)
            element.removeEventListener("animationend", captureCompletion, true)
            resolve({
              terminalOffset: new DOMMatrixReadOnly(style.transform).m41,
              finalFrameOffset: Number.parseFloat(
                style.getPropertyValue("--animal-strip-final-offset"),
              ),
              frameWidth: Number.parseFloat(
                style.getPropertyValue("--animal-frame-width"),
              ),
              stripWidth: Number.parseFloat(
                style.getPropertyValue("--animal-strip-width"),
              ),
              isLoaded: image.complete && image.naturalWidth > 0,
            })
          }
          element.addEventListener("animationend", captureCompletion, true)
        }),
    )
    await row.hover()
    const completedClip = await completion
    expect(completedClip.isLoaded).toBe(true)
    expect(completedClip.terminalOffset).toBeCloseTo(
      completedClip.finalFrameOffset,
    )
    expect(completedClip.terminalOffset).toBeLessThanOrEqual(0)
    expect(completedClip.terminalOffset).toBeGreaterThanOrEqual(
      completedClip.frameWidth - completedClip.stripWidth,
    )
    await expect(active.locator("img")).toHaveAttribute("src", calmSource!)
    await page.mouse.move(0, 0)
  }
})

test("Hub attention responds to hover and focus without shifting the row", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await startAtHub(page)
  const row = page
    .getByRole("region", { name: "Included values" })
    .getByRole("listitem")
    .first()
  const active = row.locator('[data-hub-active-clip="true"]')
  await expect(active.locator('[data-playback-ready="true"]')).toHaveCount(1)
  const calmSource = await active.locator("img").getAttribute("src")
  const bounds = await row.boundingBox()
  await row.hover()
  await expect
    .poll(() => active.locator("img").getAttribute("src"))
    .not.toBe(calmSource)
  await expect(active.locator("img")).toBeVisible()
  expect(await row.boundingBox()).toEqual(bounds)
  await row.focus()
  await page.mouse.move(0, 0)
  await expect(row).toBeFocused()
  await expect(active.locator("img")).toBeVisible()
  await page.getByRole("button", { name: "Menu", exact: true }).focus()
  await expect(active.locator("img")).toHaveAttribute("src", calmSource!)
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.reload()
  await row.focus()
  await expect(active.locator('[data-playback-mode="static"]')).toHaveCount(1)
})

for (const width of [320, 390, 1280]) {
  test(`Personal Hub remains readable and reachable with enlarged text at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 320 ? 640 : 900 })
    await page.emulateMedia({ reducedMotion: "reduce" })
    await startAtHub(page)
    await page.mouse.move(0, 0)
    const roster = page.getByRole("region", { name: "Included values" })
    const actions = page.getByRole("navigation", { name: "Value actions" })
    await expect(roster.getByRole("listitem")).toHaveCount(103)
    expect(
      await roster.evaluate(
        (element) => element.scrollHeight > element.clientHeight,
      ),
    ).toBe(true)
    for (const fallbackFont of [false, true]) {
      const fontOverride = fallbackFont
        ? await page.addStyleTag({
            content:
              'body { font-family: monospace; } #game { --font-home-title: "WAYVM Condensed", monospace; }',
          })
        : null
      const titleGeometry = await page
        .getByRole("heading", { level: 1 })
        .evaluate((element) => ({
          height: element.getBoundingClientRect().height,
          lineHeight: Number.parseFloat(getComputedStyle(element).lineHeight),
          width: element.clientWidth,
          scrollWidth: element.scrollWidth,
        }))
      expect(titleGeometry.height).toBeLessThanOrEqual(
        titleGeometry.lineHeight + 1,
      )
      expect(titleGeometry.scrollWidth).toBeLessThanOrEqual(titleGeometry.width)
      await fontOverride?.evaluate((element) =>
        element.parentNode?.removeChild(element),
      )
    }
    const addBounds = await actions
      .getByRole("button", { name: "Add value", exact: true })
      .boundingBox()
    const battleBounds = await actions
      .getByRole("button", { name: "Battle", exact: true })
      .boundingBox()
    const shareBounds = await actions
      .getByRole("button", { name: "Share my values card", exact: true })
      .boundingBox()
    expect(addBounds).not.toBeNull()
    expect(battleBounds).not.toBeNull()
    expect(shareBounds).not.toBeNull()
    expect(addBounds!.x).toBeLessThan(battleBounds!.x)
    expect(Math.abs(addBounds!.y - battleBounds!.y)).toBeLessThanOrEqual(1)
    expect(battleBounds!.y + battleBounds!.height).toBeLessThan(shareBounds!.y)
    await page.screenshot({
      path: test.info().outputPath(`hub-${width}-normal.png`),
      fullPage: false,
    })
    await roster.getByRole("listitem").last().scrollIntoViewIfNeeded()
    await expect(roster.getByRole("listitem").last()).toBeInViewport()
    await page.addStyleTag({ content: "html { font-size: 200%; }" })
    const hubBounds = await page.getByRole("main").evaluate((element) => ({
      width: element.clientWidth,
      scrollWidth: element.scrollWidth,
    }))
    expect(hubBounds.scrollWidth).toBeLessThanOrEqual(hubBounds.width)
    const enlargedButtonOverflow = await actions
      .getByRole("button")
      .evaluateAll((buttons) =>
        buttons.flatMap((button) => {
          const bounds = button.getBoundingClientRect()
          const textRange = document.createRange()
          textRange.selectNodeContents(button)
          const textBounds = textRange.getBoundingClientRect()
          return textBounds.left < bounds.left ||
            textBounds.right > bounds.right ||
            textBounds.top < bounds.top ||
            textBounds.bottom > bounds.bottom
            ? [button.textContent]
            : []
        }),
      )
    expect(enlargedButtonOverflow).toEqual([])
    await roster.getByRole("listitem").first().scrollIntoViewIfNeeded()
    const valueTextGeometry = await roster
      .getByRole("listitem")
      .first()
      .getByRole("heading")
      .evaluate((element) => ({
        height: element.getBoundingClientRect().height,
        lineHeight: Number.parseFloat(getComputedStyle(element).lineHeight),
        width: element.clientWidth,
        scrollWidth: element.scrollWidth,
      }))
    expect(valueTextGeometry.height).toBeLessThanOrEqual(
      valueTextGeometry.lineHeight * 2 + 1,
    )
    expect(valueTextGeometry.scrollWidth).toBeLessThanOrEqual(
      valueTextGeometry.width,
    )
    expect(
      await roster.evaluate(
        (element) => element.scrollHeight > element.clientHeight,
      ),
    ).toBe(true)
    await page.screenshot({
      path: test.info().outputPath(`hub-${width}-large-roster.png`),
      fullPage: false,
    })
    await actions
      .getByRole("button", { name: "Battle", exact: true })
      .scrollIntoViewIfNeeded()
    await expect(
      actions.getByRole("button", { name: "Battle", exact: true }),
    ).toBeInViewport()
    await page.screenshot({
      path: test.info().outputPath(`hub-${width}-large.png`),
      fullPage: false,
    })
  })
}

async function expectNoDocumentHorizontalOverflow(
  page: Page,
  productState: string,
) {
  const geometry = await page.evaluate(() => {
    const documentClientWidth = document.documentElement.clientWidth
    const documentScrollWidth = Math.max(
      document.documentElement.scrollWidth,
      document.body.scrollWidth,
    )

    const overflowCandidates =
      documentScrollWidth > documentClientWidth
        ? Array.from(document.body.querySelectorAll("*"))
            .map((element) => {
              const bounds = element.getBoundingClientRect()
              const computedStyle = window.getComputedStyle(element)
              const classNames = (element.getAttribute("class") ?? "")
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 4)
                .join(".")
              const selector = `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ""}${classNames ? `.${classNames}` : ""}`
              const measuredExcess = Math.max(
                0,
                bounds.right - documentClientWidth,
                -bounds.left,
                element.scrollWidth - element.clientWidth,
              )

              return {
                selector,
                text: (element.textContent ?? "")
                  .trim()
                  .replace(/\s+/g, " ")
                  .slice(0, 80),
                left: Math.round(bounds.left * 100) / 100,
                right: Math.round(bounds.right * 100) / 100,
                width: Math.round(bounds.width * 100) / 100,
                clientWidth: element.clientWidth,
                scrollWidth: element.scrollWidth,
                measuredExcess: Math.round(measuredExcess * 100) / 100,
                boxShadow: computedStyle.boxShadow,
                maxWidth: computedStyle.maxWidth,
                minWidth: computedStyle.minWidth,
                overflowWrap: computedStyle.overflowWrap,
                whiteSpace: computedStyle.whiteSpace,
              }
            })
            .filter(
              ({ boxShadow, clientWidth, left, right, scrollWidth }) =>
                left < 0 ||
                right > documentClientWidth ||
                scrollWidth > clientWidth ||
                (boxShadow !== "none" && right > documentClientWidth - 16),
            )
            .sort(
              (leftCandidate, rightCandidate) =>
                rightCandidate.measuredExcess - leftCandidate.measuredExcess,
            )
            .slice(0, 12)
        : []

    return {
      documentClientWidth,
      documentScrollWidth,
      overflowCandidates,
    }
  })

  expect(
    geometry.documentScrollWidth,
    `${productState} document width ${geometry.documentScrollWidth}px exceeded its ${geometry.documentClientWidth}px viewport. Candidates: ${JSON.stringify(geometry.overflowCandidates)}`,
  ).toBeLessThanOrEqual(geometry.documentClientWidth)
}

async function startAtHub(page: Page) {
  await page.goto("/")
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "What Are Your Values, Mapache?",
    }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Start", exact: true }).click()
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: /^My (?:Top Five Life )?Values$/,
    }),
  ).toBeVisible()
}

async function openMenuDestination(page: Page, destinationName: string) {
  await page.getByRole("button", { name: "Menu", exact: true }).click()
  const menu = page.getByRole("dialog", { name: "Menu" })
  await expect(menu).toBeVisible()
  await menu.getByRole("button", { name: destinationName, exact: true }).click()
}

for (const width of [390, 1440]) {
  test(`battlefield follows definitions and preserves full-column choice at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 })
    await page.emulateMedia({ reducedMotion: "reduce" })
    await startAtHub(page)
    await page.getByRole("button", { name: "Battle", exact: true }).click()
    const battle = page.getByRole("main", { name: "Value battle" })
    const choices = battle.getByRole("button", { name: /^Choose / })
    await expect(choices).toHaveCount(2)
    const definitions = await choices.locator("..").locator("p").all()
    const definitionBottoms = await Promise.all(
      definitions.map(async (definition) => {
        const bounds = await definition.boundingBox()
        return bounds!.y + bounds!.height
      }),
    )
    const combatants = battle.locator("[data-combatant-side]")
    const first = await combatants.first().boundingBox()
    const second = await combatants.last().boundingBox()
    expect(first!.y).toBeGreaterThanOrEqual(Math.max(...definitionBottoms))
    const animalClearance = first!.y - Math.max(...definitionBottoms)
    expect(animalClearance).toBeGreaterThanOrEqual((width >= 1280 ? 16 : 8) - 1)
    expect(animalClearance).toBeLessThanOrEqual((width >= 1280 ? 32 : 16) + 1)
    expect(
      Math.abs(first!.y + first!.height - second!.y - second!.height),
    ).toBeLessThan(1)
    if (width === 1440) {
      await page.keyboard.press("Tab")
      await page.addStyleTag({ content: "html { font-size: 200%; }" })
      for (const heading of await choices.getByRole("heading").all()) {
        const header = await heading.evaluate((element) => {
          const bounds = element.getBoundingClientRect()
          const parent = element.parentElement!.getBoundingClientRect()
          const metadata = [...element.parentElement!.children]
            .filter((child) => child !== element)
            .map((child) => child.getBoundingClientRect())
          return {
            top: bounds.top,
            metadataTop: Math.min(...metadata.map((item) => item.top)),
            metadataBottom: Math.max(...metadata.map((item) => item.bottom)),
            centerOffset: Math.abs(
              bounds.left + bounds.width / 2 - parent.left - parent.width / 2,
            ),
          }
        })
        if (header.top > header.metadataTop + 1) {
          expect(header.top).toBeGreaterThanOrEqual(header.metadataBottom)
          expect(header.centerOffset).toBeLessThan(1)
        }
      }
    }
    const arena = battle.locator('[data-battle-arena-side="first"]')
    const arenaBounds = await arena.boundingBox()
    await arena.click({ position: { x: 20, y: arenaBounds!.height - 10 } })
    await expect(
      battle.getByRole("button", { name: "Undo", exact: true }),
    ).toBeEnabled()
  })
}

test("Introduction Hub Crucible and achievement feedback reflow without document overflow", async ({
  page,
}) => {
  await page.goto("/")
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "What Are Your Values, Mapache?",
    }),
  ).toBeVisible()
  await expectNoDocumentHorizontalOverflow(page, "Introduction")

  await page.getByRole("button", { name: "Start", exact: true }).click()
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: /^My (?:Top Five Life )?Values$/,
    }),
  ).toBeVisible()
  await expectNoDocumentHorizontalOverflow(page, "first-run Hub")

  await page.getByRole("button", { name: "Battle", exact: true }).click()
  await expect(page.getByRole("main", { name: "Value battle" })).toBeVisible()
  await expectNoDocumentHorizontalOverflow(page, "active Crucible")

  await page
    .getByRole("button", { name: /^Choose / })
    .first()
    .click()
  const achievementBanner = page.getByLabel("Achievement unlocked")
  await expect(achievementBanner).toBeVisible()
  await expect(achievementBanner).toHaveCSS("opacity", "1")
  await expectNoDocumentHorizontalOverflow(page, "achievement feedback")
})

test("All Values and Custom Values reflow without document overflow", async ({
  page,
}) => {
  await startAtHub(page)
  await page
    .getByRole("button", { name: "Browse All Values", exact: true })
    .click()
  await expect(
    page.getByRole("heading", { level: 1, name: "All Values" }),
  ).toBeVisible()
  await expectNoDocumentHorizontalOverflow(page, "All Values")

  await page.getByRole("button", { name: "Add value", exact: true }).click()
  await expect(
    page.getByRole("form", { name: "Add Custom Value" }),
  ).toBeVisible()
  await expectNoDocumentHorizontalOverflow(page, "Custom Value builder")
})

test("Menu Controls Settings and reset confirmation reflow without document overflow", async ({
  page,
}) => {
  await startAtHub(page)

  await page.getByRole("button", { name: "Menu", exact: true }).click()
  const menu = page.getByRole("dialog", { name: "Menu" })
  await expect(menu).toBeVisible()
  await expectNoDocumentHorizontalOverflow(page, "Menu")
  await menu.getByRole("button", { name: "Controls", exact: true }).click()

  const controls = page.getByRole("dialog", { name: "Controls" })
  await expect(controls).toBeVisible()
  await expectNoDocumentHorizontalOverflow(page, "Controls")
  await controls
    .getByRole("button", { name: "Close", exact: true })
    .last()
    .click()

  await openMenuDestination(page, "Settings")
  await expect(
    page.getByRole("heading", { level: 1, name: "Settings" }),
  ).toBeVisible()
  await expectNoDocumentHorizontalOverflow(page, "Settings")

  await page.getByRole("button", { name: "Reset Levels & Experience" }).click()
  await expect(
    page.getByRole("heading", { name: "Reset Levels & Experience?" }),
  ).toBeVisible()
  await expectNoDocumentHorizontalOverflow(
    page,
    "Reset Levels & Experience confirmation",
  )
})

test("Achievements and Import Export reflow without document overflow", async ({
  page,
}) => {
  await startAtHub(page)

  await openMenuDestination(page, "Achievements")
  await expect(
    page.getByRole("heading", { level: 1, name: "Achievements" }),
  ).toBeVisible()
  await expectNoDocumentHorizontalOverflow(page, "Achievements")

  await page.getByRole("button", { name: "Back", exact: true }).click()
  await openMenuDestination(page, "Import & Export")
  await expect(
    page.getByRole("heading", { level: 1, name: "Import & Export" }),
  ).toBeVisible()
  await expectNoDocumentHorizontalOverflow(page, "Import & Export")
})

for (const locale of ["en", "es-MX"] as const) {
  for (const width of [320, 1440]) {
    test(`Import & Export keeps complete actions readable and navigation reachable at ${width}px in ${locale}`, async ({
      page,
    }, testInfo) => {
      const catalog = getLocaleCatalog(locale)
      const copy = catalog.interfaceCopy
      const action = (name: string) =>
        page.getByRole("button", { name, exact: true })
      await page.setViewportSize({ width, height: width === 320 ? 568 : 900 })
      await page.goto(catalog.metadata.webPath)
      await action(catalog.introduction.startAction).click()
      await action(copy.menu.openAction).click()
      await action(copy.portability.screenTitle).click()
      if (width === 320)
        await page.addStyleTag({ content: "html { font-size: 200%; }" })
      await page.evaluate(() => document.fonts.ready)
      const reading = page.getByRole("region", {
        name: copy.portability.screenTitle,
        exact: true,
      })
      const back = action(copy.controlActions.back)
      const menu = action(copy.menu.openAction)
      await expect(back).toBeInViewport({ ratio: 1 })
      await expect(menu).toBeInViewport({ ratio: 1 })
      const navigationBounds = await back.boundingBox()
      for (const name of [
        copy.portability.exportAction,
        copy.portability.chooseBackupAction,
      ]) {
        const control = action(name)
        await control.scrollIntoViewIfNeeded()
        await page.mouse.move(0, 0)
        await expect(control).toBeInViewport({ ratio: 1 })
        const controlSize = await control.evaluate((element) => ({
          width: element.clientWidth,
          contentWidth: element.scrollWidth,
          height: element.getBoundingClientRect().height,
        }))
        expect(controlSize.contentWidth).toBeLessThanOrEqual(controlSize.width)
        expect(
          await reading.evaluate((element) => element.clientHeight),
        ).toBeGreaterThan(controlSize.height)
        expect(await back.boundingBox()).toEqual(navigationBounds)
      }
      await reading.evaluate((element) => {
        element.scrollTop = element.scrollHeight
      })
      await expect(back).toBeInViewport({ ratio: 1 })
      expect(await back.boundingBox()).toEqual(navigationBounds)
      await expectNoDocumentHorizontalOverflow(page, "Import & Export")
      await action(copy.portability.exportAction).scrollIntoViewIfNeeded()
      await page.screenshot({
        path: testInfo.outputPath("data-action-led-reflow.png"),
      })
      await back.click()
      await expect(action(catalog.hub.battle)).toBeVisible()
    })
  }
}
