import { createActiveDeck, type ActiveDeck } from "@game/data/src/ActiveDeck"
import { getLocaleCatalog } from "@game/data/src/LocalizationCatalog"
import { createSeethingSwarmTypographyOnlyRuntimeClipCatalog } from "@game/data/src/SeethingSwarmRuntimeClipCatalog"
import {
  createCanonicalValueId,
  createCustomValueId,
  type CustomValueDefinition,
} from "@game/data/src/Value"
import {
  createInitialValueProgress,
  createValueProgress,
} from "@game/data/src/ValueProgress"
import { rankValues } from "@game/data/src/ValueRanking"
import { describe, expect, it, jest } from "@jest/globals"
import {
  render,
  screen,
  userEvent,
  within,
} from "@testing-library/react-native"
import NativeAllValues from "@/components/NativeAllValues"

function createRankedValues(activeDeck: ActiveDeck) {
  return rankValues(activeDeck, createInitialValueProgress(activeDeck))
}

function createRankedValuesWithEvidence() {
  const activeDeck = createActiveDeck([])
  const progressById = new Map(createInitialValueProgress(activeDeck))
  const firstValueId = activeDeck.valueIds[0]
  if (!firstValueId) throw new Error("Canonical test value is unavailable")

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

function createIngenuityDeck() {
  return createActiveDeck([
    Object.freeze({
      kind: "custom",
      id: createCustomValueId("custom:00000000-0000-4000-8000-000000000001"),
      name: "Ingenuity",
      definition: "Ability to solve problems creatively.",
      creationOrdinal: 1,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    }) satisfies CustomValueDefinition,
  ])
}

function createCallbacks() {
  return {
    runtimeClipCatalog: createSeethingSwarmTypographyOnlyRuntimeClipCatalog(),
    shouldReduceMotion: true,
    onOpenMenu: jest.fn(),
    onAddCustomValue: jest.fn(),
    onClose: jest.fn(),
    onDeleteCustomValue: jest.fn(),
    onUpdateCustomValue: jest.fn(),
  }
}

function getLegacyCustomDetails() {
  const customDetails = screen
    .getAllByLabelText("Ingenuity details")
    .find((details) => within(details).queryByRole("button", { name: "Edit" }))
  if (!customDetails)
    throw new Error("Expected the retained custom Ingenuity details")
  return customDetails
}

describe("NativeAllValues", () => {
  it.each(["en", "es-MX"] as const)(
    "shows the full %s meaning and initial XP without a rank or empty portrait",
    async (locale) => {
      const english = locale === "en"
      const id = createCanonicalValueId(
        english ? "pvcs-2011:dependability" : "pvcs-2011:self-esteem",
      )
      const values = createRankedValues(createActiveDeck([])).filter(
        ({ definition }) => definition.id === id,
      )
      await render(
        <NativeAllValues
          {...createCallbacks()}
          rankedValues={values}
          localization={getLocaleCatalog(locale)}
        />,
      )

      const heading = screen.getByRole("header", {
        name: english ? "Dependability" : "Autoestima",
      })
      expect(heading).toHaveTextContent(
        english ? "De\u00adpend\u00adability" : "Au\u00adtoes\u00adti\u00adma",
      )
      expect(screen.queryByText("#1")).toBeNull()
      expect(
        screen.queryByTestId(`all-values-animal-${id}`, {
          includeHiddenElements: true,
        }),
      ).toBeNull()
      expect(
        screen.getByText(english ? "Level 1" : "Nivel 1"),
      ).toBeOnTheScreen()
      expect(screen.getByText("0/2 XP")).toBeOnTheScreen()
      expect(
        screen.getByRole("progressbar", {
          name: english ? "XP toward Level 2" : "XP para alcanzar el nivel 2",
        }),
      ).toHaveAccessibilityValue({ min: 0, now: 0, max: 2 })
      expect(
        screen.getByText(
          english
            ? "“to be reliable and trustworthy”"
            : "“sentirme bien conmigo”",
        ),
      ).not.toHaveProp("numberOfLines")
    },
  )

  it("opens Menu without discarding the current search", async () => {
    const callbacks = createCallbacks()
    await render(
      <NativeAllValues
        {...callbacks}
        rankedValues={createRankedValues(createActiveDeck([]))}
      />,
    )
    const user = userEvent.setup()
    const search = screen.getByLabelText("Search All Values")
    await user.type(search, "Acceptance")
    await user.press(screen.getByRole("button", { name: "Menu" }))
    expect(callbacks.onOpenMenu).toHaveBeenCalledTimes(1)
    expect(search).toHaveProp("value", "Acceptance")
    expect(screen.getByRole("header", { name: "Acceptance" })).toBeOnTheScreen()
  })
  it("renders selected labels and selected included-value meanings without changing private custom text", async () => {
    const english = getLocaleCatalog()
    const deck = createIngenuityDeck()
    const ranked = createRankedValues(deck).filter(
      ({ definition }) =>
        definition.id === deck.valueIds[0] || definition.kind === "custom",
    )
    const values = new Map(english.values)
    const first = ranked.find(
      ({ definition }) => definition.kind === "canonical",
    )?.definition
    if (!first || first.kind !== "canonical")
      throw new Error("Expected an included value")
    values.set(first.id, {
      name: "⟦Selected value⟧",
      definition: "⟦Selected meaning⟧",
    })
    const callbacks = createCallbacks()
    await render(
      <NativeAllValues
        {...callbacks}
        rankedValues={ranked}
        localization={{
          ...english,
          values,
          interfaceCopy: {
            ...english.interfaceCopy,
            dressingRoom: {
              ...english.interfaceCopy.dressingRoom,
              back: "⟦Back⟧",
            },
          },
        }}
      />,
    )
    expect(screen.getByText("⟦Selected value⟧")).toBeOnTheScreen()
    expect(screen.getByText("“⟦Selected meaning⟧”")).toBeOnTheScreen()
    expect(screen.getByText("Ingenuity")).toBeOnTheScreen()
    expect(
      screen.getByText("“Ability to solve problems creatively.”"),
    ).toBeOnTheScreen()
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "⟦Back⟧" }))
    expect(callbacks.onClose).toHaveBeenCalledTimes(1)
  })
  it("routes Back and Add to their existing owners", async () => {
    const callbacks = createCallbacks()
    const user = userEvent.setup()
    const rankedValues = createRankedValues(createActiveDeck([])).slice(0, 3)
    await render(<NativeAllValues {...callbacks} rankedValues={rankedValues} />)

    const add = screen.getByRole("button", { name: "Add value" })
    const close = screen.getByRole("button", { name: "Back" })
    expect(add).toBeEnabled()
    expect(close).toBeEnabled()

    await user.press(add)
    await user.press(close)

    expect(callbacks.onAddCustomValue).toHaveBeenCalledTimes(1)
    expect(callbacks.onClose).toHaveBeenCalledTimes(1)
  })

  it("carries an unmatched search into Home authoring without creating data", async () => {
    const callbacks = createCallbacks()
    const user = userEvent.setup()
    await render(
      <NativeAllValues
        {...callbacks}
        rankedValues={createRankedValues(createActiveDeck([]))}
      />,
    )
    await user.type(screen.getByLabelText("Search All Values"), "Mapachecraft")
    await user.press(screen.getByRole("button", { name: "Add value" }))
    expect(callbacks.onAddCustomValue).toHaveBeenCalledTimes(1)
    expect(callbacks.onAddCustomValue).toHaveBeenCalledWith("Mapachecraft")
    expect(screen.queryByLabelText("Value name")).not.toBeOnTheScreen()
  })

  it("replaces browse navigation with the focused task and restores search on Cancel", async () => {
    const callbacks = createCallbacks()
    const user = userEvent.setup()
    const deck = createIngenuityDeck()
    const rankedValues = createRankedValues(deck).filter(
      ({ definition }) => definition.id === deck.customValues[0].id,
    )
    await render(<NativeAllValues {...callbacks} rankedValues={rankedValues} />)
    await user.type(screen.getByLabelText("Search All Values"), "Ingenuity")
    await user.press(
      within(getLegacyCustomDetails()).getByRole("button", { name: "Edit" }),
    )
    expect(
      screen.queryByRole("button", { name: "Add value" }),
    ).not.toBeOnTheScreen()
    expect(screen.queryByLabelText("Search All Values")).not.toBeOnTheScreen()
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeOnTheScreen()
    await user.press(screen.getByRole("button", { name: "Cancel" }))
    expect(screen.getByLabelText("Search All Values")).toHaveDisplayValue(
      "Ingenuity",
    )
    expect(screen.getByRole("button", { name: "Back" })).toBeEnabled()
    await user.press(
      within(getLegacyCustomDetails()).getByRole("button", { name: "Delete" }),
    )
    expect(screen.getByLabelText("Remove Ingenuity?")).toBeOnTheScreen()
    expect(
      screen.queryByRole("button", { name: "Add value" }),
    ).not.toBeOnTheScreen()
    await user.press(screen.getByRole("button", { name: "Cancel" }))
    expect(screen.getByRole("button", { name: "Back" })).toBeEnabled()
    expect(callbacks.onClose).not.toHaveBeenCalled()
  })

  it("keeps navigation inert while persistence is pending", async () => {
    const callbacks = createCallbacks()
    const user = userEvent.setup()
    const rankedValues = createRankedValues(createActiveDeck([])).slice(0, 3)
    await render(
      <NativeAllValues
        {...callbacks}
        isPersistencePending
        rankedValues={rankedValues}
      />,
    )

    const add = screen.getByRole("button", { name: "Add value" })
    const close = screen.getByRole("button", { name: "Back" })
    expect(add).toBeDisabled()
    expect(close).toBeDisabled()

    await user.press(add)
    await user.press(close)

    expect(callbacks.onAddCustomValue).not.toHaveBeenCalled()
    expect(callbacks.onClose).not.toHaveBeenCalled()
  })

  it("updates a Custom Value only after composed edit review", async () => {
    const callbacks = createCallbacks()
    const user = userEvent.setup()
    const activeDeck = createIngenuityDeck()
    const ingenuity = activeDeck.customValues[0]
    const rankedValues = createRankedValues(activeDeck).filter(
      ({ definition }) => definition.id === ingenuity.id,
    )
    await render(<NativeAllValues {...callbacks} rankedValues={rankedValues} />)

    await user.press(
      within(getLegacyCustomDetails()).getByRole("button", {
        name: "Edit",
      }),
    )
    const definition = screen.getByLabelText("What This Value Means to Me")
    await user.clear(definition)
    await user.type(definition, "Resourceful and original problem solving.")
    await user.press(screen.getByRole("button", { name: "Review Update" }))
    await user.press(screen.getByRole("button", { name: "Update Value" }))

    expect(callbacks.onUpdateCustomValue).toHaveBeenCalledWith(
      ingenuity.id,
      "Ingenuity",
      "Resourceful and original problem solving.",
    )
  })

  it("deletes exactly the confirmed Custom Value", async () => {
    const callbacks = createCallbacks()
    const user = userEvent.setup()
    const activeDeck = createIngenuityDeck()
    const ingenuity = activeDeck.customValues[0]
    const rankedValues = createRankedValues(activeDeck).filter(
      ({ definition }) => definition.id === ingenuity.id,
    )
    await render(<NativeAllValues {...callbacks} rankedValues={rankedValues} />)

    await user.press(
      within(getLegacyCustomDetails()).getByRole("button", {
        name: "Delete",
      }),
    )
    await user.press(screen.getByRole("button", { name: "Remove Value" }))

    expect(callbacks.onDeleteCustomValue).toHaveBeenCalledWith(ingenuity.id)
  })

  it("keeps matching ranked values visible without opening an editor", async () => {
    const callbacks = createCallbacks()
    const user = userEvent.setup()
    await render(
      <NativeAllValues
        {...callbacks}
        rankedValues={createRankedValues(createActiveDeck([]))}
      />,
    )
    const search = screen.getByLabelText("Search All Values")
    await user.type(search, "Health")
    expect(screen.getByLabelText("Health details")).toBeOnTheScreen()
    expect(search).toHaveDisplayValue("Health")
    expect(callbacks.onAddCustomValue).not.toHaveBeenCalled()
  })

  it("separates the evidence-ranked Top Five from every remaining value", async () => {
    const callbacks = createCallbacks()
    const rankedValues = createRankedValuesWithEvidence().slice(0, 6)
    await render(<NativeAllValues {...callbacks} rankedValues={rankedValues} />)

    expect(screen.getAllByText("Top Five Values")).toHaveLength(1)
    expect(screen.getAllByText("All Other Values")).toHaveLength(1)
    expect(screen.getByLabelText("Rank 1, gold medal")).toBeOnTheScreen()
    expect(screen.getByLabelText("Rank 6, silver medal")).toBeOnTheScreen()
  })

  it("explains that a failed save preserved the current data and draft", async () => {
    const callbacks = createCallbacks()
    const rankedValues = createRankedValues(createActiveDeck([])).slice(0, 3)
    await render(
      <NativeAllValues
        {...callbacks}
        persistenceIssue="Native storage write failed"
        rankedValues={rankedValues}
      />,
    )

    expect(screen.getByLabelText("Custom Value save failed")).toHaveProp(
      "accessibilityRole",
      "alert",
    )
    expect(screen.getByText("That change wasn’t saved.")).toBeOnTheScreen()
    expect(
      screen.getByText(
        "Your current data and draft are unchanged. Review them and try again.",
      ),
    ).toBeOnTheScreen()
  })
})
