import SharedHubActions, {
  hubActionIds,
  type HubActionsProps,
} from "@game/ui/src/HubActions"
import { cx } from "classix"
import type { Ref } from "react"
import { Button } from "@/components/ui/button"

export default function HubActions({
  browseAllValuesButtonRef,
  isSaving,
  isNavigationBlocked,
  isBattlePending,
  onAddCustomValue,
  onBrowseAllValues,
  onOpenAchievements,
  onStartBattle,
  onCustomize,
  onShare,
}: HubActionsProps & {
  browseAllValuesButtonRef?: Ref<HTMLButtonElement>
}) {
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
      Group="div"
      renderAction={({
        id,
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
          id={id}
          ref={
            id === hubActionIds.browseAllValues
              ? browseAllValuesButtonRef
              : undefined
          }
          disabled={disabled}
          onClick={onActivate}
          aria-busy={isPending}
          aria-label={accessibilityLabel}
          variant={variant}
          size={variant === "battle" ? "tall" : "sm"}
          textCase="normal-case"
          typographyClassName={textClassName}
          wrap
          className={cx(
            className,
            "max-xl:min-h-11 max-xl:py-0.5 max-xl:text-balance",
            variant === "battle"
              ? "max-xl:basis-32 max-xl:px-[min(0.5rem,2%)]"
              : "max-xl:px-1",
          )}
        >
          <span className={isPending ? "invisible" : undefined}>{label}</span>
          {isPending && (
            <span className="absolute inset-0 flex items-center justify-center text-lg">
              {pendingLabel}
            </span>
          )}
        </Button>
      )}
    />
  )
}
