import { createActiveDeck } from "@game/data/src/ActiveDeck"
import { getLocaleCatalog } from "@game/data/src/LocalizationCatalog"
import { createSeethingSwarmTypographyOnlyRuntimeClipCatalog } from "@game/data/src/SeethingSwarmRuntimeClipCatalog"
import {
  createCanonicalValueId,
  createCustomValueId,
  type CustomValueDefinition,
} from "@game/data/src/Value"
import { createInitialValueProgress } from "@game/data/src/ValueProgress"
import { rankValues } from "@game/data/src/ValueRanking"
import { describe, expect, it, jest } from "@jest/globals"
import {
  render,
  screen,
  userEvent,
  within,
} from "@testing-library/react-native"
import { PixelRatio } from "react-native"
import NativeValueDetailsCard from "@/components/NativeValueDetailsCard"
import licensedRuntimeClipCatalog from "@/test/NativeValueAnimalCatalog"

const ingenuity = Object.freeze({
  kind: "custom",
  id: createCustomValueId("custom:00000000-0000-4000-8000-000000000001"),
  name: "Ingenuity",
  definition: "Ability to solve problems creatively.",
  creationOrdinal: 1,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
}) satisfies CustomValueDefinition

function createRankedValues(customValues: readonly CustomValueDefinition[]) {
  const activeDeck = createActiveDeck(customValues)
  return rankValues(activeDeck, createInitialValueProgress(activeDeck))
}

describe("NativeValueDetailsCard", () => {
  it.each(["en", "es-MX"] as const)(
    "keeps the wide portrait, earned medal, partial XP and full %s definition together",
    async (locale) => {
      const fitnessId = createCanonicalValueId("pvcs-2011:fitness")
      const fitness = createRankedValues([]).find(
        ({ definition }) => definition.id === fitnessId,
      )
      if (!fitness) throw new Error("Expected Fitness")
      const english = locale === "en"
      await render(
        <NativeValueDetailsCard
          rankedValue={{
            ...fitness,
            rank: 1,
            progress: {
              ...fitness.progress,
              totalXp: 16,
              profileWins: 4,
              profileComparisons: 4,
            },
          }}
          showRank
          runtimeClipCatalog={licensedRuntimeClipCatalog}
          shouldReduceMotion
          isHighlighted={false}
          isPersistencePending={false}
          onDelete={jest.fn()}
          onEdit={jest.fn()}
          localization={getLocaleCatalog(locale)}
        />,
      )

      const heading = screen.getByRole("header", {
        name: english ? "Fitness" : "Condición física",
      })
      expect(heading.parent?.parent).toHaveStyle({
        flexBasis: 96 * PixelRatio.getFontScale(),
        flexGrow: 1,
        flexShrink: 0,
      })
      const animal = screen.getByTestId(
        `all-values-animal-${fitness.definition.id}`,
        { includeHiddenElements: true },
      )
      expect(animal).toHaveStyle({ width: 165, height: 87 })
      expect(animal.parent).toHaveStyle({ borderWidth: 4, flexShrink: 0 })
      expect(
        screen.getByLabelText(
          english ? "Rank 1, gold medal" : "Puesto 1, medalla de oro",
        ),
      ).toBeOnTheScreen()
      expect(
        screen.getByText(english ? "Level 9" : "Nivel 9"),
      ).toBeOnTheScreen()
      expect(screen.getByText("1/2 XP")).toBeOnTheScreen()
      const meter = screen.getByRole("progressbar", {
        name: english ? "XP toward Level 10" : "XP para alcanzar el nivel 10",
      })
      expect(meter).toHaveAccessibilityValue({ min: 0, now: 1, max: 2 })
      expect(meter).toHaveStyle({ height: 8, borderWidth: 1 })
      expect(
        screen.getByText(
          english
            ? "“to be physically fit and strong”"
            : "“tener buena condición física y fuerza”",
        ),
      ).not.toHaveProp("numberOfLines")
    },
  )

  it("presents canonical rank and definition without Custom Value actions", async () => {
    const [acceptance] = createRankedValues([])
    if (!acceptance) throw new Error("Canonical test value is unavailable")

    const cardProps = {
      runtimeClipCatalog: createSeethingSwarmTypographyOnlyRuntimeClipCatalog(),
      shouldReduceMotion: true,
      isHighlighted: false,
      isPersistencePending: false,
      showRank: true,
      onDelete: jest.fn(),
      onEdit: jest.fn(),
    }
    const { rerender } = await render(
      <NativeValueDetailsCard {...cardProps} rankedValue={acceptance} />,
    )

    const details = screen.getByLabelText("Acceptance details")
    expect(details).toHaveStyle({ borderWidth: 4, padding: 8 })
    expect(
      within(details).getByLabelText("Rank 1, gold medal"),
    ).toBeOnTheScreen()
    expect(within(details).getByText("#1")).toBeOnTheScreen()
    expect(
      within(details).getByText("“to be accepted as I am”"),
    ).toBeOnTheScreen()
    expect(within(details).queryByText("Yours")).toBeNull()
    expect(within(details).queryByRole("button", { name: "Edit" })).toBeNull()
    expect(within(details).queryByRole("button", { name: "Delete" })).toBeNull()
    for (const [rank, label, text] of [
      [11, "Rank 11, bronze medal", "#11"],
      [16, "Rank 16", "#16"],
    ] as const) {
      await rerender(
        <NativeValueDetailsCard
          {...cardProps}
          rankedValue={{ ...acceptance, rank }}
        />,
      )
      expect(screen.getByLabelText(label)).toBeOnTheScreen()
      expect(screen.getByText(text)).toBeOnTheScreen()
      expect(screen.queryByLabelText("Rank 1, gold medal")).toBeNull()
    }
  })

  it("routes highlighted Custom Value actions and locks them during persistence", async () => {
    const onDelete = jest.fn()
    const onEdit = jest.fn()
    const user = userEvent.setup()
    const rankedValue = createRankedValues([ingenuity]).find(
      ({ definition }) => definition.id === ingenuity.id,
    )
    if (!rankedValue) throw new Error("Custom test value is unavailable")

    const { rerender } = await render(
      <NativeValueDetailsCard
        isHighlighted
        isPersistencePending={false}
        rankedValue={rankedValue}
        showRank={false}
        runtimeClipCatalog={createSeethingSwarmTypographyOnlyRuntimeClipCatalog()}
        shouldReduceMotion
        onDelete={onDelete}
        onEdit={onEdit}
      />,
    )

    const details = screen.getByLabelText("Ingenuity details")
    expect(details).toHaveStyle({ borderWidth: 8, padding: 4 })
    expect(details).toHaveProp(
      "className",
      expect.stringContaining("border-mapache-vivid-primary-cyan"),
    )
    expect(
      within(details).queryByLabelText(`Rank ${rankedValue.rank}`),
    ).toBeNull()
    expect(within(details).getByText("Yours")).toBeOnTheScreen()
    expect(
      within(details).getByText("“Ability to solve problems creatively.”"),
    ).toBeOnTheScreen()

    await user.press(within(details).getByRole("button", { name: "Edit" }))
    await user.press(within(details).getByRole("button", { name: "Delete" }))
    expect(onEdit).toHaveBeenCalledTimes(1)
    expect(onDelete).toHaveBeenCalledTimes(1)

    await rerender(
      <NativeValueDetailsCard
        isHighlighted
        isPersistencePending
        rankedValue={rankedValue}
        showRank={false}
        runtimeClipCatalog={createSeethingSwarmTypographyOnlyRuntimeClipCatalog()}
        shouldReduceMotion
        onDelete={onDelete}
        onEdit={onEdit}
      />,
    )

    expect(screen.getByRole("button", { name: "Edit" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled()
  })
})
