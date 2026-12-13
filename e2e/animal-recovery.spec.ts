import { expect } from "@playwright/test"
import { CHARACTER_ART_ROOT } from "#game/data/src/CharacterArtDelivery"
import {
  bunnyAndHedgehogSeed,
  openBattleWithUnavailablePack,
} from "./animal-matchups"
import { test } from "./fixtures"
import reconnectBattle from "./reconnect-battle"

test.use({ serviceWorkers: "block" })

test("a missed character pack recovers both animals in the same battle on reconnect", async ({
  context,
  page,
}) => {
  const acquisitions: string[] = []
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname
    if (path.startsWith(CHARACTER_ART_ROOT)) acquisitions.push(path)
  })
  const battle = await openBattleWithUnavailablePack(
    page,
    bunnyAndHedgehogSeed,
    { times: 1 },
  )
  const placeholders = battle.locator("[data-placeholder-playback]")
  await expect(placeholders).toHaveCount(2)
  await context.setOffline(true)
  await page
    .getByRole("button", { name: /^Choose / })
    .first()
    .click()
  await expect(
    page.getByRole("button", { name: "Undo", exact: true }),
  ).toBeEnabled()
  await expect(placeholders).toHaveCount(2)
  expect(acquisitions).toHaveLength(1)
  const [pack] = acquisitions

  await reconnectBattle(page)
  expect(acquisitions).toEqual([pack, pack])
})
