import {
  SEETHING_SWARM_CALM_FRAME_DURATION_MS,
  type SeethingSwarmAnimalPresentationGeometry,
} from "@game/data/src/SeethingSwarmAnimalPresentation"
import { resolveSeethingSwarmFamilyPerformanceProfile } from "@game/data/src/SeethingSwarmFamilyPerformanceProfiles"
import type {
  SeethingSwarmRuntimeCharacterClip,
  SeethingSwarmRuntimeClipCatalog,
} from "@game/data/src/SeethingSwarmRuntimeClipCatalog"
import { needsSeethingSwarmFallback } from "@game/machines/src/SeethingSwarmAssetPreparation"
import {
  completeSeethingSwarmAttention,
  createSeethingSwarmAttentionState,
  updateSeethingSwarmAttention,
} from "@game/machines/src/SeethingSwarmAttention"
import { createSeethingSwarmAttentionAlternatives } from "@game/machines/src/SeethingSwarmBattleChoreography"
import { createSeethingSwarmAttentionPlayback } from "@game/machines/src/SeethingSwarmBattlePlayback"
import { cx } from "classix"
import type { StaticImageData } from "next/image"
import type { CSSProperties } from "react"
import { useMemo, useState } from "react"
import SeethingSwarmAnimal from "@/components/SeethingSwarmAnimal"
import { useSeethingSwarmPreparedAssets } from "@/components/SeethingSwarmAssetPreparation"

export default function SeethingSwarmHubAnimal({
  calmClip: initialCalmClip,
  tapRequest = 0,
  geometry,
  catalog,
  isAttended,
  shouldReduceMotion,
  onReady,
  calmFrameDurationMs = SEETHING_SWARM_CALM_FRAME_DURATION_MS,
  stillAtRest = false,
  previewCover,
  onLoadError,
}: {
  calmClip: SeethingSwarmRuntimeCharacterClip<StaticImageData>
  geometry: SeethingSwarmAnimalPresentationGeometry
  catalog: SeethingSwarmRuntimeClipCatalog<StaticImageData>
  isAttended: boolean
  tapRequest?: number
  onReady?: () => void
  calmFrameDurationMs?: number
  stillAtRest?: boolean
  previewCover?: Readonly<{
    x: number
    y: number
    width: number
    height: number
  }>
  shouldReduceMotion: boolean
  onLoadError: () => void
}) {
  const alternatives = useMemo(
    () => createSeethingSwarmAttentionAlternatives(initialCalmClip, catalog),
    [initialCalmClip, catalog],
  )
  const [attention, setAttention] = useState(createSeethingSwarmAttentionState)
  const nextAttention = updateSeethingSwarmAttention(
    attention,
    isAttended,
    !shouldReduceMotion,
    alternatives.length,
    tapRequest,
  )
  if (nextAttention !== attention) setAttention(nextAttention)
  const calmPool = useMemo(() => {
    if (initialCalmClip.animalId !== "tigerpack" || catalog.mode !== "licensed")
      return [initialCalmClip]
    const animal = catalog.animals.find(
      ({ animalId }) => animalId === initialCalmClip.animalId,
    )
    if (!animal) return [initialCalmClip]
    const profile = resolveSeethingSwarmFamilyPerformanceProfile(
      animal.animalId,
    )
    const clips = profile.calm.flatMap((id) =>
      animal.characterClips.filter(({ animationId }) => animationId === id),
    )
    return clips.length ? clips : [initialCalmClip]
  }, [initialCalmClip, catalog])
  const calmClip = calmPool[nextAttention.entries % calmPool.length]!
  const attended = nextAttention.isActive
  const steps = useMemo(
    () =>
      createSeethingSwarmAttentionPlayback({
        anticipation: alternatives[nextAttention.alternativeIndex]!,
        rest: {
          role: "rest",
          semanticFamily: "rest",
          clip: calmClip,
          sequence: [calmClip],
        },
      }),
    [calmClip, alternatives, nextAttention.alternativeIndex],
  )
  const [retainedClip, setRetainedClip] = useState(calmClip)
  const clips = useMemo(
    () => [
      ...new Map(
        [calmClip, retainedClip, ...steps.map(({ clip }) => clip)].map(
          (clip) => [clip.relativePath, clip],
        ),
      ).values(),
    ],
    [calmClip, retainedClip, steps],
  )
  const preparedAssets = useSeethingSwarmPreparedAssets()
  const [loadedPaths, setLoadedPaths] = useState<ReadonlySet<string>>(
    () => new Set(),
  )
  const [failedPaths, setFailedPaths] = useState<ReadonlySet<string>>(
    () => new Set(),
  )
  const [playback, setPlayback] = useState({
    index: 0,
    generation: nextAttention.generation,
  })
  if (playback.generation !== nextAttention.generation)
    setPlayback({ index: 0, generation: nextAttention.generation })
  const index =
    playback.generation === nextAttention.generation ? playback.index : 0
  const step = steps[Math.min(index, steps.length - 1)]!
  const isFailed = (path: string) =>
    failedPaths.has(path) ||
    needsSeethingSwarmFallback(preparedAssets?.get(path)?.status)
  const isReady = (path: string) =>
    !isFailed(path) &&
    (loadedPaths.has(path) || preparedAssets?.get(path)?.status === "ready")
  const recipeFailed = steps.some(({ clip }) => isFailed(clip.relativePath))
  const recipeReady = steps.every(({ clip }) => isReady(clip.relativePath))
  if (attended && recipeFailed)
    setAttention(
      completeSeethingSwarmAttention(nextAttention, nextAttention.generation),
    )
  const requestedClip = attended && !recipeFailed ? step.clip : calmClip
  const requestedReady =
    isReady(requestedClip.relativePath) &&
    (!attended || recipeFailed || recipeReady)
  if (requestedReady && retainedClip !== requestedClip)
    setRetainedClip(requestedClip)
  const visibleClip = requestedReady ? requestedClip : retainedClip

  return (
    <span
      className={cx(
        "relative block size-full",
        previewCover && !(attended && requestedReady) && "opacity-0",
        shouldReduceMotion && isAttended && "outline-2 -outline-offset-2",
      )}
      aria-hidden="true"
    >
      {previewCover && (
        <span
          className="bg-player-card-values absolute top-(--cover-y) left-(--cover-x) h-(--cover-height) w-(--cover-width)"
          style={
            {
              "--cover-x": `${previewCover.x}px`,
              "--cover-y": `${previewCover.y}px`,
              "--cover-width": `${previewCover.width}px`,
              "--cover-height": `${previewCover.height}px`,
            } as CSSProperties
          }
        />
      )}
      {clips.map((clip) => {
        const visible = clip.relativePath === visibleClip.relativePath
        return (
          <span
            key={clip.relativePath}
            className={cx(
              "absolute inset-0",
              visible ? "visible" : "invisible",
            )}
            data-hub-active-clip={visible}
          >
            <SeethingSwarmAnimal
              clip={clip}
              geometry={geometry}
              preload={
                isAttended ||
                loadedPaths.has(calmClip.relativePath) ||
                preparedAssets?.has(calmClip.relativePath) === true
              }
              frameDurationMs={
                attended && !recipeFailed
                  ? step.frameDurationMs
                  : calmFrameDurationMs
              }
              playbackIdentity={`${nextAttention.generation}:${index}:${attended}`}
              playbackMode={
                !visible || shouldReduceMotion || (stillAtRest && !attended)
                  ? "static"
                  : !requestedReady
                    ? "hold-final-frame"
                    : attended && !recipeFailed
                      ? step.playbackMode
                      : "loop"
              }
              shouldReduceMotion={shouldReduceMotion}
              onReady={() => {
                if (clip.relativePath === calmClip.relativePath) onReady?.()
                setLoadedPaths((previous) =>
                  previous.has(clip.relativePath)
                    ? previous
                    : new Set([...previous, clip.relativePath]),
                )
              }}
              onLoadError={() => {
                setFailedPaths(
                  (previous) => new Set([...previous, clip.relativePath]),
                )
                if (
                  clip.relativePath === initialCalmClip.relativePath &&
                  !isReady(retainedClip.relativePath)
                )
                  onLoadError()
              }}
              onPlaybackComplete={
                visible &&
                requestedReady &&
                attended &&
                !recipeFailed &&
                index < steps.length - 1
                  ? () => {
                      if (index === steps.length - 2) {
                        setAttention((state) =>
                          completeSeethingSwarmAttention(
                            state,
                            nextAttention.generation,
                          ),
                        )
                        return
                      }
                      setPlayback((previous) =>
                        previous.generation === nextAttention.generation &&
                        previous.index === index
                          ? { ...previous, index: index + 1 }
                          : previous,
                      )
                    }
                  : undefined
              }
            />
          </span>
        )
      })}
    </span>
  )
}
