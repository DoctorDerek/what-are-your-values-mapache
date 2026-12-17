import { CUSTOM_VALUE_NAME_MAX_GRAPHEMES } from "@game/data/src/CustomValueValidation"
import { createSeethingSwarmTypographyOnlyRuntimeClipCatalog } from "@game/data/src/SeethingSwarmRuntimeClipCatalog"
import { createCustomValueId } from "@game/data/src/Value"
import { ZOO_ANIMALS } from "@game/data/src/ZooAnimals"
import { createBattleExitResults } from "@game/machines/src/BattleExitResults"
import {
  applyBattleChoice,
  applyDeckRevision,
  createInitialBattleProfile,
} from "@game/machines/src/BattleProfile"
import { expect, it } from "vitest"
import { createSeethingSwarmTestCatalogForAnimals } from "@/components/SeethingSwarmBattleStage.test-fixture"
import createResultsRoster from "./ResultsRoster"

function promoteCustomValue(name: string) {
  const id = createCustomValueId("custom:00000000-0000-4000-8000-000000000001")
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
  const exit = applyBattleChoice({
    profile,
    winnerId: id,
    expectedScheduler: profile.scheduler,
  })
  const results = createBattleExitResults(profile, exit.profile)
  if (!results) throw new Error("Expected a completed comparison")
  expect(results.values[0].definition.id).toBe(id)
  return results.values
}

it("moves each displaced card by the promoted card’s full span with or without portraits", () => {
  const values = promoteCustomValue(
    "🦝".repeat(CUSTOM_VALUE_NAME_MAX_GRAPHEMES),
  )
  for (const catalog of [
    createSeethingSwarmTypographyOnlyRuntimeClipCatalog(),
    createSeethingSwarmTestCatalogForAnimals(ZOO_ANIMALS.map(({ id }) => id)),
  ]) {
    const [promoted, ...displaced] = createResultsRoster(values, catalog)
    expect(promoted.span).toBeGreaterThan(displaced[0].span)
    expect(promoted.finalTrack).toBe(0)
    expect(promoted.entryTrack).toBe(
      displaced.reduce((total, card) => total + card.span, 0),
    )
    for (const card of displaced)
      expect(card.finalTrack - card.entryTrack).toBe(promoted.span)
  }
})

it("allocates long names by visible graphemes regardless of their encoded length", () => {
  const catalog = createSeethingSwarmTypographyOnlyRuntimeClipCatalog()
  const spans = ["A", "🦝", "👩‍💻"].map((character) => {
    const name = character.repeat(CUSTOM_VALUE_NAME_MAX_GRAPHEMES)
    return createResultsRoster(promoteCustomValue(name), catalog)[0].span
  })
  expect(new Set(spans).size).toBe(1)
})
