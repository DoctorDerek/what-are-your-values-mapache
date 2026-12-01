import { describe, expect, it } from "vitest"
import {
  findHeroes99MotionBounds,
  getHeroes99MotionBounds,
  getHeroes99PresentationFrames,
  HEROES99_FLOURISHES,
  HEROES99_PACKED_STRIP,
} from "./Heroes99Presentation"

describe("Heroes99 shared presentation geometry", () => {
  it("keeps representative idle first and synchronized authored action frames in one atlas", () => {
    const idle = getHeroes99PresentationFrames("idle")
    const home = getHeroes99PresentationFrames("home")
    expect(idle.map((frame) => frame.x)).toEqual([100, 200, 300, 400, 500, 0])
    expect(home.slice(0, idle.length)).toEqual(idle)
    expect(home).toHaveLength(22)
    expect(HEROES99_PACKED_STRIP).toEqual({ width: 2200, height: 40 })
    expect(getHeroes99PresentationFrames("home", "strip")).toEqual(
      home.map((_, index) => ({ x: index * 100, y: 0 })),
    )
    expect(getHeroes99PresentationFrames("idle", "strip")).toEqual(
      getHeroes99PresentationFrames("home", "strip").slice(0, idle.length),
    )
    for (const [index, clip] of HEROES99_FLOURISHES.entries()) {
      const frames = home.slice(clip.offset, clip.offset + clip.frameCount)
      expect(frames.map((frame) => frame.y)).toEqual(
        Array(clip.frameCount).fill((index + 5) * 40),
      )
      expect(frames.map((frame) => frame.x)).toEqual(
        Array.from({ length: clip.frameCount }, (_, frame) => frame * 100),
      )
    }
  })

  it.each([
    ["sheet", 800, 680],
    ["strip", 2200, 40],
  ] as const)(
    "preserves motion bounds over idle and every flourish in the %s layout",
    (layout, width, height) => {
      const pixels = new Uint8Array(width * height * 4)
      for (const [index, frame] of getHeroes99PresentationFrames(
        "home",
        layout,
      ).entries())
        pixels[
          ((frame.y + 8 + (index % 12)) * width + frame.x + 22 + index) * 4 + 3
        ] = 255
      const bounds = getHeroes99MotionBounds(pixels, layout)
      expect(bounds).toEqual({ left: 22, top: 8, width: 22, height: 12 })
      expect(
        findHeroes99MotionBounds(new Uint8Array(pixels.length), layout),
      ).toBeNull()
      expect(() =>
        getHeroes99MotionBounds(new Uint8Array(pixels.length), layout),
      ).toThrow("Hero artwork is empty")
    },
  )
})
