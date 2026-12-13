import type {
  ValuesCardCharacterTarget,
  ValuesCardModel,
} from "@game/data/src/ValuesCard"
import { VALUES_CARD_SIZE } from "@game/data/src/ValuesCard"
import type { CardRectangle } from "@game/data/src/ValuesCardScene"
import { valuesCardAnimalStage } from "@game/data/src/ValuesCardScene"
import { getValuesCardCharacterControlBounds } from "@game/data/src/ValuesCardValueLayout"
import type { StaticImageData } from "next/image"
import type { CSSProperties } from "react"
import { useState } from "react"
import { useCharacterSource } from "@/components/CharacterArtProvider"
import Heroes99Hero from "@/components/Heroes99Hero"
import SeethingSwarmHubAnimal from "@/components/SeethingSwarmHubAnimal"
import { SEETHING_SWARM_WEB_RUNTIME_CLIP_CATALOG as catalog } from "@/generated/seethingswarm/SeethingSwarmRuntimeClipCatalog"
import useAnimalAttentionInput from "@/lib/useAnimalAttentionInput"

function CardAnimal({
  value,
  target,
  control,
  reduced,
}: {
  value: ValuesCardModel<StaticImageData>["values"][number]
  target: ValuesCardCharacterTarget
  control: CardRectangle
  reduced: boolean
}) {
  const { attentionHandlers, activateAttention, isAttended, tapRequest } =
    useAnimalAttentionInput()
  const [failed, setFailed] = useState(false)
  const clip = value.animal
  const { unavailable } = useCharacterSource(clip?.asset.src)
  const stage = clip && valuesCardAnimalStage(clip, catalog, target)
  if (!clip || !stage || unavailable || failed) return null
  return (
    <button
      type="button"
      aria-label={value.name}
      {...attentionHandlers}
      onClick={activateAttention}
      className="pointer-events-auto relative block size-full touch-pan-y focus-visible:outline-4 motion-reduce:hover:outline-2 motion-reduce:active:outline-2"
    >
      <svg
        aria-hidden="true"
        viewBox={`${control.x} ${control.y} ${control.width} ${control.height}`}
        className="pointer-events-none absolute inset-0 size-full overflow-visible"
      >
        <foreignObject
          x={target.x + stage.left}
          y={target.y + stage.top}
          width={stage.geometry.width}
          height={stage.geometry.height}
          className="overflow-visible"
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
        </foreignObject>
      </svg>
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
    <div className="pointer-events-none absolute inset-0">
      {targets.map((target) => {
        const control = getValuesCardCharacterControlBounds(target)
        return (
          <div
            key={target.key}
            className="absolute top-(--character-y) left-(--character-x) h-(--character-height) w-(--character-width)"
            style={
              {
                "--character-x": `${(100 * control.x) / VALUES_CARD_SIZE.width}%`,
                "--character-y": `${(100 * control.y) / VALUES_CARD_SIZE.height}%`,
                "--character-width": `${(100 * control.width) / VALUES_CARD_SIZE.width}%`,
                "--character-height": `${(100 * control.height) / VALUES_CARD_SIZE.height}%`,
              } as CSSProperties
            }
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
                  control={control}
                  reduced={reduced}
                />
              )
            )}
          </div>
        )
      })}
    </div>
  )
}
