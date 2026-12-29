import type { SeethingSwarmAnimalPresentationSize } from "@game/data/src/SeethingSwarmAnimalPresentation"
import type { SeethingSwarmRuntimeClipCatalog } from "@game/data/src/SeethingSwarmRuntimeClipCatalog"
import type { ActiveValueDefinition } from "@game/data/src/Value"
import resolveValuePortrait from "@game/machines/src/ValuePortrait"
import { useMemo, useState, type ComponentProps } from "react"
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
  const portrait = useMemo(
    () => resolveValuePortrait(definition, runtimeClipCatalog, size),
    [definition, runtimeClipCatalog, size],
  )
  const imagePath = portrait.kind === "animal" ? portrait.clip.relativePath : ""
  const status = useNativeSeethingSwarmAssetStatus(imagePath)
  const [failedPath, setFailedPath] = useState<string | null>(null)
  const { isAttended, tapRequest } = attention

  return (
    <View
      testID={testID}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="items-center justify-center"
      style={{ width: portrait.width, height: portrait.height }}
    >
      {portrait.kind === "animal" &&
        status !== "failed" &&
        failedPath !== imagePath && (
          <NativeSeethingSwarmHubAnimal
            tapRequest={tapRequest}
            calmClip={portrait.clip}
            catalog={runtimeClipCatalog}
            geometry={portrait.geometry}
            isAttended={isAttended}
            shouldReduceMotion={shouldReduceMotion}
            onLoadError={() => setFailedPath(imagePath)}
          />
        )}
    </View>
  )
}

export function NativeFramedValueAnimal({
  attention,
  definition,
  runtimeClipCatalog,
  shouldReduceMotion,
  testID,
  size,
}: ComponentProps<typeof NativeValueAnimal>) {
  if (runtimeClipCatalog.mode !== "licensed") return null

  return (
    <View
      pointerEvents="none"
      className="shrink-0 border-4 border-black bg-white"
    >
      <NativeValueAnimal
        attention={attention}
        definition={definition}
        runtimeClipCatalog={runtimeClipCatalog}
        shouldReduceMotion={shouldReduceMotion}
        testID={testID}
        size={size}
      />
    </View>
  )
}
