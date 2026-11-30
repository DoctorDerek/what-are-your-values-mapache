import type {
  ValuesCardCharacterTarget,
  ValuesCardModel,
} from "@game/data/src/ValuesCard"
import { VALUES_CARD_SIZE } from "@game/data/src/ValuesCard"
import { valuesCardAnimalStage } from "@game/data/src/ValuesCardScene"
import type { StaticImageData } from "next/image"
import type { CSSProperties } from "react"
import { useState } from "react"
import Heroes99Hero from "@/components/Heroes99Hero"
import SeethingSwarmHubAnimal from "@/components/SeethingSwarmHubAnimal"
import { SEETHING_SWARM_WEB_RUNTIME_CLIP_CATALOG as catalog } from "@/generated/seethingswarm/SeethingSwarmRuntimeClipCatalog"
import useAnimalAttentionInput from "@/lib/useAnimalAttentionInput"

function CardAnimal({
  value,
  target,
  reduced,
}: {
  value: ValuesCardModel<StaticImageData>["values"][number]
  target: ValuesCardCharacterTarget
  reduced: boolean
}) {
  const { attentionHandlers, activateAttention, isAttended, tapRequest } =
    useAnimalAttentionInput()
  const [failed, setFailed] = useState(false)
  const clip = value.animal
  const stage = clip && valuesCardAnimalStage(clip, catalog, target)
  if (!clip || !stage || failed) return null
  return (
    <button
      type="button"
      aria-label={value.name}
      {...attentionHandlers}
      onClick={activateAttention}
      className="pointer-events-auto relative block size-full touch-pan-y focus-visible:outline-4 motion-reduce:hover:outline-2 motion-reduce:active:outline-2"
    >
      <span
        className="pointer-events-none absolute top-(--stage-y) left-(--stage-x) h-(--stage-height) w-(--stage-width)"
        style={
          {
            "--stage-x": `${stage.left}px`,
            "--stage-y": `${stage.top}px`,
            "--stage-width": `${stage.geometry.width}px`,
            "--stage-height": `${stage.geometry.height}px`,
          } as CSSProperties
        }
      >
        <SeethingSwarmHubAnimal
          calmClip={clip}
          catalog={catalog}
          geometry={stage.geometry}
          previewCover={stage.cover}
          isAttended={isAttended}
          tapRequest={tapRequest}
          stillAtRest
          shouldReduceMotion={reduced}
          onLoadError={() => setFailed(true)}
        />
      </span>
    </button>
  )
}

export default function ValuesCardCharacters({
  model,
  targets,
  reduced,
}: {
  model: ValuesCardModel<StaticImageData>
  targets: readonly ValuesCardCharacterTarget[]
  reduced: boolean
}) {
  return (
    <svg
      viewBox={`0 0 ${VALUES_CARD_SIZE.width} ${VALUES_CARD_SIZE.height}`}
      className="pointer-events-none absolute inset-0 size-full"
    >
      {targets.map((target) => (
        <foreignObject
          key={target.key}
          x={target.x}
          y={target.y}
          width={target.width}
          height={target.height}
          className="overflow-visible"
        >
          {target.key === "hero" ? (
            <Heroes99Hero
              appearance={model.appearance}
              className="pointer-events-auto size-full"
              shouldReduceMotion={reduced}
              previewOverlay
              stillAtRest
            />
          ) : (
            model.values[target.key] && (
              <CardAnimal
                value={model.values[target.key]!}
                target={target}
                reduced={reduced}
              />
            )
          )}
        </foreignObject>
      ))}
    </svg>
  )
}
