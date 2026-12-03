import { DEFAULT_HEROES99_APPEARANCE } from "@game/data/src/Heroes99Appearance"
import {
  DRESSING_ROOM_COPY,
  HEROES99_CHOICES,
} from "@game/data/src/Heroes99DressingRoom"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { Profiler } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import HeroChoice from "@/components/HeroChoice"
import Heroes99Hero from "@/components/Heroes99Hero"
import { composeHeroes99 } from "@/lib/ComposeHeroes99"

vi.mock("@/lib/ComposeHeroes99", () => ({ composeHeroes99: vi.fn() }))
vi.mock("@/generated/heroes99/Heroes99Assets", async () => {
  const { DEFAULT_HEROES99_APPEARANCE, getHeroes99LayerPaths } =
    await import("@game/data/src/Heroes99Appearance")
  const paths = [1, 4].flatMap((weaponPalette) =>
    getHeroes99LayerPaths({
      ...DEFAULT_HEROES99_APPEARANCE,
      weaponId: "weapon5",
      weaponPalette,
    }),
  )
  return {
    HEROES99_ASSETS: {
      layers: Object.fromEntries(paths.map((path) => [path, {}])),
    },
  }
})
vi.mock("@/generated/heroes99/first-poses.json", async () => {
  const { HEROES99_ASSETS } =
    await import("@/generated/heroes99/Heroes99Assets")
  return {
    default: Object.fromEntries(
      Object.keys(HEROES99_ASSETS.layers).map((path) => [
        path,
        `data:image/svg+xml,%3Csvg/%3E#${path}`,
      ]),
    ),
  }
})

type HeroStrip = Awaited<ReturnType<typeof composeHeroes99>>
const compose = vi.mocked(composeHeroes99)
const createStrip = (width = 12): HeroStrip => {
  const canvas = document.createElement("canvas")
  canvas.width = width * 22
  canvas.height = 24
  const bounds = { left: 0, top: 0, width, height: 24 }
  return { canvas, width, height: 24, bounds, idleBounds: bounds }
}

describe("Heroes99 preview lifecycle", () => {
  it.each(["Skin", "Weapon"] as const)(
    "keeps the %s swatch selectable while its matching preview plays",
    async (category) => {
      const choice = HEROES99_CHOICES[category][0]!
      const select = vi.fn()
      const strip = createStrip(24)
      strip.canvas.height = 32
      compose.mockResolvedValue({
        ...strip,
        height: 32,
        bounds: { left: 10, top: 5, width: 24, height: 32 },
        idleBounds: { left: 12, top: 7, width: 20, height: 28 },
      })
      render(
        <HeroChoice
          choice={choice}
          category={category}
          selected={false}
          disabled={false}
          reduced={false}
          select={select}
          poster={<span>Wardrobe swatch</span>}
        />,
      )
      const option = screen.getByRole("button", { name: choice.label })
      expect(screen.getAllByRole("button")).toHaveLength(1)
      expect(screen.getByText("Wardrobe swatch")).toBeVisible()
      expect(compose).not.toHaveBeenCalled()

      fireEvent.pointerEnter(option, { pointerType: "mouse" })
      await waitFor(() =>
        expect(screen.queryByText("Wardrobe swatch")).toBeNull(),
      )
      expect(select).not.toHaveBeenCalled()
      const frame = () => option.querySelector("canvas")!
      const viewport = frame().parentElement!
      const portrait = category === "Skin"
      expect(frame()).toHaveAttribute(
        "data-hero-clip",
        portrait ? "idle" : "attack_1",
      )
      expect(viewport.style.getPropertyValue("--hero-left")).toBe(
        portrait ? "-4px" : "8px",
      )
      expect(viewport.style.getPropertyValue("--hero-crop")).toBe(
        portrait ? "inset(6px 0 39px 0)" : "",
      )
      fireEvent.animationEnd(frame())
      expect(screen.getByText("Wardrobe swatch")).toBeVisible()

      fireEvent.click(option)
      expect(select).toHaveBeenCalledTimes(1)
      expect(frame()).toHaveAttribute(
        "data-hero-clip",
        portrait ? "idle" : "attack_2",
      )
      expect(screen.queryByText("Wardrobe swatch")).toBeNull()
      fireEvent.animationEnd(frame())
      expect(screen.getByText("Wardrobe swatch")).toBeVisible()
      expect(compose).toHaveBeenCalledTimes(1)
    },
  )

  it("keeps the label-only wardrobe choice usable and ignores a cancelled touch", () => {
    const choice = HEROES99_CHOICES.Skin[1]!
    const select = vi.fn()
    const tile = (disabled: boolean) => (
      <HeroChoice
        choice={choice}
        category="Skin"
        selected={false}
        disabled={disabled}
        reduced
        select={select}
        poster={null}
      />
    )
    const { rerender } = render(tile(true))
    const option = screen.getByRole("button", { name: choice.label })
    expect(option).toBeDisabled()
    fireEvent.pointerEnter(option, { pointerType: "mouse" })
    fireEvent.click(option)
    expect(select).not.toHaveBeenCalled()

    rerender(tile(false))
    const touch = {
      pointerType: "touch",
      pointerId: 8,
      isPrimary: true,
      button: 0,
      clientX: 5,
      clientY: 5,
    }
    fireEvent.pointerDown(option, touch)
    fireEvent.pointerCancel(option, touch)
    fireEvent.click(option, { detail: 1 })
    expect(select).not.toHaveBeenCalled()
    fireEvent.pointerDown(option, touch)
    fireEvent.pointerUp(option, touch)
    fireEvent.click(option, { detail: 1 })
    expect(select).toHaveBeenCalledTimes(1)
    expect(compose).not.toHaveBeenCalled()
  })

  it("accepts pointer entry on the first committed animation strip", async () => {
    const composition = Promise.withResolvers<HeroStrip>()
    compose.mockReturnValueOnce(composition.promise)
    const onCommit = vi.fn<() => void>()
    render(
      <Profiler id="hero" onRender={onCommit}>
        <Heroes99Hero
          appearance={DEFAULT_HEROES99_APPEARANCE}
          shouldReduceMotion={false}
        />
      </Profiler>,
    )
    const hero = screen.getByRole("button", {
      name: DRESSING_ROOM_COPY.character,
    })
    fireEvent.pointerEnter(hero, { pointerType: "mouse" })
    fireEvent.pointerLeave(hero)
    onCommit.mockImplementationOnce(() => {
      expect(hero.querySelector("canvas")).toHaveAttribute(
        "data-hero-clip",
        "idle",
      )
      hero.dispatchEvent(
        new PointerEvent("pointerover", {
          bubbles: true,
          pointerType: "mouse",
        }),
      )
    })
    await act(async () => {
      composition.resolve(createStrip())
      await composition.promise
    })
    expect(hero.querySelector("canvas")).toHaveAttribute(
      "data-hero-clip",
      "attack_1",
    )
  })

  it("plays separate varied flourishes, finishes after exit and ignores overlapping input", async () => {
    compose.mockResolvedValue(createStrip())
    const { rerender } = render(
      <Heroes99Hero
        appearance={DEFAULT_HEROES99_APPEARANCE}
        shouldReduceMotion={false}
      />,
    )
    const hero = screen.getByRole("button", {
      name: DRESSING_ROOM_COPY.character,
    })
    await waitFor(() => expect(hero.querySelector("canvas")).not.toBeNull())
    const currentClip = () => hero.querySelector("canvas")!
    for (const clip of ["attack_1", "attack_2", "attack_3"]) {
      fireEvent.pointerEnter(hero, { pointerType: "mouse" })
      expect(currentClip()).toHaveAttribute("data-hero-clip", clip)
      fireEvent.pointerLeave(hero)
      fireEvent.click(hero)
      expect(currentClip()).toHaveAttribute("data-hero-clip", clip)
      fireEvent.animationEnd(currentClip())
      expect(currentClip()).toHaveAttribute("data-hero-clip", "idle")
    }
    fireEvent.focus(hero)
    expect(currentClip()).toHaveAttribute("data-hero-clip", "attack_1")
    rerender(
      <Heroes99Hero
        appearance={DEFAULT_HEROES99_APPEARANCE}
        shouldReduceMotion
      />,
    )
    fireEvent.click(hero)
    expect(currentClip()).toHaveAttribute("data-hero-clip", "idle")
  })
  const originalContext = Object.getOwnPropertyDescriptor(
    HTMLCanvasElement.prototype,
    "getContext",
  )!
  const context = {
    imageSmoothingEnabled: true,
    clearRect: vi.fn(),
    drawImage: vi.fn(),
  }

  beforeEach(() => {
    compose.mockReset()
    vi.clearAllMocks()
    context.imageSmoothingEnabled = true
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      configurable: true,
      value: () => context,
    })
  })

  afterEach(() =>
    Object.defineProperty(
      HTMLCanvasElement.prototype,
      "getContext",
      originalContext,
    ),
  )

  it("shows the selected wand's first pose while its strip is pending and ignores superseded work", async () => {
    const firstStrip = createStrip()
    compose.mockResolvedValueOnce(firstStrip)
    const { rerender, unmount } = render(
      <Heroes99Hero
        appearance={DEFAULT_HEROES99_APPEARANCE}
        shouldReduceMotion={false}
      />,
    )
    expect(screen.getByText(DRESSING_ROOM_COPY.loading)).toBeVisible()
    await waitFor(() =>
      expect(context.drawImage).toHaveBeenCalledWith(firstStrip.canvas, 0, 0),
    )
    const image = screen.getByRole("button", {
      name: DRESSING_ROOM_COPY.character,
    })
    expect(image.querySelector("canvas")).toHaveAttribute("width", "264")
    expect(context.imageSmoothingEnabled).toBe(false)
    expect(context.clearRect).toHaveBeenCalledWith(0, 0, 264, 24)
    const stale = Promise.withResolvers<HeroStrip>()
    const current = Promise.withResolvers<HeroStrip>()
    compose
      .mockReturnValueOnce(stale.promise)
      .mockReturnValueOnce(current.promise)
    rerender(
      <Heroes99Hero
        appearance={{
          ...DEFAULT_HEROES99_APPEARANCE,
          weaponId: "weapon5",
          weaponPalette: 1,
        }}
        shouldReduceMotion={false}
      />,
    )
    expect(compose.mock.calls[0]![2].aborted).toBe(true)
    expect(image.querySelector("canvas")).toBeNull()
    expect(
      image.querySelector("svg image:last-child")?.getAttribute("href"),
    ).toContain("weapon5_c1_top.png")
    expect(
      screen.queryByText(DRESSING_ROOM_COPY.loading),
    ).not.toBeInTheDocument()
    rerender(
      <Heroes99Hero
        appearance={{
          ...DEFAULT_HEROES99_APPEARANCE,
          weaponId: "weapon5",
          weaponPalette: 4,
        }}
        shouldReduceMotion
      />,
    )
    expect(compose.mock.calls[1]![2].aborted).toBe(true)
    expect(
      image.querySelector("svg image:last-child")?.getAttribute("href"),
    ).toContain("weapon5_c4_top.png")
    const latestStrip = createStrip(15)
    await act(async () => current.resolve(latestStrip))
    await act(async () => stale.resolve(createStrip(20)))
    expect(image.querySelector("canvas")).toHaveAttribute("width", "330")
    expect(context.drawImage).toHaveBeenLastCalledWith(latestStrip.canvas, 0, 0)
    unmount()
    expect(compose.mock.calls[2]![2].aborted).toBe(true)
  })

  it("shows a useful failed preview and redraws after a later selection succeeds", async () => {
    compose.mockRejectedValueOnce(new Error("asset unavailable"))
    const { rerender } = render(
      <Heroes99Hero
        appearance={DEFAULT_HEROES99_APPEARANCE}
        shouldReduceMotion
      />,
    )
    await screen.findByRole("button", { name: DRESSING_ROOM_COPY.placeholder })
    expect(screen.getByText(DRESSING_ROOM_COPY.placeholder)).toBeVisible()
    const strip = createStrip()
    compose.mockResolvedValueOnce(strip)
    rerender(
      <Heroes99Hero
        appearance={{ ...DEFAULT_HEROES99_APPEARANCE, skinPalette: 2 }}
        shouldReduceMotion
      />,
    )
    await waitFor(() =>
      expect(context.drawImage).toHaveBeenCalledWith(strip.canvas, 0, 0),
    )
    expect(
      screen
        .getByRole("button", { name: DRESSING_ROOM_COPY.character })
        .querySelector("canvas"),
    ).not.toBeNull()
    expect(
      screen.queryByText(DRESSING_ROOM_COPY.placeholder),
    ).not.toBeInTheDocument()
  })

  it("does not replace the current preview with a cancelled selection error", async () => {
    const stale = Promise.withResolvers<HeroStrip>()
    const strip = createStrip()
    compose.mockReturnValueOnce(stale.promise).mockResolvedValueOnce(strip)
    const { rerender } = render(
      <Heroes99Hero
        appearance={DEFAULT_HEROES99_APPEARANCE}
        shouldReduceMotion
      />,
    )
    rerender(
      <Heroes99Hero
        appearance={{ ...DEFAULT_HEROES99_APPEARANCE, facePalette: 3 }}
        shouldReduceMotion
      />,
    )
    await waitFor(() =>
      expect(context.drawImage).toHaveBeenCalledWith(strip.canvas, 0, 0),
    )
    await act(async () => stale.reject(new Error("cancelled decode")))
    expect(
      screen.getByRole("button", { name: DRESSING_ROOM_COPY.character }),
    ).toBeVisible()
    expect(
      screen.queryByText(DRESSING_ROOM_COPY.placeholder),
    ).not.toBeInTheDocument()
  })
})
