import {
  FIRST_ARRIVAL_PRESENTATION,
  resolveFirstArrivalRaccoon,
} from "@game/data/src/FirstArrivalPresentation"
import { SEETHING_SWARM_ATTENTION_FRAME_DURATION_MS } from "@game/data/src/SeethingSwarmAnimalPresentation"
import { useCallback, useEffect, useState } from "react"
import { Pressable, View } from "react-native"
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated"
import { scheduleOnRN } from "react-native-worklets"
import NativeSeethingSwarmAnimal from "@/components/NativeSeethingSwarmAnimal"
import NativeSeethingSwarmHubAnimal from "@/components/NativeSeethingSwarmHubAnimal"
import { SEETHING_SWARM_NATIVE_RUNTIME_CLIP_CATALOG } from "@/generated/seethingswarm/SeethingSwarmRuntimeClipCatalog"
import useAnimalAttentionInput from "@/lib/useAnimalAttentionInput"

const raccoon = resolveFirstArrivalRaccoon<number>(
  SEETHING_SWARM_NATIVE_RUNTIME_CLIP_CATALOG,
)

export default function NativeFirstArrivalRaccoon({
  onComplete,
}: Readonly<{ onComplete: () => void }>) {
  const [hasRequested, setHasRequested] = useState(false)
  const { isAttended, tapRequest, attentionHandlers } = useAnimalAttentionInput(
    () => setHasRequested(true),
  )
  const [isReady, setIsReady] = useState(false)
  const handleReady = useCallback(() => setIsReady(true), [])
  const progress = useSharedValue(0)
  useEffect(() => {
    if (!raccoon) {
      onComplete()
      return
    }
    if (!isReady) return
    progress.value = withDelay(
      FIRST_ARRIVAL_PRESENTATION.raccoonDelayMs,
      withTiming(
        1,
        {
          duration: FIRST_ARRIVAL_PRESENTATION.raccoonTravelMs,
          easing: Easing.linear,
          reduceMotion: ReduceMotion.Never,
        },
        (finished) => {
          if (finished) scheduleOnRN(onComplete)
        },
      ),
    )
    return () => cancelAnimation(progress)
  }, [isReady, onComplete, progress])
  const style = useAnimatedStyle(() => ({
    left: `${progress.value * 100}%`,
    transform: [
      { translateX: -(raccoon?.geometry.width ?? 0) * (1 - progress.value) },
    ],
  }))
  if (!raccoon) return null
  return (
    <View
      pointerEvents="box-none"
      className="absolute bottom-3 left-1/2 w-screen -translate-x-1/2 overflow-hidden"
      style={{ height: raccoon.geometry.height }}
    >
      <Animated.View
        pointerEvents="box-none"
        style={[style, { width: raccoon.geometry.width }]}
      >
        <Pressable
          accessibilityLabel="Mapache"
          accessibilityRole="button"
          {...attentionHandlers}
          style={{
            width: raccoon.geometry.width,
            height: raccoon.geometry.height,
          }}
        >
          {hasRequested ? (
            <View
              pointerEvents="none"
              className="absolute"
              style={{
                left:
                  raccoon.geometry.anchorX - raccoon.attentionGeometry.anchorX,
                top:
                  raccoon.geometry.anchorY - raccoon.attentionGeometry.anchorY,
                width: raccoon.attentionGeometry.width,
                height: raccoon.attentionGeometry.height,
              }}
            >
              <NativeSeethingSwarmHubAnimal
                calmClip={raccoon.clip}
                geometry={raccoon.attentionGeometry}
                catalog={SEETHING_SWARM_NATIVE_RUNTIME_CLIP_CATALOG}
                isAttended={isAttended}
                tapRequest={tapRequest}
                calmFrameDurationMs={SEETHING_SWARM_ATTENTION_FRAME_DURATION_MS}
                shouldReduceMotion={false}
                onReady={handleReady}
                onLoadError={onComplete}
              />
            </View>
          ) : (
            <NativeSeethingSwarmAnimal
              clip={raccoon.clip}
              geometry={raccoon.geometry}
              frameDurationMs={SEETHING_SWARM_ATTENTION_FRAME_DURATION_MS}
              shouldReduceMotion={false}
              onReady={handleReady}
              onLoadError={onComplete}
            />
          )}
        </Pressable>
      </Animated.View>
    </View>
  )
}
