"use client"

import {
  getHeroes99LayerPaths,
  type Heroes99Appearance,
} from "@game/data/src/Heroes99Appearance"
import {
  getHeroes99PresentationFrames,
  HEROES99_FLOURISHES,
  HEROES99_IDLE_CLIP,
} from "@game/data/src/Heroes99Presentation"
import {
  HEROES99_CARD_IDLE_BOUNDS,
  HEROES99_THUMBNAIL,
  heroes99ThumbnailClip,
  type Heroes99RuntimeAssets,
} from "@game/data/src/Heroes99RuntimeAssets"
import { HEROES99_SPATIAL_ARCHITECTURE } from "@game/data/src/Heroes99SpatialArchitecture"
import useLocaleCatalog from "@game/data/src/useLocaleCatalog"
import { heroes99AttentionMachine } from "@game/machines/src/Heroes99AttentionMachine"
import { useMachine } from "@xstate/react"
import { cx } from "classix"
import type { StaticImageData } from "next/image"
import type { ReactNode } from "react"
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react"
import {
  useCharacterArt,
  useCharacterArtStatus,
} from "@/components/CharacterArtProvider"
import Heroes99CardFrame from "@/components/Heroes99CardFrame"
import firstPoses from "@/generated/heroes99/first-poses.json"
import { HEROES99_ASSETS } from "@/generated/heroes99/Heroes99Assets"
import { composeHeroes99 } from "@/lib/ComposeHeroes99"
import useAnimalAttentionInput from "@/lib/useAnimalAttentionInput"

type HeroStrip = Awaited<ReturnType<typeof composeHeroes99>>

function firstPose(paths: readonly string[]) {
  const assets: Heroes99RuntimeAssets<StaticImageData> = HEROES99_ASSETS
  const sources: Readonly<Record<string, string>> = firstPoses
  const layers = paths
    .map((path) => assets.layers[path])
    .filter((layer) => layer !== undefined)
  if (layers.length !== paths.length || paths.some((path) => !sources[path]))
    return null
  const { left, top, width, height } = HEROES99_CARD_IDLE_BOUNDS
  const grid = HEROES99_SPATIAL_ARCHITECTURE.grid_metrics
  return (
    <svg
      aria-hidden="true"
      viewBox={`${left} ${top} ${width} ${height}`}
      className="h-full w-full [image-rendering:pixelated]"
      preserveAspectRatio="xMidYMax meet"
    >
      {paths.map((path) => (
        <image
          key={path}
          href={sources[path]}
          width={grid.frame_width_px}
          height={grid.frame_height_px}
        />
      ))}
    </svg>
  )
}

export default function Heroes99Hero({
  appearance,
  shouldReduceMotion,
  className,
  stillAtRest = false,
  previewOverlay = false,
  thumbnail,
}: {
  appearance: Heroes99Appearance
  shouldReduceMotion: boolean
  className?: string
  stillAtRest?: boolean
  previewOverlay?: boolean
  thumbnail?: { request: number; portrait: boolean; poster: ReactNode }
}) {
  const localizedCopy = useLocaleCatalog()
  const art = useCharacterArt()
  const artStatus = useCharacterArtStatus()
  const DRESSING_ROOM_COPY = localizedCopy.interfaceCopy.dressingRoom

  const paths = useMemo(() => getHeroes99LayerPaths(appearance), [appearance])
  const recipe = paths.join("|")
  const [composition, setComposition] = useState<{
    recipe: string
    strip: HeroStrip | null
  }>()
  const current = composition?.recipe === recipe ? composition : undefined
  const strip = current?.strip ?? null
  const failed = current?.strip === null || artStatus === "failed"
  const [isActive, setIsActive] = useState(true)
  const [attention, send] = useMachine(heroes99AttentionMachine)
  const canAnimate =
    !shouldReduceMotion && isActive && strip !== null && !failed
  const { attentionHandlers, activateAttention, isAttended } =
    useAnimalAttentionInput(() => send({ type: "HERO_ATTENTION.ACTIVATE" }))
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
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const update = () => setIsActive(document.visibilityState !== "hidden")
    update()
    document.addEventListener("visibilitychange", update)
    return () => document.removeEventListener("visibilitychange", update)
  }, [])
  useLayoutEffect(() => {
    if (attention.context.canAnimate !== canAnimate)
      send({ type: "HERO_ATTENTION.AVAILABILITY", canAnimate })
  }, [attention.context.canAnimate, canAnimate, send])
  useLayoutEffect(() => {
    if (!strip || !canvas.current) return
    const context = canvas.current.getContext("2d")
    if (!context) return
    context.imageSmoothingEnabled = false
    context.clearRect(0, 0, strip.canvas.width, strip.canvas.height)
    context.drawImage(strip.canvas, 0, 0)
  }, [strip, failed, clip.name, attention.context.generation])
  const awaitingFirstRequest = Boolean(thumbnail && !request)
  useEffect(() => {
    if (art && artStatus !== "ready") return
    if (awaitingFirstRequest) return
    const controller = new AbortController()
    void composeHeroes99(
      appearance,
      HEROES99_ASSETS satisfies Heroes99RuntimeAssets<StaticImageData>,
      controller.signal,
      mode,
      art,
    )
      .then((result) => {
        if (controller.signal.aborted) return
        setComposition({ recipe, strip: result })
      })
      .catch(() => {
        if (!controller.signal.aborted) setComposition({ recipe, strip: null })
      })
    return () => controller.abort()
  }, [appearance, recipe, mode, art, artStatus, awaitingFirstRequest])
  const Surface = thumbnail ? "span" : "button"
  return (
    <Surface
      type={thumbnail ? undefined : "button"}
      {...(!thumbnail && attentionHandlers)}
      onClick={thumbnail ? undefined : activateAttention}
      aria-hidden={thumbnail ? true : undefined}
      aria-label={
        thumbnail
          ? undefined
          : failed
            ? DRESSING_ROOM_COPY.placeholder
            : DRESSING_ROOM_COPY.character
      }
      className={cx(
        "[container-type:size] relative flex shrink-0 items-end justify-center [&>*]:pointer-events-none",
        "cursor-pointer touch-pan-y focus-visible:outline-4 focus-visible:-outline-offset-4",
        shouldReduceMotion && isAttended && "outline-2 -outline-offset-2",
        previewOverlay && isFlourishing && "bg-player-card-values",
        thumbnail && "relative overflow-hidden",
        className,
      )}
    >
      {thumbnail && !isFlourishing && thumbnail.poster}
      {strip && !failed ? (
        <Heroes99CardFrame flourishing={isFlourishing} thumbnail={!!thumbnail}>
          <div
            className={cx(
              "absolute top-(--hero-top) left-(--hero-left) aspect-(--hero-aspect) w-(--hero-width) overflow-hidden",
              thumbnail?.portrait && "[clip-path:var(--hero-crop)]",
              (previewOverlay || thumbnail) && !isFlourishing && "invisible",
            )}
            style={
              {
                "--hero-aspect": strip.width / strip.height,
                ...(preview && {
                  "--hero-left": `${preview.left}px`,
                  "--hero-top": `${preview.top}px`,
                  "--hero-width": `${strip.width * preview.scale}px`,
                  ...(thumbnail?.portrait && {
                    "--hero-crop": `inset(${Math.max(0, preview.cropTop - preview.top)}px 0 ${Math.max(0, strip.height * preview.scale + preview.top - (HEROES99_THUMBNAIL.height - preview.cropBottom))}px 0)`,
                  }),
                }),
                ...(!preview && {
                  "--hero-left": `${(100 * (strip.bounds.left - HEROES99_CARD_IDLE_BOUNDS.left)) / HEROES99_CARD_IDLE_BOUNDS.width}%`,
                  "--hero-top": `${(100 * (strip.bounds.top - HEROES99_CARD_IDLE_BOUNDS.top)) / HEROES99_CARD_IDLE_BOUNDS.height}%`,
                  "--hero-width": `${(100 * strip.width) / HEROES99_CARD_IDLE_BOUNDS.width}%`,
                }),
              } as CSSProperties
            }
          >
            <canvas
              key={`${clip.name}-${attention.context.generation}`}
              ref={canvas}
              aria-hidden="true"
              width={strip.width * frameCount}
              height={strip.height}
              className={cx(
                "absolute top-0 left-0 h-full w-(--hero-strip-width) max-w-none [image-rendering:pixelated]",
                !shouldReduceMotion &&
                  isActive &&
                  (isFlourishing || !stillAtRest) &&
                  (isFlourishing
                    ? "animate-heroes99-flourish"
                    : "animate-heroes99-idle"),
              )}
              style={
                {
                  "--hero-strip-width": `${frameCount * 100}%`,
                  "--hero-frame-count": clip.frameCount,
                  "--hero-duration": `${clip.frameDuration * clip.frameCount}ms`,
                  "--hero-start": `${(-100 * clip.offset) / frameCount}%`,
                  "--hero-end": `${(-100 * (clip.offset + clip.frameCount)) / frameCount}%`,
                } as CSSProperties
              }
              data-hero-clip={clip.name}
              onAnimationEnd={() =>
                send({
                  type: "HERO_ATTENTION.COMPLETE",
                  generation: attention.context.generation,
                })
              }
            />
          </div>
        </Heroes99CardFrame>
      ) : (
        !previewOverlay &&
        !thumbnail &&
        (firstPose(paths) ?? (
          <span className="text-mapache-vivid-dark max-w-32 text-center text-sm">
            {failed
              ? DRESSING_ROOM_COPY.placeholder
              : DRESSING_ROOM_COPY.loading}
          </span>
        ))
      )}
    </Surface>
  )
}
