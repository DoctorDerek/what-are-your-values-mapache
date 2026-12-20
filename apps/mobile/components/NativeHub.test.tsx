import { createActiveDeck } from "@game/data/src/ActiveDeck"
import { DEFAULT_HEROES99_APPEARANCE } from "@game/data/src/Heroes99Appearance"
import {
  createSeethingSwarmTypographyOnlyRuntimeClipCatalog,
  type SeethingSwarmRuntimeCharacterClip,
  type SeethingSwarmRuntimeClipCatalog,
} from "@game/data/src/SeethingSwarmRuntimeClipCatalog"
import type { CustomValueAuthoringOptions } from "@game/data/src/useCustomValueAuthoring"
import {
  createCanonicalValueId,
  createCustomValueId,
  getValueDisplayName,
  type CustomValueDefinition,
  type ValueId,
} from "@game/data/src/Value"
import { resolveValueAnimalId } from "@game/data/src/ValueAnimalAssociation"
import {
  createInitialValueProgress,
  createValueProgress,
} from "@game/data/src/ValueProgress"
import { rankValues } from "@game/data/src/ValueRanking"
import { VALUE_TO_ANIMAL_MAP } from "@game/data/src/ValueToAnimalMap"
import LocaleProvider from "@game/utils/src/LocaleContext"
import { describe, expect, it, jest } from "@jest/globals"
import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
  within,
} from "@testing-library/react-native"
import { Dimensions } from "react-native"
import NativeHub from "@/components/NativeHub"
import NativeSeethingSwarmAnimal from "@/components/NativeSeethingSwarmAnimal"
import { composeNativeHeroes99 } from "@/lib/ComposeNativeHeroes99"
import strip from "@/test/NativeHeroStrip"
import licensedRuntimeClipCatalog from "@/test/NativeValueAnimalCatalog"

jest.mock("@/lib/ComposeNativeHeroes99", () => ({
  composeNativeHeroes99: jest.fn(),
}))

jest.mock("@/generated/heroes99/Heroes99Assets", () => ({
  HEROES99_ASSETS: { layers: {} },
}))

jest.mocked(composeNativeHeroes99).mockResolvedValue(strip)

jest.mock("@/components/NativeSeethingSwarmAnimal", () => {
  const { View } =
    jest.requireActual<typeof import("react-native")>("react-native")
  return {
    __esModule: true,
    default: jest.fn(
      ({
        clip,
      }: {
        clip: SeethingSwarmRuntimeCharacterClip<number>
        shouldReduceMotion: boolean
      }) => (
        <View
          testID={`mock-seething-swarm-animal-${clip.animalId.replaceAll("/", "-")}`}
        />
      ),
    ),
  }
})

const activeDeck = createActiveDeck([])
const nativeAnimalRendererMock = jest.mocked(NativeSeethingSwarmAnimal)
const animalPresentationProps = Object.freeze({
  runtimeClipCatalog: createSeethingSwarmTypographyOnlyRuntimeClipCatalog(),
  shouldReduceMotion: false,
})

function getMappedAnimalId(valueId: ValueId) {
  const mapping = VALUE_TO_ANIMAL_MAP.find(
    ({ valueId: mappedValueId }) => mappedValueId === valueId,
  )
  if (!mapping) throw new Error(`Missing test animal mapping for ${valueId}`)
  return mapping.animalId
}

function createUnplayedRankedValues() {
  return rankValues(activeDeck, createInitialValueProgress(activeDeck))
}

function createRankedValuesWithEvidence(firstValueId = activeDeck.valueIds[0]) {
  const progressById = new Map(createInitialValueProgress(activeDeck))

  progressById.set(
    firstValueId,
    createValueProgress(firstValueId, {
      totalXp: 4,
      profileWins: 1,
      profileComparisons: 1,
      currentCycleWins: 1,
    }),
  )

  return rankValues(activeDeck, progressById)
}

function createCustomRankedValues() {
  const customValue = Object.freeze({
    kind: "custom",
    id: createCustomValueId("custom:00000000-0000-4000-8000-000000000777"),
    name: "🧠 Curiosity",
    definition: "Keep asking why and how.",
    creationOrdinal: 1,
    createdAt: "2026-09-01T00:00:00.000Z",
    updatedAt: "2026-09-01T00:00:00.000Z",
  }) satisfies CustomValueDefinition
  const customActiveDeck = createActiveDeck([customValue])
  const progressById = new Map(createInitialValueProgress(customActiveDeck))
  progressById.set(
    customValue.id,
    createValueProgress(customValue.id, {
      totalXp: 100,
      profileWins: 1,
      profileComparisons: 1,
      currentCycleWins: 1,
    }),
  )
  return Object.freeze({
    customValue,
    rankedValues: rankValues(customActiveDeck, progressById),
  })
}

function createHubCallbacks() {
  return {
    appearance: DEFAULT_HEROES99_APPEARANCE,
    onCustomize: jest.fn(),
    onShare: jest.fn(),
    onAddCustomValue: jest.fn(),
    onBrowseAllValues: jest.fn(),
    onOpenAchievements: jest.fn(),
    onOpenDataManagement: jest.fn(),
    onOpenMenu: jest.fn(),
    onStartBattle: jest.fn(),
  }
}

describe("NativeHub", () => {
  it("routes Menu from the open empty editor through the shared close acknowledgment", async () => {
    const callbacks = createHubCallbacks()
    const onClosed = jest.fn()
    await render(
      <NativeHub
        {...callbacks}
        {...animalPresentationProps}
        dataNotice={null}
        rankedValues={createUnplayedRankedValues()}
        customValueInvitation={{
          editorRequestId: 1,
          deckRevision: 0,
          isSaving: false,
          saveIssue: null,
          onApply: jest.fn(),
          onExport: jest
            .fn<CustomValueAuthoringOptions["onExport"]>()
            .mockResolvedValue(undefined),
          onNavigationBlockedChange: jest.fn(),
          onClosed,
        }}
      />,
    )
    await fireEvent.press(screen.getByRole("button", { name: "Menu" }))
    expect(onClosed).toHaveBeenCalledTimes(1)
    expect(callbacks.onOpenMenu).toHaveBeenCalledTimes(1)
    expect(screen.queryByLabelText("Value name")).not.toBeOnTheScreen()
  })

  it("retains one working header while entering and leaving the separate draft editor", async () => {
    const callbacks = createHubCallbacks()
    const onClosed = jest.fn()
    const onApply = jest.fn<CustomValueAuthoringOptions["onApply"]>()
    await render(
      <NativeHub
        {...callbacks}
        {...animalPresentationProps}
        dataNotice={null}
        rankedValues={createUnplayedRankedValues()}
        customValueInvitation={{
          editorRequestId: 1,
          deckRevision: 0,
          isSaving: false,
          saveIssue: null,
          onApply,
          onExport: jest
            .fn<CustomValueAuthoringOptions["onExport"]>()
            .mockResolvedValue(undefined),
          onNavigationBlockedChange: jest.fn(),
          onClosed,
        }}
      />,
    )
    expect(screen.getAllByRole("button", { name: "Menu" })).toHaveLength(1)
    expect(screen.getByLabelText("Value name")).toHaveDisplayValue("")
    expect(
      screen.queryByRole("button", { name: "Battle" }),
    ).not.toBeOnTheScreen()
    await fireEvent.press(screen.getByRole("button", { name: "Back" }))
    expect(onClosed).toHaveBeenCalledTimes(1)
    expect(onApply).not.toHaveBeenCalled()
    expect(screen.queryByLabelText("Value name")).not.toBeOnTheScreen()
    expect(screen.getByRole("header", { name: "Acceptance" })).toBeOnTheScreen()
    expect(screen.getByRole("button", { name: "Battle" })).toBeEnabled()
    expect(screen.getAllByRole("button", { name: "Menu" })).toHaveLength(1)
    await fireEvent.press(screen.getByRole("button", { name: "Menu" }))
    expect(callbacks.onOpenMenu).toHaveBeenCalledTimes(1)
  })

  it("keeps the native Home title, values, and actions in Mexican Spanish", async () => {
    const callbacks = createHubCallbacks()
    await render(
      <LocaleProvider locale="es-MX">
        <NativeHub
          {...callbacks}
          {...animalPresentationProps}
          dataNotice={null}
          rankedValues={createUnplayedRankedValues()}
        />
      </LocaleProvider>,
    )
    expect(
      screen.getByRole("header", { name: "¿Cuáles son tus valores, Mapache?" }),
    ).toBeOnTheScreen()
    expect(screen.getByRole("header", { name: "Aceptación" })).toBeOnTheScreen()
    const expectedActions = [
      ["Menú", callbacks.onOpenMenu],
      ["Agregar valor", callbacks.onAddCustomValue],
      ["Combatir", callbacks.onStartBattle],
      ["Personalizar mi tarjeta de valores", callbacks.onCustomize],
      ["Compartir mi tarjeta de valores", callbacks.onShare],
      ["Ver todos los valores", callbacks.onBrowseAllValues],
      ["Logros", callbacks.onOpenAchievements],
    ] as const
    const buttons = screen.getAllByRole("button")
    const hero = screen.getByRole("button", {
      name: "Tu personaje de Heroes99",
    })
    expect(buttons[1]).toBe(hero)
    const navigation = buttons.filter((button) => button !== hero)
    expect(navigation).toHaveLength(expectedActions.length)
    for (const [index, [label, callback]] of expectedActions.entries()) {
      expect(navigation[index]).toHaveTextContent(label)
      await fireEvent.press(screen.getByRole("button", { name: label }))
      expect(callback).toHaveBeenCalledTimes(1)
    }
    expect(screen.queryByRole("header", { name: "Acceptance" })).toBeNull()
  })

  it.each(["en", "es-MX"] as const)(
    "retains the full %s definition, rank, level and wide portrait together",
    async (locale) => {
      const english = locale === "en"
      const fitness = createCanonicalValueId("pvcs-2011:fitness")
      await render(
        <LocaleProvider locale={locale}>
          <NativeHub
            {...createHubCallbacks()}
            rankedValues={createRankedValuesWithEvidence(fitness).slice(0, 1)}
            runtimeClipCatalog={licensedRuntimeClipCatalog}
            shouldReduceMotion
            dataNotice={null}
          />
        </LocaleProvider>,
      )
      expect(
        screen.getByRole("header", {
          name: english
            ? "My Top Five Life Values"
            : "Mis cinco principales valores de vida",
        }),
      ).toBeOnTheScreen()
      const name = screen.getByRole("header", {
        name: english ? "Fitness" : "Condición física",
      })
      expect(name).not.toHaveProp("numberOfLines")
      expect(name.parent?.parent).toHaveStyle({ flexShrink: 0 })
      expect(
        screen.getByText(
          english
            ? "to be physically fit and strong"
            : "tener buena condición física y fuerza",
        ),
      ).not.toHaveProp("numberOfLines")
      expect(
        screen.getByLabelText(
          english ? "Rank 1, gold medal" : "Puesto 1, medalla de oro",
        ),
      ).toBeOnTheScreen()
      expect(
        screen.getByText(english ? "Level 3" : "Nivel 3"),
      ).toBeOnTheScreen()
      const portrait = screen.getByTestId(`hub-animal-${fitness}`, {
        includeHiddenElements: true,
      })
      expect(portrait).toHaveStyle({ width: 165, height: 87 })
      expect(portrait.parent).toHaveStyle({ flexShrink: 0 })
    },
  )

  it.each([
    {
      device: "iPhone SE",
      width: 320,
      height: 568,
      title: 18,
      name: 16,
      battle: 20,
      secondary: 14,
      hero: 112,
    },
    {
      device: "iPhone 13",
      width: 390,
      height: 844,
      title: 21.9375,
      name: 18,
      battle: 24,
      secondary: 16,
      hero: 143.5,
    },
  ])(
    "resolves the $device Home layout at default and doubled text",
    async ({ width, height, title, name, battle, secondary, hero }) => {
      const original = {
        window: Dimensions.get("window"),
        screen: Dimensions.get("screen"),
      }
      try {
        for (const fontScale of [1, 2]) {
          const size = { ...original.window, width, height, fontScale }
          Dimensions.set({ window: size, screen: size })
          const { unmount } = await render(
            <NativeHub
              {...createHubCallbacks()}
              {...animalPresentationProps}
              rankedValues={createRankedValuesWithEvidence().slice(0, 1)}
              dataNotice={null}
            />,
          )
          expect(screen.getByText("My Top Five Life Values")).toHaveStyle({
            fontSize: title,
          })
          const value = screen.getByRole("header", { name: "Acceptance" })
          expect(value).toHaveStyle({ fontSize: name })
          expect(value.parent?.parent).toHaveStyle({
            flexBasis: 96 * fontScale,
          })
          expect(
            screen.getByRole("button", { name: "Your Heroes99 character" }),
          ).toHaveStyle({ width: hero, height: 96 })
          expect(screen.getByText("Battle")).toHaveStyle({ fontSize: battle })
          expect(screen.getByText("Share my values card")).toHaveStyle({
            fontSize: secondary,
          })
          expect(screen.getByRole("button", { name: "Battle" })).toHaveStyle({
            minHeight: 44,
            flexBasis: 128 * fontScale,
          })
          const roster = screen.getByLabelText("Your values")
          expect(roster).toHaveStyle({ height: 0, flexGrow: 1 })
          expect(roster.parent).toHaveStyle({ minHeight: 128 * fontScale })
          await unmount()
        }
      } finally {
        await act(() => Dimensions.set(original))
      }
    },
  )

  it("keeps the pending Spanish Battle control available to cancel", async () => {
    const callbacks = createHubCallbacks()
    await render(
      <LocaleProvider locale="es-MX">
        <NativeHub
          {...callbacks}
          {...animalPresentationProps}
          rankedValues={createUnplayedRankedValues().slice(0, 1)}
          dataNotice={null}
          isBattlePending
        />
      </LocaleProvider>,
    )
    const cancel = screen.getByRole("button", {
      name: "Preparando batalla. Presiona para cancelar.",
      busy: true,
    })
    expect(within(cancel).getByText("Preparando…")).toBeVisible()
    expect(screen.getByText("Combatir")).toHaveStyle({ opacity: 0 })
    await fireEvent.press(cancel)
    expect(callbacks.onStartBattle).toHaveBeenCalledTimes(1)
  })

  it("admits attention after a completed press while retaining decoded calm art", async () => {
    const rankedValues = createRankedValuesWithEvidence()
    const catalog = {
      ...licensedRuntimeClipCatalog,
      animals: licensedRuntimeClipCatalog.animals.map((animal) => ({
        ...animal,
        characterClips: ["idle", "crouch", "jump", "fall", "land"].map(
          (animationId, index) => ({
            ...animal.characterClips[0],
            animationId,
            relativePath: `${animal.animalId}/${animationId}.png`,
            asset: animal.characterClips[0].asset * 10 + index,
          }),
        ),
      })),
      characterClipCount: licensedRuntimeClipCatalog.characterClipCount * 5,
    } satisfies SeethingSwarmRuntimeClipCatalog<number>
    await render(
      <NativeHub
        {...createHubCallbacks()}
        rankedValues={rankedValues}
        runtimeClipCatalog={catalog}
        dataNotice={null}
        shouldReduceMotion={false}
      />,
    )
    const animalId = resolveValueAnimalId(rankedValues[0].definition.id)
    const row = screen.getByTestId(
      `hub-animal-${rankedValues[0].definition.id}`,
      { includeHiddenElements: true },
    )
    expect(row).toHaveStyle({ width: 72, height: 72 })
    await act(async () => {
      for (const [props] of nativeAnimalRendererMock.mock.calls)
        props.onReady?.()
    })
    await fireEvent(row, "pressIn")
    expect(
      nativeAnimalRendererMock.mock.calls
        .filter(([props]) => props.clip.animalId === animalId)
        .at(-1)?.[0].playbackIdentity,
    ).toContain(":false")
    await fireEvent(row, "pressOut")
    await fireEvent.press(row)
    const attended = nativeAnimalRendererMock.mock.calls
      .filter(
        ([props]) =>
          props.clip.animalId === animalId &&
          props.clip.animationId === "crouch",
      )
      .at(-1)?.[0]
    expect(attended?.playbackMode).toBe("one-shot")
    expect(attended?.frameDurationMs).toBe(100)
    await act(async () => attended?.onPlaybackComplete?.())
    const calm = nativeAnimalRendererMock.mock.calls
      .filter(
        ([props]) =>
          props.clip.animalId === animalId && props.clip.animationId === "idle",
      )
      .at(-1)?.[0]
    expect(calm?.geometry.integerScale).toBe(3)
    expect(calm?.playbackMode).toBe("loop")
    expect(calm?.frameDurationMs).toBe(160)
  })

  it("keeps the complete unranked roster available and exposes the explicit actions", async () => {
    const callbacks = createHubCallbacks()
    const user = userEvent.setup()
    await render(
      <NativeHub
        {...callbacks}
        {...animalPresentationProps}
        dataNotice={null}
        rankedValues={createUnplayedRankedValues()}
      />,
    )
    expect(screen.getByText("My Values")).toBeOnTheScreen()
    expect(
      screen.getByRole("header", { name: "What Are Your Values, Mapache?" }),
    ).toBeOnTheScreen()
    expect(screen.queryByText("Home screen")).toBeNull()
    expect(
      screen.queryByText("Play free at WhatAreYourValuesMapache.com"),
    ).toBeNull()
    expect(screen.getByText(/Not ranked yet/)).toBeOnTheScreen()
    expect(screen.queryByText("#1")).toBeNull()
    for (const { definition } of createUnplayedRankedValues()) {
      const name = getValueDisplayName(definition)
      expect(
        screen.getByText(name, {
          normalizer: (text) => text.replaceAll("\u00ad", ""),
        }),
      ).toHaveProp("accessibilityLabel", name)
    }
    for (const [label, callback] of [
      ["Browse All Values", callbacks.onBrowseAllValues],
      ["Achievements", callbacks.onOpenAchievements],
      ["Add value", callbacks.onAddCustomValue],
      ["Menu", callbacks.onOpenMenu],
      ["Customize my values card", callbacks.onCustomize],
      ["Share my values card", callbacks.onShare],
      ["Battle", callbacks.onStartBattle],
    ] as const) {
      await user.press(screen.getByRole("button", { name: label }))
      expect(callback).toHaveBeenCalledTimes(1)
    }
  })

  it("keeps the complete earned ranking after the Top Five and shows backup feedback", async () => {
    const rankedValues = createRankedValuesWithEvidence()
    await render(
      <NativeHub
        {...createHubCallbacks()}
        {...animalPresentationProps}
        dataNotice={null}
        importConfirmation={{
          summary: "Backup restored",
          message: "Your imported data is ready.",
        }}
        rankedValues={rankedValues}
      />,
    )
    expect(
      screen.getByRole("header", { name: "My Top Five Life Values" }),
    ).toBeOnTheScreen()
    expect(
      screen.getByLabelText("Your imported data is ready."),
    ).toBeOnTheScreen()
    expect(screen.getByText("#1")).toBeOnTheScreen()
    expect(
      screen.getByRole("header", {
        name: getValueDisplayName(rankedValues[0].definition),
      }),
    ).toBeOnTheScreen()
    expect(screen.getAllByText("Level 3").length).toBeGreaterThan(0)
    expect(screen.getByText("#6")).toBeOnTheScreen()
    expect(screen.getByText("All Other Values")).toBeOnTheScreen()
    expect(
      screen.getByRole("header", {
        name: getValueDisplayName(rankedValues.at(-1)!.definition),
      }),
    ).toBeOnTheScreen()
  })

  it("retains readable values when animal delivery fails and respects Reduced Motion", async () => {
    const rankedValues = createRankedValuesWithEvidence()
    await render(
      <NativeHub
        {...createHubCallbacks()}
        runtimeClipCatalog={licensedRuntimeClipCatalog}
        dataNotice={null}
        rankedValues={rankedValues}
        shouldReduceMotion
      />,
    )
    expect(
      Array.from(
        new Set(
          nativeAnimalRendererMock.mock.calls.map(
            ([{ clip }]) => clip.animalId,
          ),
        ),
      ),
    ).toEqual(
      Array.from(
        new Set(
          rankedValues.map(({ definition }) =>
            getMappedAnimalId(definition.id),
          ),
        ),
      ),
    )
    expect(
      nativeAnimalRendererMock.mock.calls.every(
        ([props]) => props.shouldReduceMotion,
      ),
    ).toBe(true)
    await act(async () =>
      nativeAnimalRendererMock.mock.calls[0][0].onLoadError?.(),
    )
    expect(screen.getByText("#1")).toBeOnTheScreen()
    expect(
      screen.getByRole("header", {
        name: getValueDisplayName(rankedValues[0].definition),
      }),
    ).toBeOnTheScreen()
  })

  it("uses the battle-assigned Custom Value animal without incidental navigation", async () => {
    const callbacks = createHubCallbacks()
    const { rankedValues, customValue } = createCustomRankedValues()
    await render(
      <NativeHub
        {...callbacks}
        runtimeClipCatalog={licensedRuntimeClipCatalog}
        dataNotice={null}
        rankedValues={rankedValues}
        shouldReduceMotion={false}
      />,
    )
    expect(screen.getByText("🧠 Curiosity")).toBeOnTheScreen()
    expect(
      nativeAnimalRendererMock.mock.calls.some(
        ([{ clip }]) => clip.animalId === resolveValueAnimalId(customValue.id),
      ),
    ).toBe(true)
    await fireEvent.press(
      screen.getByTestId(`hub-animal-${customValue.id}`, {
        includeHiddenElements: true,
      }),
    )
    expect(callbacks.onBrowseAllValues).not.toHaveBeenCalled()
  })
})
