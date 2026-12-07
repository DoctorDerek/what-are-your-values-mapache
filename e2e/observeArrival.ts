import { expect, type Page } from "@playwright/test"

export default function observeArrival(visit: "first" | "returning") {
  const first = visit === "first"
  const expected = first ? "start" : "personalizar mi tarjeta de valores"
  const forbidden = new Set([
    "start",
    "empezar",
    "customize my values card",
    "share my values card",
    "save gif",
    "save png",
    "settings",
    "back",
    "menu",
  ])
  let arrived = false

  function visible(element: Element) {
    return element.checkVisibility({
      opacityProperty: true,
      visibilityProperty: true,
    })
  }

  function hasEnglishIntroduction(game: HTMLElement | null) {
    const heading = game?.querySelector("h1")
    const locale = game?.querySelector("select")
    return (
      heading?.textContent?.trim() === "What Are Your Values, Mapache?" &&
      visible(heading) &&
      locale?.value === "en" &&
      visible(locale)
    )
  }

  function sample() {
    if (performance.getEntriesByName("arrival-end").length) return
    const game = document.querySelector<HTMLElement>("#game")
    const buttons = Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        "#game button, [role=dialog] button",
      ),
    ).filter(visible)
    if (!arrived && !buttons.length && !game?.innerText.trim()) {
      requestAnimationFrame(sample)
      return
    }

    const labels = buttons.map((button) =>
      (button.getAttribute("aria-label") ?? button.innerText)
        .trim()
        .toLowerCase(),
    )
    const wrongLanguage = buttons.some(
      (button) => !button.matches(first ? ":lang(en-US)" : ":lang(es-MX)"),
    )
    const wrongScreen = first
      ? !hasEnglishIntroduction(game) || !labels.includes(expected)
      : !game?.querySelector('[data-game-surface="active"]') ||
        (!arrived && !labels.includes(expected)) ||
        labels.some((label) => forbidden.has(label))

    if (!buttons.length || wrongLanguage || wrongScreen) {
      performance.mark("arrival", {
        detail: { arrived, wrongLanguage, wrongScreen, labels },
      })
      return
    }
    if (!arrived) {
      performance.mark("arrival", { detail: "ready" })
      arrived = true
    }
    requestAnimationFrame(sample)
  }
  requestAnimationFrame(sample)
}

export async function expectContinuousArrival(page: Page) {
  const samples = await page.evaluate(async () => {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    performance.mark("arrival-end")
    return performance
      .getEntriesByName("arrival")
      .map((entry) =>
        entry instanceof PerformanceMark ? entry.detail : entry.name,
      )
  })
  expect(samples).toEqual(["ready"])
}
