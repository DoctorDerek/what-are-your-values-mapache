import { act, render } from "@testing-library/react"
import type { AnalyticsProps } from "@vercel/analytics/next"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import WebsiteAnalytics from "@/components/WebsiteAnalytics"
import { CANONICAL_WEB_ROOT_URL } from "@/lib/WebDistribution"

const { analyticsSpy } = vi.hoisted(() => ({
  analyticsSpy: vi.fn((_props: AnalyticsProps) => null),
}))

vi.mock("@vercel/analytics/next", () => ({ Analytics: analyticsSpy }))

afterEach(() => {
  analyticsSpy.mockClear()
  vi.unstubAllGlobals()
})

describe("WebsiteAnalytics", () => {
  it("never injects the website script on an installed cold start", () => {
    vi.stubGlobal("matchMedia", () =>
      Object.assign(new EventTarget(), { matches: true }),
    )
    render(<WebsiteAnalytics />)
    expect(analyticsSpy).not.toHaveBeenCalled()
  })

  it("avoids the script during an offline reload and resumes on an ordinary website reconnect", () => {
    const browser = { onLine: false }
    vi.stubGlobal("navigator", browser)
    render(<WebsiteAnalytics />)
    expect(analyticsSpy).not.toHaveBeenCalled()
    act(() => {
      browser.onLine = true
      window.dispatchEvent(new Event("online"))
    })
    expect(analyticsSpy).toHaveBeenCalled()
  })

  it("stops an already loaded website script from sending when transferred to the app", () => {
    const display = Object.assign(new EventTarget(), { matches: false })
    vi.stubGlobal("matchMedia", () => display)
    render(<WebsiteAnalytics />)
    const [props] = analyticsSpy.mock.calls[0]!
    act(() => {
      display.matches = true
      display.dispatchEvent(new Event("change"))
    })
    expect(
      props.beforeSend?.({ type: "pageview", url: CANONICAL_WEB_ROOT_URL }),
    ).toBeNull()
  })

  it("supplies the privacy filter without adding UI or game data", () => {
    const { container } = render(<WebsiteAnalytics />)

    expect(container).toBeEmptyDOMElement()
    const [analyticsProps] = analyticsSpy.mock.calls[0]!
    expect(analyticsProps).toEqual({
      beforeSend: expect.any(Function),
      debug: false,
    })
    expect(
      analyticsProps.beforeSend?.({
        type: "pageview",
        url: `${CANONICAL_WEB_ROOT_URL}?private=value`,
      }),
    ).toEqual({ type: "pageview", url: CANONICAL_WEB_ROOT_URL })
  })
})

it("leaves the exported document free of analytics until the browser can resolve its display mode", () => {
  expect(renderToString(<WebsiteAnalytics />)).toBe("")
  expect(analyticsSpy).not.toHaveBeenCalled()
})
