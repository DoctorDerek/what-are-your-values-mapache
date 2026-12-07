import { afterEach, expect, it, vi } from "vitest"
import waitForCharacterArtPaint from "@/lib/WaitForCharacterArtPaint"

function paintTimeline(alreadyPainted = false) {
  const tab = Object.assign(new EventTarget(), { visibilityState: "visible" })
  vi.stubGlobal("document", tab)
  vi.stubGlobal("performance", {
    now: performance.now.bind(performance),
    getEntriesByName: () => (alreadyPainted ? [{}] : []),
  })
  const frames: FrameRequestCallback[] = []
  const cancel = vi.fn()
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) =>
    frames.push(callback),
  )
  vi.stubGlobal("cancelAnimationFrame", cancel)
  const observe = vi.fn()
  const disconnect = vi.fn()
  let report: (name: string) => void
  vi.stubGlobal(
    "PerformanceObserver",
    class {
      static supportedEntryTypes = ["paint"]
      observe = observe
      disconnect = disconnect
      constructor(
        callback: (entries: {
          getEntriesByName: (name: string, type: string) => unknown[]
        }) => void,
      ) {
        report = (name) =>
          callback({
            getEntriesByName: (query, type) =>
              query === name && type === "paint" ? [{}] : [],
          })
      }
    },
  )
  return {
    frames,
    cancel,
    observe,
    disconnect,
    report: (name: string) => report(name),
    hide: () => {
      tab.visibilityState = "hidden"
      tab.dispatchEvent(new Event("visibilitychange"))
    },
  }
}

afterEach(() => vi.unstubAllGlobals())

it("waits for a buffered contentful paint and ignores an earlier empty paint", async () => {
  const timeline = paintTimeline()
  const ready = vi.fn()
  const waiting = waitForCharacterArtPaint().then(ready)
  expect(timeline.observe).toHaveBeenCalledWith({
    type: "paint",
    buffered: true,
  })
  timeline.report("first-paint")
  await Promise.resolve()
  expect(ready).not.toHaveBeenCalled()
  timeline.report("first-contentful-paint")
  await waiting
  expect(ready).toHaveBeenCalledOnce()
  expect(timeline.cancel).toHaveBeenCalledWith(1)
  expect(timeline.disconnect).toHaveBeenCalledOnce()
})

it("continues immediately after a recorded paint or when the tab is already hidden", async () => {
  const painted = paintTimeline(true)
  await waitForCharacterArtPaint()
  expect(painted.observe).not.toHaveBeenCalled()
  const hidden = paintTimeline()
  hidden.hide()
  await waitForCharacterArtPaint()
  expect(hidden.observe).not.toHaveBeenCalled()
})

it("releases an outstanding paint observer when the tab goes into the background", async () => {
  const timeline = paintTimeline()
  const waiting = waitForCharacterArtPaint()
  timeline.hide()
  await waiting
  expect(timeline.disconnect).toHaveBeenCalledOnce()
})

it.each([
  { reportsPaint: true, hide: false },
  { reportsPaint: false, hide: false },
  { reportsPaint: false, hide: true },
])(
  "releases a silent paint timeline after two frames or on hide (support $reportsPaint, hide $hide)",
  async ({ reportsPaint, hide }) => {
    const timeline = paintTimeline()
    if (!reportsPaint) vi.stubGlobal("PerformanceObserver", undefined)
    const ready = vi.fn()
    const waiting = waitForCharacterArtPaint().then(ready)
    timeline.frames[0]!(0)
    await Promise.resolve()
    expect(ready).not.toHaveBeenCalled()
    if (hide) timeline.hide()
    else timeline.frames[1]!(16)
    await waiting
    expect(ready).toHaveBeenCalledOnce()
    expect(timeline.cancel).toHaveBeenCalledWith(2)
    expect(timeline.disconnect).toHaveBeenCalledTimes(reportsPaint ? 1 : 0)
  },
)
