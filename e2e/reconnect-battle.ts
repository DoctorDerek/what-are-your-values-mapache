import { expect, type Page } from "@playwright/test"

export default async function reconnectBattle(page: Page) {
  const undo = page.getByRole("button", { name: "Undo", exact: true })
  const choices = page.getByRole("button", { name: /^Choose / })
  await expect(undo).toBeEnabled()
  await expect(choices).toHaveCount(2)
  const first = choices.first()
  await expect(first).toBeEnabled()
  await first.focus()
  const pair = () =>
    choices.evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute("aria-label")),
    )
  const before = await pair()
  const documentStart = await page.evaluate(() => performance.timeOrigin)

  await page.context().setOffline(false)
  for (const side of ["first", "second"]) {
    const animal = page.locator(
      `[data-combatant-side="${side}"] [data-battle-active-clip="true"] img`,
    )
    await expect(animal).toBeVisible()
    await animal.evaluate((image: HTMLImageElement) => image.decode())
  }
  await expect(page.locator("[data-placeholder-playback]")).toHaveCount(0)
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentStart)
  expect(await pair()).toEqual(before)
  await expect(first).toBeFocused()
  await expect(choices.last()).toBeEnabled()
  await expect(undo).toBeEnabled()
}
