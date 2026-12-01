import { expect, type Locator, type Page, type Route } from "@playwright/test"
import { CHARACTER_ART_ROOT } from "#game/data/src/CharacterArtDelivery"
import { getLocaleCatalog } from "#game/data/src/LocalizationCatalog"
import { installCharacterDecodeControl } from "./character-art-decoding"
import { test } from "./fixtures"
import { installVisibleTextBounds } from "./visible-text-bounds"

test.use({ serviceWorkers: "block" })

const bunnyAndHedgehogSeed = "00000000-0000-4000-8000-000000000073"

test.beforeEach(async ({ page }) => {
  await page.addInitScript(installVisibleTextBounds)
})

async function prepareSeededMatchups(page: Page, seed: string) {
  await page.addInitScript((seed) => {
    Object.defineProperty(crypto, "randomUUID", { value: () => seed })
  }, seed)
}

test("defers distant roster art and prepares animals when scrolling reaches them", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await prepareSeededMatchups(page, "00000000-0000-4000-8000-00000000046e")
  const artRequests: string[] = []
  page.on("request", (request) => {
    if (
      request.url().includes(CHARACTER_ART_ROOT) ||
      /_strip\d+\..+\.png/.test(request.url())
    )
      artRequests.push(request.url())
  })
  await page.goto("/", { waitUntil: "networkidle" })
  await page.getByRole("button", { name: "Start", exact: true }).click()
  await page
    .getByRole("button", { name: "Browse All Values", exact: true })
    .click()
  const rows = page.locator("li[data-value-row]")
  await expect(rows).toHaveCount(103)
  await expect(
    rows.first().locator('[data-hub-active-clip="true"] [data-playback-ready]'),
  ).toHaveAttribute("data-playback-ready", "true")
  const distantRow = rows.filter({
    has: page.getByRole("heading", { name: "Wealth", exact: true }),
  })
  await expect(distantRow.locator("[data-hub-active-clip]")).toHaveCount(0)
  const beforeScroll = await rows
    .locator("img[data-clip]")
    .evaluateAll((images) =>
      images.map((image) => image.getAttribute("data-clip")),
    )
  await distantRow.scrollIntoViewIfNeeded()
  await expect(
    distantRow.locator('[data-hub-active-clip="true"] [data-playback-ready]'),
  ).toHaveAttribute("data-playback-ready", "true")
  await distantRow.hover()
  await expect
    .poll(() =>
      distantRow
        .locator("img")
        .evaluateAll((images: HTMLImageElement[]) =>
          images.every((image) => image.complete && image.naturalWidth > 0),
        ),
    )
    .toBe(true)
  await expect(
    distantRow.locator('[data-hub-active-clip="true"]'),
  ).toBeVisible()
  const loaded = await distantRow
    .locator("img")
    .evaluateAll((images: HTMLImageElement[]) =>
      images.map((image) => image.dataset.clip),
    )
  expect(loaded.length).toBeGreaterThan(0)
  expect(loaded.some((path) => path && !beforeScroll.includes(path))).toBe(true)
  expect(artRequests).toHaveLength(1)
  expect(artRequests[0]).toContain(CHARACTER_ART_ROOT)
})

test("prepares before Battle and retains real animals while the next pair loads", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: "reduce" })
  const heldRoutes: Route[] = []
  await page.addInitScript(installCharacterDecodeControl)
  let releaseAll = false
  await page.route(`**${CHARACTER_ART_ROOT}*.pack`, (route) => {
    if (releaseAll) return route.continue()
    heldRoutes.push(route)
  })
  try {
    await page.goto("/", { waitUntil: "domcontentloaded" })
    await page.getByRole("button", { name: "Start", exact: true }).waitFor()
    await expect.poll(() => heldRoutes.length).toBeGreaterThan(0)
    await page.getByRole("button", { name: "Start", exact: true }).click()
    await page.getByRole("button", { name: "Battle", exact: true }).click()
    const preparing = page.getByRole("button", {
      name: "Preparing battle. Press to cancel.",
    })
    await expect(preparing).toBeVisible()
    const battle = page.getByRole("main", { name: "Value battle" })
    await expect(battle).toHaveCount(0)
    await preparing.click()
    releaseAll = true
    await Promise.all(heldRoutes.splice(0).map((route) => route.continue()))
    const preparedStrips = page.locator("div[hidden] img[data-clip]")
    await expect(preparedStrips.first()).toBeAttached()
    await preparedStrips.evaluateAll(async (images: HTMLImageElement[]) => {
      await Promise.all(images.map((image) => image.decode()))
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => resolve()),
      )
    })
    const startBattle = page.getByRole("button", {
      name: "Battle",
      exact: true,
    })
    await expect(startBattle).toHaveAttribute("aria-busy", "false")
    await expect(battle).toHaveCount(0)
    await startBattle.click()
    const stage = battle.locator("[data-choreography-identity]")
    await expect(stage).toHaveAttribute("data-battle-stage-mode", "licensed")
    await expect(
      battle.locator('[data-battle-active-clip="true"]'),
    ).toHaveCount(2)
    await expect(battle.locator("[data-placeholder-playback]")).toHaveCount(0)
    await page.reload({ waitUntil: "domcontentloaded" })
    await page.getByRole("button", { name: "Battle", exact: true }).click()
    await expect(stage).toHaveAttribute("data-battle-stage-mode", "licensed")
    await expect(
      battle.locator('[data-battle-active-clip="true"]'),
    ).toHaveCount(2)
    const identity = await stage.getAttribute("data-choreography-identity")
    const initialImageCount = await battle.locator("img").count()
    const retainedImage = await battle
      .locator('[data-battle-active-clip="true"] img')
      .first()
      .elementHandle()
    if (!retainedImage) throw new Error("Expected a real loaded animal")
    await page.evaluate(() => {
      window.characterDecode.hold = true
    })
    await battle
      .getByRole("button", { name: /^Choose / })
      .first()
      .click()
    await expect
      .poll(() => page.evaluate(() => window.characterDecode.pending))
      .toBeGreaterThan(0)
    await expect(stage).toHaveAttribute("data-choreography-identity", identity!)
    await expect(
      battle.locator('[data-battle-active-clip="true"]'),
    ).toHaveCount(2)
    await expect(battle.locator("[data-placeholder-playback]")).toHaveCount(0)
    await expect(battle.locator("img")).toHaveCount(initialImageCount)
    expect(
      await retainedImage.evaluate(
        (image) =>
          image instanceof HTMLImageElement &&
          image.isConnected &&
          image.complete &&
          image.naturalWidth > 0,
      ),
    ).toBe(true)
    await expect(battle.getByRole("button", { name: /^Undo/ })).toBeDisabled()
    await expect(battle.getByRole("button", { name: /^Redo/ })).toBeDisabled()
    await expect(battle.getByRole("button", { name: /^Stop/ })).toBeEnabled()
    await battle.getByRole("button", { name: /^Menu/ }).click()
    const menu = page.getByRole("dialog", { name: "Menu", exact: true })
    await expect(menu).toBeVisible()
    await menu
      .getByRole("button", { name: "Resume Battle", exact: true })
      .click()
    await expect(menu).not.toBeVisible()
    await expect(stage).toHaveAttribute("data-choreography-identity", identity!)
    await expect(battle.locator("[data-placeholder-playback]")).toHaveCount(0)
    await page.evaluate(() => window.characterDecode.release())
    await expect(stage).not.toHaveAttribute(
      "data-choreography-identity",
      identity!,
    )
    await expect(stage).toHaveAttribute(
      "data-battle-stage-state",
      "awaiting-input",
    )
    await expect(
      battle.locator('[data-battle-active-clip="true"]'),
    ).toHaveCount(2)
    await expect(battle.locator("[data-placeholder-playback]")).toHaveCount(0)
  } finally {
    releaseAll = true
    await Promise.all(heldRoutes.splice(0).map((route) => route.continue()))
  }
})

async function openBattleWithUnavailablePack(page: Page, seed: string) {
  await prepareSeededMatchups(page, seed)
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.route(`**${CHARACTER_ART_ROOT}*.pack`, (route) => route.abort())
  const failedPack = page.waitForEvent("requestfailed", (request) =>
    request.url().includes(CHARACTER_ART_ROOT),
  )
  await page.goto("/", { waitUntil: "commit" })
  await page.getByRole("button", { name: "Start", exact: true }).click()
  await failedPack
  await page.getByRole("button", { name: "Battle", exact: true }).click()
  return page.getByRole("main", { name: "Value battle" })
}

test("failed battle art keeps the embedded raccoon visible beside a fallback", async ({
  page,
}) => {
  const battle = await openBattleWithUnavailablePack(
    page,
    "00000000-0000-4000-8000-000000000009",
  )
  const raccoon = battle.locator(
    '[data-animal-id="raccoonpack"] [data-battle-active-clip="true"] img',
  )
  await expect(raccoon).toBeVisible()
  await expect
    .poll(() =>
      raccoon.evaluate(
        (image: HTMLImageElement) =>
          image.complete &&
          image.naturalWidth > 0 &&
          image.currentSrc.startsWith("data:image/"),
      ),
    )
    .toBe(true)
  await expect(
    battle.locator('[data-animal-id="cranepack"] [data-placeholder-playback]'),
  ).toBeVisible()
})

test("failed battle art falls back and preserves one choice after reopening", async ({
  page,
}, testInfo) => {
  const copy = getLocaleCatalog("en").interfaceCopy
  const battle = await openBattleWithUnavailablePack(page, bunnyAndHedgehogSeed)
  for (const animalId of ["bunnypack", "lilhedgehog"])
    await expect(
      battle.locator(
        `[data-animal-id="${animalId}"] [data-placeholder-playback]`,
      ),
    ).toBeVisible()
  await battle
    .getByRole("button", { name: /^Choose / })
    .first()
    .click()
  await expect(battle.getByRole("button", { name: /^Undo/ })).toBeEnabled()

  await page.reload()
  await page
    .getByRole("button", { name: copy.menu.openAction, exact: true })
    .click()
  await page
    .getByRole("button", { name: copy.portability.screenTitle, exact: true })
    .click()
  const downloaded = page.waitForEvent("download")
  await page
    .getByRole("button", { name: copy.portability.exportAction, exact: true })
    .click()
  const backup = testInfo.outputPath("exported-backup.json")
  await (await downloaded).saveAs(backup)
  await page
    .getByLabel(copy.screen.chooseBackup, { exact: true })
    .setInputFiles(backup)
  const preview = page.getByRole("region", {
    name: copy.portability.importPreviewTitle,
  })
  const count = preview
    .locator("dt")
    .filter({ hasText: copy.portability.preview.totalComparisons })
  await expect(count.locator("+ dd")).toHaveText("1")
})

interface CompletedAnimalClip {
  choreographyIdentity: string | null
  cue: string | null
  side: string | null
  role: string | null
  source: string
  isLoaded: boolean
  terminalOffset: number
  finalFrameOffset: number
  frameWidth: number
  stripWidth: number
}

interface AnimalStrikeGeometry {
  choreographyIdentity: string | null
  originDistance: number
  contactDistance: number
  expectedContactDistance: number
  baselineDifference: number
  overlapsText: boolean
}

interface AnimalPaintAudit {
  cachedPlaceholderFrames: number
  imageLayoutChanges: number
  sampledFrames: number
  isRunning: boolean
}

declare global {
  interface Window {
    completedAnimalClips: CompletedAnimalClip[]
    animalStrikes: AnimalStrikeGeometry[]
    animalPaintAudit: AnimalPaintAudit
  }
}

test("cached matchup changes preserve animal pixels without layout-position jumps", async ({
  page,
}) => {
  await prepareSeededMatchups(page, "6c0ed74d-4731-407f-b626-cc574cd56b37")
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: "Start", exact: true }).click()
  await page.getByRole("button", { name: "Battle", exact: true }).click()
  const battle = page.getByRole("main", { name: "Value battle" })
  const stage = battle.locator("[data-choreography-identity]")
  await expect(stage).toHaveAttribute("data-battle-stage-mode", "licensed")
  await battle
    .getByRole("button", { name: "Battle animation speed 3×" })
    .click()
  const initialIdentity = await stage.getAttribute("data-choreography-identity")
  if (!initialIdentity) throw new Error("Initial battle identity is missing")
  const waitForLoadedImages = async () => {
    await expect
      .poll(() =>
        battle
          .locator("img")
          .evaluateAll(
            (images: HTMLImageElement[]) =>
              images.length > 0 &&
              images.every((image) => image.complete && image.naturalWidth > 0),
          ),
      )
      .toBe(true)
  }
  await waitForLoadedImages()
  await page.evaluate(() => {
    window.animalPaintAudit = {
      cachedPlaceholderFrames: 0,
      imageLayoutChanges: 0,
      sampledFrames: 0,
      isRunning: true,
    }
    const previousImagePositions = new WeakMap<HTMLImageElement, string>()
    const sample = () => {
      if (!window.animalPaintAudit.isRunning) return
      window.animalPaintAudit.sampledFrames += 1
      for (const animal of document.querySelectorAll("[data-combatant-side]")) {
        const images = [...animal.querySelectorAll("img")]
        if (
          images.length > 0 &&
          images.every((image) => image.complete && image.naturalWidth > 0) &&
          animal.querySelector("[data-placeholder-playback]")
        ) {
          window.animalPaintAudit.cachedPlaceholderFrames += 1
        }
        for (const image of images) {
          const left = getComputedStyle(image).left
          const previous = previousImagePositions.get(image)
          if (previous !== undefined && previous !== left)
            window.animalPaintAudit.imageLayoutChanges += 1
          previousImagePositions.set(image, left)
        }
      }
      requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  })
  try {
    await battle
      .getByRole("button", { name: /^Choose / })
      .first()
      .click()
    await expect(stage).not.toHaveAttribute(
      "data-choreography-identity",
      initialIdentity,
    )
    await expect(stage).toHaveAttribute(
      "data-battle-stage-state",
      "awaiting-input",
    )
    await waitForLoadedImages()
    const nextIdentity = await stage.getAttribute("data-choreography-identity")
    if (!nextIdentity) throw new Error("Next battle identity is missing")
    for (let replay = 0; replay < 3; replay += 1) {
      await battle.getByRole("button", { name: /^Undo/ }).click()
      await expect(stage).toHaveAttribute(
        "data-choreography-identity",
        initialIdentity,
      )
      await waitForLoadedImages()
      await battle.getByRole("button", { name: /^Redo/ }).click()
      await expect(stage).toHaveAttribute(
        "data-choreography-identity",
        nextIdentity,
      )
      await waitForLoadedImages()
    }
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    )
    const audit = await page.evaluate(() => window.animalPaintAudit)
    expect(audit.sampledFrames).toBeGreaterThan(0)
    expect(audit.cachedPlaceholderFrames).toBe(0)
    expect(audit.imageLayoutChanges).toBe(0)
    for (const side of ["first", "second"]) {
      await expect(
        battle.locator(
          `[data-combatant-side="${side}"] [data-battle-active-clip="true"] img`,
        ),
      ).toBeVisible()
    }
  } finally {
    await page.evaluate(() => {
      window.animalPaintAudit.isRunning = false
    })
  }
})

for (const { animalId, seed } of [
  {
    animalId: "mousepack/mouse02_brown",
    seed: "00000000-0000-4000-8000-000000000077",
  },
  {
    animalId: "bunnypack",
    seed: bunnyAndHedgehogSeed,
  },
]) {
  test(`${animalId} completes equal-duration windup and contact segments`, async ({
    page,
  }) => {
    await prepareSeededMatchups(page, seed)
    await page.goto("/")
    await page.getByRole("button", { name: "Start", exact: true }).click()
    await page.getByRole("button", { name: "Battle", exact: true }).click()
    const stage = page.locator("[data-choreography-identity]")
    await expect(
      stage.locator('[data-combatant-side="first"]'),
    ).toHaveAttribute("data-animal-id", animalId)
    const identity = await stage.getAttribute("data-choreography-identity")
    await page
      .getByRole("button", { name: /^Choose / })
      .first()
      .click()
    await expect(stage).not.toHaveAttribute(
      "data-choreography-identity",
      identity!,
    )
    await expect(stage).toHaveAttribute(
      "data-battle-stage-state",
      "awaiting-input",
    )
    await expect(stage.locator('[data-battle-active-clip="true"]')).toHaveCount(
      2,
    )
  })
}

async function expectRenderedCombatant(
  combatant: Locator,
  mode: string | null,
  shouldReduceMotion: boolean,
) {
  const animatedElement =
    mode === "licensed"
      ? combatant.locator('[data-battle-active-clip="true"] img')
      : combatant.locator("[data-placeholder-playback]")

  await expect(animatedElement).toBeVisible()
  if (mode === "licensed") {
    await expect(animatedElement).toHaveCSS("image-rendering", "pixelated")
    await expect(animatedElement.locator("..")).toHaveCSS("overflow", "hidden")
    await expect
      .poll(() =>
        animatedElement.evaluate(
          (image: HTMLImageElement) => image.complete && image.naturalWidth > 0,
        ),
      )
      .toBe(true)
    await expect
      .poll(() =>
        animatedElement.evaluate((image: HTMLImageElement) => ({
          horizontalScale:
            image.getBoundingClientRect().width / image.naturalWidth,
          verticalScale:
            image.getBoundingClientRect().height / image.naturalHeight,
        })),
      )
      .toEqual({ horizontalScale: 3, verticalScale: 3 })
  }

  if (shouldReduceMotion) {
    await expect(animatedElement).toHaveCSS("animation-name", "none")
    return
  }

  await expect
    .poll(() =>
      animatedElement.evaluate((element) =>
        element
          .getAnimations()
          .some((animation) => animation.playState === "running"),
      ),
    )
    .toBe(true)
  const firstFrame = await animatedElement.evaluate((element) => ({
    source: element.getAttribute("src"),
    transform: getComputedStyle(element).transform,
  }))
  await expect
    .poll(() =>
      animatedElement.evaluate((element) => ({
        source: element.getAttribute("src"),
        transform: getComputedStyle(element).transform,
      })),
    )
    .not.toEqual(firstFrame)
}

test("the Zoo of War holds both animals through a committed battle", async ({
  page,
}) => {
  await prepareSeededMatchups(page, bunnyAndHedgehogSeed)
  await page.addInitScript(() => {
    window.completedAnimalClips = []
    window.animalStrikes = []
    document.addEventListener(
      "animationstart",
      (event) => {
        const image = event.target
        if (
          !(image instanceof HTMLImageElement) ||
          image
            .closest("[data-battle-role]")
            ?.getAttribute("data-battle-role") !== "attack" ||
          image
            .closest("[data-battle-cue]")
            ?.getAttribute("data-battle-cue") !== "strike"
        )
          return
        const stage = image.closest("[data-choreography-identity]")
        const anchor = image.closest("[data-combatant-side]")
        const traveler = image.closest("[data-combatant-traveler]")
        const defender = stage?.querySelector(
          `[data-combatant-side="${anchor?.getAttribute("data-combatant-side") === "first" ? "second" : "first"}"]`,
        )
        if (!stage || !anchor || !traveler || !defender) return
        const origin = anchor.getBoundingClientRect()
        const current = traveler.getBoundingClientRect()
        const target = defender.getBoundingClientRect()
        const distance = (rectangle: DOMRect) =>
          Math.hypot(
            rectangle.x + rectangle.width / 2 - target.x - target.width / 2,
            rectangle.y + rectangle.height / 2 - target.y - target.height / 2,
          )
        window.animalStrikes.push({
          choreographyIdentity: stage.getAttribute(
            "data-choreography-identity",
          ),
          originDistance: distance(origin),
          contactDistance: distance(current),
          expectedContactDistance: (current.width * 3) / 4,
          baselineDifference: Math.abs(current.bottom - target.bottom),
          overlapsText: [...stage.querySelectorAll("h2, p")].some((text) => {
            const bounds = window.getVisibleTextBounds(text)
            return (
              bounds.left < bounds.right &&
              bounds.top < bounds.bottom &&
              current.left < bounds.right &&
              current.right > bounds.left &&
              current.top < bounds.bottom &&
              current.bottom > bounds.top
            )
          }),
        })
      },
      true,
    )
    document.addEventListener(
      "animationend",
      (event) => {
        const image = event.target
        if (
          !(image instanceof HTMLImageElement) ||
          event.animationName !== "advance-seething-swarm-strip" ||
          !image.closest(
            '[data-battle-active-clip="true"] [data-playback-mode="one-shot"]',
          )
        )
          return
        const stage = image.closest("[data-choreography-identity]")
        if (!stage) return
        const style = getComputedStyle(image)
        window.completedAnimalClips.push({
          choreographyIdentity: stage.getAttribute(
            "data-choreography-identity",
          ),
          cue:
            image
              .closest("[data-battle-cue]")
              ?.getAttribute("data-battle-cue") ?? null,
          side:
            image
              .closest("[data-combatant-side]")
              ?.getAttribute("data-combatant-side") ?? null,
          role:
            image
              .closest("[data-battle-role]")
              ?.getAttribute("data-battle-role") ?? null,
          source: image.currentSrc,
          isLoaded: image.complete && image.naturalWidth > 0,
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
        })
      },
      true,
    )
  })
  await page.goto("/")
  await page.getByRole("button", { name: "Start", exact: true }).click()
  await page.getByRole("button", { name: "Battle", exact: true }).click()

  const battle = page.getByRole("main", { name: "Value battle" })
  const stage = battle.locator("[data-battle-stage-state]")
  const firstCombatant = stage.locator('[data-combatant-side="first"]')
  const secondCombatant = stage.locator('[data-combatant-side="second"]')
  const choices = battle.getByRole("button", { name: /^Choose / })

  await expect(battle).toBeVisible()
  await expect(firstCombatant).toHaveAttribute("data-animal-id", "bunnypack")
  await expect(secondCombatant).toHaveAttribute("data-animal-id", "lilhedgehog")
  await expect(stage).not.toHaveAttribute("aria-hidden", "true")
  const cards = stage.locator("[data-value-card]")
  await expect(cards).toHaveCount(2)
  for (const card of await cards.all()) {
    await expect(card.getByRole("button", { name: /^Choose / })).toBeVisible()
    const valueId = await card.getAttribute("data-value-card")
    const combatant = stage.locator(
      `[data-combatant-side][data-value-id="${valueId}"]`,
    )
    await expect(combatant).toHaveCount(1)
    await expect(combatant).toHaveAttribute("aria-hidden", "true")
    await expect(combatant).toHaveAttribute("data-value-id", valueId!)
  }
  await expect(stage).toHaveAttribute(
    "data-battle-stage-mode",
    /^(licensed|placeholder)$/,
  )
  await expect(firstCombatant).toBeVisible()
  await expect(secondCombatant).toBeVisible()
  await expect(choices).toHaveCount(2)

  const mode = await stage.getAttribute("data-battle-stage-mode")
  await expectRenderedCombatant(firstCombatant, mode, false)
  await expectRenderedCombatant(secondCombatant, mode, false)
  if (mode === "licensed")
    await expect(
      secondCombatant.locator('[data-battle-active-clip="true"] [data-facing]'),
    ).toHaveCSS("scale", "-1 1")

  const initialChoreographyIdentity = await stage.getAttribute(
    "data-choreography-identity",
  )
  if (!initialChoreographyIdentity)
    throw new Error("The initial battle is missing its choreography identity")

  await choices.first().click()
  await expect(stage).toHaveAttribute("data-battle-stage-state", "resolving")

  await expect
    .poll(() => stage.getAttribute("data-choreography-identity"))
    .not.toBe(initialChoreographyIdentity)
  await expect(stage).toHaveAttribute(
    "data-battle-stage-state",
    "awaiting-input",
  )
  await expectRenderedCombatant(firstCombatant, mode, false)
  await expectRenderedCombatant(secondCombatant, mode, false)
  await expect(choices).toHaveCount(2)
  await expect(choices.first()).toBeEnabled()
  await expect(choices.last()).toBeEnabled()

  if (mode === "licensed") {
    const strikes = (await page.evaluate(() => window.animalStrikes)).filter(
      (strike) => strike.choreographyIdentity === initialChoreographyIdentity,
    )
    expect(strikes.length).toBeGreaterThanOrEqual(1)
    for (const strike of strikes) {
      expect(strike.contactDistance).toBeLessThan(strike.originDistance)
      expect(strike.contactDistance).toBeCloseTo(
        strike.expectedContactDistance,
        0,
      )
      expect(strike.baselineDifference).toBeLessThanOrEqual(1)
      expect(strike.overlapsText).toBe(false)
    }
    const completedClips = (
      await page.evaluate(() => window.completedAnimalClips)
    ).filter(
      (clip) => clip.choreographyIdentity === initialChoreographyIdentity,
    )
    expect(
      completedClips.filter(
        (clip) =>
          clip.side === "first" &&
          clip.role === "attack" &&
          clip.cue === "strike",
      ).length,
    ).toBeGreaterThanOrEqual(1)
    expect(
      completedClips
        .filter(
          (clip) =>
            clip.side === "second" &&
            clip.role === "reaction" &&
            clip.cue === "impact",
        )
        .map((clip) => clip.role),
    ).toContain("reaction")
    expect(
      completedClips.every((clip) => clip.isLoaded && clip.source.length > 0),
    ).toBe(true)
    for (const clip of completedClips) {
      expect(clip.terminalOffset).toBeCloseTo(clip.finalFrameOffset)
      expect(clip.terminalOffset).toBeLessThanOrEqual(0)
      expect(clip.terminalOffset).toBeGreaterThanOrEqual(
        clip.frameWidth - clip.stripWidth,
      )
    }
    expect(
      completedClips.findIndex((clip) => clip.role === "reaction"),
    ).toBeGreaterThan(
      completedClips.findIndex(
        (clip) => clip.role === "attack" && clip.cue === "strike",
      ),
    )
  }
})

test("introductions do not lock choices and reading panels stop animal motion", async ({
  page,
}) => {
  await page.goto("/")
  await page.getByRole("button", { name: "Start", exact: true }).click()
  await page.getByRole("button", { name: "Battle", exact: true }).click()
  const battle = page.getByRole("main", { name: "Value battle" })
  const stage = battle.locator("[data-battle-stage-state]")
  const choices = battle.getByRole("button", { name: /^Choose / })
  const initialIdentity = await stage.getAttribute("data-choreography-identity")
  await expect(choices.last()).toBeEnabled()
  await choices.last().click()
  await expect
    .poll(() => stage.getAttribute("data-choreography-identity"))
    .not.toBe(initialIdentity)

  await page.getByRole("button", { name: "Menu", exact: true }).click()
  const menu = page.getByRole("dialog", { name: "Menu", exact: true })
  await expect(menu).toBeVisible()
  const mode = await stage.getAttribute("data-battle-stage-mode")
  for (const side of ["first", "second"]) {
    await expectRenderedCombatant(
      stage.locator(`[data-combatant-side="${side}"]`),
      mode,
      true,
    )
  }
  await page.keyboard.press("Escape")
  await expect(menu).not.toBeVisible()
  await expect(choices.first()).toBeEnabled()
  await expect(choices.last()).toBeEnabled()
})

for (const { width, height } of [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 1279, height: 800 },
  { width: 1280, height: 844 },
]) {
  test(`Reduced Motion keeps card-owned animals and readable choices at ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto("/")
    await page.getByRole("button", { name: "Start", exact: true }).click()
    await page.getByRole("button", { name: "Battle", exact: true }).click()

    const battle = page.getByRole("main", { name: "Value battle" })
    const stage = battle.locator("[data-battle-stage-state]")
    const choices = battle.getByRole("button", { name: /^Choose / })
    const mode = await stage.getAttribute("data-battle-stage-mode")

    await expectRenderedCombatant(
      stage.locator('[data-combatant-side="first"]'),
      mode,
      true,
    )
    await expectRenderedCombatant(
      stage.locator('[data-combatant-side="second"]'),
      mode,
      true,
    )
    await expect(choices).toHaveCount(2)
    await expect(
      battle.getByRole("region", { name: "Battle choices", exact: true }),
    ).toBeVisible()
    for (const card of await stage.locator("[data-value-card]").all()) {
      const choice = card.getByRole("button", { name: /^Choose / })
      await choice.scrollIntoViewIfNeeded()
      await expect(choice.getByRole("heading")).toBeInViewport()
      await expect(choice.locator("..").locator("p")).toBeInViewport()
      await expect(card.getByRole("region")).toHaveCount(0)
      const valueId = await card.getAttribute("data-value-card")
      const animal = stage.locator(
        `[data-combatant-side][data-value-id="${valueId}"]`,
      )
      await expect(animal).toHaveCount(1)
      await animal.scrollIntoViewIfNeeded()
      await expect(animal).toBeInViewport()
      const textDoesNotOverlapAnimal = await card.evaluate((card) => {
        const animal = card
          .closest("[data-battle-stage-state]")!
          .querySelector(
            `[data-combatant-side][data-value-id="${card.getAttribute("data-value-card")}"]`,
          )!
          .getBoundingClientRect()
        return [...card.querySelectorAll("h2, p")].every((text) => {
          const bounds = window.getVisibleTextBounds(text)
          return (
            bounds.left >= bounds.right ||
            bounds.top >= bounds.bottom ||
            bounds.right <= animal.left ||
            bounds.left >= animal.right ||
            bounds.bottom <= animal.top ||
            bounds.top >= animal.bottom
          )
        })
      })
      expect(textDoesNotOverlapAnimal).toBe(true)
    }
    await battle.focus()
    await page.keyboard.press("Home")
    await expect(
      page.getByRole("button", { name: "Menu", exact: true }),
    ).toBeInViewport()
    await choices.first().getByRole("heading").scrollIntoViewIfNeeded()
    await expect(choices.first().getByRole("heading")).toBeInViewport()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width)

    const initialChoiceNames = await choices.evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute("aria-label")),
    )
    await choices.last().click()
    await expect
      .poll(() =>
        choices.evaluateAll((buttons) =>
          buttons.map((button) => button.getAttribute("aria-label")),
        ),
      )
      .not.toEqual(initialChoiceNames)
    await expect(choices.first()).toBeEnabled()
    await expect(choices.last()).toBeEnabled()
  })
}
