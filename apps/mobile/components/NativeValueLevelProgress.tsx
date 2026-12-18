import type { CatalogProgress } from "@game/ui/src/CatalogValueContent"
import type { ReactNode } from "react"
import { View } from "react-native"
import { Text } from "@/components/ui/text"

export default function NativeValueLevelProgress({
  progress: { level, fraction, earned, required, target },
  standing,
}: {
  progress: CatalogProgress
  standing: ReactNode
}) {
  return (
    <View className="max-w-full gap-0.5 xl:w-44 xl:gap-2 xl:border-4 xl:border-black xl:p-2">
      <View className="flex-row flex-wrap items-center gap-x-2 gap-y-0.5">
        {standing}
        <Text className="text-mapache-vivid-primary-raspberry max-w-full text-sm font-bold xl:text-lg xl:font-black xl:uppercase">
          {level}
        </Text>
      </View>
      <View
        accessible
        accessibilityLabel={target}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: required, now: earned }}
        className="h-2 flex-row overflow-hidden border border-black bg-white xl:h-3 xl:border-2"
      >
        <View
          className="bg-mapache-vivid-primary-raspberry"
          style={{ flex: earned }}
        />
        <View style={{ flex: required - earned }} />
      </View>
      <Text className="text-mapache-vivid-primary-raspberry text-sm font-bold xl:font-black xl:uppercase">
        {fraction}
      </Text>
    </View>
  )
}
