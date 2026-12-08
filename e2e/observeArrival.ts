import { expect, type Page } from "@playwright/test"

export default function observeArrival(
  visit: "first" | "first-spanish" | "returning",
) {
  const first = visit !== "returning"
  const english = visit === "first"
  const png = "png · estático"
  const expected = first
    ? english
      ? "start"
      : "empezar"
    : "personalizar mi tarjeta de valores"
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
  const bounds = new Map<string, number[]>()

  function shifted(name: string, element: HTMLElement | null | undefined) {
    if (!element) {
      bounds.delete(name)
      return false
    }
    const before = bounds.get(name)
    let x = 0
    let y = 0
    for (
      let box: Element | null = element;
      box instanceof HTMLElement;
      box = box.offsetParent
    ) {
      x += box.offsetLeft
      y += box.offsetTop
    }
    const after = [x, y, element.offsetWidth, element.offsetHeight]
    bounds.set(name, after)
    if (!before || before.every((value, index) => value === after[index]))
      return false
    performance.mark("arrival", { detail: { shifted: name, before, after } })
    return true
  }

  function visible(element: Element) {
    return element.checkVisibility({
      opacityProperty: true,
      visibilityProperty: true,
    })
  }

  function hasIntroduction(game: HTMLElement | null) {
    const heading = game?.querySelector("h1")
    const locale = game?.querySelector("select")
    return (
      heading?.textContent?.trim() ===
        (english
          ? "What Are Your Values, Mapache?"
          : "¿Cuáles son tus valores, Mapache?") &&
      visible(heading) &&
      locale?.value === (english ? "en" : "es-MX") &&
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
      (button) => !button.matches(english ? ":lang(en-US)" : ":lang(es-MX)"),
    )
    const wrongScreen = first
      ? !hasIntroduction(game) || !labels.includes(expected)
      : !game?.querySelector('[data-game-surface="active"]') ||
        (!arrived && !labels.includes(expected)) ||
        labels.some((label) => forbidden.has(label))

    if (!buttons.length || wrongLanguage || wrongScreen) {
      performance.mark("arrival", {
        detail: { arrived, wrongLanguage, wrongScreen, labels },
      })
      return
    }
    const anchors = [
      [expected, buttons[labels.indexOf(expected)]],
      [png, buttons[labels.indexOf(png)]],
      ["title", first ? game?.querySelector("h1") : null],
      ["language", first ? game?.querySelector("select") : null],
    ] as const
    for (const [name, element] of anchors) {
      if (shifted(name, element)) return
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
