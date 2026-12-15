import { describe, expect, it } from "@jest/globals"
import { render, screen } from "@testing-library/react-native"
import NativeControllerPrompt from "@/components/NativeControllerPrompt"

describe("native shared controller prompt", () => {
  it("crops the shared atlas by detected family without adding spoken glyph labels", async () => {
    const { rerender } = await render(
      <NativeControllerPrompt family="playstation" command="confirm" />,
    )
    expect(screen.root).toHaveProp("accessibilityElementsHidden", true)
    expect(screen.root).toHaveStyle({
      width: 32,
      height: 32,
      overflow: "hidden",
    })
    const atlas = { position: "absolute", width: 192, height: 256 } as const
    expect(screen.root?.children[0]).toHaveStyle({
      ...atlas,
      left: -64,
      top: -64,
    })
    await rerender(
      <NativeControllerPrompt family="steam-deck" command="menu" />,
    )
    expect(screen.root?.children[0]).toHaveStyle({
      ...atlas,
      left: -128,
      top: -192,
    })
  })
})
