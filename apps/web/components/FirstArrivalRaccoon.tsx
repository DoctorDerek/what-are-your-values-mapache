import {
  FIRST_ARRIVAL_PRESENTATION,
  resolveFirstArrivalRaccoon,
} from "@game/data/src/FirstArrivalPresentation"
import { SEETHING_SWARM_ATTENTION_FRAME_DURATION_MS } from "@game/data/src/SeethingSwarmAnimalPresentation"
import { cx } from "classix"
import type { StaticImageData } from "next/image"
import { useCallback, useState, type CSSProperties } from "react"
import SeethingSwarmAnimal from "@/components/SeethingSwarmAnimal"
import SeethingSwarmHubAnimal from "@/components/SeethingSwarmHubAnimal"
import { SEETHING_SWARM_WEB_RUNTIME_CLIP_CATALOG } from "@/generated/seethingswarm/SeethingSwarmRuntimeClipCatalog"
import useAnimalAttentionInput from "@/lib/useAnimalAttentionInput"

const raccoon = resolveFirstArrivalRaccoon<StaticImageData>(
  SEETHING_SWARM_WEB_RUNTIME_CLIP_CATALOG,
)

export default function FirstArrivalRaccoon({
  onComplete,
}: Readonly<{ onComplete: () => void }>) {
  const [hasRequested, setHasRequested] = useState(false)
  const { isAttended, tapRequest, attentionHandlers, activateAttention } =
    useAnimalAttentionInput(() => setHasRequested(true))
  const [isReady, setIsReady] = useState(false)
  const handleReady = useCallback(() => setIsReady(true), [])
  if (!raccoon) return null
  const style: CSSProperties & {
    "--arrival-runner-width": string
    "--arrival-runner-delay": string
    "--arrival-runner-duration": string
    "--arrival-runner-wide-duration": string
  } = {
    "--arrival-runner-width": `${raccoon.geometry.width}px`,
    "--arrival-runner-delay": `${FIRST_ARRIVAL_PRESENTATION.raccoonDelayMs}ms`,
    "--arrival-runner-duration": `${FIRST_ARRIVAL_PRESENTATION.raccoonTravelMs}ms`,
    "--arrival-runner-wide-duration": `${FIRST_ARRIVAL_PRESENTATION.raccoonWideTravelMs}ms`,
  }
  return (
    <div
      className="pointer-events-none absolute inset-x-0 bottom-3 overflow-hidden"
      style={style}
    >
      <div
        data-testid="arrival-raccoon"
        className={cx(
          "animate-arrival-raccoon relative -left-(--arrival-runner-width) w-[calc(100%+var(--arrival-runner-width))]",
          !isReady && "[animation-play-state:paused]",
        )}
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget) onComplete()
        }}
      >
        <button
          type="button"
          aria-label="Mapache"
          {...attentionHandlers}
          onClick={activateAttention}
          className="pointer-events-auto relative block h-(--arrival-height) w-(--arrival-runner-width) touch-pan-y focus-visible:outline-2"
          style={
            {
              "--arrival-height": `${raccoon.geometry.height}px`,
            } as CSSProperties
          }
        >
          {hasRequested ? (
            <span
              aria-hidden="true"
              className="absolute top-(--arrival-stage-y) left-(--arrival-stage-x) h-(--arrival-stage-height) w-(--arrival-stage-width)"
              style={
                {
                  "--arrival-stage-x": `${raccoon.geometry.anchorX - raccoon.attentionGeometry.anchorX}px`,
                  "--arrival-stage-y": `${raccoon.geometry.anchorY - raccoon.attentionGeometry.anchorY}px`,
                  "--arrival-stage-width": `${raccoon.attentionGeometry.width}px`,
                  "--arrival-stage-height": `${raccoon.attentionGeometry.height}px`,
                } as CSSProperties
              }
            >
              <SeethingSwarmHubAnimal
                calmClip={raccoon.clip}
                geometry={raccoon.attentionGeometry}
                catalog={SEETHING_SWARM_WEB_RUNTIME_CLIP_CATALOG}
                isAttended={isAttended}
                tapRequest={tapRequest}
                calmFrameDurationMs={SEETHING_SWARM_ATTENTION_FRAME_DURATION_MS}
                shouldReduceMotion={false}
                onReady={handleReady}
                onLoadError={onComplete}
              />
            </span>
          ) : (
            <SeethingSwarmAnimal
              clip={raccoon.clip}
              geometry={raccoon.geometry}
              frameDurationMs={SEETHING_SWARM_ATTENTION_FRAME_DURATION_MS}
              shouldReduceMotion={false}
              preload
              onReady={handleReady}
              onLoadError={onComplete}
            />
          )}
        </button>
      </div>
    </div>
  )
}
