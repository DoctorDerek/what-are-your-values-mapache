import {
  resolveValueAnimalPresentation,
  SEETHING_SWARM_ANIMAL_PRESENTATION_SIZES,
  type SeethingSwarmAnimalPresentationSize,
} from "@game/data/src/SeethingSwarmAnimalPresentation"
import type { SeethingSwarmRuntimeClipCatalog } from "@game/data/src/SeethingSwarmRuntimeClipCatalog"
import type { ActiveValueDefinition } from "@game/data/src/Value"
import { createSeethingSwarmSurfaceGeometry } from "./SeethingSwarmBattleChoreography"

export default function resolveValuePortrait<PlatformAsset>(
  definition: ActiveValueDefinition,
  catalog: SeethingSwarmRuntimeClipCatalog<PlatformAsset>,
  size: SeethingSwarmAnimalPresentationSize = "standard",
) {
  const presentation = resolveValueAnimalPresentation(definition, catalog)
  const { minimumSize } = SEETHING_SWARM_ANIMAL_PRESENTATION_SIZES[size]
  if (presentation.kind === "typography-only")
    return { ...presentation, width: minimumSize, height: minimumSize }
  const geometry = createSeethingSwarmSurfaceGeometry(
    presentation.animal,
    "portrait",
    size,
  )
  return {
    ...presentation,
    geometry,
    width: Math.max(minimumSize, geometry.width),
    height: Math.max(minimumSize, geometry.height),
  }
}

export type ValuePortrait<PlatformAsset> = ReturnType<
  typeof resolveValuePortrait<PlatformAsset>
>
