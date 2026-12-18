import { CUSTOM_VALUE_NAME_MAX_GRAPHEMES } from "@game/data/src/CustomValueValidation"
import { getLocaleCatalog } from "@game/data/src/LocalizationCatalog"
import { createSeethingSwarmTypographyOnlyRuntimeClipCatalog } from "@game/data/src/SeethingSwarmRuntimeClipCatalog"
import { createCustomValueId, getValueDisplayName } from "@game/data/src/Value"
import { resolveValueAnimalId } from "@game/data/src/ValueAnimalAssociation"
import { createBattleExitResults } from "@game/machines/src/BattleExitResults"
import {
  applyBattleChoice,
  applyDeckRevision,
  createInitialBattleProfile,
} from "@game/machines/src/BattleProfile"
import { projectBattlePair } from "@game/machines/src/BattleScheduler"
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
import { useState, type ComponentProps } from "react"
import { PixelRatio, StyleSheet } from "react-native"
import NativeResultsPresentation from "@/components/NativeResults"
import { Text } from "@/components/ui/text"
import { FLUENT_MEDAL_ARTWORK } from "@/lib/FluentMedalArtwork"
import licensedRuntimeClipCatalog from "@/test/NativeValueAnimalCatalog"

function NativeResults(
  props: Omit<
    ComponentProps<typeof NativeResultsPresentation>,
    | "areRowPositionsSettled"
    | "isPresentationComplete"
    | "onSettleRowPositions"
    | "onPresentationCompleted"
  >,
) {
  const [settled, setSettled] = useState(false)
  const [complete, setComplete] = useState(false)
  return (
    <NativeResultsPresentation
      {...props}
      areRowPositionsSettled={settled}
      isPresentationComplete={complete}
      onSettleRowPositions={() => setSettled(true)}
      onPresentationCompleted={() => setComplete(true)}
    />
  )
}

function createResults(
  entry = createInitialBattleProfile("native-results-test-seed"),
  winnerId = projectBattlePair(entry.activeDeck, entry.scheduler)[0],
) {
  const committed = applyBattleChoice({
    profile: entry,
    winnerId,
    expectedScheduler: entry.scheduler,
  })
  const results = createBattleExitResults(entry, committed.profile)
  if (!results) throw new Error("Test Results could not be derived")
  return results
}

describe("Native Battle-exit Results", () => {
  it("returns to a completed visit with its actual rank and Profile Level, without restarting", async () => {
    jest.useFakeTimers()
    try {
      const results = createResults()
      const props = {
        results,
        openedAt: new Date().toISOString(),
        runtimeClipCatalog:
          createSeethingSwarmTypographyOnlyRuntimeClipCatalog(),
        shouldReduceMotion: false,
        onOpenMenu: jest.fn(),
        onSeeValues: jest.fn(),
        onKeepBattling: jest.fn(),
      }
      const first = await render(<NativeResults {...props} />)
      await act(async () =>
        jest.advanceTimersByTime(results.presentationDurationMs + 100),
      )
      expect(screen.getByText("Profile Level 3")).toBeOnTheScreen()
      await first.unmount()
      await render(<NativeResults {...props} />)
      expect(screen.getByText("Profile Level 3")).toBeOnTheScreen()
      expect(screen.getByText("#1")).toBeOnTheScreen()
      expect(screen.queryByText("Profile Level 1")).toBeNull()
    } finally {
      jest.useRealTimers()
    }
  })
  it.each(["en", "es-MX"] as const)(
    "shows bundled final medals with localized %s summaries under Reduced Motion",
    async (locale) => {
      const results = createResults()
      const copy = getLocaleCatalog(locale)
      const winner = results.values[0]
      await render(
        <LocaleProvider locale={locale}>
          <NativeResults
            results={results}
            runtimeClipCatalog={createSeethingSwarmTypographyOnlyRuntimeClipCatalog()}
            shouldReduceMotion
            onOpenMenu={jest.fn()}
            onSeeValues={jest.fn()}
            onKeepBattling={jest.fn()}
          />
        </LocaleProvider>,
      )
      const row = screen.getByLabelText(
        copy.interfaceCopy.screen.valueResult(
          "1",
          getValueDisplayName(winner.definition, copy.values),
          "3",
          "4",
          copy.interfaceCopy.rank.medal(1, copy.interfaceCopy.rank.gold),
        ),
      )
      expect(row).toBeOnTheScreen()
      const acceptance = screen.getByLabelText(/, (Acceptance|Aceptación),/)
      const wrappedName =
        locale === "en" ? "Accep\u00adtance" : "Acep\u00adta\u00adción"
      const visibleName = within(acceptance).getByText(wrappedName)
      expect(visibleName).toBeOnTheScreen()
      expect(visibleName.parent).toHaveStyle({
        flexBasis: 56 * PixelRatio.getFontScale(),
        flexShrink: 0,
      })
      const medals = row.queryAll(
        (element) => element.props.source === FLUENT_MEDAL_ARTWORK.gold,
      )
      expect(medals).toHaveLength(1)
      const [medal] = medals
      expect(medal.props.accessible).toBe(false)
      expect(medal.props.accessibilityElementsHidden).toBe(true)
      expect(screen.queryAllByRole("image")).toHaveLength(0)
    },
  )

  it("keeps a long custom name and its portrait together while rank settles before XP", async () => {
    jest.useFakeTimers()
    try {
      const name = "🦝".repeat(CUSTOM_VALUE_NAME_MAX_GRAPHEMES)
      const id = createCustomValueId(
        "custom:00000000-0000-4000-8000-000000000001",
      )
      const { profile } = applyDeckRevision({
        profile: createInitialBattleProfile("results-roster"),
        revisedCustomValues: [
          {
            kind: "custom",
            id,
            name,
            definition: "A player-defined value.",
            creationOrdinal: 1,
            createdAt: "2026-07-24T00:00:00.000Z",
            updatedAt: "2026-07-24T00:00:00.000Z",
          },
        ],
      })
      const results = createResults(profile, id)
      const onKeepBattling = jest.fn()
      await render(
        <NativeResults
          results={results}
          runtimeClipCatalog={licensedRuntimeClipCatalog}
          shouldReduceMotion={false}
          onOpenMenu={jest.fn()}
          onSeeValues={jest.fn()}
          onKeepBattling={onKeepBattling}
        />,
      )

      await act(async () => jest.advanceTimersByTime(900))
      const summary = `Rank 1, gold medal, ${name}, Level 3, 4 total XP.`
      const row = screen.getByLabelText(summary)
      const card = within(row)
      const animal = card.getByTestId(
        `seething-swarm-animal-${resolveValueAnimalId(id)}-image`,
        { includeHiddenElements: true },
      )
      await fireEvent(animal, "load")
      expect(card.getByText(name)).toBeOnTheScreen()
      expect(card.getByText(name).parent).toHaveStyle({
        flexBasis: "100%",
        flexShrink: 0,
      })
      const placeholder = card.getByText(`#${results.values.length}`, {
        includeHiddenElements: true,
      })
      expect(placeholder).toHaveStyle({ opacity: 0 })
      expect(placeholder).not.toHaveStyle({ display: "none" })
      const counting = card.getByText(/^#\d+$/)
      expect(counting).toHaveStyle({ fontVariant: ["tabular-nums"] })
      expect(counting).not.toHaveTextContent(/^#1$/)
      await fireEvent.press(row)
      expect(counting).not.toHaveTextContent(/^#1$/)
      await fireEvent(row, "focus")
      expect(card.getByText("#1")).toBeOnTheScreen()
      expect(card.getByText("1/2 XP")).toBeOnTheScreen()
      expect(screen.getByText("Profile Level 1")).toBeOnTheScreen()
      await fireEvent.press(
        screen.getByRole("button", { name: "Keep battling" }),
      )
      expect(onKeepBattling).toHaveBeenCalledTimes(1)
      await act(async () =>
        jest.advanceTimersByTime(results.presentationDurationMs),
      )
      expect(card.getByText("Level 3")).toBeOnTheScreen()
      expect(card.getByText("0/2 XP")).toBeOnTheScreen()
      expect(screen.getByText("Profile Level 3")).toBeOnTheScreen()
      expect(screen.getByLabelText(summary)).toBe(row)
      expect(animal).toBeOnTheScreen()
    } finally {
      jest.useRealTimers()
    }
  })

  it("expires Saved locally without removing its reserved content or restarting on remount", async () => {
    jest.useFakeTimers()
    try {
      const openedAt = new Date().toISOString()
      const props = {
        results: createResults(),
        openedAt,
        runtimeClipCatalog:
          createSeethingSwarmTypographyOnlyRuntimeClipCatalog(),
        shouldReduceMotion: true,
        onOpenMenu: jest.fn(),
        onSeeValues: jest.fn(),
        onKeepBattling: jest.fn(),
      }
      const { unmount } = await render(<NativeResults {...props} />)
      expect(screen.getByText("✓ Saved locally")).toBeOnTheScreen()
      await act(async () => jest.advanceTimersByTime(5000))
      expect(screen.queryByText("✓ Saved locally")).toBeNull()
      expect(
        screen.getByText("✓ Saved locally", { includeHiddenElements: true }),
      ).toBeTruthy()
      await unmount()
      await render(<NativeResults {...props} />)
      expect(screen.queryByText("✓ Saved locally")).toBeNull()
    } finally {
      jest.useRealTimers()
    }
  })
  it("starts in entry order before bringing the canonical reward into the virtualized roster", async () => {
    jest.useFakeTimers()
    try {
      const results = createResults()
      await render(
        <NativeResults
          results={results}
          runtimeClipCatalog={createSeethingSwarmTypographyOnlyRuntimeClipCatalog()}
          shouldReduceMotion={false}
          onOpenMenu={jest.fn()}
          onSeeValues={jest.fn()}
          onKeepBattling={jest.fn()}
        />,
      )
      expect(
        screen.getByLabelText(/Rank 2, gold medal, Acceptance/),
      ).toBeOnTheScreen()
      await act(async () => jest.advanceTimersByTime(50))
      const winner = results.values[0]
      const row = screen.getByLabelText(
        `Rank 1, gold medal, ${getValueDisplayName(winner.definition)}, Level 3, 4 total XP.`,
      )
      expect(row).toBeOnTheScreen()
      const cells = screen.container.queryAll(
        (element) =>
          StyleSheet.flatten(element.props.style)?.zIndex ===
            results.values.length &&
          typeof element.props.onLayout === "function" &&
          typeof element.props.onFocusCapture === "function",
      )
      expect(cells.length).toBeGreaterThan(0)
      expect(
        cells.some(
          (cell) =>
            cell.queryAll(
              (element) =>
                element.props.accessibilityLabel ===
                row.props.accessibilityLabel,
            ).length > 0,
        ),
      ).toBe(true)
      expect(screen.getByText("Profile Level 1")).toBeOnTheScreen()
      const summary = row.props.accessibilityLabel
      for (const [advanceMs, medal] of [
        [0, "bronze"],
        [650, "silver"],
        [900, "gold"],
      ] as const) {
        await act(async () => jest.advanceTimersByTime(advanceMs))
        expect(
          row.queryAll(
            (element) => element.props.source === FLUENT_MEDAL_ARTWORK[medal],
          ),
        ).toHaveLength(1)
        expect(row.props.accessibilityLabel).toBe(summary)
      }
    } finally {
      jest.useRealTimers()
    }
  })

  it("fills through intermediate Levels for 3.7 seconds without blocking actions", async () => {
    jest.useFakeTimers()
    try {
      const onSeeValues = jest.fn()
      await render(
        <NativeResults
          results={createResults()}
          runtimeClipCatalog={createSeethingSwarmTypographyOnlyRuntimeClipCatalog()}
          shouldReduceMotion={false}
          onOpenMenu={jest.fn()}
          onSeeValues={onSeeValues}
          onKeepBattling={jest.fn()}
        />,
      )

      expect(screen.getByText("Profile Level 1")).toBeOnTheScreen()
      await act(async () => jest.advanceTimersByTime(900))
      const profile = screen.getByLabelText(
        /Profile XP 4, \+4\. Profile Level 3\./,
      )
      const profileFill = profile.queryAll(
        (element) =>
          typeof StyleSheet.flatten(element.props.style)?.flex === "number",
      )[0]!
      expect(StyleSheet.flatten(profileFill.props.style)?.flex).toBeCloseTo(
        73.630387,
      )
      expect(screen.getByText("Profile Level 1")).toBeOnTheScreen()
      await act(async () => jest.advanceTimersByTime(950))
      expect(screen.getByText("Profile Level 2")).toBeOnTheScreen()
      await act(async () => jest.advanceTimersByTime(1_800))
      expect(screen.getByText("Profile Level 2")).toBeOnTheScreen()
      await act(async () => jest.advanceTimersByTime(50))
      expect(screen.getByText("Profile Level 3")).toBeOnTheScreen()
      expect(screen.getByText(/Profile XP 4/)).toBeOnTheScreen()
      await fireEvent.press(
        screen.getByRole("button", { name: "See my values" }),
      )
      expect(onSeeValues).toHaveBeenCalledTimes(1)
    } finally {
      jest.useRealTimers()
    }
  })

  it.each(["scrollBeginDrag", "focus"])(
    "keeps the XP clock running after %s",
    async (interaction) => {
      jest.useFakeTimers()
      try {
        await render(
          <NativeResults
            results={createResults()}
            runtimeClipCatalog={createSeethingSwarmTypographyOnlyRuntimeClipCatalog()}
            shouldReduceMotion={false}
            onOpenMenu={jest.fn()}
            onSeeValues={jest.fn()}
            onKeepBattling={jest.fn()}
          />,
        )
        await act(async () => jest.advanceTimersByTime(900))
        await fireEvent(
          interaction === "focus"
            ? screen.getByRole("button", { name: "See my values" })
            : screen.getByLabelText("Your value results"),
          interaction,
        )
        expect(screen.getByText("Profile Level 1")).toBeOnTheScreen()
        await act(async () => jest.advanceTimersByTime(950))
        expect(screen.getByText("Profile Level 2")).toBeOnTheScreen()
        await act(async () => jest.advanceTimersByTime(1_850))
        expect(screen.getByText("Profile Level 3")).toBeOnTheScreen()
        expect(screen.getByText(/Profile XP 4/)).toBeOnTheScreen()
      } finally {
        jest.useRealTimers()
      }
    },
  )

  it("shows exact profile progress and keeps both safe-area actions available", async () => {
    const user = userEvent.setup()
    const onSeeValues = jest.fn()
    const onKeepBattling = jest.fn()
    await render(
      <NativeResults
        notifications={<Text>Achievement notice</Text>}
        results={createResults()}
        runtimeClipCatalog={createSeethingSwarmTypographyOnlyRuntimeClipCatalog()}
        shouldReduceMotion
        onOpenMenu={jest.fn()}
        onSeeValues={onSeeValues}
        onKeepBattling={onKeepBattling}
      />,
    )

    expect(screen.getByText("Results")).toBeOnTheScreen()
    expect(screen.getByText("Achievement notice")).toBeOnTheScreen()
    expect(screen.getByText(/Profile XP 4/)).toBeOnTheScreen()
    await user.press(screen.getByRole("button", { name: "See my values" }))
    await user.press(screen.getByRole("button", { name: "Keep battling" }))
    expect(onSeeValues).toHaveBeenCalledTimes(1)
    expect(onKeepBattling).toHaveBeenCalledTimes(1)
  })
})
