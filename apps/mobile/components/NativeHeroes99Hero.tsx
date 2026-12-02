import type { Heroes99Appearance } from "@game/data/src/Heroes99Appearance"
import {
  getHeroes99PresentationFrames,
  HEROES99_FLOURISHES,
  HEROES99_IDLE_CLIP,
} from "@game/data/src/Heroes99Presentation"
import {
  HEROES99_CARD_IDLE_BOUNDS,
  heroes99ThumbnailClip,
} from "@game/data/src/Heroes99RuntimeAssets"
import useLocaleCatalog from "@game/data/src/useLocaleCatalog"
import { heroes99AttentionMachine } from "@game/machines/src/Heroes99AttentionMachine"
import { useMachine } from "@xstate/react"
import type { ReactNode } from "react"
import { useEffect, useRef, useState } from "react"
import { AppState, Image, Pressable, View } from "react-native"
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated"
import { scheduleOnRN } from "react-native-worklets"
import { useResolveClassNames } from "uniwind"
import { Text } from "@/components/ui/text"
import { HEROES99_ASSETS } from "@/generated/heroes99/Heroes99Assets"
import { composeNativeHeroes99 } from "@/lib/ComposeNativeHeroes99"
import useAnimalAttentionInput from "@/lib/useAnimalAttentionInput"

type HeroStrip = Awaited<ReturnType<typeof composeNativeHeroes99>>

export default function NativeHeroes99Hero({
  appearance,
  shouldReduceMotion,
  sizeClassName = "h-40",
  stillAtRest = false,
  previewOverlay = false,
  thumbnail,
  bounds,
}: {
  appearance: Heroes99Appearance
  shouldReduceMotion: boolean
  sizeClassName?: string
  stillAtRest?: boolean
  previewOverlay?: boolean
  thumbnail?: { request: number; portrait: boolean; poster: ReactNode }
  bounds?: Readonly<{ width: number; height: number }>
}) {
  const localizedCopy = useLocaleCatalog()
  const DRESSING_ROOM_COPY = localizedCopy.interfaceCopy.dressingRoom

  const sizing = useResolveClassNames(sizeClassName)
  const height =
    bounds?.height ?? (typeof sizing.height === "number" ? sizing.height : 160)
  const stageWidth =
    bounds?.width ?? (typeof sizing.width === "number" ? sizing.width : height)
  const [strip, setStrip] = useState<HeroStrip | null>(null)
  const [failed, setFailed] = useState(false)
  const [readySource, setReadySource] = useState<string | null>(null)
  const [isActive, setIsActive] = useState(AppState.currentState === "active")
  const [attention, send] = useMachine(heroes99AttentionMachine)
  const { attentionHandlers, isAttended } = useAnimalAttentionInput(() =>
    send({ type: "HERO_ATTENTION.ACTIVATE" }),
  )
  const mode = "home"
  const frameCount = getHeroes99PresentationFrames(mode).length
  const consumed = useRef(0)
  const request = thumbnail?.request ?? 0
  useEffect(() => {
    if (!attention.context.canAnimate || consumed.current === request) return
    consumed.current = request
    send({ type: "HERO_ATTENTION.ACTIVATE" })
  }, [request, attention.context.canAnimate, send])
  const preview =
    strip && thumbnail
      ? heroes99ThumbnailClip(
          strip.idleBounds,
          strip.bounds,
          thumbnail.portrait,
        )
      : null
  const isFlourishing = attention.matches("Flourishing")
  const clip =
    isFlourishing && !thumbnail?.portrait
      ? HEROES99_FLOURISHES[attention.context.flourish]
      : HEROES99_IDLE_CLIP
  const progress = useSharedValue(0)
  const resting = HEROES99_CARD_IDLE_BOUNDS
  const scale =
    preview?.scale ??
    Math.min(stageWidth / resting.width, height / resting.height)
  const width = strip ? strip.width * scale : stageWidth
  const imageHeight = strip ? strip.height * scale : height
  const motion = useAnimatedStyle(() => ({
    transform: [
      {
        translateX:
          -(
            clip.offset +
            Math.min(clip.frameCount - 1, Math.floor(progress.get()))
          ) * width,
      },
    ],
  }))
  useEffect(() => {
    send({
      type: "HERO_ATTENTION.AVAILABILITY",
      canAnimate:
        !shouldReduceMotion &&
        isActive &&
        !!strip &&
        strip.source.uri === readySource &&
        !failed,
    })
  }, [shouldReduceMotion, isActive, strip, readySource, failed, send])
  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) =>
      setIsActive(state === "active"),
    )
    return () => listener.remove()
  }, [])
  const awaitingFirstRequest = Boolean(thumbnail && !request)
  useEffect(() => {
    if (awaitingFirstRequest) return
    const controller = new AbortController()
    void composeNativeHeroes99(
      appearance,
      HEROES99_ASSETS,
      controller.signal,
      mode,
    )
      .then((result) => {
        if (!controller.signal.aborted) {
          setStrip(result)
          setFailed(false)
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    return () => controller.abort()
  }, [appearance, mode, awaitingFirstRequest])
  useEffect(() => {
    cancelAnimation(progress)
    progress.set(0)
    if (
      !shouldReduceMotion &&
      (isFlourishing || !stillAtRest) &&
      isActive &&
      strip?.source.uri === readySource
    ) {
      const generation = attention.context.generation
      const complete = () =>
        send({ type: "HERO_ATTENTION.COMPLETE", generation })
      const animation = withTiming(
        clip.frameCount,
        {
          duration: clip.frameDuration * clip.frameCount,
          easing: Easing.linear,
          reduceMotion: ReduceMotion.Never,
        },
        (finished) => {
          if (finished && isFlourishing) scheduleOnRN(complete)
        },
      )
      progress.set(
        isFlourishing
          ? animation
          : withRepeat(animation, -1, false, undefined, ReduceMotion.Never),
      )
    }
    return () => cancelAnimation(progress)
  }, [
    isActive,
    progress,
    stillAtRest,
    readySource,
    shouldReduceMotion,
    strip,
    clip,
    isFlourishing,
    attention.context.generation,
    send,
  ])
  const headCrop =
    preview && thumbnail?.portrait
      ? {
          top: Math.max(0, preview.cropTop - preview.top),
          bottom: Math.max(
            0,
            imageHeight + preview.top - (height - preview.cropBottom),
          ),
        }
      : null
  const Surface = thumbnail ? View : Pressable
  return (
    <Surface
      {...(!thumbnail && attentionHandlers)}
      accessible={!thumbnail}
      accessibilityRole={thumbnail ? undefined : "button"}
      pointerEvents={thumbnail ? "none" : "auto"}
      accessibilityLabel={
        thumbnail
          ? undefined
          : failed
            ? DRESSING_ROOM_COPY.placeholder
            : DRESSING_ROOM_COPY.character
      }
      className={
        previewOverlay && isFlourishing
          ? "bg-player-card-values"
          : shouldReduceMotion && isAttended
            ? "items-center justify-end bg-black/10"
            : "items-center justify-end"
      }
      style={{ width: stageWidth, height }}
    >
      {thumbnail && !isFlourishing && thumbnail.poster}
      {strip && !failed ? (
        <View
          pointerEvents="none"
          testID="heroes99-frame-viewport"
          className="relative overflow-hidden"
          style={{
            width,
            height: imageHeight,
            ...(preview && {
              position: "absolute",
              left: preview.left,
              top: preview.top + (headCrop?.top ?? 0),
              height:
                imageHeight - (headCrop?.top ?? 0) - (headCrop?.bottom ?? 0),
              opacity: isFlourishing ? 1 : 0,
            }),
            ...(!preview && {
              position: "absolute",
              left:
                (stageWidth - resting.width * scale) / 2 +
                (strip.bounds.left - resting.left) * scale,
              top:
                height -
                resting.height * scale +
                (strip.bounds.top - resting.top) * scale,
              opacity: !previewOverlay || isFlourishing ? 1 : 0,
            }),
          }}
        >
          <Animated.View
            testID="heroes99-idle-strip"
            className="absolute top-0 left-0"
            style={[
              {
                width: width * frameCount,
                height: imageHeight,
                top: -(headCrop?.top ?? 0),
              },
              motion,
            ]}
          >
            <Image
              alt=""
              aria-hidden
              testID="heroes99-idle-image"
              fadeDuration={0}
              source={strip.source}
              resizeMode="stretch"
              style={{
                width: width * frameCount,
                height: imageHeight,
              }}
              onLoad={() => setReadySource(strip.source.uri)}
              onError={() => setFailed(true)}
            />
          </Animated.View>
        </View>
      ) : previewOverlay || thumbnail ? null : (
        <Text className="text-center text-sm text-black">
          {failed ? DRESSING_ROOM_COPY.placeholder : DRESSING_ROOM_COPY.loading}
        </Text>
      )}
    </Surface>
  )
}
