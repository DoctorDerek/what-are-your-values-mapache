import { SEETHING_SWARM_HUB_TILE_SIZE } from "@game/data/src/SeethingSwarmAnimalPresentation"
import type { SeethingSwarmRuntimeClipCatalog } from "@game/data/src/SeethingSwarmRuntimeClipCatalog"
import { getResultsNameTrackSpan } from "@game/data/src/ValueNameTypography"
import type { BattleExitResultsValue } from "@game/machines/src/BattleExitResults"
import resolveValuePortrait, {
  type ValuePortrait,
} from "@game/machines/src/ValuePortrait"
import type { StaticImageData } from "next/image"

function portraitTrackSpan(portrait: ValuePortrait<StaticImageData>) {
  if (portrait.kind === "typography-only") return 0
  const longestSide = Math.max(portrait.width, portrait.height)
  return Math.round(longestSide / SEETHING_SWARM_HUB_TILE_SIZE)
}

function startingTracks(spans: readonly number[]) {
  let nextTrack = 0
  return spans.map((span) => {
    const start = nextTrack
    nextTrack += span
    return start
  })
}

export default function createResultsRoster(
  values: readonly BattleExitResultsValue[],
  catalog: SeethingSwarmRuntimeClipCatalog<StaticImageData>,
) {
  const entrySpans: number[] = []
  const cards = values.map(({ definition, entryRank }) => {
    const portrait = resolveValuePortrait(definition, catalog)
    const nameSpan = getResultsNameTrackSpan(definition)
    const span = nameSpan + portraitTrackSpan(portrait)
    entrySpans[entryRank - 1] = span
    return { portrait, span, nameSpan }
  })
  const entryTracks = startingTracks(entrySpans)
  const finalTracks = startingTracks(cards.map(({ span }) => span))
  return cards.map((card, index) => ({
    ...card,
    entryTrack: entryTracks[values[index].entryRank - 1],
    finalTrack: finalTracks[index],
  }))
}

export type ResultsCard = ReturnType<typeof createResultsRoster>[number]
