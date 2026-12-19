import SharedHubActions, {
  hubActionIds,
  type HubActionGroupProps,
  type HubActionsProps,
} from "@game/ui/src/HubActions"
import { cx } from "classix"
import type { Ref } from "react"
import { Button } from "@/components/ui/button"

function HubActionGroup({ children, className }: HubActionGroupProps) {
  return <div className={cx(className, "max-xl:gap-3")}>{children}</div>
}

export default function HubActions({
  browseAllValuesButtonRef,
  ...props
}: HubActionsProps & {
  browseAllValuesButtonRef?: Ref<HTMLButtonElement>
}) {
  return (
    <SharedHubActions
      {...props}
      Group={HubActionGroup}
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
          typographyClassName={cx(
            textClassName,
            variant === "battle"
              ? "max-xl:text-[clamp(1.25rem,6.25vw,1.5rem)]"
              : "max-xl:text-[clamp(0.875rem,4.375vw,1rem)]",
          )}
          wrap
          className={cx(
            className,
            "max-xl:min-h-11 max-xl:py-0.5 max-xl:leading-[1.15] max-xl:text-balance",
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
