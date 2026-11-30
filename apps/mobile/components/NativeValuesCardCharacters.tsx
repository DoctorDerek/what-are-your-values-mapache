import {
  VALUES_CARD_SIZE,
  type ValuesCardCharacterTarget,
  type ValuesCardModel,
} from "@game/data/src/ValuesCard"
import { valuesCardAnimalStage } from "@game/data/src/ValuesCardScene"
import { getValuesCardCharacterControlBounds } from "@game/data/src/ValuesCardValueLayout"
import { useState } from "react"
import { Pressable, View } from "react-native"
import NativeHeroes99Hero from "@/components/NativeHeroes99Hero"
import NativeSeethingSwarmHubAnimal from "@/components/NativeSeethingSwarmHubAnimal"
import { SEETHING_SWARM_NATIVE_RUNTIME_CLIP_CATALOG as catalog } from "@/generated/seethingswarm/SeethingSwarmRuntimeClipCatalog"
import useAnimalAttentionInput from "@/lib/useAnimalAttentionInput"

function CardAnimal({
  value,
  target,
  reduced,
}: {
  value: ValuesCardModel<number>["values"][number]
  target: ValuesCardCharacterTarget
  reduced: boolean
}) {
  const { isAttended, attentionHandlers, tapRequest } =
    useAnimalAttentionInput()
  const [failed, setFailed] = useState(false)
  const clip = value.animal
  const stage = clip && valuesCardAnimalStage(clip, catalog, target)
  if (!clip || !stage || failed) return null
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value.name}
      {...attentionHandlers}
      className={reduced && isAttended ? "size-full bg-black/10" : "size-full"}
    >
      <View
        pointerEvents="none"
        className="absolute"
        style={{ left: target.x + stage.left, top: target.y + stage.top }}
      >
        <NativeSeethingSwarmHubAnimal
          calmClip={clip}
          catalog={catalog}
          geometry={stage.geometry}
          previewCover={stage.cover}
          stillAtRest
          isAttended={isAttended}
          tapRequest={tapRequest}
          shouldReduceMotion={reduced}
          onLoadError={() => setFailed(true)}
        />
      </View>
    </Pressable>
  )
}

export default function NativeValuesCardCharacters({
  targets,
  model,
  reduced,
}: {
  targets: readonly ValuesCardCharacterTarget[]
  model: ValuesCardModel<number>
  reduced: boolean
}) {
  const [width, setWidth] = useState(0)
  const scale = width / VALUES_CARD_SIZE.width
  return (
    <View
      pointerEvents="box-none"
      className="absolute inset-0"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      {scale > 0 &&
        targets.map((target) => {
          const control = getValuesCardCharacterControlBounds(target)
          const bounds = {
            key: target.key,
            x: (target.x - control.x) * scale,
            y: (target.y - control.y) * scale,
            width: target.width * scale,
            height: target.height * scale,
          }
          return (
            <View
              key={target.key}
              pointerEvents="box-none"
              className="absolute"
              style={{
                left: control.x * scale,
                top: control.y * scale,
                width: control.width * scale,
                height: control.height * scale,
              }}
            >
              {target.key === "hero" ? (
                <NativeHeroes99Hero
                  appearance={model.appearance}
                  shouldReduceMotion={reduced}
                  bounds={bounds}
                  stillAtRest
                  previewOverlay
                />
              ) : (
                model.values[target.key] && (
                  <CardAnimal
                    value={model.values[target.key]!}
                    target={bounds}
                    reduced={reduced}
                  />
                )
              )}
            </View>
          )
        })}
    </View>
  )
}
