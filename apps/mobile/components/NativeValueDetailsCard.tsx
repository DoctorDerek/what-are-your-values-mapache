import type { LocalizationCatalog } from "@game/data/src/LocalizationCatalog"
import type { SeethingSwarmRuntimeClipCatalog } from "@game/data/src/SeethingSwarmRuntimeClipCatalog"
import useLocaleCatalog from "@game/data/src/useLocaleCatalog"
import { getValueDisplayName } from "@game/data/src/Value"
import type { RankedValue } from "@game/data/src/ValueRanking"
import CatalogValueContent, {
  type CatalogValueParts,
} from "@game/ui/src/CatalogValueContent"
import { cx } from "classix"
import { Pressable, View } from "react-native"
import NativeRankMedal from "@/components/NativeRankMedal"
import { NativeFramedValueAnimal } from "@/components/NativeValueAnimal"
import NativeValueLevelProgress from "@/components/NativeValueLevelProgress"
import { Button } from "@/components/ui/button"
import { Text } from "@/components/ui/text"
import useAnimalAttentionInput from "@/lib/useAnimalAttentionInput"

const parts: CatalogValueParts = {
  Header: ({ portrait, heading, standing, progress }) => (
    <View className="flex-row flex-wrap items-center gap-2 xl:gap-5">
      {portrait}
      <View className="max-w-full shrink-0 grow basis-[fontScale(96)] gap-0.5 xl:flex-row xl:flex-wrap xl:items-center xl:gap-5">
        <View className="flex-row flex-wrap items-baseline gap-x-2 gap-y-1 xl:min-w-0 xl:shrink xl:grow xl:basis-64">
          {heading}
        </View>
        <NativeValueLevelProgress progress={progress} standing={standing} />
      </View>
    </View>
  ),
  Name: ({ label, className, children }) => (
    <Text
      accessibilityRole="header"
      accessibilityLabel={label}
      android_hyphenationFrequency="normal"
      lineBreakStrategyIOS="standard"
      className={cx(
        className,
        "text-mapache-vivid-dark max-w-full shrink leading-tight xl:text-2xl xl:uppercase",
      )}
    >
      {children}
    </Text>
  ),
  Text: ({ className, children }) => (
    <Text className={cx(className, "max-w-full")}>{children}</Text>
  ),
  Standing: ({ label, rank, className, medal }) => (
    <View
      accessible
      accessibilityLabel={label}
      className="max-w-full flex-row flex-wrap items-center gap-0.5"
    >
      <Text className={className}>#{rank}</Text>
      {medal && <NativeRankMedal color={medal} />}
    </View>
  ),
  Definition: ({ className, children }) => (
    <Text
      className={cx(
        className,
        "text-mapache-vivid-dark xl:mt-4 xl:border-t-4 xl:pt-4 xl:text-lg xl:leading-7",
      )}
    >
      {children}
    </Text>
  ),
}

export default function NativeValueDetailsCard({
  isHighlighted,
  isPersistencePending,
  onDelete,
  onEdit,
  rankedValue,
  showRank,
  runtimeClipCatalog,
  shouldReduceMotion,
  localization: localizationOverride,
}: {
  readonly isHighlighted: boolean
  readonly isPersistencePending: boolean
  readonly onDelete: () => void
  readonly onEdit: () => void
  readonly rankedValue: RankedValue
  readonly showRank: boolean
  readonly runtimeClipCatalog: SeethingSwarmRuntimeClipCatalog<number>
  readonly shouldReduceMotion: boolean
  readonly localization?: LocalizationCatalog
}) {
  const localization = useLocaleCatalog(localizationOverride)
  const attention = useAnimalAttentionInput()
  const { definition } = rankedValue

  return (
    <View
      accessibilityLabel={localization.interfaceCopy.screen.valueDetails(
        getValueDisplayName(definition, localization.values),
      )}
      className={cx(
        "bg-white shadow-[5px_5px_0px_0px_#000000]",
        isHighlighted
          ? "border-mapache-vivid-primary-cyan border-8 p-1 xl:p-3"
          : "border-4 border-black p-2 xl:p-4",
      )}
    >
      <Pressable
        accessible={false}
        focusable={false}
        {...attention.attentionHandlers}
      >
        <CatalogValueContent
          value={rankedValue}
          showRank={showRank}
          localization={localization}
          parts={parts}
          portrait={
            <NativeFramedValueAnimal
              attention={attention}
              testID={`all-values-animal-${definition.id}`}
              definition={definition}
              runtimeClipCatalog={runtimeClipCatalog}
              shouldReduceMotion={shouldReduceMotion}
            />
          }
        />
      </Pressable>
      {definition.kind === "custom" ? (
        <View className="mt-3 flex-row flex-wrap gap-3 xl:mt-4">
          <Button
            className="basis-readable-action min-w-0 shrink grow"
            disabled={isPersistencePending}
            variant="secondary"
            onPress={onEdit}
          >
            <Text>{localization.interfaceCopy.screen.edit}</Text>
          </Button>
          <Button
            className="basis-readable-action min-w-0 shrink grow"
            disabled={isPersistencePending}
            variant="destructive"
            onPress={onDelete}
          >
            <Text>{localization.interfaceCopy.screen.delete}</Text>
          </Button>
        </View>
      ) : null}
    </View>
  )
}
