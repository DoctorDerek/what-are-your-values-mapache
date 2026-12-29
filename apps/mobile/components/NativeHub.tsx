import type { Heroes99Appearance } from "@game/data/src/Heroes99Appearance"
import { projectHubValues } from "@game/data/src/HubValueProjection"
import type { ImportConfirmation } from "@game/data/src/ImportConfirmation"
import type { SeethingSwarmRuntimeClipCatalog } from "@game/data/src/SeethingSwarmRuntimeClipCatalog"
import useHubCustomValueAuthoring, {
  type HubCustomValueInvitation,
} from "@game/data/src/useHubCustomValueAuthoring"
import useLocaleCatalog from "@game/data/src/useLocaleCatalog"
import type { RankedValue } from "@game/data/src/ValueRanking"
import PersonalValuesHeader, {
  type PersonalValuesHeaderParts,
} from "@game/ui/src/PersonalValuesHeader"
import { cx } from "classix"
import type { ReactNode } from "react"
import { ScrollView, View } from "react-native"
import MapacheScreen from "@/components/MapacheScreen"
import NativeCustomValueInvitation from "@/components/NativeCustomValueInvitation"
import NativeHeroes99Hero from "@/components/NativeHeroes99Hero"
import NativeHubActions from "@/components/NativeHubActions"
import NativeHubValueRow from "@/components/NativeHubValueRow"
import { Button } from "@/components/ui/button"
import { Text } from "@/components/ui/text"

const headerParts: PersonalValuesHeaderParts = {
  Group: View,
  Title: ({ children, className }) => (
    <Text
      accessibilityRole="header"
      textBreakStrategy="balanced"
      lineBreakStrategyIOS="standard"
      className={className}
    >
      {children}
    </Text>
  ),
  Notice: Text,
}

export default function NativeHub({
  customValueInvitation,
  appearance,
  isBattlePending = false,
  rankedValues,
  runtimeClipCatalog,
  dataNotice,
  importConfirmation = null,
  notifications,
  shouldReduceMotion,
  onAddCustomValue,
  onBrowseAllValues,
  onOpenAchievements,
  onOpenMenu,
  onStartBattle,
  onCustomize,
  onShare,
}: {
  customValueInvitation?: HubCustomValueInvitation
  appearance: Heroes99Appearance
  isBattlePending?: boolean
  rankedValues: readonly RankedValue[]
  runtimeClipCatalog: SeethingSwarmRuntimeClipCatalog<number>
  dataNotice: string | null
  importConfirmation?: ImportConfirmation | null
  notifications?: ReactNode
  shouldReduceMotion: boolean
  onAddCustomValue: () => void
  onBrowseAllValues: () => void
  onOpenAchievements: () => void
  onOpenMenu: () => void
  onStartBattle: () => void
  onCustomize: () => void
  onShare: () => void
}) {
  const localizedCopy = useLocaleCatalog()
  const introductionCopy = localizedCopy.introduction
  const PERSONAL_HUB_COPY = localizedCopy.hub
  const PRODUCT_MENU_COPY = localizedCopy.interfaceCopy.menu
  const { isDraftActive, isNavigationBlocked, invitationProps, onMenu } =
    useHubCustomValueAuthoring({
      invitation: customValueInvitation,
      rankedValues,
      onOpenMenu,
    })

  const { hasComparisons, visibleValues, topFive, remainingValues } =
    projectHubValues(rankedValues)
  const renderValue = (value: RankedValue) => (
    <NativeHubValueRow
      key={value.definition.id}
      rankedValue={value}
      showRank={hasComparisons}
      shouldReduceMotion={shouldReduceMotion}
      runtimeClipCatalog={runtimeClipCatalog}
    />
  )
  const header = (
    <>
      <View className="w-full max-w-7xl flex-row flex-wrap items-center justify-between gap-3 pr-2">
        <View className="relative min-w-0 flex-[1_1_10rem] justify-center">
          <Text
            accessibilityRole="header"
            android_hyphenationFrequency="normal"
            className={cx(
              "ios:font-[AvenirNextCondensed-Heavy] android:font-[sans-serif-condensed] web:font-home-title web:font-normal text-[length:min(var(--text-lg),max(0.85rem,4.375vw))] leading-[1.2] font-black tracking-normal text-white xl:text-[32px]",
              importConfirmation && "opacity-0",
            )}
          >
            {introductionCopy.title}
          </Text>
          {importConfirmation && (
            <View className="absolute inset-0 justify-center">
              <Text
                accessibilityLiveRegion="polite"
                accessibilityLabel={importConfirmation.message}
                className="text-sm leading-tight font-bold text-white xl:text-2xl"
              >
                <Text className="text-green-300">✓</Text>{" "}
                {importConfirmation.summary}
              </Text>
            </View>
          )}
        </View>
        <Button
          className="ml-auto px-3"
          size="compact"
          variant="secondary"
          disabled={customValueInvitation?.isSaving}
          onPress={onMenu}
        >
          <Text className="text-center text-base font-black text-black">
            {PRODUCT_MENU_COPY.openAction}
          </Text>
        </Button>
      </View>
      {dataNotice && (
        <Text
          accessibilityLiveRegion="polite"
          className="bg-mapache-vivid-secondary-green w-full max-w-7xl border-4 border-black p-4 font-bold text-white"
        >
          {dataNotice}
        </Text>
      )}
    </>
  )

  return (
    <MapacheScreen>
      <View className="min-h-0 flex-1 items-center gap-3 px-4 py-2 xl:gap-5 xl:px-6 xl:py-6">
        {invitationProps && (
          <NativeCustomValueInvitation
            editorRequestId={invitationProps.editorRequestId}
            backRequestId={invitationProps.backRequestId}
            menuRequestId={invitationProps.menuRequestId}
            initialName={invitationProps.initialName}
            deckRevision={invitationProps.deckRevision}
            existingCustomValues={invitationProps.existingCustomValues}
            isSaving={invitationProps.isSaving}
            onApply={invitationProps.onApply}
            onExport={invitationProps.onExport}
            onExit={invitationProps.onExit}
            onNavigationBlockedChange={
              invitationProps.onNavigationBlockedChange
            }
            saveIssue={invitationProps.saveIssue}
            runtimeClipCatalog={runtimeClipCatalog}
            shouldReduceMotion={shouldReduceMotion}
            header={header}
            rankedValues={rankedValues}
          />
        )}
        {!isDraftActive && (
          <>
            <ScrollView
              bounces={false}
              overScrollMode="never"
              className="-mt-2 min-h-[50%] w-full flex-1"
              contentContainerClassName="grow items-center gap-3 pt-2 xl:gap-5"
            >
              {header}
              <View className="border-player-card-frame bg-player-card-background relative w-full max-w-7xl grow border-4 xl:flex-row xl:flex-wrap xl:content-stretch">
                <PersonalValuesHeader
                  hasComparisons={hasComparisons}
                  parts={headerParts}
                >
                  <View className="xl:bg-player-card-values ml-auto max-w-full shrink-0 items-center justify-center py-1 xl:ml-0 xl:w-1/3 xl:px-3 xl:py-3">
                    <NativeHeroes99Hero
                      appearance={appearance}
                      shouldReduceMotion={shouldReduceMotion}
                      sizeClassName="h-24 w-[min(10rem,max(4rem,calc(45vw-2rem)))] xl:h-32 xl:w-52"
                    />
                  </View>
                </PersonalValuesHeader>
                <View className="min-h-[fontScale(128)] w-full grow xl:w-2/3">
                  <ScrollView
                    nestedScrollEnabled
                    bounces={false}
                    overScrollMode="never"
                    accessibilityLabel={
                      hasComparisons
                        ? PERSONAL_HUB_COPY.rankedList
                        : PERSONAL_HUB_COPY.unrankedList
                    }
                    className="bg-player-card-values h-0 grow"
                  >
                    {(hasComparisons ? topFive : visibleValues).map(
                      renderValue,
                    )}
                    {hasComparisons && remainingValues.length > 0 && (
                      <>
                        <Text className="border-player-card-frame bg-player-card-rank text-player-card-ink border-y-2 px-3 py-2 font-bold">
                          {PERSONAL_HUB_COPY.remainingValues}
                        </Text>
                        {remainingValues.map(renderValue)}
                      </>
                    )}
                  </ScrollView>
                </View>
                {notifications}
              </View>
            </ScrollView>
            <ScrollView
              bounces={false}
              overScrollMode="never"
              className="max-h-[60%] min-h-0 w-full shrink grow-0"
              contentContainerClassName="items-center pr-2 pb-3"
            >
              <NativeHubActions
                isSaving={customValueInvitation?.isSaving === true}
                isNavigationBlocked={isNavigationBlocked}
                isBattlePending={isBattlePending}
                onAddCustomValue={onAddCustomValue}
                onBrowseAllValues={onBrowseAllValues}
                onOpenAchievements={onOpenAchievements}
                onStartBattle={onStartBattle}
                onCustomize={onCustomize}
                onShare={onShare}
              />
            </ScrollView>
          </>
        )}
      </View>
    </MapacheScreen>
  )
}
