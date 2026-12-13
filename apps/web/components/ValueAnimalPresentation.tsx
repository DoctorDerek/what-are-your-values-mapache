"use client"

import {
  SEETHING_SWARM_ANIMAL_PRESENTATION_SIZES,
  type SeethingSwarmAnimalPresentationSize,
  type ValueAnimalPresentation as ValueAnimalPresentationData,
} from "@game/data/src/SeethingSwarmAnimalPresentation"
import type { SeethingSwarmRuntimeClipCatalog } from "@game/data/src/SeethingSwarmRuntimeClipCatalog"
import { needsSeethingSwarmFallback } from "@game/machines/src/SeethingSwarmAssetPreparation"
import { createSeethingSwarmSurfaceGeometry } from "@game/machines/src/SeethingSwarmBattleChoreography"
import { cx } from "classix"
import type { StaticImageData } from "next/image"
import { useState, type CSSProperties } from "react"
import { useAnimalViewport } from "@/components/AnimalViewport"
import { useSeethingSwarmAssetStatus } from "@/components/SeethingSwarmAssetPreparation"
import SeethingSwarmHubAnimal from "@/components/SeethingSwarmHubAnimal"

export default function ValueAnimalPresentation({
  catalog,
  isAttended,
  tapRequest = 0,
  valuePresentation,
  shouldReduceMotion,
  surface = "tile",
  size = "standard",
}: {
  catalog: SeethingSwarmRuntimeClipCatalog<StaticImageData>
  isAttended: boolean
  tapRequest?: number
  valuePresentation: ValueAnimalPresentationData<StaticImageData>
  shouldReduceMotion: boolean
  surface?: "tile" | "card" | "catalog"
  size?: SeethingSwarmAnimalPresentationSize
}) {
  const { ref: portraitRef, near: isNearViewport } = useAnimalViewport()
  const imagePath =
    valuePresentation.kind === "animal"
      ? valuePresentation.clip.relativePath
      : null
  const preparedStatus = useSeethingSwarmAssetStatus(imagePath ?? "")
  const [failedImagePath, setFailedImagePath] = useState<string | null>(null)
  const hasImageFailed =
    imagePath !== null &&
    (needsSeethingSwarmFallback(preparedStatus) ||
      failedImagePath === imagePath)
  if (valuePresentation.kind === "typography-only") return null
  const geometry = createSeethingSwarmSurfaceGeometry(
    valuePresentation.animal,
    "portrait",
    size,
  )
  const { minimumSize } = SEETHING_SWARM_ANIMAL_PRESENTATION_SIZES[size]
  const portraitStyle: CSSProperties & {
    "--animal-width": string
    "--animal-height": string
    "--portrait-width": string
    "--portrait-height": string
  } = {
    "--animal-width": `${geometry.width}px`,
    "--animal-height": `${geometry.height}px`,
    "--portrait-width": `${Math.max(minimumSize, geometry.width)}px`,
    "--portrait-height": `${Math.max(minimumSize, geometry.height)}px`,
  }

  return (
    <span
      ref={portraitRef}
      aria-hidden="true"
      data-value-presentation={valuePresentation.kind}
      className={cx(
        "relative flex flex-none items-center",
        surface === "tile" && "bg-white shadow-[inset_0_0_0_4px_#000000]",
        surface === "catalog" &&
          "float-left clear-left mr-0.5 mb-2 border-4 border-black bg-white xl:m-0",
      )}
    >
      <span
        className={cx(
          "flex h-(--portrait-height) w-(--portrait-width) items-center justify-center",
          surface === "tile" && "m-1",
        )}
        style={portraitStyle}
      >
        {(isNearViewport || isAttended) && !hasImageFailed ? (
          <span className="h-(--animal-height) w-(--animal-width)">
            <SeethingSwarmHubAnimal
              calmClip={valuePresentation.clip}
              geometry={geometry}
              catalog={catalog}
              isAttended={isAttended}
              tapRequest={tapRequest}
              onLoadError={() => setFailedImagePath(imagePath)}
              shouldReduceMotion={shouldReduceMotion}
            />
          </span>
        ) : null}
      </span>
    </span>
  )
}
