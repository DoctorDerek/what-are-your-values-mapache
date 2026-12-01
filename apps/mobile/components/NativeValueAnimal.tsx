import {
  resolveValueAnimalPresentation,
  SEETHING_SWARM_ANIMAL_PRESENTATION_SIZES,
  type SeethingSwarmAnimalPresentationSize,
} from "@game/data/src/SeethingSwarmAnimalPresentation"
import type { SeethingSwarmRuntimeClipCatalog } from "@game/data/src/SeethingSwarmRuntimeClipCatalog"
import type { ActiveValueDefinition } from "@game/data/src/Value"
import { createSeethingSwarmSurfaceGeometry } from "@game/machines/src/SeethingSwarmBattleChoreography"
import { useState } from "react"
import { View } from "react-native"
import { useNativeSeethingSwarmAssetStatus } from "@/components/NativeSeethingSwarmAssetPreparation"
import NativeSeethingSwarmHubAnimal from "@/components/NativeSeethingSwarmHubAnimal"

export default function NativeValueAnimal({
  attention,
  definition,
  runtimeClipCatalog,
  shouldReduceMotion,
  testID,
  size = "standard",
}: {
  attention: { isAttended: boolean; tapRequest: number }
  definition: ActiveValueDefinition
  runtimeClipCatalog: SeethingSwarmRuntimeClipCatalog<number>
  shouldReduceMotion: boolean
  testID?: string
  size?: SeethingSwarmAnimalPresentationSize
}) {
  const presentation = resolveValueAnimalPresentation(
    definition,
    runtimeClipCatalog,
  )
  const imagePath =
    presentation.kind === "animal" ? presentation.clip.relativePath : ""
  const status = useNativeSeethingSwarmAssetStatus(imagePath)
  const [failedPath, setFailedPath] = useState<string | null>(null)
  const { isAttended, tapRequest } = attention
  const geometry =
    presentation.kind === "animal"
      ? createSeethingSwarmSurfaceGeometry(
          presentation.animal,
          "portrait",
          size,
        )
      : null
  const { minimumSize } = SEETHING_SWARM_ANIMAL_PRESENTATION_SIZES[size]

  return (
    <View
      testID={testID}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="items-center justify-center"
      style={{
        width: Math.max(minimumSize, geometry?.width ?? 0),
        height: Math.max(minimumSize, geometry?.height ?? 0),
      }}
    >
      {presentation.kind === "animal" &&
        geometry &&
        status !== "failed" &&
        failedPath !== imagePath && (
          <NativeSeethingSwarmHubAnimal
            tapRequest={tapRequest}
            calmClip={presentation.clip}
            catalog={runtimeClipCatalog}
            geometry={geometry}
            isAttended={isAttended}
            shouldReduceMotion={shouldReduceMotion}
            onLoadError={() => setFailedPath(imagePath)}
          />
        )}
    </View>
  )
}
