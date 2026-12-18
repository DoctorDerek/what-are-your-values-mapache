import { createLocaleFormatters } from "@game/data/src/LocaleFormatters"
import type { SeethingSwarmRuntimeClipCatalog } from "@game/data/src/SeethingSwarmRuntimeClipCatalog"
import useLocaleCatalog from "@game/data/src/useLocaleCatalog"
import { getResultsNameTrackSpan } from "@game/data/src/ValueNameTypography"
import { getResultsValueAccessibilityLabel } from "@game/machines/src/BattleAccessibilityPresentation"
import type { BattleExitResultsFrameValue } from "@game/machines/src/BattleExitResults"
import ResultsValueFeedback, {
  RESULTS_TRAVEL_INSET,
  type ResultsValueFeedbackParts,
} from "@game/ui/src/ResultsValueFeedback"
import { cx } from "classix"
import { useMemo } from "react"
import { Pressable, View } from "react-native"
import NativeRankMedal from "@/components/NativeRankMedal"
import NativeResultsProgress from "@/components/NativeResultsProgress"
import NativeValueAnimal from "@/components/NativeValueAnimal"
import { Text } from "@/components/ui/text"
import useAnimalAttentionInput from "@/lib/useAnimalAttentionInput"

const rankTypography =
  "text-mapache-vivid-dark text-center text-base font-black tabular-nums xl:text-lg"

const feedbackParts: ResultsValueFeedbackParts = {
  Group: ({ className, children }) => (
    <View className={className}>{children}</View>
  ),
  Text,
  Counter: ({ placeholder, rank }) => (
    <View className="relative">
      <Text aria-hidden className={cx(rankTypography, "opacity-0")}>
        {placeholder}
      </Text>
      <Text className={cx(rankTypography, "absolute inset-0")}>#{rank}</Text>
    </View>
  ),
  Medal: ({ color }) => (
    <View className="size-6">{color && <NativeRankMedal color={color} />}</View>
  ),
  Layout: ({ name, standing, level, children }) => (
    <>
      <Text
        android_hyphenationFrequency="normal"
        lineBreakStrategyIOS="standard"
        className="text-mapache-vivid-dark mb-0.5 text-base leading-tight font-black"
      >
        {name}
      </Text>
      <View className="flex-row flex-wrap items-center justify-between gap-x-1">
        {standing}
        {level}
      </View>
      {children}
    </>
  ),
}

export default function NativeResultsValueRow({
  frameValue,
  runtimeClipCatalog,
  shouldReduceMotion,
  onFocus,
}: {
  frameValue: BattleExitResultsFrameValue
  runtimeClipCatalog: SeethingSwarmRuntimeClipCatalog<number>
  shouldReduceMotion: boolean
  onFocus: () => void
}) {
  const localizedCopy = useLocaleCatalog()
  const { integer } = useMemo(
    () => createLocaleFormatters(localizedCopy.metadata.languageTag),
    [localizedCopy.metadata.languageTag],
  )
  const { definition, exitRank } = frameValue.value
  const needsFullWidth = useMemo(
    () => getResultsNameTrackSpan(definition) > 1,
    [definition],
  )
  const attention = useAnimalAttentionInput()

  return (
    <Pressable
      accessible
      {...attention.attentionHandlers}
      accessibilityLabel={getResultsValueAccessibilityLabel(
        frameValue,
        localizedCopy,
        integer,
      )}
      onFocus={() => {
        attention.attentionHandlers.onFocus()
        onFocus()
      }}
      className={cx(
        RESULTS_TRAVEL_INSET,
        "mb-1 flex-row flex-wrap items-center gap-1 border-2 border-black bg-white p-1 shadow-[3px_3px_0px_0px_#000000]",
        exitRank <= 5 && "border-l-mapache-vivid-secondary-gold border-l-8",
      )}
    >
      {runtimeClipCatalog.mode === "licensed" && (
        <View
          pointerEvents="none"
          className="shrink-0 border-4 border-black bg-white"
        >
          <NativeValueAnimal
            attention={attention}
            definition={definition}
            runtimeClipCatalog={runtimeClipCatalog}
            shouldReduceMotion={shouldReduceMotion}
          />
        </View>
      )}
      <View
        className={cx(
          "max-w-full shrink-0 grow",
          needsFullWidth ? "basis-full" : "basis-[fontScale(56)]",
        )}
      >
        <ResultsValueFeedback
          definition={definition}
          rank={frameValue.rank}
          rankLabelPlaceholder={frameValue.rankLabelPlaceholder}
          medal={frameValue.medal}
          totalXp={frameValue.totalXp}
          integer={integer}
          parts={feedbackParts}
        >
          <NativeResultsProgress
            percentage={frameValue.levelBarPercentage}
            surface="value"
          />
        </ResultsValueFeedback>
      </View>
    </Pressable>
  )
}
