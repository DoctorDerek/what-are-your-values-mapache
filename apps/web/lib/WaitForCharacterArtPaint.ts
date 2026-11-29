export default async function waitForCharacterArtPaint() {
  if (performance.getEntriesByName("first-contentful-paint", "paint").length)
    return
  if (
    typeof PerformanceObserver !== "undefined" &&
    PerformanceObserver.supportedEntryTypes?.includes("paint")
  ) {
    await new Promise<void>((resolve) => {
      const observer = new PerformanceObserver((list) => {
        if (list.getEntriesByName("first-contentful-paint").length) {
          observer.disconnect()
          resolve()
        }
      })
      observer.observe({ type: "paint", buffered: true })
    })
    return
  }
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  )
}
