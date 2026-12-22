import { DEFAULT_HEROES99_APPEARANCE } from "@game/data/src/Heroes99Appearance"
import {
  applyHeroes99Choice,
  type Heroes99Category,
  type Heroes99Choice,
} from "@game/data/src/Heroes99DressingRoom"
import { HEROES99_THUMBNAIL } from "@game/data/src/Heroes99RuntimeAssets"
import { cx } from "classix"
import { useMemo, useState, type ReactNode, type Ref } from "react"
import { Pressable, View } from "react-native"
import NativeHeroes99Hero from "@/components/NativeHeroes99Hero"
import { Text } from "@/components/ui/text"
import useAnimalAttentionInput from "@/lib/useAnimalAttentionInput"

export default function NativeHeroChoice({
  equippedRef,
  choice,
  category,
  selected,
  disabled,
  reduced,
  select,
  poster,
}: {
  equippedRef?: Ref<View>
  choice: Heroes99Choice
  category: Heroes99Category
  selected: boolean
  disabled: boolean
  reduced: boolean
  select: () => void
  poster: ReactNode
}) {
  const [request, setRequest] = useState(0)
  const { attentionHandlers, isAttended } = useAnimalAttentionInput(() => {
    if (!disabled) setRequest((value) => value + 1)
  })
  const appearance = useMemo(
    () => applyHeroes99Choice(DEFAULT_HEROES99_APPEARANCE, choice.change),
    [choice],
  )
  const thumbnail = {
    request,
    portrait: category === "Skin" || category === "Face" || category === "Hair",
    poster,
  }
  return (
    <Pressable
      {...attentionHandlers}
      ref={selected ? equippedRef : null}
      accessibilityRole="button"
      accessibilityLabel={choice.label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={() => {
        attentionHandlers.onPress()
        select()
      }}
      className={cx(
        "min-h-28 w-24 items-center justify-center border-4 border-black p-1",
        selected ? "bg-mapache-vivid-primary-cyan" : "bg-white",
        reduced && isAttended && "border-white",
        "active:opacity-75",
      )}
    >
      {!!poster && (
        <View
          pointerEvents="none"
          className="relative h-20 w-16 overflow-hidden"
        >
          <NativeHeroes99Hero
            appearance={appearance}
            thumbnail={thumbnail}
            shouldReduceMotion={reduced}
            bounds={HEROES99_THUMBNAIL}
            stillAtRest
          />
        </View>
      )}
      <Text className="text-sm font-bold text-black">{choice.label}</Text>
    </Pressable>
  )
}
