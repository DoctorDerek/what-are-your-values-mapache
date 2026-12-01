import { DEFAULT_HEROES99_APPEARANCE } from "@game/data/src/Heroes99Appearance"
import { getLocaleCatalog } from "@game/data/src/LocalizationCatalog"
import type { SeethingSwarmLicensedRuntimeClipCatalog } from "@game/data/src/SeethingSwarmRuntimeClipCatalog"
import type {
  PreparedValuesCard,
  ValuesCardModel,
} from "@game/data/src/ValuesCard"
import { beforeEach, expect, it, jest } from "@jest/globals"
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native"
import NativeValuesCardCharacters from "@/components/NativeValuesCardCharacters"
import NativeValuesCardShare from "@/components/NativeValuesCardShare"
import { composeNativeHeroes99 } from "@/lib/ComposeNativeHeroes99"
import { prepareNativeValuesCard } from "@/lib/NativeValuesCardExport"

jest.mock("@/generated/seethingswarm/SeethingSwarmRuntimeClipCatalog", () => {
  const { createCompleteSeethingSwarmRuntimeClipTestFixture } =
    jest.requireActual<
      typeof import("@game/data/src/SeethingSwarmRuntimeClipCatalog.test-fixture")
    >("@game/data/src/SeethingSwarmRuntimeClipCatalog.test-fixture")
  const { createSeethingSwarmLicensedRuntimeClipCatalog } = jest.requireActual<
    typeof import("@game/data/src/SeethingSwarmRuntimeClipCatalog")
  >("@game/data/src/SeethingSwarmRuntimeClipCatalog")
  const { registry, sources } =
    createCompleteSeethingSwarmRuntimeClipTestFixture()
  return {
    SEETHING_SWARM_NATIVE_RUNTIME_CLIP_CATALOG:
      createSeethingSwarmLicensedRuntimeClipCatalog(
        registry,
        sources.map((source, index) => ({ ...source, asset: index + 1 })),
      ),
  }
})
jest.mock("@/lib/ComposeNativeHeroes99", () => ({
  composeNativeHeroes99: jest.fn(),
}))

jest.mock("@/lib/NativeValuesCardExport", () => ({
  prepareNativeValuesCard: jest.fn(),
}))
jest.mock("expo-image", () => ({
  Image:
    jest.requireActual<typeof import("react-native")>("react-native").Image,
}))
jest.mock("uniwind", () => ({
  withUniwind: <T,>(component: T) => component,
  useResolveClassNames: () => ({ width: 80, height: 80 }),
  useCSSVariable: () => [
    "#009dae",
    "#71dfe7",
    "#c2fff9",
    "#ffe652",
    "#18233e",
    "#384873",
    "#1e1e1e",
    "#ffffff",
  ],
}))
const prepare = jest.mocked(prepareNativeValuesCard)
const model: ValuesCardModel<number> = {
  title: "My Top Five Values",
  invitation: getLocaleCatalog().card.invitation,
  copy: getLocaleCatalog().card,
  hasComparisons: true,
  appearance: DEFAULT_HEROES99_APPEARANCE,
  values: [
    {
      name: "Fun",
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
    previewUri: "file:///card.gif",
    stillPreviewUri: "file:///card.png",
    byteLength: 100,
    canShare: true,
    save: jest.fn(async () => "saved" as const),
    share: jest.fn(async () => "handed-off" as const),
    dispose: jest.fn(),
  }
  prepare.mockReset().mockResolvedValue(file)
})

it("previews GIF on native, changes content, saves and closes without committing appearance", async () => {
  const close = jest.fn()
  const view = await render(
    <NativeValuesCardShare
      model={model}
      shouldReduceMotion={false}
      onClose={close}
    />,
  )
  expect(await screen.findByLabelText("My Top Five Values: Fun")).toHaveProp(
    "source",
    { uri: file.previewUri },
  )
  expect(
    screen.getByRole("checkbox", { name: "Include levels", checked: true }),
  ).toBeOnTheScreen()
  await fireEvent.press(
    screen.getByRole("checkbox", { name: "Include my hero" }),
  )
  await waitFor(() =>
    expect(prepare).toHaveBeenLastCalledWith(
      model,
      expect.anything(),
      expect.objectContaining({ includeHero: false, includeLevels: true }),
    ),
  )
  await screen.findByLabelText("My Top Five Values: Fun")
  await fireEvent.press(
    screen.getByRole("checkbox", { name: "Include levels" }),
  )
  await waitFor(() =>
    expect(prepare).toHaveBeenLastCalledWith(
      model,
      expect.anything(),
      expect.objectContaining({ includeHero: false, includeLevels: false }),
    ),
  )
  await screen.findByLabelText("My Top Five Values: Fun")
  await fireEvent.press(screen.getByRole("button", { name: "PNG · Still" }))
  await waitFor(() =>
    expect(prepare).toHaveBeenLastCalledWith(
      model,
      expect.anything(),
      expect.objectContaining({ format: "png" }),
    ),
  )
  await screen.findByLabelText("My Top Five Values: Fun")
  await fireEvent.press(screen.getByRole("button", { name: "Save PNG" }))
  await screen.findByText("Card saved.")
  await fireEvent.press(screen.getByRole("button", { name: "Back" }))
  expect(close).toHaveBeenCalledTimes(1)
  await view.unmount()
  expect(file.dispose).toHaveBeenCalled()
})

it("uses the still preview for reduced motion, retains save fallback, and shares explicitly", async () => {
  await render(
    <NativeValuesCardShare
      model={model}
      shouldReduceMotion
      onClose={jest.fn()}
    />,
  )
  expect(await screen.findByLabelText("My Top Five Values: Fun")).toHaveProp(
    "source",
    { uri: file.stillPreviewUri },
  )
  expect(file.share).not.toHaveBeenCalled()
  await fireEvent.press(screen.getByRole("button", { name: "Share GIF" }))
  await screen.findByText(
    "Your card was handed to your device’s sharing options.",
  )
})

it("recovers preparation and delivery failures and exposes local technical details", async () => {
  prepare.mockRejectedValueOnce(new Error("Missing image"))
  const close = jest.fn()
  await render(
    <NativeValuesCardShare
      model={model}
      shouldReduceMotion={false}
      onClose={close}
    />,
  )
  await screen.findByRole("alert")
  expect(screen.getByRole("button", { name: "Back" })).toBeEnabled()
  await fireEvent.press(
    screen.getByRole("button", { name: "Technical details" }),
  )
  expect(screen.getByText("Missing image")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Retry" }))
  await screen.findByLabelText("My Top Five Values: Fun")
  jest.mocked(file.save).mockRejectedValueOnce(new Error("No space"))
  await fireEvent.press(screen.getByRole("button", { name: "Save GIF" }))
  await screen.findByText("No space")
  expect(close).not.toHaveBeenCalled()
  await fireEvent.press(screen.getByRole("button", { name: "Save GIF" }))
  await screen.findByText("Card saved.")
})

it("keeps Save available when direct sharing is unavailable", async () => {
  prepare.mockResolvedValue({ ...file, canShare: false })
  await render(
    <NativeValuesCardShare
      model={model}
      shouldReduceMotion={false}
      onClose={jest.fn()}
    />,
  )
  await screen.findByLabelText("My Top Five Values: Fun")
  expect(screen.getByText(/attach it wherever/)).toBeOnTheScreen()
  expect(screen.getByRole("button", { name: "Save GIF" })).toBeEnabled()
  expect(screen.getByRole("button", { name: "Share GIF" })).toBeDisabled()
})

it("renders Spanish format names and preserves Back when preparation fails", async () => {
  const spanish = getLocaleCatalog("es-MX")
  const close = jest.fn()
  prepare.mockRejectedValueOnce(new Error("Missing image"))
  await render(
    <NativeValuesCardShare
      model={{ ...model, copy: spanish.card }}
      shouldReduceMotion
      onClose={close}
    />,
  )
  await screen.findByRole("alert")
  expect(
    screen.getByRole("button", { name: "GIF · Animado", selected: true }),
  ).toBeOnTheScreen()
  expect(screen.getByRole("button", { name: "PNG · Estático" })).toBeEnabled()
  await fireEvent.press(screen.getByRole("button", { name: "Volver" }))
  expect(close).toHaveBeenCalledTimes(1)
  expect(file.save).not.toHaveBeenCalled()
})

it("lays out only the exported characters, handles a reduced-motion press and retains the hero if the animal fails", async () => {
  const { SEETHING_SWARM_NATIVE_RUNTIME_CLIP_CATALOG: catalog } =
    jest.requireMock<{
      SEETHING_SWARM_NATIVE_RUNTIME_CLIP_CATALOG: SeethingSwarmLicensedRuntimeClipCatalog<number>
    }>("@/generated/seethingswarm/SeethingSwarmRuntimeClipCatalog")
  const first = catalog.animals[0]?.characterClips[0]
  if (!first) throw new Error("Expected a licensed fixture character")
  const rectangle = { x: 100, y: 64, width: 120, height: 96 }
  const targets = [
    { ...rectangle, key: "hero" as const },
    { ...rectangle, key: 0, x: 300 },
    { ...rectangle, key: 1 },
    { ...rectangle, key: 4 },
  ]
  const represented = {
    ...model,
    values: [
      { ...model.values[0]!, animal: first },
      { ...model.values[0]!, name: "No artwork", animal: null },
    ],
  }
  const bounds = { left: 0, top: 0, width: 40, height: 80 }
  jest.mocked(composeNativeHeroes99).mockResolvedValue({
    source: { uri: "data:image/png;base64,preview" },
    bounds,
    idleBounds: bounds,
    width: 40,
    height: 80,
  })
  const view = await render(
    <NativeValuesCardCharacters
      model={represented}
      targets={targets}
      reduced
    />,
  )
  expect(screen.queryAllByRole("button")).toHaveLength(0)
  const root = screen.root
  if (!root) throw new Error("Expected the native card preview")
  await fireEvent(root, "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: 800, height: 450 } },
  })
  const hero = screen.getByRole("button", { name: "Your Heroes99 character" })
  const animal = screen.getByRole("button", { name: "Fun" })
  expect(screen.getAllByRole("button")).toHaveLength(2)
  await fireEvent(animal, "hoverIn")
  await fireEvent.press(animal)
  expect(screen.getByRole("button", { name: "Fun" })).toHaveProp(
    "className",
    expect.stringContaining("bg-black/10"),
  )
  await fireEvent(hero, "focus")
  await fireEvent.press(hero)
  const images = screen.getAllByTestId(
    `seething-swarm-animal-${first.animalId.replaceAll("/", "-")}-image`,
    { includeHiddenElements: true },
  )
  await fireEvent(images[0]!, "error")
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "Fun" })).toBeNull(),
  )
  expect(
    screen.getByRole("button", { name: "Your Heroes99 character" }),
  ).toBeOnTheScreen()
  await view.unmount()
})
