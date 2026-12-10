const FIRST_CONTENTFUL_PAINT = "first-contentful-paint"

function isTextVisible(element: Element) {
  if (element.checkVisibility)
    return element.checkVisibility({
      opacityProperty: true,
      visibilityProperty: true,
      contentVisibilityAuto: true,
    })
  if (getComputedStyle(element).visibility !== "visible") return false
  for (
    let ancestor: Element | null = element;
    ancestor;
    ancestor = ancestor.parentElement
  ) {
    const style = getComputedStyle(ancestor)
    if (style.opacity === "0" || style.contentVisibility === "hidden")
      return false
  }
  return true
}

function hasVisibleGameText() {
  if (document.fonts?.status === "loading") return false
  const range = document.createRange()
  const { clientWidth, clientHeight } = document.documentElement
  for (const screen of document.querySelectorAll("main")) {
    const textNodes = document.createTreeWalker(screen, NodeFilter.SHOW_TEXT)
    for (let node = textNodes.nextNode(); node; node = textNodes.nextNode()) {
      const element = node.parentElement
      if (!node.textContent?.trim() || !element || !isTextVisible(element))
        continue
      range.selectNodeContents(node)
      for (const rect of range.getClientRects()) {
        const left = Math.max(rect.left, 0)
        const right = Math.min(rect.right, clientWidth)
        const top = Math.max(rect.top, 0)
        const bottom = Math.min(rect.bottom, clientHeight)
        if (
          left < right &&
          top < bottom &&
          element.contains(
            document.elementFromPoint((left + right) / 2, (top + bottom) / 2),
          )
        )
          return true
      }
    }
  }
  return false
}

export default function waitForCharacterArtPaint(): Promise<void> {
  if (
    document.visibilityState !== "visible" ||
    performance.getEntriesByName(FIRST_CONTENTFUL_PAINT, "paint").length > 0
  )
    return Promise.resolve()

  return new Promise<void>((resolve) => {
    let observer: PerformanceObserver | undefined
    let screenChanges: MutationObserver | undefined
    const lifetime = new AbortController()
    let frame: number | undefined

    function finish(): void {
      observer?.disconnect()
      if (frame !== undefined) cancelAnimationFrame(frame)
      screenChanges?.disconnect()
      lifetime.abort()
      resolve()
    }

    function visibilityChanged(): void {
      if (document.visibilityState !== "visible") finish()
    }

    function scheduleScreenCheck(): void {
      if (frame === undefined) frame = requestAnimationFrame(checkScreen)
    }

    function watchScreenChanges(): void {
      if (screenChanges) return
      screenChanges = new MutationObserver(scheduleScreenCheck)
      screenChanges.observe(document.body, {
        attributes: true,
        childList: true,
        characterData: true,
        subtree: true,
      })
      const options = { capture: true, signal: lifetime.signal }
      for (const event of [
        "scroll",
        "transitionend",
        "animationend",
        "animationiteration",
      ])
        document.addEventListener(event, scheduleScreenCheck, options)
      window.addEventListener("resize", scheduleScreenCheck, options)
      document.fonts?.addEventListener(
        "loadingdone",
        scheduleScreenCheck,
        options,
      )
      document.fonts?.addEventListener(
        "loadingerror",
        scheduleScreenCheck,
        options,
      )
    }

    function checkScreen(): void {
      frame = undefined
      if (!hasVisibleGameText()) {
        watchScreenChanges()
        return
      }
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          frame = undefined
          if (hasVisibleGameText()) finish()
          else watchScreenChanges()
        })
      })
    }

    document.addEventListener("visibilitychange", visibilityChanged, {
      signal: lifetime.signal,
    })
    if (
      typeof PerformanceObserver !== "undefined" &&
      PerformanceObserver.supportedEntryTypes?.includes("paint")
    ) {
      observer = new PerformanceObserver((entries) => {
        if (entries.getEntriesByName(FIRST_CONTENTFUL_PAINT, "paint").length)
          finish()
      })
      observer.observe({ type: "paint", buffered: true })
    }
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(checkScreen)
    })
  })
}
