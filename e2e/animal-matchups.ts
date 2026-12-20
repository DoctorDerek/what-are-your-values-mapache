import type { Page } from "@playwright/test"
import { CHARACTER_ART_ROOT } from "#game/data/src/CharacterArtDelivery"

export const bunnyAndHedgehogSeed = "00000000-0000-4000-8000-000000000073"
export const tallGoldMedalSeed = "00000000-0000-4000-8000-000000000019"

export async function prepareSeededMatchups(page: Page, seed: string) {
  await page.addInitScript((seed) => {
    Object.defineProperty(crypto, "randomUUID", { value: () => seed })
  }, seed)
}

export async function openBattleWithUnavailablePack(
  page: Page,
  seed: string,
  options?: { times: number },
) {
  await prepareSeededMatchups(page, seed)
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.route(
    `**${CHARACTER_ART_ROOT}*.pack`,
    (route) => route.abort(),
    options,
  )
  const failedPack = page.waitForEvent("requestfailed", (request) =>
    request.url().includes(CHARACTER_ART_ROOT),
  )
  await page.goto("/", { waitUntil: "commit" })
  await page.getByRole("button", { name: "Start", exact: true }).click()
  await failedPack
  await page.getByRole("button", { name: "Battle", exact: true }).click()
  return page.getByRole("main", { name: "Value battle" })
}
