import { createLocaleFormatters } from "@game/data/src/LocaleFormatters"
import type { SeethingSwarmRuntimeClipCatalog } from "@game/data/src/SeethingSwarmRuntimeClipCatalog"
import useLocaleCatalog from "@game/data/src/useLocaleCatalog"
import {
  BATTLE_RESULTS_PRESENTATION_TICK_MS,
  projectBattleExitResultsFrame,
  type BattleExitResults,
} from "@game/machines/src/BattleExitResults"
import {
  getResultsSaveConfirmationRemainingMs,
  RESULTS_SAVE_CONFIRMATION_FADE_MS,
} from "@game/machines/src/ResultsSaveStatus"
import usePresentationElapsedTime from "@game/utils/src/usePresentationElapsedTime"
import { useEffect, useMemo, useState, type ReactNode } from "react"
import { FlatList, ScrollView, View } from "react-native"
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import MapacheScreen from "@/components/MapacheScreen"
import NativeResultsProgress from "@/components/NativeResultsProgress"
import NativeResultsValueCell from "@/components/NativeResultsValueCell"
import NativeResultsValueRow from "@/components/NativeResultsValueRow"
import { Button } from "@/components/ui/button"
import { Text } from "@/components/ui/text"

export default function NativeResults({
  results,
  openedAt = null,
  runtimeClipCatalog,
  shouldReduceMotion,
  notifications,
  areRowPositionsSettled,
  isPresentationComplete,
  onSettleRowPositions: settleRowPositions,
  onPresentationCompleted,
  onOpenMenu,
  onSeeValues,
  onKeepBattling,
}: {
  results: BattleExitResults
  openedAt?: string | null
  runtimeClipCatalog: SeethingSwarmRuntimeClipCatalog<number>
  shouldReduceMotion: boolean
  notifications?: ReactNode
  areRowPositionsSettled: boolean
  isPresentationComplete: boolean
  onSettleRowPositions: () => void
  onPresentationCompleted: () => void
  onOpenMenu: () => void
  onSeeValues: () => void
  onKeepBattling: () => void
}) {
  const localizedCopy = useLocaleCatalog()
  const { integer } = useMemo(
    () => createLocaleFormatters(localizedCopy.metadata.languageTag),
    [localizedCopy.metadata.languageTag],
  )
  const PRODUCT_MENU_COPY = localizedCopy.interfaceCopy.menu
  const RESULTS_COPY = localizedCopy.interfaceCopy.results

  const [isSaveConfirmationVisible, setIsSaveConfirmationVisible] = useState(
    () => getResultsSaveConfirmationRemainingMs(openedAt, Date.now()) > 0,
  )
  const saveConfirmationOpacity = useSharedValue(
    isSaveConfirmationVisible ? 1 : 0,
  )
  const saveConfirmationStyle = useAnimatedStyle(() => ({
    opacity: saveConfirmationOpacity.value,
  }))
  useEffect(() => {
    const remainingMs = getResultsSaveConfirmationRemainingMs(
      openedAt,
      Date.now(),
    )
    if (remainingMs === 0) return
    const timeout = setTimeout(() => {
      setIsSaveConfirmationVisible(false)
      saveConfirmationOpacity.set(
        shouldReduceMotion
          ? 0
          : withTiming(0, { duration: RESULTS_SAVE_CONFIRMATION_FADE_MS }),
      )
    }, remainingMs)
    return () => {
      clearTimeout(timeout)
      cancelAnimation(saveConfirmationOpacity)
    }
  }, [openedAt, saveConfirmationOpacity, shouldReduceMotion])
  const {
    elapsedMs: displayedElapsedMs,
    previousElapsedMs: displayedPreviousElapsedMs,
  } = usePresentationElapsedTime({
    openedAt,
    durationMs: results.presentationDurationMs,
    tickMs: BATTLE_RESULTS_PRESENTATION_TICK_MS,
    isComplete: shouldReduceMotion || isPresentationComplete,
  })
  useEffect(() => {
    if (
      !isPresentationComplete &&
      displayedElapsedMs >= results.presentationDurationMs
    )
      onPresentationCompleted()
  }, [
    displayedElapsedMs,
    isPresentationComplete,
    onPresentationCompleted,
    results.presentationDurationMs,
  ])

  const frame = useMemo(
    () =>
      projectBattleExitResultsFrame(
        results,
        displayedElapsedMs,
        displayedPreviousElapsedMs,
        areRowPositionsSettled || shouldReduceMotion,
      ),
    [
      results,
      displayedElapsedMs,
      displayedPreviousElapsedMs,
      areRowPositionsSettled,
      shouldReduceMotion,
    ],
  )
  const finalProfileProgress = useMemo(
    () =>
      projectBattleExitResultsFrame(results, results.presentationDurationMs)
        .profileLevelProgress,
    [results],
  )
  const positionedValues = useMemo(
    () =>
      displayedElapsedMs === 0 && !areRowPositionsSettled
        ? [...frame.values].sort(
            (first, second) => first.value.entryRank - second.value.entryRank,
          )
        : frame.values,
    [areRowPositionsSettled, displayedElapsedMs, frame.values],
  )
  const profileProgress = frame.profileLevelProgress
  const change = results.profileXpChange
  const changeLabel =
    change > 0n
      ? `+${integer(change)}`
      : change < 0n
        ? integer(change)
        : localizedCopy.interfaceCopy.screen.noXpChange
  const changeSummary = results.values.some(
    (value) => value.entryRank !== value.exitRank,
  )
    ? RESULTS_COPY.rankingChangedSummary
    : RESULTS_COPY.progressChangedSummary

  const header = (
    <View className="flex-row flex-wrap items-center justify-between gap-2 pb-2">
      <View className="min-w-0 shrink grow basis-36 flex-row flex-wrap items-center gap-x-2">
        <Text
          accessibilityRole="header"
          className="text-mapache-vivid-primary-cyan text-2xl font-black"
        >
          {RESULTS_COPY.heading}
        </Text>
        <Animated.View
          className="max-w-full"
          style={saveConfirmationStyle}
          pointerEvents="none"
          accessibilityElementsHidden={!isSaveConfirmationVisible}
          importantForAccessibility={
            isSaveConfirmationVisible ? "auto" : "no-hide-descendants"
          }
        >
          <Text
            accessibilityLiveRegion="polite"
            className="text-sm font-semibold text-white"
          >
            <Text className="text-mapache-vivid-secondary-green text-base">
              ✓{" "}
            </Text>
            {localizedCopy.interfaceCopy.screen.savedLocally}
          </Text>
        </Animated.View>
      </View>
      <Button size="compact" variant="secondary" onPress={onOpenMenu}>
        <Text>{PRODUCT_MENU_COPY.openAction}</Text>
      </Button>
    </View>
  )

  return (
    <MapacheScreen className="p-3">
      <View className="relative min-h-0 flex-1 overflow-hidden">
        <FlatList
          className="min-h-0 flex-1"
          ListHeaderComponent={header}
          data={positionedValues}
          CellRendererComponent={NativeResultsValueCell}
          keyExtractor={({ value }) => value.definition.id}
          onScrollBeginDrag={settleRowPositions}
          removeClippedSubviews={false}
          accessibilityLabel={RESULTS_COPY.rosterLabel}
          renderItem={({ item }) => (
            <NativeResultsValueRow
              frameValue={item}
              runtimeClipCatalog={runtimeClipCatalog}
              shouldReduceMotion={shouldReduceMotion}
              onFocus={settleRowPositions}
            />
          )}
        />
        {notifications}
      </View>
      <View className="max-h-[65%] min-h-0 shrink-0 flex-col">
        <ScrollView
          className="max-h-[40vh] shrink-0 grow-0"
          contentContainerClassName="flex-row flex-wrap gap-2 py-2 pr-2"
          onScrollBeginDrag={settleRowPositions}
        >
          <Button
            size="compact"
            className="basis-readable-action min-w-0 shrink grow px-0.5"
            onPress={onSeeValues}
            onFocus={settleRowPositions}
          >
            <Text className="text-center text-base font-black text-black">
              {RESULTS_COPY.seeValuesAction}
            </Text>
          </Button>
          <Button
            size="compact"
            variant="outline"
            className="basis-readable-action min-w-0 shrink grow px-0.5"
            onPress={onKeepBattling}
            onFocus={settleRowPositions}
          >
            <Text className="text-center text-base font-black text-black">
              {RESULTS_COPY.keepBattlingAction}
            </Text>
          </Button>
        </ScrollView>
        <ScrollView
          className="max-h-[25vh] min-h-0 shrink grow-0"
          onScrollBeginDrag={settleRowPositions}
        >
          <View
            accessible
            accessibilityLabel={localizedCopy.interfaceCopy.screen.resultSummary(
              changeSummary,
              integer(results.exitProfileXp),
              integer(finalProfileProgress.level),
              changeLabel,
            )}
            className="border-2 border-black bg-white p-2"
          >
            <View className="flex-row flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <Text className="text-lg font-black text-black">
                {RESULTS_COPY.profileLevel(integer(profileProgress.level))}
              </Text>
              <Text className="text-sm font-semibold text-black">
                {RESULTS_COPY.profileXp(integer(frame.profileXp))} ·{" "}
                <Text className="text-mapache-vivid-primary-raspberry font-black">
                  {changeLabel}
                </Text>
              </Text>
            </View>
            <NativeResultsProgress
              percentage={frame.profileLevelBarPercentage}
              surface="profile"
            />
          </View>
        </ScrollView>
      </View>
    </MapacheScreen>
  )
}
