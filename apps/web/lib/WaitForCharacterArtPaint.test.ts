import { afterEach, expect, it, vi } from "vitest"
import waitForCharacterArtPaint from "@/lib/WaitForCharacterArtPaint"

function paintTimeline(alreadyPainted = false, entryTypes = ["paint"]) {
  const screen = document.body.appendChild(document.createElement("main"))
  const tab = document
  const visibility = vi
    .spyOn(tab, "visibilityState", "get")
    .mockReturnValue("visible")
  vi.spyOn(tab.documentElement, "clientWidth", "get").mockReturnValue(800)
  vi.spyOn(tab.documentElement, "clientHeight", "get").mockReturnValue(600)
  let bounds = new DOMRect(10, 10, 120, 24)
  vi.spyOn(Range.prototype, "getClientRects").mockImplementation(() =>
    Object.assign([bounds], {
      item: (index: number) => (index === 0 ? bounds : null),
    }),
  )
  const fonts = Object.assign(new EventTarget(), { status: "loaded" })
  Object.defineProperty(tab, "fonts", { configurable: true, value: fonts })
  vi.spyOn(tab, "elementFromPoint").mockReturnValue(screen)
  const entries = vi.fn(() => (alreadyPainted ? [{}] : []))
  vi.stubGlobal("performance", {
    now: performance.now.bind(performance),
    getEntriesByName: entries,
  })
  const frames = new Map<number, FrameRequestCallback>()
  let nextId = 0
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.set(++nextId, callback)
    return nextId
  })
  const cancel = vi.fn((id: number) => frames.delete(id))
  vi.stubGlobal("cancelAnimationFrame", cancel)
  const observe = vi.fn()
  const disconnect = vi.fn()
  let report: (name: string) => void
  vi.stubGlobal(
    "PerformanceObserver",
    class {
      static supportedEntryTypes = entryTypes
      observe = observe
      disconnect = disconnect
      constructor(
        callback: (entries: {
          getEntriesByName: (name: string, type: string) => unknown[]
          getEntriesByType: (type: string) => unknown[]
        }) => void,
      ) {
        report = (name) =>
          callback({
            getEntriesByName: (query, type) =>
              query === name && type === "paint" ? [{}] : [],
            getEntriesByType: (type) =>
              type === "largest-contentful-paint" && name === type ? [{}] : [],
          })
      }
    },
  )
  return {
    screen,
    entries,
    frames,
    observe,
    disconnect,
    fonts,
    putOffscreen: () => {
      bounds = new DOMRect(-400, 10, 120, 24)
    },
    putOnscreen: () => {
      bounds = new DOMRect(10, 10, 120, 24)
    },
    advance() {
      const scheduled = [...frames.entries()]
      for (const [id, callback] of scheduled) {
        if (frames.delete(id)) callback(0)
      }
    },
    report: (name: string) => report(name),
    hide() {
      visibility.mockReturnValue("hidden")
      tab.dispatchEvent(new Event("visibilitychange"))
    },
  }
}

afterEach(() => {
  vi.useRealTimers()
  Reflect.deleteProperty(document, "fonts")
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it("waits through empty rendering opportunities for a reported contentful paint", async () => {
  const timeline = paintTimeline()
  const ready = vi.fn()
  const waiting = waitForCharacterArtPaint().then(ready)
  expect(timeline.observe).toHaveBeenCalledWith({
    type: "paint",
    buffered: true,
  })
  timeline.report("first-paint")
  for (let attempt = 0; attempt < 25; attempt++) timeline.advance()
  await Promise.resolve()
  expect(ready).not.toHaveBeenCalled()
  expect(timeline.frames.size).toBe(0)
  timeline.report("first-contentful-paint")
  await waiting
  expect(ready).toHaveBeenCalledOnce()
  expect(timeline.frames.size).toBe(0)
  expect(timeline.disconnect).toHaveBeenCalledOnce()
})

it("continues immediately after a recorded paint or when the tab is already hidden", async () => {
  const timeline = paintTimeline(true)
  await waitForCharacterArtPaint()
  expect(timeline.observe).not.toHaveBeenCalled()
  timeline.entries.mockReturnValue([])
  timeline.hide()
  await waitForCharacterArtPaint()
  expect(timeline.frames.size).toBe(0)
})

it("releases the observer and the scheduled callback when the tab goes into the background", async () => {
  const timeline = paintTimeline()
  const waiting = waitForCharacterArtPaint()
  timeline.hide()
  await waiting
  expect(timeline.disconnect).toHaveBeenCalledOnce()
  expect(timeline.frames.size).toBe(0)
})

it.each(["silent", "unavailable", "unlisted"])(
  "waits for a rendered game screen and progresses automatically when paint timing is %s",
  async (support) => {
    const timeline = paintTimeline()
    if (support === "unavailable")
      vi.stubGlobal("PerformanceObserver", undefined)
    if (support === "unlisted") vi.stubGlobal("PerformanceObserver", class {})
    const ready = vi.fn()
    const waiting = waitForCharacterArtPaint().then(ready)
    timeline.screen.textContent = " "
    for (let i = 0; i < 10; i++) timeline.advance()
    timeline.screen.textContent = "Customize my Values card"
    timeline.putOffscreen()
    await vi.waitFor(() => expect(timeline.frames.size).toBe(1))
    for (let i = 0; i < 10; i++) timeline.advance()
    timeline.putOnscreen()
    timeline.fonts.status = "loading"
    window.dispatchEvent(new Event("resize"))
    for (let i = 0; i < 10; i++) timeline.advance()
    await Promise.resolve()
    expect(ready).not.toHaveBeenCalled()
    timeline.fonts.status = "loaded"
    timeline.fonts.dispatchEvent(new Event("loadingdone"))
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    timeline.advance()
    await vi.runOnlyPendingTimersAsync()
    if (support === "silent") timeline.advance()
    timeline.advance()
    await Promise.resolve()
    expect(ready).not.toHaveBeenCalled()
    timeline.advance()
    await waiting
    expect(ready).toHaveBeenCalledOnce()
    expect(timeline.frames.size).toBe(0)
    expect(timeline.disconnect).toHaveBeenCalledTimes(
      support === "silent" ? 1 : 0,
    )
  },
)

it("waits through a transient screen and coalesces wakes until the replacement stays visible", async () => {
  const timeline = paintTimeline(false, [])
  const ready = vi.fn()
  const waiting = waitForCharacterArtPaint().then(ready)
  timeline.screen.textContent = "Transient title"
  document.dispatchEvent(new Event("visibilitychange"))
  timeline.advance()
  timeline.advance()
  timeline.screen.textContent = ""
  timeline.advance()
  timeline.advance()
  await Promise.resolve()
  expect(ready).not.toHaveBeenCalled()
  expect(timeline.frames.size).toBe(0)

  timeline.screen.textContent = "Replacement title"
  await vi.waitFor(() => expect(timeline.frames.size).toBe(1))
  window.dispatchEvent(new Event("resize"))
  document.dispatchEvent(new Event("scroll"))
  expect(timeline.frames.size).toBe(1)
  timeline.advance()
  timeline.advance()
  timeline.advance()
  await waiting
  window.dispatchEvent(new Event("resize"))
  expect(ready).toHaveBeenCalledOnce()
  expect(timeline.frames.size).toBe(0)
})

it("rejects hidden and clipped text until a silent browser can present it", async () => {
  const timeline = paintTimeline(false, [])
  const title = timeline.screen.appendChild(document.createElement("h1"))
  title.textContent = "Ready to play"
  vi.mocked(document.elementFromPoint).mockReturnValue(title)
  const visible = vi.spyOn(title, "checkVisibility").mockReturnValue(false)
  const ready = vi.fn()
  const waiting = waitForCharacterArtPaint().then(ready)
  timeline.advance()
  timeline.advance()
  visible.mockRestore()
  Object.defineProperty(title, "checkVisibility", {
    configurable: true,
    value: undefined,
  })
  const expectScreenStillHidden = () => {
    window.dispatchEvent(new Event("resize"))
    timeline.advance()
    expect(timeline.frames.size).toBe(0)
  }
  title.style.visibility = "hidden"
  expectScreenStillHidden()
  title.style.visibility = "visible"
  timeline.screen.style.opacity = "0"
  expectScreenStillHidden()
  timeline.screen.style.opacity = "1"
  timeline.screen.style.contentVisibility = "hidden"
  expectScreenStillHidden()
  timeline.screen.style.contentVisibility = "visible"
  vi.mocked(document.elementFromPoint).mockReturnValue(timeline.screen)
  expectScreenStillHidden()
  await Promise.resolve()
  timeline.advance()
  expect(ready).not.toHaveBeenCalled()
  expect(timeline.frames.size).toBe(0)

  vi.mocked(document.elementFromPoint).mockReturnValue(title)
  window.dispatchEvent(new Event("resize"))
  timeline.advance()
  timeline.advance()
  timeline.advance()
  await waiting
  expect(ready).toHaveBeenCalledOnce()
})

it.each(["first-contentful-paint", "largest-contentful-paint"])(
  "waits for the browser's %s even when layout keeps producing visible frames",
  async (paint) => {
    const timeline = paintTimeline(false, ["paint", "largest-contentful-paint"])
    timeline.screen.textContent = "Play Values"
    const ready = vi.fn()
    const waiting = waitForCharacterArtPaint().then(ready)
    expect(timeline.observe).toHaveBeenCalledWith({
      type: "largest-contentful-paint",
      buffered: true,
    })
    timeline.report("first-paint")
    for (let frame = 0; frame < 40; frame++) timeline.advance()
    await Promise.resolve()
    expect(ready).not.toHaveBeenCalled()
    timeline.report(paint)
    await waiting
    expect(timeline.disconnect).toHaveBeenCalledOnce()
    expect(timeline.frames.size).toBe(0)
  },
)

it("recovers automatically when both advertised paint feeds stay silent on a visible screen", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
  const timeline = paintTimeline(false, ["paint", "largest-contentful-paint"])
  const ready = vi.fn()
  const waiting = waitForCharacterArtPaint().then(ready)
  timeline.screen.textContent = "First screen"
  timeline.advance()
  timeline.advance()

  timeline.screen.textContent = ""
  window.dispatchEvent(new Event("resize"))
  timeline.advance()
  await vi.runOnlyPendingTimersAsync()
  timeline.advance()
  expect(ready).not.toHaveBeenCalled()

  timeline.screen.textContent = "Visible game screen"
  window.dispatchEvent(new Event("resize"))
  timeline.advance()
  timeline.advance()
  expect(ready).not.toHaveBeenCalled()
  await vi.runOnlyPendingTimersAsync()
  timeline.advance()
  timeline.advance()
  timeline.advance()
  await waiting
  expect(ready).toHaveBeenCalledOnce()
  expect(timeline.frames.size).toBe(0)
})
