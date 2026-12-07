import { introductionCopy } from "@game/data/src/IntroductionCopy"
import { render, screen } from "@testing-library/react"
import type { ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"
import GameIsland from "@/components/GameIsland"

const { dynamicGameClientLoader } = vi.hoisted(() => ({
  dynamicGameClientLoader: vi.fn<() => Promise<unknown>>(),
}))

vi.mock("@/components/GameClient", () => ({
  default: () => null,
}))

vi.mock("next/dynamic", () => ({
  default: (
    loader: () => Promise<unknown>,
    { loading: Loading }: { readonly loading: () => ReactNode },
  ) => {
    dynamicGameClientLoader.mockImplementation(loader)
    return Loading
  },
}))

describe("GameIsland", () => {
  it("reserves the game viewport without showing a guessed introduction or language", () => {
    const { container } = render(<GameIsland />)

    expect(container.querySelector("#game")).toHaveClass("min-h-[100dvh]")
    expect(screen.getByRole("main", { busy: true })).toBeEmptyDOMElement()
    expect(
      screen.queryByRole("heading", { name: introductionCopy.title }),
    ).toBeNull()
    expect(screen.queryByText(introductionCopy.tagline)).toBeNull()
    expect(screen.queryByRole("combobox")).toBeNull()
    expect(screen.queryByRole("button")).toBeNull()
  })

  it("loads the canonical game client through the isolated boundary", async () => {
    await expect(dynamicGameClientLoader()).resolves.toHaveProperty("default")
  })
})
