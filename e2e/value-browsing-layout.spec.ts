import { expect } from "@playwright/test"
import { CANONICAL_VALUES } from "#game/data/src/CanonicalValues"
import { getLocaleCatalog } from "#game/data/src/LocalizationCatalog"
import { getValueDisplayDefinition } from "#game/data/src/Value"
import { test } from "./fixtures"
import { getRenderedTextLines } from "./visible-text-bounds"

test.use({
  serviceWorkers: "block",
  contextOptions: { reducedMotion: "reduce" },
})

function measureCatalogCard(row: Element) {
  const bounds = (target: Element | Range) => {
    const { left, right, top, bottom, width, height } =
      target.getBoundingClientRect()
    return { left, right, top, bottom, width, height }
  }
  const art = row.querySelector("[data-value-presentation]")
  const bar = row.querySelector('[role="progressbar"]')!
  const level = bar.previousElementSibling!
  const levelText = document.createRange()
  levelText.selectNodeContents(level)
  return {
    row: bounds(row),
    name: bounds(row.querySelector("h3")!),
    art: art && bounds(art),
    box: bounds(bar.parentElement!),
    level: bounds(level),
    levelText: bounds(levelText),
    bar: bounds(bar),
    xp: bounds(bar.nextElementSibling!),
    definition: bounds(row.querySelector("p")!),
    overflow: row.scrollWidth - row.clientWidth,
  }
}

for (const locale of ["en", "es-MX"] as const) {
  const copy = getLocaleCatalog(locale)
  for (const width of [390, 1280]) {
    test(`${locale} value browsing keeps approved placement and Menu continuity at ${width}px`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize({ width, height: width === 390 ? 740 : 900 })
      await page.goto(copy.metadata.webPath)
      await page
        .getByRole("button", {
          name: copy.introduction.startAction,
          exact: true,
        })
        .click()
      await page.evaluate(() => document.fonts.ready.then(() => undefined))
      const homeRow = page.locator("[data-value-row]").first()
      await expect(
        homeRow.getByText(copy.hub.level(1), { exact: true }),
      ).toBeVisible()
      const homePlacement = await homeRow.evaluate((row) => {
        const name = row.querySelector("h3")!
        const level = name.parentElement!.querySelector("p")!
        return {
          name: name.getBoundingClientRect().toJSON(),
          level: level.getBoundingClientRect().toJSON(),
        }
      })
      expect(homePlacement.level.left).toBeGreaterThan(homePlacement.name.left)
      await page.screenshot({
        path: testInfo.outputPath(`${locale}-${width}-home.png`),
      })
      await page
        .getByRole("button", { name: copy.hub.browse, exact: true })
        .click()
      const search = page.getByRole("searchbox")
      const menu = page.getByRole("button", {
        name: copy.interfaceCopy.menu.openAction,
        exact: true,
      })
      await search.fill("practicality")
      const row = page.locator("[data-value-row]").first()
      await expect(page.locator("[data-value-row]")).toHaveCount(1)
      for (const scale of [1, 2]) {
        await page.evaluate((scale) => {
          document.documentElement.style.fontSize = `${scale * 100}%`
        }, scale)
        await row.scrollIntoViewIfNeeded()
        const geometry = await row.evaluate(measureCatalogCard)
        expect(geometry.overflow).toBeLessThanOrEqual(1)
        if (width === 1280 && scale === 2) {
          expect(geometry.xp.top).toBeGreaterThanOrEqual(geometry.level.bottom)
          expect(geometry.xp.left).toBeGreaterThanOrEqual(geometry.bar.right)
        } else {
          expect(geometry.bar.top).toBeGreaterThanOrEqual(geometry.level.bottom)
          expect(geometry.xp.top).toBeGreaterThanOrEqual(geometry.bar.bottom)
          expect(
            Math.abs(geometry.xp.left - geometry.bar.left),
          ).toBeLessThanOrEqual(1)
        }
        if (width === 390) {
          expect(geometry.name.bottom).toBeLessThanOrEqual(geometry.level.top)
          expect(
            Math.abs(geometry.levelText.left - geometry.bar.left),
          ).toBeLessThanOrEqual(1)
        } else if (scale === 1) {
          expect(geometry.name.right).toBeLessThan(geometry.box.left)
          expect(geometry.name.top).toBeLessThan(geometry.box.bottom)
        }
        await expect(
          page.getByRole("button", {
            name: copy.interfaceCopy.dressingRoom.back,
            exact: true,
          }),
        ).toBeInViewport({ ratio: 1 })
        const titleLines = await page
          .getByRole("heading", {
            name: copy.interfaceCopy.screen.allValues,
            exact: true,
          })
          .evaluate(getRenderedTextLines)
        const titleWords = copy.interfaceCopy.screen.allValues
          .toLocaleLowerCase()
          .split(/\s+/u)
        expect(
          titleWords.every((word) =>
            titleLines.some((line) => line.toLocaleLowerCase().includes(word)),
          ),
        ).toBe(true)
        await row.getByRole("heading").scrollIntoViewIfNeeded()
        await page.screenshot({
          path: testInfo.outputPath(`${locale}-${width}-${scale}x-values.png`),
        })
      }
      await page.evaluate(() => {
        document.documentElement.style.fontSize = "100%"
      })
      await search.fill("a")
      const roster = page.getByRole("region", {
        name: copy.interfaceCopy.screen.values,
        exact: true,
      })
      await roster.evaluate((element) => {
        element.scrollTop = 400
      })
      const previousScroll = await roster.evaluate(
        (element) => element.scrollTop,
      )
      await menu.click()
      const dialog = page.getByRole("dialog")
      await dialog
        .getByRole("button", {
          name: copy.interfaceCopy.menu.closeAction,
          exact: true,
        })
        .click()
      await expect(dialog).toHaveCount(0)
      await expect(search).toHaveValue("a")
      await expect(menu).toBeFocused()
      expect(await roster.evaluate((element) => element.scrollTop)).toBe(
        previousScroll,
      )
      expect(
        await page.evaluate(() => document.scrollingElement!.scrollTop),
      ).toBe(0)
    })
  }

  test(`${locale} keeps names, standings, animals and progress inside the phone cards before and after a battle`, async ({
    page,
  }, testInfo) => {
    test.slow()
    await page.addInitScript(() => {
      Object.defineProperty(crypto, "randomUUID", {
        value: () => "00000000-0000-4000-8000-0000000005dc",
      })
    })
    await page.goto(copy.metadata.webPath)
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true })
    await button(copy.introduction.startAction).click()
    const definitions = Object.fromEntries<string>(
      CANONICAL_VALUES.map((value) => [
        `all-values-row-${value.id}`,
        `“${getValueDisplayDefinition(value, copy.values)}”`,
      ]),
    )
    for (const ranked of [false, true]) {
      if (ranked) {
        await button(copy.hub.battle).click()
        const battle = page.locator("[data-choreography-identity]")
        const first = battle.locator('[data-combatant-side="first"]')
        await expect(first).toHaveAttribute("data-animal-id", "tigerpack")
        await battle.locator('[data-battle-arena-side="first"]').click()
        await expect(
          button(copy.interfaceCopy.controlActions.undo),
        ).toBeEnabled()
        await button(copy.interfaceCopy.controlActions.stop).click()
        await button(copy.interfaceCopy.results.seeValuesAction).click()
      }
      await button(copy.hub.browse).click()
      const rows = page.locator("[data-value-row]")
      await expect(rows).toHaveCount(CANONICAL_VALUES.length)
      for (const [width, scale] of [
        [320, 1],
        [390, 1],
        [320, 2],
      ] as const) {
        await page.setViewportSize({ width, height: 844 })
        await page.evaluate(
          (size) => {
            document.documentElement.style.fontSize = size
          },
          scale * 100 + "%",
        )
        if (width === 320 && scale === 1) {
          await expect(rows.nth(1)).toBeInViewport({ ratio: 0.999 })
        }
        const clippedOrIncomplete = await rows.evaluateAll(
          (elements, expected) =>
            elements
              .filter((el) => {
                const definition = el.querySelector("p")!
                const text = document.createRange()
                text.selectNodeContents(definition)
                const ink = text.getBoundingClientRect()
                const bounds = definition.getBoundingClientRect()
                const card = el.getBoundingClientRect()
                return (
                  el.scrollWidth > el.clientWidth + 1 ||
                  definition.scrollWidth > definition.clientWidth + 1 ||
                  definition.textContent !== expected[el.id] ||
                  !definition.checkVisibility({
                    opacityProperty: true,
                    visibilityProperty: true,
                  }) ||
                  ink.width === 0 ||
                  ink.left < card.left - 1 ||
                  ink.right > card.right + 1 ||
                  ink.top < bounds.top - 1 ||
                  ink.bottom > bounds.bottom + 1
                )
              })
              .map((el) => el.id),
          definitions,
        )
        expect(clippedOrIncomplete).toEqual([])
        for (const [id, name, expectedRank] of [
          ["fitness", locale === "en" ? "Fitness" : "Condición física", 1],
          ["order", locale === "en" ? "Order" : "Orden", 70],
        ] as const) {
          const row = page.locator(`[id="all-values-row-pvcs-2011:${id}"]`)
          const heading = row.getByRole("heading", { name, exact: true })
          await expect(heading).toBeVisible()
          const level = ranked && id === "fitness" ? 3 : 1
          await expect(
            row.getByText(copy.interfaceCopy.screen.valueLevel(String(level)), {
              exact: true,
            }),
          ).toBeVisible()
          const progress = row.getByRole("progressbar", {
            name: copy.interfaceCopy.screen.xpTowardLevel(String(level + 1)),
            exact: true,
          })
          await expect(progress).toHaveAttribute("aria-valuenow", "0")
          await expect(progress).toHaveAttribute("aria-valuemax", "2")
          await expect(
            row.getByText(copy.interfaceCopy.screen.xpFraction("0", "2"), {
              exact: true,
            }),
          ).toBeVisible()
          const standing = row.getByText("#" + expectedRank, { exact: true })
          await expect(standing).toHaveCount(ranked ? 1 : 0)
          await expect(row.locator('img[src*="gold"]')).toHaveCount(
            ranked && id === "fitness" ? 1 : 0,
          )
          const frame = row.locator("[data-value-presentation]")
          await expect(frame).toHaveAttribute(
            "data-value-presentation",
            "animal",
          )
          const layout = await row.evaluate(measureCatalogCard)
          const art = layout.art!
          expect(layout.name.bottom).toBeLessThanOrEqual(layout.level.top)
          expect(layout.level.bottom).toBeLessThanOrEqual(layout.bar.top)
          expect(layout.bar.bottom).toBeLessThanOrEqual(layout.xp.top)
          expect(layout.definition.top).toBeGreaterThanOrEqual(
            Math.max(art.bottom, layout.xp.bottom),
          )
          for (const bounds of [
            layout.name,
            art,
            layout.level,
            layout.bar,
            layout.xp,
            layout.definition,
          ]) {
            expect(bounds.left).toBeGreaterThanOrEqual(layout.row.left)
            expect(bounds.right).toBeLessThanOrEqual(layout.row.right)
          }
          expect(art.width).toBe(id === "fitness" ? 173 : 80)
          if (scale === 1) {
            expect(art.right).toBeLessThanOrEqual(layout.name.left)
            expect(art.right).toBeLessThanOrEqual(layout.bar.left)
          } else {
            expect(layout.name.top).toBeGreaterThanOrEqual(art.bottom)
          }
          if (ranked) {
            const rect = await standing.boundingBox()
            expect(rect!.y).toBeGreaterThanOrEqual(layout.name.bottom)
            expect(rect!.y + rect!.height).toBeLessThanOrEqual(layout.bar.top)
            if (scale === 1) expect(rect!.x).toBeGreaterThanOrEqual(art.right)
          }
          await heading.scrollIntoViewIfNeeded()
          await expect(heading).toBeInViewport()
          const definition = row.locator("p")
          await definition.scrollIntoViewIfNeeded()
          await expect(definition).toBeInViewport()
          await page.setViewportSize({
            width,
            height: 844 + Math.ceil(2 * layout.row.height),
          })
          await row.evaluate((element) =>
            element.scrollIntoView({ block: "center" }),
          )
          await expect(row).toBeInViewport({ ratio: 0.999 })
          expect((await row.boundingBox())!.height).toBeCloseTo(
            layout.row.height,
            2,
          )
          await row.screenshot({
            path: testInfo.outputPath(
              `${locale}-${width}-${scale}x-${ranked ? "ranked" : "unranked"}-${id}.png`,
            ),
            animations: "disabled",
          })
          await page.setViewportSize({ width, height: 844 })
        }
      }
      await page.evaluate(() => {
        document.documentElement.style.fontSize = "100%"
      })
      await button(copy.interfaceCopy.dressingRoom.back).click()
    }
  })

  test(`${locale} keeps roster scrolling and search focus through value matching and preview`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(copy.metadata.webPath)
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true })
    await button(copy.introduction.startAction).click()
    const roster = page.getByRole("region", {
      name: copy.hub.unrankedList,
      exact: true,
    })
    await roster.focus()
    await page.keyboard.press("ArrowDown")
    await expect
      .poll(() => roster.evaluate((el) => el.scrollTop))
      .toBeGreaterThan(0)
    await page.keyboard.press("Tab")
    await expect(button(copy.hub.add)).toBeFocused()
    await button(copy.hub.add).click()
    const valueName = locale === "en" ? "Fitness" : "Condición física"
    await page
      .getByRole("textbox", {
        name: copy.interfaceCopy.customValues.name,
        exact: true,
      })
      .fill(valueName)
    const matches = page.getByRole("region", {
      name: copy.interfaceCopy.screen.matchingValues,
      exact: true,
    })
    await expect(
      matches.getByRole("heading", { name: valueName }),
    ).toBeVisible()
    await expect(matches.getByRole("button")).toHaveCount(0)
    await button(copy.interfaceCopy.dressingRoom.back).click()
    await page
      .getByRole("dialog")
      .getByRole("button", {
        name: copy.interfaceCopy.dressingRoom.discard,
        exact: true,
      })
      .click()
    await button(copy.hub.browse).click()
    const row = page.locator('[id="all-values-row-pvcs-2011:fitness"]')
    const search = page.getByRole("searchbox")
    const query = locale === "en" ? "fitness" : "física"
    await search.click()
    await search.pressSequentially(query)
    await expect(search).toHaveValue(query)
    await expect(search).toBeFocused()
    await row.getByRole("heading", { name: valueName }).click()
    await expect(search).toBeFocused()
    await search.press("Backspace")
    await expect(search).toHaveValue(query.slice(0, -1))
    await search.fill("")
    await expect(page.locator("[data-value-row]")).toHaveCount(103)
    await expect(search).toBeFocused()
  })
}
