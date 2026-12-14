import { expect } from "@playwright/test"
import type { Page } from "@playwright/test"
import {
  CHARACTER_ART_DATABASE,
  CHARACTER_ART_ROOT,
  CHARACTER_ART_STORE,
} from "#game/data/src/CharacterArtDelivery"
import { FIRST_ARRIVAL_PRESENTATION } from "#game/data/src/FirstArrivalPresentation"
import { SHIPPED_LOCALES } from "#game/data/src/LocaleRegistry"
import { getLocaleCatalog } from "#game/data/src/LocalizationCatalog"
import { test } from "./fixtures"
import reconnectBattle from "./reconnect-battle"

const playwrightTestBaseUrl = process.env.PLAYWRIGHT_TEST_BASE_URL
const registrationIsExpected =
  Boolean(playwrightTestBaseUrl) &&
  !process.env.PLAYWRIGHT_PREVIEW_DEPLOYMENT_URL &&
  process.env.PLAYWRIGHT_VERCEL_TRUSTED_OIDC !== "true"

async function waitForRetainedCharacterArt(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(
        async ({ database, store }) => {
          const db = await new Promise<IDBDatabase>((resolve, reject) => {
            const open = indexedDB.open(database)
            open.onsuccess = () => resolve(open.result)
            open.onerror = () => reject(open.error)
          })
          try {
            return await new Promise<boolean>((resolve, reject) => {
              const tx = db.transaction(store)
              const keys = tx.objectStore(store).getAllKeys()
              tx.oncomplete = () =>
                resolve(
                  keys.result.some(
                    (key) =>
                      typeof key === "string" && /^[a-f0-9]{64}$/.test(key),
                  ),
                )
              tx.onabort = () => reject(tx.error)
            })
          } finally {
            db.close()
          }
        },
        { database: CHARACTER_ART_DATABASE, store: CHARACTER_ART_STORE },
      ),
    )
    .toBe(true)
}

async function waitForControlledApplication(page: Page) {
  const serviceWorkerIsReady = await page.evaluate(async () => {
    if (!("serviceWorker" in navigator)) return false
    await navigator.serviceWorker.ready
    return true
  })
  expect(serviceWorkerIsReady).toBe(true)

  await page.reload({ waitUntil: "networkidle" })
  await expect
    .poll(() =>
      page.evaluate(() => Boolean(navigator.serviceWorker.controller)),
    )
    .toBe(true)
}

async function seedPreviouslyCachedAnimalArt(page: Page) {
  const animalPath = "/_next/static/media/previous_idle_strip4.oldrelease.png"
  await page.goto("/icons/icon-192.png")
  await page.evaluate(async (path) => {
    const cache = await caches.open(`serwist-precache-v2-${location.origin}/`)
    const response = await fetch("/icons/icon-192.png")
    const headers = new Headers(response.headers)
    headers.set("x-cache-fixture", "previously-precached")
    await cache.put(
      `${path}?__WB_REVISION__=legacy`,
      new Response(await response.arrayBuffer(), {
        headers,
        status: response.status,
      }),
    )
  }, animalPath)
  return animalPath
}

if (playwrightTestBaseUrl) {
  test("the deployment publishes the generated service worker", async ({
    request,
  }) => {
    const response = await request.get("/sw.js")

    expect(response.status()).toBe(200)
    expect(response.headers()["content-type"]).toContain("javascript")
    expect(await response.text()).toContain("precache")
  })
}

for (const locale of SHIPPED_LOCALES) {
  test(`${locale} reload preserves its document and immediate All Values navigation`, async ({
    browserName,
    context,
    page,
  }, testInfo) => {
    const catalog = getLocaleCatalog(locale)
    const browse = page.getByRole("button", {
      name: catalog.hub.browse,
      exact: true,
    })
    const search = page.getByRole("searchbox", {
      name: catalog.interfaceCopy.screen.searchAllValues,
      exact: true,
    })
    const expectedDocumentLanguage = new RegExp(
      `<html[^>]*lang="${catalog.metadata.languageTag}"`,
    )
    await page.emulateMedia({ reducedMotion: "reduce" })
    const initialResponse = await page.goto(catalog.metadata.webPath)
    expect(await initialResponse!.text()).toMatch(expectedDocumentLanguage)
    await page
      .getByRole("button", {
        name: catalog.introduction.startAction,
        exact: true,
      })
      .click()
    await browse.click()
    await search.fill("reload regression")
    if (registrationIsExpected) {
      await page.evaluate(() => navigator.serviceWorker.ready)
      const cachedDocument = await page.evaluate(async (path) => {
        const response = await caches.match(path, { ignoreSearch: true })
        return response?.text()
      }, catalog.metadata.webPath)
      expect(cachedDocument).toMatch(expectedDocumentLanguage)
    }

    async function reloadAndBrowseValues() {
      const response = await page.reload({ waitUntil: "domcontentloaded" })
      expect(response!.fromServiceWorker()).toBe(registrationIsExpected)
      await browse.click()
      await search.fill("reload regression")
      await expect(search).toHaveValue("reload regression")
      await expect(page.getByRole("listitem")).toHaveCount(0)
      await expect(page.locator("html")).toHaveAttribute(
        "lang",
        catalog.metadata.languageTag,
      )
    }

    await reloadAndBrowseValues()
    if (!registrationIsExpected) return
    if (browserName === "webkit") {
      testInfo.annotations.push({
        type: "verification-limit",
        description:
          "WebKit verifies the controlled online reload; Chromium and Firefox also verify the localized document and navigation offline.",
      })
      return
    }
    await context.setOffline(true)
    await reloadAndBrowseValues()
  })
}

test("the web runtime follows its deployment offline policy", async ({
  browserName,
  context,
  page,
}, testInfo) => {
  test.slow(
    registrationIsExpected && browserName !== "webkit",
    "This journey installs the offline cache, plays offline, then reconnects.",
  )
  if (browserName === "chromium")
    await page.route("**/*", (route) => route.continue())
  await page.emulateMedia({ reducedMotion: "reduce" })
  const legacyAnimalPath =
    registrationIsExpected && browserName !== "webkit"
      ? await seedPreviouslyCachedAnimalArt(page)
      : null
  await page.goto("/")
  await expect(
    page.getByRole("heading", { name: "What Are Your Values, Mapache?" }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Start", exact: true }).click()
  await expect(
    page.getByRole("heading", {
      name: /^My (?:Top Five Life )?Values$/,
      exact: true,
    }),
  ).toBeVisible()
  await expect
    .poll(() =>
      page.evaluate(
        async () => (await navigator.serviceWorker.getRegistrations()).length,
      ),
    )
    .toBe(registrationIsExpected ? 1 : 0)

  if (!registrationIsExpected) {
    expect(await page.evaluate(() => caches.keys())).toEqual([])
    expect(
      await page.evaluate(() => navigator.serviceWorker.controller),
    ).toBeNull()
    return
  }

  if (browserName === "webkit") {
    testInfo.annotations.push({
      type: "verification-limit",
      description:
        "WebKit registration only: this runner cannot complete offline navigation. Chromium and Firefox verify the cache and disconnected reload.",
    })
    return
  }

  await waitForControlledApplication(page)

  const cacheNames = await page.evaluate(() => caches.keys())
  expect(cacheNames).toContain("wayvm-animal-strips-v1")
  const shellCaches = cacheNames.filter((name) =>
    name.includes("serwist-precache"),
  )
  expect(shellCaches).toHaveLength(1)
  const shellUrls = await page.evaluate(async (name) => {
    const cache = await caches.open(name)
    return (await cache.keys()).map((request) => request.url)
  }, shellCaches[0])
  expect(shellUrls.some((url) => /_strip\d+\./.test(url))).toBe(false)
  expect(
    shellUrls.some((url) =>
      new URL(url).pathname.startsWith(CHARACTER_ART_ROOT),
    ),
  ).toBe(false)
  await waitForRetainedCharacterArt(page)
  await context.setOffline(true)
  await page.reload({ waitUntil: "domcontentloaded" })
  await expect(
    page.getByRole("heading", {
      name: /^My (?:Top Five Life )?Values$/,
      exact: true,
    }),
  ).toBeVisible()
  await expect
    .poll(() =>
      page
        .locator("img[data-clip]")
        .evaluateAll((images) =>
          images.some(
            (image) =>
              image instanceof HTMLImageElement &&
              image.complete &&
              image.naturalWidth > 0,
          ),
        ),
    )
    .toBe(true)
  const cachedScript = shellUrls.find((entry) =>
    /^\/_next\/static\/(?:immutable\/)?chunks\/.+\.js$/.test(
      new URL(entry).pathname,
    ),
  )
  if (!cachedScript)
    throw new Error("The offline shell is missing its JavaScript")
  expect(
    await page.evaluate(async (cachedUrl) => {
      const cached = await caches.match(cachedUrl)
      const tagged = new URL(cachedUrl)
      tagged.searchParams.delete("__WB_REVISION__")
      tagged.searchParams.set("dpl", "offline-regression")
      const served = await fetch(tagged)
      return (
        served.ok &&
        cached !== undefined &&
        (await served.text()) === (await cached.text())
      )
    }, cachedScript),
  ).toBe(true)
  if (legacyAnimalPath) {
    const restored = await page.evaluate(async (path) => {
      const cache = await caches.open("wayvm-animal-strips-v1")
      const cached = await cache.match(path)
      const response = await fetch(path)
      return {
        cacheSource: cached?.headers.get("x-cache-fixture"),
        responseSource: response.headers.get("x-cache-fixture"),
        ok: response.ok,
        bytes: (await response.arrayBuffer()).byteLength,
      }
    }, legacyAnimalPath)
    expect(restored.cacheSource).toBe("previously-precached")
    expect(restored.responseSource).toBe("previously-precached")
    expect(restored.ok).toBe(true)
    expect(restored.bytes).toBeGreaterThan(0)
  }
  await page.getByRole("button", { name: "Add value", exact: true }).click()
  await page.getByLabel("Value name", { exact: true }).fill("Offline ingenuity")
  await page
    .getByLabel("Definition", { exact: true })
    .fill("to solve problems without a connection")
  await Promise.all([
    page.waitForEvent("framenavigated", {
      predicate: (frame) => frame === page.mainFrame(),
    }),
    page.getByRole("button", { name: "Save", exact: true }).click(),
  ])
  await expect(
    page.getByText("Your Custom Values are saved and ready to battle.", {
      exact: true,
    }),
  ).toBeVisible()
  await page.reload({ waitUntil: "domcontentloaded" })
  await page
    .getByRole("button", { name: "Browse All Values", exact: true })
    .click()
  await page
    .getByRole("searchbox", { name: "Search All Values", exact: true })
    .fill("Offline ingenuity")
  await expect(page.getByText("1 Value Shown", { exact: true })).toBeVisible()
  await page.evaluate(
    (database) =>
      new Promise<void>((resolve, reject) => {
        const deleting = indexedDB.deleteDatabase(database)
        deleting.onsuccess = () => resolve()
        deleting.onerror = () => reject(deleting.error)
        deleting.onblocked = () =>
          reject(new Error("Art database remained open"))
      }),
    CHARACTER_ART_DATABASE,
  )
  await page.reload({ waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: "Battle", exact: true }).click()
  const customChoice = page.getByRole("button", {
    name: /^Choose Offline ingenuity\./,
  })
  await expect(customChoice).toBeEnabled()
  await expect(page.getByRole("button", { name: /^Choose / })).toHaveCount(2)
  if (browserName !== "chromium") {
    testInfo.annotations.push({
      type: "verification-limit",
      description:
        "Firefox may retain decoded/HTTP-cached artwork; Chromium verifies forced cache-miss placeholders. Both verify offline custom-value persistence and battle commits.",
    })
  }
  for (const side of ["first", "second"]) {
    const combatant = page.locator(`[data-combatant-side="${side}"]`)
    const fallback = combatant.locator("[data-placeholder-playback]")
    const active = combatant.locator('[data-battle-active-clip="true"] img')
    if (browserName !== "chromium") {
      await expect(fallback.or(active)).toBeVisible()
    } else if (
      (await combatant.getAttribute("data-animal-id")) === "raccoonpack"
    ) {
      await expect(active).toHaveAttribute("src", /^data:image\/png/)
      await expect(active).toBeVisible()
    } else {
      await expect(fallback).toBeVisible()
    }
  }
  await customChoice.click()
  await reconnectBattle(page)
  await waitForRetainedCharacterArt(page)
  await page.reload({ waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: "Battle", exact: true }).click()
  await expect(
    page.getByRole("button", { name: /^Choose / }).first(),
  ).toBeEnabled()
  await expect(page.locator("[data-placeholder-playback]")).toHaveCount(0)
})

if (registrationIsExpected) {
  test("browser installation retains unopened motion and the first poster for offline play", async ({
    page,
    context,
    browserName,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto("/")
    await expect(
      page.getByRole("button", { name: "Start", exact: true }),
    ).toBeEnabled()
    const poster = page.locator('img[src*="ice-cream"]').first()
    await expect(poster).toBeAttached()
    const posterPath = await poster.evaluate(
      (element) =>
        new URL(element.getAttribute("src")!, location.href).pathname,
    )
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
    })
    const retainedPaths = () =>
      page.evaluate(async () => {
        const paths = await Promise.all(
          (await caches.keys()).map(async (name) =>
            (await (await caches.open(name)).keys()).map(
              (key) => new URL(key.url).pathname,
            ),
          ),
        )
        return paths.flat()
      })
    const { animationUrl, runtimeUrl, runtimeFallbackUrl } =
      FIRST_ARRIVAL_PRESENTATION
    expect(await retainedPaths()).not.toContain(runtimeFallbackUrl)
    await page.evaluate(() => {
      window.dispatchEvent(new Event("appinstalled"))
    })
    await expect
      .poll(retainedPaths)
      .toEqual(
        expect.arrayContaining([
          posterPath,
          animationUrl,
          runtimeUrl,
          runtimeFallbackUrl,
        ]),
      )
    await waitForRetainedCharacterArt(page)

    if (browserName !== "chromium") return
    const session = await context.newCDPSession(page)
    await session.send("Network.clearBrowserCache")
    await session.detach()
    const outbound: string[] = []
    context.on("request", (request) => {
      if (request.serviceWorker()) outbound.push(request.url())
    })
    context.on("requestfailed", (request) => outbound.push(request.url()))
    context.on("response", (response) => {
      if (response.url().startsWith("http") && !response.fromServiceWorker())
        outbound.push(response.url())
    })
    await context.setOffline(true)
    await page.reload({ waitUntil: "domcontentloaded" })
    await expect
      .poll(() =>
        poster.evaluate(
          (img) => img instanceof HTMLImageElement && img.naturalWidth > 0,
        ),
      )
      .toBe(true)
    const animation = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === animationUrl &&
        response.fromServiceWorker() &&
        response.ok(),
    )
    await page.emulateMedia({ reducedMotion: "no-preference" })
    await animation
    await expect(page.getByTestId("arrival-raccoon")).toBeAttached({
      timeout: 15000,
    })
    expect(outbound).toEqual([])
  })
}
