import {
  resolveValueAnimalPresentation,
  SEETHING_SWARM_ANIMAL_PRESENTATION_SIZES,
  type SeethingSwarmAnimalPresentationSize,
} from "@game/data/src/SeethingSwarmAnimalPresentation"
import type { SeethingSwarmRuntimeClipCatalog } from "@game/data/src/SeethingSwarmRuntimeClipCatalog"
import type { ActiveValueDefinition } from "@game/data/src/Value"
import { createSeethingSwarmSurfaceGeometry } from "@game/machines/src/SeethingSwarmBattleChoreography"
import type { StaticImageData } from "next/image"

export default function resolveValuePortrait(
  definition: ActiveValueDefinition,
  catalog: SeethingSwarmRuntimeClipCatalog<StaticImageData>,
  size: SeethingSwarmAnimalPresentationSize = "standard",
) {
  const presentation = resolveValueAnimalPresentation(definition, catalog)
  if (presentation.kind === "typography-only") return presentation
  const geometry = createSeethingSwarmSurfaceGeometry(
    presentation.animal,
    "portrait",
    size,
  )
  const { minimumSize } = SEETHING_SWARM_ANIMAL_PRESENTATION_SIZES[size]
  return {
    ...presentation,
    geometry,
    width: Math.max(minimumSize, geometry.width),
    height: Math.max(minimumSize, geometry.height),
  }
}

export type ValuePortrait = ReturnType<typeof resolveValuePortrait>
