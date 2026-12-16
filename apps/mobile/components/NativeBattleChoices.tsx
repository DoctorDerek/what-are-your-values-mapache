import type { Ref } from "react"
import { View } from "react-native"
import useNativeValueChoiceCard, {
  type NativeBattleChoice,
  type NativeBattleInteraction,
} from "@/components/useNativeValueChoiceCard"

export default function NativeBattleChoices({
  first,
  second,
  firstChoiceRef,
  ...interaction
}: NativeBattleInteraction & {
  first: NativeBattleChoice
  second: NativeBattleChoice
  firstChoiceRef: Ref<View>
}) {
  const left = useNativeValueChoiceCard({
    ...interaction,
    ...first,
    position: "first",
    choiceRef: firstChoiceRef,
  })
  const right = useNativeValueChoiceCard({
    ...interaction,
    ...second,
    position: "second",
  })

  return (
    <>
      <View className="shrink-0 flex-row">
        {left.choice}
        {right.choice}
      </View>
      <View className="grow flex-row">
        {left.arena}
        {right.arena}
      </View>
    </>
  )
}
