import { DEFAULT_HEROES99_APPEARANCE } from "@game/data/src/Heroes99Appearance"
import { HEROES99_CHOICES } from "@game/data/src/Heroes99DressingRoom"
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals"
import { act, fireEvent, render, screen } from "@testing-library/react-native"
import { AppState, Text, type AppStateStatus } from "react-native"
import { getAnimatedStyle } from "react-native-reanimated"
import NativeHeroChoice from "@/components/NativeHeroChoice"
import NativeHeroes99Hero from "@/components/NativeHeroes99Hero"
import { composeNativeHeroes99 } from "@/lib/ComposeNativeHeroes99"

jest.mock("@/lib/ComposeNativeHeroes99", () => ({
  composeNativeHeroes99: jest.fn(),
}))
jest.mock("@/generated/heroes99/Heroes99Assets", () => ({
  HEROES99_ASSETS: { layers: {} },
}))

const compose = jest.mocked(composeNativeHeroes99)
const strip = {
  source: { uri: "data:image/png;base64,fixture" },
  bounds: { left: 5, top: 4, width: 85, height: 31 },
  idleBounds: { left: 19, top: 3, width: 45, height: 32 },
  width: 85,
  height: 31,
}
const hidden = { includeHiddenElements: true }
const image = () => screen.getByTestId("heroes99-idle-image", hidden)
const animation = () => screen.getByTestId("heroes99-idle-strip", hidden)
let changeState: ((state: AppStateStatus) => void) | undefined
const removeListener = jest.fn()
beforeEach(() => {
  jest.useFakeTimers()
  AppState.currentState = "active"
  compose.mockReset().mockResolvedValue(strip)
  jest
    .spyOn(AppState, "addEventListener")
    .mockImplementation((_type, listener) => {
      changeState = listener
      return { remove: removeListener }
    })
})
afterEach(() => {
  jest.useRealTimers()
})

describe("native hero preview", () => {
  it.each(["Skin", "Weapon"] as const)(
    "shows the %s swatch until its image is decoded and keeps selection on the parent",
    async (category) => {
      const choice = HEROES99_CHOICES[category][0]!
      const select = jest.fn()
      compose.mockResolvedValue({
        ...strip,
        width: 24,
        height: 32,
        bounds: { left: 10, top: 5, width: 24, height: 32 },
        idleBounds: { left: 12, top: 7, width: 20, height: 28 },
      })
      await render(
        <NativeHeroChoice
          choice={choice}
          category={category}
          selected={false}
          disabled={false}
          reduced={false}
          select={select}
          poster={<Text>Wardrobe swatch</Text>}
        />,
      )
      const option = screen.getByRole("button", { name: choice.label })
      expect(screen.getAllByRole("button")).toHaveLength(1)
      expect(screen.getByText("Wardrobe swatch", hidden)).toBeOnTheScreen()
      expect(compose).not.toHaveBeenCalled()

      await fireEvent(option, "hoverIn")
      const viewport = () =>
        screen.getByTestId("heroes99-frame-viewport", hidden)
      expect(viewport()).toHaveStyle({ opacity: 0 })
      await fireEvent(image(), "load")
      expect(select).not.toHaveBeenCalled()
      expect(screen.queryByText("Wardrobe swatch", hidden)).toBeNull()
      expect(viewport()).toHaveStyle(
        category === "Skin"
          ? { left: -4, top: 14, height: 51, width: 72, opacity: 1 }
          : { left: 8, top: 8, height: 64, width: 48, opacity: 1 },
      )
      await act(async () => {
        jest.advanceTimersByTime(1100)
      })
      expect(viewport()).toHaveStyle({ opacity: 0 })
      expect(screen.getByText("Wardrobe swatch", hidden)).toBeOnTheScreen()

      await fireEvent(option, "hoverOut")
      await fireEvent(option, "pressIn")
      await fireEvent.press(option)
      await act(async () => {
        jest.advanceTimersByTime(40)
      })
      expect(select).toHaveBeenCalledTimes(1)
      expect(viewport()).toHaveStyle({ opacity: 1 })
      expect(getAnimatedStyle(animation())).toMatchObject({
        transform: [{ translateX: category === "Skin" ? -0 : -576 }],
      })
      expect(compose).toHaveBeenCalledTimes(1)
    },
  )

  it("retains the wardrobe action and nonmoving feedback when thumbnail artwork is unavailable", async () => {
    const choice = HEROES99_CHOICES.Skin[1]!
    const select = jest.fn()
    const tile = (disabled: boolean) => (
      <NativeHeroChoice
        choice={choice}
        category="Skin"
        selected={false}
        disabled={disabled}
        reduced
        select={select}
        poster={null}
      />
    )
    const { rerender } = await render(tile(true))
    const option = screen.getByRole("button", { name: choice.label })
    expect(option).toBeDisabled()
    await fireEvent.press(option)
    expect(select).not.toHaveBeenCalled()
    await rerender(tile(false))
    await fireEvent(option, "focus")
    expect(option).toHaveProp(
      "className",
      expect.stringContaining("border-white"),
    )
    await fireEvent(option, "blur")
    await fireEvent.press(option)
    expect(select).toHaveBeenCalledTimes(1)
    expect(compose).not.toHaveBeenCalled()
  })

  it("plays one action per accepted interaction, finishes after exit, and keeps idle for reduced motion", async () => {
    const { rerender } = await render(
      <NativeHeroes99Hero
        appearance={DEFAULT_HEROES99_APPEARANCE}
        shouldReduceMotion={false}
      />,
    )
    const hero = screen.getByRole("button", { name: "Your Heroes99 character" })
    const defaultSize = 160
    const frameWidth = strip.width * (defaultSize / strip.idleBounds.width)
    expect(hero).toHaveStyle({ width: defaultSize, height: defaultSize })
    await fireEvent(image(), "load")
    await fireEvent(hero, "hoverIn")
    await act(async () => {
      jest.advanceTimersByTime(40)
    })
    expect(getAnimatedStyle(animation())).toMatchObject({
      transform: [{ translateX: -6 * frameWidth }],
    })
    await fireEvent(hero, "hoverOut")
    await fireEvent.press(hero)
    expect(getAnimatedStyle(animation())).toMatchObject({
      transform: [{ translateX: -6 * frameWidth }],
    })
    await act(async () => {
      jest.advanceTimersByTime(800)
    })
    await fireEvent.press(hero)
    await act(async () => {
      jest.advanceTimersByTime(40)
    })
    expect(getAnimatedStyle(animation())).toMatchObject({
      transform: [{ translateX: -12 * frameWidth }],
    })
    await act(async () => {
      jest.advanceTimersByTime(800)
    })
    await fireEvent(hero, "focus")
    await act(async () => {
      jest.advanceTimersByTime(40)
    })
    expect(getAnimatedStyle(animation())).toMatchObject({
      transform: [{ translateX: -18 * frameWidth }],
    })
    await rerender(
      <NativeHeroes99Hero
        appearance={DEFAULT_HEROES99_APPEARANCE}
        sizeClassName="h-24"
        shouldReduceMotion
      />,
    )
    expect(hero).toHaveStyle({ width: 96, height: 96 })
    await fireEvent.press(hero)
    await act(async () => {
      jest.advanceTimersByTime(40)
    })
    expect(getAnimatedStyle(animation())).toMatchObject({
      transform: [{ translateX: -0 }],
    })
  })

  it("waits for the image, projects the complete poleaxe swing from the idle footing, and pauses in the background", async () => {
    const bounds = { width: 90, height: 160 }
    const { unmount, rerender } = await render(
      <NativeHeroes99Hero
        bounds={bounds}
        appearance={DEFAULT_HEROES99_APPEARANCE}
        shouldReduceMotion={false}
      />,
    )
    expect(
      screen.getByRole("button", { name: "Your Heroes99 character" }),
    ).toHaveStyle(bounds)
    expect(image()).toHaveStyle({ width: 3740, height: 62 })
    expect(screen.getByTestId("heroes99-frame-viewport", hidden)).toHaveStyle({
      left: -28,
      top: 98,
      width: 170,
      height: 62,
    })
    expect(image()).toHaveProp("fadeDuration", 0)
    await act(async () => {
      jest.advanceTimersByTime(400)
    })
    expect(getAnimatedStyle(animation())).toMatchObject({
      transform: [{ translateX: -0 }],
    })
    await fireEvent(image(), "load")
    await act(async () => {
      jest.advanceTimersByTime(400)
    })
    expect(getAnimatedStyle(animation())).toMatchObject({
      transform: [{ translateX: -340 }],
    })
    await act(async () => {
      changeState?.("background")
    })
    await act(async () => {
      jest.advanceTimersByTime(400)
    })
    expect(getAnimatedStyle(animation())).toMatchObject({
      transform: [{ translateX: -0 }],
    })
    await act(async () => {
      changeState?.("active")
    })
    await rerender(
      <NativeHeroes99Hero
        bounds={bounds}
        appearance={DEFAULT_HEROES99_APPEARANCE}
        shouldReduceMotion
      />,
    )
    await act(async () => {
      jest.advanceTimersByTime(1200)
    })
    expect(getAnimatedStyle(animation())).toMatchObject({
      transform: [{ translateX: -0 }],
    })
    await unmount()
    expect(removeListener).toHaveBeenCalled()
  })

  it("keeps a readable fallback for failed assets and ignores an aborted composition", async () => {
    compose.mockRejectedValueOnce(new Error("Missing artwork"))
    const { rerender, unmount } = await render(
      <NativeHeroes99Hero
        appearance={DEFAULT_HEROES99_APPEARANCE}
        shouldReduceMotion
      />,
    )
    expect(
      screen.getByRole("button", { name: "Hero preview unavailable" }),
    ).toBeOnTheScreen()
    await rerender(
      <NativeHeroes99Hero
        appearance={{ ...DEFAULT_HEROES99_APPEARANCE, skinPalette: 2 }}
        shouldReduceMotion
      />,
    )
    await fireEvent(image(), "error")
    expect(screen.getByText("Hero preview unavailable")).toBeOnTheScreen()
    let resolve: ((value: typeof strip) => void) | undefined
    compose.mockImplementationOnce(
      () =>
        new Promise((result) => {
          resolve = result
        }),
    )
    await rerender(
      <NativeHeroes99Hero
        appearance={{ ...DEFAULT_HEROES99_APPEARANCE, skinPalette: 3 }}
        shouldReduceMotion
      />,
    )
    const signal = compose.mock.calls.at(-1)![2]
    await unmount()
    expect(signal.aborted).toBe(true)
    await act(async () => {
      resolve?.(strip)
    })
  })
})
