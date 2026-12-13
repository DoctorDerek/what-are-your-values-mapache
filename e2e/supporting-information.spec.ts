import { expect, type Locator, type Page } from "@playwright/test"
import {
  INFORMATION_PANEL_IDS,
  type InformationPanelId,
} from "#game/data/src/InformationPanels"
import { SHIPPED_LOCALES } from "#game/data/src/LocaleRegistry"
import { getLocaleCatalog } from "#game/data/src/LocalizationCatalog"
import { test } from "./fixtures"

test.use({ screenshot: "only-on-failure" })

async function expectReadableRegion(region: Locator) {
  const dimensions = await region.evaluate((element) => ({
    width: element.clientWidth,
    contentWidth: element.scrollWidth,
    height: element.clientHeight,
  }))
  expect(dimensions.contentWidth).toBeLessThanOrEqual(dimensions.width + 1)
  expect(dimensions.height).toBeGreaterThan(80)
}

async function scrollWithPinnedAction(region: Locator, action: Locator) {
  await expect(action).toBeInViewport({ ratio: 1 })
  const bounds = await action.boundingBox()
  await region.evaluate((element) => {
    element.scrollTop = element.scrollHeight
  })
  await expect(action).toBeInViewport({ ratio: 1 })
  expect(await action.boundingBox()).toEqual(bounds)
}

async function expectNoPageOverflow(page: Page) {
  const dimensions = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    contentWidth: document.documentElement.scrollWidth,
  }))
  expect(dimensions.contentWidth).toBeLessThanOrEqual(dimensions.width)
}

async function expectReadableAtBothSizes(
  reading: Locator,
  action: Locator,
  finalContent: Locator,
) {
  const page = reading.page()
  const root = page.locator("html")
  const initialSize = await root.evaluate((element) =>
    parseFloat(getComputedStyle(element).fontSize),
  )
  for (const scale of [100, 200]) {
    await test.step(`${scale}% text`, async () => {
      const scaling =
        scale === 200
          ? await page.addStyleTag({
              content: `html { font-size: ${scale}%; }`,
            })
          : null
      try {
        await expect(root).toHaveCSS(
          "font-size",
          `${(initialSize * scale) / 100}px`,
        )
        await reading.evaluate((element) => {
          element.scrollTop = 0
        })
        await page.mouse.move(0, 0)
        await expectReadableRegion(reading)
        await expectNoPageOverflow(page)
        await scrollWithPinnedAction(reading, action)
        await finalContent.scrollIntoViewIfNeeded()
        await expect(finalContent).toBeInViewport()
        await expect(action).toBeInViewport({ ratio: 1 })
      } finally {
        await scaling?.evaluate((style) => style.parentNode?.removeChild(style))
      }
    })
  }
  await expect(root).toHaveCSS("font-size", `${initialSize}px`)
}

async function expectMenuRestored(menu: Locator) {
  const page = menu.page()
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await expect(menu).toBeFocused()
  expect(await page.pageErrors()).toEqual([])
}

for (const locale of SHIPPED_LOCALES) {
  const catalog = getLocaleCatalog(locale)
  const copy = catalog.interfaceCopy

  async function openDestination(
    page: Page,
    id: InformationPanelId | "achievements",
  ) {
    const destination = copy.menuDestinations.find((item) => item.id === id)
    if (!destination)
      throw new Error(`Missing ${locale} menu destination ${id}`)
    const menu = page.getByRole("button", {
      name: copy.menu.openAction,
      exact: true,
    })
    await menu.click()
    await page
      .getByRole("button", { name: destination.label, exact: true })
      .click()
    return menu
  }

  for (const width of [320, 390, 1440]) {
    test.describe(`${locale} at ${width}px`, () => {
      test.use({ viewport: { width, height: width === 320 ? 540 : 900 } })

      test.beforeEach(async ({ page }) => {
        await page.goto(catalog.metadata.webPath, { waitUntil: "commit" })
        await page
          .getByRole("button", {
            name: catalog.introduction.startAction,
            exact: true,
          })
          .click()
        await page.evaluate(() => document.fonts.ready)
      })

      test("information panels stay readable and dismissible", async ({
        page,
      }) => {
        for (const id of INFORMATION_PANEL_IDS) {
          await test.step(id, async () => {
            const menu = await openDestination(page, id)
            const panel = copy.information[id]
            const dialog = page.getByRole("dialog", {
              name: panel.title,
              exact: true,
            })
            await expect(dialog).toBeVisible()
            const reading = dialog.getByTestId("information-panel-body")
            const action = dialog.getByRole("button", {
              name: panel.primaryActionLabel,
              exact: true,
            })
            await expectReadableAtBothSizes(
              reading,
              action,
              reading.locator("p").last(),
            )
            await action.click()
            await expectMenuRestored(menu)
            if (id === "introduction") {
              await openDestination(page, id)
              await expect(dialog).toBeVisible()
              await page.keyboard.press("Escape")
              await expectMenuRestored(menu)
            }
          })
        }
      })

      test("achievements stay readable and dismissible", async ({ page }) => {
        const menu = await openDestination(page, "achievements")
        const surface = page.getByRole("main")
        const items = surface.getByRole("listitem")
        const back = surface.getByRole("button", {
          name: copy.controlActions.back,
          exact: true,
        })
        await expect(surface).toBeVisible()
        await expect(items).toHaveCount(40)
        await expect(items.first().getByRole("heading")).toBeInViewport({
          ratio: 1,
        })
        await expect(surface.getByRole("button")).toHaveCount(1)
        await expectReadableAtBothSizes(
          surface.locator("[data-controller-scroll]"),
          back,
          items.last().getByRole("heading"),
        )
        await back.click()
        await expectMenuRestored(menu)
      })
    })
  }
}
