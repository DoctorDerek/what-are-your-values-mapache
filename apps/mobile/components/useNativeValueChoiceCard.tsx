import useLocaleCatalog from "@game/data/src/useLocaleCatalog"
import {
  getValueDisplayDefinition,
  type ActiveValueDefinition,
  type ValueId,
} from "@game/data/src/Value"
import { getValueChoiceAccessibilityLabel } from "@game/machines/src/BattleAccessibilityPresentation"
import type { BattleRewardPresentation } from "@game/machines/src/BattleRewardPresentation"
import type { ValueChoicePosition } from "@game/machines/src/PlayerSettingsPresentation"
import BattleChoiceHeading, {
  type BattleChoiceHeadingParts,
} from "@game/ui/src/BattleChoiceHeading"
import { cx } from "classix"
import { useState, type ReactNode, type Ref } from "react"
import { Pressable, View } from "react-native"
import { Text } from "@/components/ui/text"

const battleSpacing =
  "[--battle-space:min(8px,max(0px,calc((100vh-440px)/25)))]"

const headingParts: BattleChoiceHeadingParts = {
  Badges: ({ hint, level }) => (
    <View className="w-full min-w-0 flex-row flex-wrap items-start gap-x-2">
      {hint}
      {level}
    </View>
  ),
  Badge: ({ children, className, hintSide }) => (
    <Text aria-hidden={hintSide !== undefined} className={className}>
      {children}
    </Text>
  ),
  Name: ({ children, label, language }) => (
    <Text
      accessibilityLabel={label}
      accessibilityLanguage={language}
      variant="h2"
      className={cx(
        battleSpacing,
        "w-full min-w-0 py-(--battle-space) text-center text-2xl leading-tight font-black text-white text-shadow-[4px_4px_0px_#000000] xl:py-0 xl:text-5xl xl:leading-[56px] xl:text-shadow-[6px_6px_0px_#000000]",
      )}
      android_hyphenationFrequency="full"
      lineBreakStrategyIOS="push-out"
      textBreakStrategy="balanced"
    >
      {children}
    </Text>
  ),
}

export type NativeBattleChoice = {
  value: ActiveValueDefinition
  level: number
  controlHint: string | null
  combatant?: (isAttended: boolean, reward?: ReactNode) => ReactNode
}

export type NativeBattleInteraction = {
  winnerId: ValueId | null
  isEnabled: boolean
  isAnimating: boolean
  reward?: BattleRewardPresentation | null
  onActivate: (valueId: ValueId) => void
}

export default function useNativeValueChoiceCard({
  position,
  value,
  level,
  controlHint,
  winnerId,
  isEnabled,
  isAnimating,
  combatant,
  reward,
  onActivate,
  choiceRef,
}: NativeBattleChoice &
  NativeBattleInteraction & {
    position: ValueChoicePosition
    choiceRef?: Ref<View>
  }) {
  const localizedCopy = useLocaleCatalog()
  const isFirst = position === "first"
  const isWinner = isAnimating && winnerId === value.id
  const [isHovered, setIsHovered] = useState(false)
  const [isFocused, setIsFocused] = useState(false)
  const displayDefinition = getValueDisplayDefinition(
    value,
    localizedCopy.values,
  )
  const handleActivate = () => onActivate(value.id)
  const column = cx(
    battleSpacing,
    "relative min-w-0 flex-1 items-center",
    isFirst
      ? "border-r-8 border-black bg-mapache-vivid-primary-cyan"
      : "bg-mapache-vivid-primary-raspberry",
  )
  const highlighted = isWinner || (isEnabled && isFocused)

  return {
    choice: (
      <Pressable
        ref={choiceRef}
        accessibilityHint={displayDefinition}
        accessibilityLabel={getValueChoiceAccessibilityLabel({
          localization: localizedCopy,
          position,
          value,
          level,
        })}
        accessibilityRole="button"
        accessibilityState={{ disabled: !isEnabled, selected: isWinner }}
        className={cx(
          column,
          "px-2 pt-[max(4px,calc(3*var(--battle-space)))] xl:px-8 xl:pt-6",
        )}
        disabled={!isEnabled}
        onPress={handleActivate}
        onHoverIn={() => setIsHovered(true)}
        onHoverOut={() => setIsHovered(false)}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
      >
        <BattleChoiceHeading
          value={value}
          level={level}
          controlHint={controlHint}
          position={position}
          parts={headingParts}
        />
        <Text
          android_hyphenationFrequency="full"
          className={cx(
            battleSpacing,
            "w-full max-w-2xl border-2 border-white/20 bg-black/40 px-1 py-[max(4px,var(--battle-space))] text-center text-base leading-snug font-bold text-white text-shadow-[2px_2px_0px_#000000] xl:mt-6 xl:p-6 xl:text-xl xl:leading-relaxed",
          )}
        >
          “{displayDefinition}”
        </Text>
        {highlighted && (
          <View
            pointerEvents="none"
            aria-hidden
            className={cx(
              "absolute inset-0 border-x-4 border-t-4 border-white",
              !combatant && "border-b-4",
            )}
          />
        )}
      </Pressable>
    ),
    arena: combatant ? (
      <Pressable
        accessible={false}
        focusable={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        disabled={!isEnabled}
        onPress={handleActivate}
        onPointerEnter={(event) => {
          if (event.nativeEvent.pointerType !== "touch") setIsHovered(true)
        }}
        onPointerLeave={() => setIsHovered(false)}
        onPointerCancel={() => setIsHovered(false)}
        className={cx(
          column,
          "pt-[max(4px,calc(2*var(--battle-space)))] pb-[min(48px,max(32px,calc(8*var(--battle-space))))] xl:pt-4 xl:pb-12",
          isWinner ? "z-30" : "z-20",
        )}
      >
        {combatant(
          isEnabled && (isHovered || isFocused),
          reward?.valueId === value.id ? (
            <View className="border-2 border-black bg-white px-1">
              <Text className="text-center text-xs leading-4 font-black text-black xl:text-base">
                {reward.label}
              </Text>
            </View>
          ) : null,
        )}
        {highlighted && (
          <View
            pointerEvents="none"
            className="absolute inset-0 border-x-4 border-b-4 border-white"
          />
        )}
      </Pressable>
    ) : null,
  }
}
