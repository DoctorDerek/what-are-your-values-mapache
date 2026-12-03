import { DEFAULT_HEROES99_APPEARANCE } from "@game/data/src/Heroes99Appearance"
import { getLocaleCatalog } from "@game/data/src/LocalizationCatalog"
import type {
  PreparedValuesCard,
  ValuesCardModel,
} from "@game/data/src/ValuesCard"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { createRef } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { createTestClip } from "@/components/SeethingSwarmBattleStage.test-fixture"
import ValuesCardShare from "@/components/ValuesCardShare"
import { prepareWebValuesCard } from "@/lib/ValuesCardExport"

const previewAnimalId = vi.hoisted(() => "catset/cat04_light_gray" as const)
vi.mock(
  "@/generated/seethingswarm/SeethingSwarmRuntimeClipCatalog",
  async () => {
    const { createSeethingSwarmTestCatalogForAnimals } =
      await import("@/components/SeethingSwarmBattleStage.test-fixture")
    return {
      SEETHING_SWARM_WEB_RUNTIME_CLIP_CATALOG:
        createSeethingSwarmTestCatalogForAnimals([previewAnimalId]),
    }
  },
)
vi.mock("@/lib/ComposeHeroes99", () => ({
  composeHeroes99: async () => {
    const bounds = { left: 0, top: 0, width: 40, height: 80 }
    return {
      canvas: document.createElement("canvas"),
      width: 40,
      height: 80,
      bounds,
      idleBounds: bounds,
    }
  },
}))
vi.mock("@/lib/ValuesCardExport", () => ({ prepareWebValuesCard: vi.fn() }))
const prepare = vi.mocked(prepareWebValuesCard)
const model: ValuesCardModel<never> = {
  title: "My Top Five Values",
  invitation: getLocaleCatalog().card.invitation,
  copy: getLocaleCatalog().card,
  hasComparisons: true,
  appearance: DEFAULT_HEROES99_APPEARANCE,
  values: [
    {
      name: "Curiosity",
      level: 12,
      levelLabel: "Level 12",
      rankLabel: "#1",
      medal: "gold",
      animal: null,
    },
  ],
}
let file: PreparedValuesCard
beforeEach(() => {
  file = {
    format: "gif",
    characterTargets: [],
    previewUri: "http://localhost/card.gif",
    stillPreviewUri: "http://localhost/card.png",
    byteLength: 100,
    canShare: true,
    save: vi.fn(async () => "saved" as const),
    share: vi.fn(async () => "cancelled" as const),
    dispose: vi.fn(),
  }
  prepare.mockReset().mockResolvedValue(file)
})

function previewWithCharacters() {
  const clip = createTestClip(previewAnimalId, "idle")
  const box = { x: 300, y: 100, width: 90, height: 80 }
  file = {
    ...file,
    characterTargets: [
      { ...box, key: "hero", x: 700 },
      { ...box, key: 0 },
      { ...box, key: 1 },
      { ...box, key: 3 },
    ],
  }
  prepare.mockResolvedValue(file)
  return render(
    <ValuesCardShare
      model={{
        ...model,
        values: [
          { ...model.values[0]!, animal: clip },
          { ...model.values[0]!, name: "No animal", animal: null },
        ],
      }}
      shouldReduceMotion={false}
      onClose={vi.fn()}
    />,
  )
}

describe("values-card preview", () => {
  it("opens on the still frame and lets the player switch to PNG while the GIF is encoding", async () => {
    const gif = Promise.withResolvers<PreparedValuesCard>()
    const firstFrame = {
      stillPreviewUri: file.stillPreviewUri,
      characterTargets: [],
      dispose: vi.fn(),
    }
    const png: PreparedValuesCard = {
      ...file,
      format: "png",
      previewUri: file.stillPreviewUri,
      dispose: vi.fn(),
    }
    prepare
      .mockImplementationOnce((_model, options) => {
        options.onPreview?.(firstFrame)
        return gif.promise
      })
      .mockResolvedValueOnce(png)
    const view = render(
      <ValuesCardShare
        model={model}
        shouldReduceMotion={false}
        onClose={vi.fn()}
      />,
    )
    expect(
      await screen.findByRole("img", { name: /Curiosity/ }),
    ).toHaveAttribute("src", file.stillPreviewUri)
    expect(screen.getByRole("button", { name: "Save GIF" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "Back" })).toBeEnabled()
    fireEvent.click(screen.getByRole("button", { name: /PNG · Still/ }))
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Save PNG" })).toBeEnabled(),
    )
    expect(firstFrame.dispose).toHaveBeenCalledOnce()
    gif.resolve(file)
    await waitFor(() => expect(file.dispose).toHaveBeenCalledOnce())
    expect(screen.getByRole("img", { name: /Curiosity/ })).toHaveAttribute(
      "src",
      png.previewUri,
    )
    view.unmount()
    expect(png.dispose).toHaveBeenCalledOnce()
  })

  it.each(["Escape", "a different action"] as const)(
    "keeps the originating action available and cancels the first preview on %s",
    async (dismissal) => {
      const pending = Promise.withResolvers<PreparedValuesCard>()
      prepare.mockReturnValueOnce(pending.promise)
      const shareTrigger = createRef<HTMLButtonElement>()
      const close = vi.fn()
      const view = render(
        <>
          <button ref={shareTrigger}>
            <span>Share my card</span>
          </button>
          <button>Customize my card</button>
          <ValuesCardShare
            model={model}
            shouldReduceMotion
            trigger={shareTrigger}
            onClose={close}
          />
        </>,
      )
      await waitFor(() => expect(prepare).toHaveBeenCalledOnce())
      const trigger = screen.getByRole("button", { name: "Share my card" })
      expect(screen.queryByRole("dialog")).toBeNull()
      expect(trigger).toHaveAttribute("aria-busy", "true")
      fireEvent.click(screen.getByText("Share my card"))
      fireEvent.keyDown(trigger, { key: "Tab" })
      expect(close).not.toHaveBeenCalled()
      if (dismissal === "Escape") fireEvent.keyDown(trigger, { key: "Escape" })
      else
        fireEvent.click(
          screen.getByRole("button", { name: "Customize my card" }),
        )
      expect(close).toHaveBeenCalledOnce()
      view.unmount()
      expect(trigger).not.toHaveAttribute("aria-busy")
      pending.resolve(file)
      await waitFor(() => expect(file.dispose).toHaveBeenCalledOnce())
    },
  )

  it("saves the prepared card while a separately targeted animal finishes its live expression", async () => {
    previewWithCharacters()
    const animal = await screen.findByRole("button", { name: "Curiosity" })
    expect(
      await screen.findByRole("button", { name: "Your Heroes99 character" }),
    ).toBeVisible()
    expect(screen.queryByRole("button", { name: "No animal" })).toBeNull()
    const current = () =>
      animal.querySelector('[data-hub-active-clip="true"] img')
    const calm = current()
    for (const image of animal.querySelectorAll("img")) fireEvent.load(image)
    fireEvent.pointerEnter(animal, { pointerType: "mouse" })
    await waitFor(() => expect(current()).not.toBe(calm))
    fireEvent.pointerLeave(animal)
    expect(current()).not.toBe(calm)
    fireEvent.click(screen.getByRole("button", { name: "Save GIF" }))
    await waitFor(() => expect(file.save).toHaveBeenCalledTimes(1))
    const expression = current()
    if (!expression) throw new Error("Expected the active cat expression")
    fireEvent.animationEnd(expression)
    await waitFor(() => expect(current()).toBe(calm))
    expect(prepare).toHaveBeenCalledTimes(1)
  })
  it("keeps the prepared image and Save available after an animal preview fails", async () => {
    vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(
      false,
    )
    previewWithCharacters()
    const animal = await screen.findByRole("button", { name: "Curiosity" })
    const pending = animal.querySelector('[data-hub-active-clip="true"] img')
    if (!pending) throw new Error("Expected the animal preview image")
    fireEvent.error(pending)
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Curiosity" })).toBeNull(),
    )
    expect(screen.getByRole("img", { name: /Curiosity/ })).toHaveAttribute(
      "src",
      file.previewUri,
    )
    fireEvent.click(screen.getByRole("button", { name: "Save GIF" }))
    await waitFor(() => expect(file.save).toHaveBeenCalledTimes(1))
  })

  it("previews first, supports format and hero choices, and saves only on activation", async () => {
    const close = vi.fn()
    const view = render(
      <ValuesCardShare
        model={model}
        shouldReduceMotion={false}
        onClose={close}
      />,
    )
    const image = await screen.findByRole("img", { name: /Curiosity/ })
    expect(image).toHaveAttribute("src", file.previewUri)
    expect(
      screen.getByRole("button", { name: /GIF · Animated/ }),
    ).toHaveAttribute("aria-pressed", "true")
    expect(file.save).not.toHaveBeenCalled()
    expect(
      screen.getByRole("checkbox", { name: "Include levels" }),
    ).toBeChecked()
    const back = screen.getByRole("button", { name: "Back" })
    const save = screen.getByRole("button", { name: "Save GIF" })
    const share = screen.getByRole("button", { name: "Share GIF" })
    expect(back.parentElement).toBe(save.parentElement)
    expect(back.nextElementSibling).toBe(save)
    expect(save.nextElementSibling).toBe(share)
    fireEvent.click(screen.getByRole("checkbox", { name: "Include my hero" }))
    await waitFor(() =>
      expect(prepare).toHaveBeenLastCalledWith(
        model,
        expect.objectContaining({ includeHero: false, includeLevels: true }),
        undefined,
      ),
    )
    await screen.findByRole("img", { name: /Curiosity/ })
    fireEvent.click(screen.getByRole("checkbox", { name: "Include levels" }))
    await waitFor(() =>
      expect(prepare).toHaveBeenLastCalledWith(
        model,
        expect.objectContaining({ includeHero: false, includeLevels: false }),
        undefined,
      ),
    )
    await screen.findByRole("img", { name: /Curiosity/ })
    fireEvent.click(screen.getByRole("button", { name: "PNG · Still" }))
    await waitFor(() =>
      expect(prepare).toHaveBeenLastCalledWith(
        model,
        expect.objectContaining({ format: "png" }),
        undefined,
      ),
    )
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Save PNG" })).toBeEnabled(),
    )
    fireEvent.click(screen.getByRole("button", { name: "Save PNG" }))
    await screen.findByText("Card saved.")
    expect(file.save).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByRole("button", { name: "Back" }))
    expect(close).toHaveBeenCalledOnce()
    view.unmount()
    expect(file.dispose).toHaveBeenCalled()
  })

  it("keeps GIF selected under Reduced Motion and offers local save without file sharing", async () => {
    file = { ...file, canShare: false }
    prepare.mockResolvedValue(file)
    render(
      <ValuesCardShare model={model} shouldReduceMotion onClose={vi.fn()} />,
    )
    expect(await screen.findByRole("img")).toHaveAttribute(
      "src",
      file.stillPreviewUri,
    )
    expect(screen.getByRole("button", { name: "Share GIF" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "Save GIF" })).toBeEnabled()
    expect(screen.getByText(/attach it wherever/)).toBeVisible()
  })

  it("shows retryable preparation and delivery errors without closing or losing the model", async () => {
    prepare.mockRejectedValueOnce(new Error("Image offline"))
    const close = vi.fn()
    render(
      <ValuesCardShare
        model={model}
        shouldReduceMotion={false}
        onClose={close}
      />,
    )
    await screen.findByRole("alert")
    expect(screen.getByText("Image offline")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Back" })).toBeEnabled()
    fireEvent.click(screen.getByRole("button", { name: "Retry" }))
    await screen.findByRole("img")
    vi.mocked(file.share).mockRejectedValueOnce(new Error("Permission denied"))
    fireEvent.click(screen.getByRole("button", { name: "Share GIF" }))
    await screen.findByText("Permission denied")
    expect(screen.getByRole("img")).toBeVisible()
    expect(close).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Share GIF" }))
    await screen.findByText("Canceled. Your card is still ready.")
  })

  it("retains Spanish format labels and leaves a failed preparation through Back", async () => {
    const spanish = getLocaleCatalog("es-MX")
    prepare.mockRejectedValueOnce(new Error("Image offline"))
    const close = vi.fn()
    render(
      <ValuesCardShare
        model={{ ...model, copy: spanish.card }}
        shouldReduceMotion
        onClose={close}
      />,
    )
    await screen.findByRole("alert")
    expect(
      screen.getByRole("button", { name: "GIF · Animado" }),
    ).toHaveAttribute("aria-pressed", "true")
    expect(screen.getByRole("button", { name: "PNG · Estático" })).toBeEnabled()
    fireEvent.click(screen.getByRole("button", { name: "Volver" }))
    expect(close).toHaveBeenCalledOnce()
    expect(file.save).not.toHaveBeenCalled()
  })
})
