import { act, render, waitFor } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import InstalledGamePreparation from "@/components/InstalledGamePreparation"
import { PREPARE_INSTALLED_GAME } from "@/lib/InstalledGame"

vi.mock("@/lib/WaitForCharacterArtPaint", () => ({ default: async () => {} }))

afterEach(() => vi.unstubAllGlobals())

function browser(standalone = false) {
  const postMessage = vi.fn()
  const display = Object.assign(new EventTarget(), { matches: standalone })
  const ready = Promise.withResolvers<{
    active: { postMessage: typeof postMessage }
  }>()
  const serviceWorker = Object.assign(new EventTarget(), {
    ready: ready.promise,
  })
  vi.stubGlobal("matchMedia", () => display)
  vi.stubGlobal("navigator", { serviceWorker })
  return {
    display,
    postMessage,
    serviceWorker,
    activate: () => ready.resolve({ active: { postMessage } }),
  }
}

it("does not prepare a regular visit when a worker, install prompt and connectivity are available", async () => {
  const { activate, postMessage, serviceWorker } = browser()
  activate()
  render(<InstalledGamePreparation />)
  await act(async () => {
    window.dispatchEvent(new Event("beforeinstallprompt"))
    serviceWorker.dispatchEvent(new Event("controllerchange"))
    window.dispatchEvent(new Event("online"))
  })
  expect(postMessage).not.toHaveBeenCalled()
})

it("joins installation signals before worker activation and retries when connectivity returns", async () => {
  const { activate, postMessage } = browser()
  const { container, unmount } = render(<InstalledGamePreparation />)
  expect(container).toBeEmptyDOMElement()
  window.dispatchEvent(new Event("appinstalled"))
  window.dispatchEvent(new Event("online"))
  activate()
  await waitFor(() =>
    expect(postMessage).toHaveBeenCalledExactlyOnceWith(PREPARE_INSTALLED_GAME),
  )
  window.dispatchEvent(new Event("online"))
  await waitFor(() => expect(postMessage).toHaveBeenCalledTimes(2))
  unmount()
  await act(async () => {
    window.dispatchEvent(new Event("online"))
  })
  expect(postMessage).toHaveBeenCalledTimes(2)
})

it("starts automatically from the installed icon with no original tab or install event", async () => {
  const { activate, postMessage } = browser(true)
  activate()
  render(<InstalledGamePreparation />)
  await waitFor(() =>
    expect(postMessage).toHaveBeenCalledExactlyOnceWith(PREPARE_INSTALLED_GAME),
  )
})

it("detects a transfer into the app and drops work for closed windows", async () => {
  const { display, activate, postMessage } = browser()
  activate()
  const { unmount } = render(<InstalledGamePreparation />)
  await act(async () => {
    display.dispatchEvent(
      Object.assign(new Event("change"), { matches: false }),
    )
  })
  expect(postMessage).not.toHaveBeenCalled()
  await act(async () => {
    display.dispatchEvent(Object.assign(new Event("change"), { matches: true }))
  })
  expect(postMessage).toHaveBeenCalledOnce()
  unmount()
  const late = browser(true)
  render(<InstalledGamePreparation />).unmount()
  await act(async () => late.activate())
  expect(late.postMessage).not.toHaveBeenCalled()
})

it("rechecks the Home Screen copy on foreground and after a worker takes control", async () => {
  const { activate, postMessage, serviceWorker } = browser()
  vi.stubGlobal("navigator", { serviceWorker, standalone: true })
  activate()
  render(<InstalledGamePreparation />)
  await waitFor(() => expect(postMessage).toHaveBeenCalledOnce())
  const state = vi.spyOn(document, "visibilityState", "get")
  try {
    state.mockReturnValue("hidden")
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"))
    })
    expect(postMessage).toHaveBeenCalledOnce()
    state.mockReturnValue("visible")
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"))
    })
    await act(async () => {
      serviceWorker.dispatchEvent(new Event("controllerchange"))
    })
    expect(postMessage).toHaveBeenCalledTimes(3)
  } finally {
    state.mockRestore()
  }
})

it("leaves a browser without workers usable", () => {
  vi.stubGlobal("navigator", { standalone: true })
  const screen = render(<InstalledGamePreparation />)
  expect(screen.container).toBeEmptyDOMElement()
  screen.unmount()
})
