import SharedHubActions, { type HubActionsProps } from "@game/ui/src/HubActions"
import { cx } from "classix"
import { View } from "react-native"
import { Button } from "@/components/ui/button"
import { Text } from "@/components/ui/text"

export default function NativeHubActions({
  isSaving,
  isNavigationBlocked,
  isBattlePending,
  onAddCustomValue,
  onBrowseAllValues,
  onOpenAchievements,
  onStartBattle,
  onCustomize,
  onShare,
}: HubActionsProps) {
  return (
    <SharedHubActions
      isSaving={isSaving}
      isNavigationBlocked={isNavigationBlocked}
      isBattlePending={isBattlePending}
      onAddCustomValue={onAddCustomValue}
      onBrowseAllValues={onBrowseAllValues}
      onOpenAchievements={onOpenAchievements}
      onStartBattle={onStartBattle}
      onCustomize={onCustomize}
      onShare={onShare}
      Group={View}
      renderAction={({
        label,
        pendingLabel,
        accessibilityLabel,
        isPending,
        disabled,
        onActivate,
        variant,
        className,
        textClassName,
      }) => (
        <Button
          disabled={disabled}
          onPress={onActivate}
          accessibilityState={{ busy: isPending }}
          accessibilityLabel={accessibilityLabel ?? label}
          variant={variant === "battle" ? "default" : variant}
          size={variant === "battle" ? "default" : "compact"}
          className={cx(
            className,
            "min-h-11 py-0.5",
            variant === "battle"
              ? "xl:basis-readable-action basis-[fontScale(128)] px-2 xl:min-h-14 xl:px-5 xl:py-3"
              : "px-1 xl:min-h-12 xl:px-4 xl:py-2",
          )}
        >
          <Text
            android_hyphenationFrequency="normal"
            textBreakStrategy="balanced"
            lineBreakStrategyIOS="standard"
            className={cx(
              "max-w-full text-center",
              textClassName,
              variant === "battle" ? "text-white" : "text-black",
              isPending && "opacity-0",
            )}
          >
            {label}
          </Text>
          {isPending && (
            <View
              pointerEvents="none"
              className="absolute inset-0 items-center justify-center"
            >
              <Text className="text-center text-lg font-black text-white">
                {pendingLabel}
              </Text>
            </View>
          )}
        </Button>
      )}
    />
  )
}
