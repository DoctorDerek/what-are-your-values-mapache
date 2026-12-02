import {
  DEFAULT_HEROES99_APPEARANCE,
  getHeroes99LayerPaths,
} from "@game/data/src/Heroes99Appearance"
import { HEROES99_CARD_IDLE_BOUNDS } from "@game/data/src/Heroes99RuntimeAssets"
import { render, screen } from "@testing-library/react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, expect, it, vi } from "vitest"
import Heroes99CardFrame from "@/components/Heroes99CardFrame"
import Heroes99Hero from "@/components/Heroes99Hero"

vi.mock("@/generated/heroes99/Heroes99Assets", async () => {
  const { DEFAULT_HEROES99_APPEARANCE, getHeroes99LayerPaths } =
    await import("@game/data/src/Heroes99Appearance")
  const paths = getHeroes99LayerPaths({
    ...DEFAULT_HEROES99_APPEARANCE,
    weaponId: "weapon4",
  })
  const layers = Object.fromEntries(
    paths.map((path) => {
      const bounds = path.startsWith("weapon/")
        ? { left: 19, top: 3, width: 38, height: 29 }
        : { left: 37, top: 12, width: 12, height: 20 }
      return [path, { bounds, motionBounds: bounds }]
    }),
  )
  return { HEROES99_ASSETS: { layers } }
})

vi.mock("@/generated/heroes99/first-poses.json", async () => {
  const { HEROES99_ASSETS } =
    await import("@/generated/heroes99/Heroes99Assets")
  const paths = Object.keys(HEROES99_ASSETS.layers)
  const pixel =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E"
  return { default: Object.fromEntries(paths.map((path) => [path, pixel])) }
})

afterEach(() => vi.unstubAllGlobals())

it("gives the unarmed and axe first poses the same ground and scale before hydration", () => {
  const { left, top, width, height } = HEROES99_CARD_IDLE_BOUNDS
  for (const weaponId of [null, "weapon4"] as const) {
    const appearance = { ...DEFAULT_HEROES99_APPEARANCE, weaponId }
    const html = renderToStaticMarkup(
      <Heroes99Hero appearance={appearance} shouldReduceMotion={false} />,
    )
    const page = new DOMParser().parseFromString(html, "text/html")
    const hero = page.querySelector("button svg")
    expect(hero).toHaveAttribute("viewBox", `${left} ${top} ${width} ${height}`)
    expect(hero).toHaveAttribute("preserveAspectRatio", "xMidYMax meet")
    expect(hero?.querySelectorAll("image")).toHaveLength(
      getHeroes99LayerPaths(appearance).length,
    )
  }
})

it.each([true, false])(
  "manages the swing layer when anchor positioning support is %s",
  (supported) => {
    const supports = vi.fn<typeof CSS.supports>().mockReturnValue(supported)
    vi.stubGlobal("CSS", { supports })
    const frame = (flourishing: boolean) => (
      <Heroes99CardFrame flourishing={flourishing} thumbnail={false}>
        Painted hero
      </Heroes99CardFrame>
    )
    const { rerender, unmount } = render(frame(false))
    const layer = screen.getByText("Painted hero")
    const show = vi.fn()
    const hide = vi.fn()
    Object.defineProperties(layer, {
      showPopover: { value: show },
      hidePopover: { value: hide },
    })
    rerender(frame(true))
    expect(supports).toHaveBeenCalledWith("top", "anchor(top)")
    expect(layer).toHaveTextContent("Painted hero")
    expect(show).toHaveBeenCalledTimes(supported ? 1 : 0)
    if (supported) expect(layer.popover).toBe("manual")
    rerender(frame(false))
    expect(hide).toHaveBeenCalledTimes(supported ? 1 : 0)
    expect(layer).not.toHaveAttribute("popover")
    rerender(frame(true))
    unmount()
    expect(hide).toHaveBeenCalledTimes(supported ? 2 : 0)
  },
)
