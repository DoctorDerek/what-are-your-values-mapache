"use client"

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
import { forwardRef, useId, type ReactNode } from "react"
import { handleBattleReadingKeyDown } from "@/lib/BattleReadingInput"
import useAnimalAttentionInput from "@/lib/useAnimalAttentionInput"

const headingParts: BattleChoiceHeadingParts = {
  Badges: ({ hint, level }) => (
    <span className="col-start-1 row-start-1 flex min-w-0 flex-wrap items-start justify-between gap-x-2 xl:contents">
      {hint ? (
        <span
          aria-hidden="true"
          className="max-w-full min-w-0 xl:float-left xl:grid xl:w-(--choice-side-width) xl:max-w-none"
        >
          <span className="xl:col-start-1 xl:row-start-1">{hint}</span>
          <span className="hidden xl:invisible xl:col-start-1 xl:row-start-1 xl:block">
            {level}
          </span>
        </span>
      ) : null}
      <span
        className={
          hint
            ? "ml-auto max-w-full xl:float-right xl:ml-0 xl:grid xl:w-(--choice-side-width) xl:max-w-none"
            : "block w-full xl:float-left"
        }
      >
        {hint ? (
          <span
            aria-hidden="true"
            className="hidden xl:invisible xl:col-start-1 xl:row-start-1 xl:block"
          >
            {hint}
          </span>
        ) : null}
        <span className="xl:col-start-1 xl:row-start-1">{level}</span>
      </span>
    </span>
  ),
  Badge: ({ children, className, hintSide }) => (
    <span
      className={cx(
        "block [overflow-wrap:anywhere]",
        !hintSide && "w-fit",
        hintSide === "first" && "drop-shadow-[1px_1px_0px_#ffffff]",
        hintSide === "second" && "drop-shadow-[1px_1px_0px_#000000]",
        className,
      )}
    >
      {children}
    </span>
  ),
  Name: ({ label, language, children }) => (
    <h2
      aria-label={label}
      lang={language}
      className="col-start-1 row-start-2 mx-auto flow-root w-full max-w-full min-w-[min(100%,12rem)] py-(--battle-space) pr-[0.5ch] leading-tight font-black break-words hyphens-auto text-white drop-shadow-[4px_4px_0px_#000000] [hyphenate-limit-chars:6_3_3] xl:w-max xl:py-0 xl:pr-0 xl:drop-shadow-[6px_6px_0px_#000000]"
    >
      {children}
    </h2>
  ),
}

type ValueChoiceCardProps = {
  position: ValueChoicePosition
  value: ActiveValueDefinition
  level: number
  winnerId: ValueId | null
  isEnabled: boolean
  isAnimating: boolean
  controlHint: ReactNode
  combatant?: (isAttended: boolean, reward?: ReactNode) => ReactNode
  reward?: BattleRewardPresentation | null
  onActivate: (valueId: ValueId) => void
  onFocus: (valueId: ValueId) => void
}

export const ValueChoiceCard = forwardRef<
  HTMLButtonElement,
  ValueChoiceCardProps
>(function ValueChoiceCard(
  {
    position,
    value,
    level,
    winnerId,
    isEnabled,
    isAnimating,
    controlHint,
    combatant,
    reward,
    onActivate,
    onFocus,
  },
  ref,
) {
  const localizedCopy = useLocaleCatalog()
  const isFirst = position === "first"
  const { isAttended, attentionHandlers, acceptsClick } =
    useAnimalAttentionInput()
  const isWinner = isAnimating && winnerId === value.id
  const positionClasses = isFirst
    ? "bg-mapache-vivid-primary-cyan col-start-1 border-r-8 border-black"
    : "bg-mapache-vivid-primary-raspberry col-start-2"
  const accessibleDefinitionId = useId()
  const choiceId = useId()

  return (
    <div
      data-value-card={value.id}
      {...attentionHandlers}
      onFocus={(event) => {
        attentionHandlers.onFocus(event)
        onFocus(value.id)
      }}
      onClickCapture={(event) => {
        if (acceptsClick(event)) return
        event.preventDefault()
        event.stopPropagation()
      }}
      className="group/choice contents [--choice-focus-width:8px]"
    >
      <label
        htmlFor={choiceId}
        className={cx(
          positionClasses,
          "relative row-span-4 row-start-1 grid min-h-0 min-w-0 grid-rows-subgrid px-[min(0.75rem,5%)] text-center xl:px-8",
          isEnabled ? "cursor-pointer" : "cursor-default",
        )}
      >
        {/* Regression guard: the empty grid item anchors the name’s first baseline even when its Level badge wraps above it. */}
        <button
          ref={ref}
          id={choiceId}
          type="button"
          aria-label={getValueChoiceAccessibilityLabel({
            localization: localizedCopy,
            position,
            value,
            level,
          })}
          aria-describedby={accessibleDefinitionId}
          disabled={!isEnabled}
          onClick={() => onActivate(value.id)}
          className="row-span-2 row-start-2 grid w-full min-w-0 shrink-0 cursor-pointer grid-cols-1 grid-rows-subgrid items-start self-stretch text-center text-[clamp(1.5rem,min(5vw,7dvh),2.5rem)] leading-tight outline-none disabled:cursor-default xl:row-end-auto xl:grid-rows-none xl:items-baseline xl:self-start xl:text-[clamp(2rem,3.25vw,4rem)] xl:[--choice-side-width:clamp(25%,--spacing(40),50%)] xl:before:col-start-1 xl:before:row-start-1 xl:before:h-[3lh]"
        >
          <span
            aria-hidden="true"
            data-card-focus-outline="value"
            className={cx(
              "pointer-events-none absolute inset-0 z-40 hidden border-x-(length:--choice-focus-width) border-white group-has-[button:enabled:focus]/choice:block",
              isFirst && "-right-[8px]",
              combatant
                ? "border-t-(length:--choice-focus-width)"
                : "border-y-(length:--choice-focus-width)",
            )}
          />
          <div className="contents w-full min-w-0 xl:col-start-1 xl:row-start-1 xl:flow-root">
            <BattleChoiceHeading
              value={value}
              level={level}
              controlHint={controlHint}
              position={position}
              parts={headingParts}
            />
          </div>
        </button>
        <p
          id={accessibleDefinitionId}
          tabIndex={0}
          data-controller-scroll
          onKeyDown={handleBattleReadingKeyDown}
          className="row-start-4 mx-auto max-h-full min-h-0 w-full max-w-2xl self-start overflow-y-auto overscroll-contain border-2 border-white/20 bg-black/40 px-[min(0.75rem,3%)] py-[max(4px,var(--battle-space))] text-(length:--battle-definition-font-size) leading-snug font-bold [overflow-wrap:anywhere] break-words hyphens-auto whitespace-pre-wrap text-white drop-shadow-[2px_2px_0px_#000000] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white xl:p-6 xl:leading-relaxed"
        >
          “{getValueDisplayDefinition(value, localizedCopy.values)}”
        </p>
      </label>
      {combatant ? (
        <label
          data-battle-arena-side={position}
          htmlFor={choiceId}
          aria-hidden="true"
          className={cx(
            "relative row-span-4 row-start-5 grid min-w-0 grid-rows-subgrid justify-items-center",
            isEnabled ? "cursor-pointer" : "cursor-default",
            isWinner ? "z-30" : "z-20",
            isFirst
              ? "bg-mapache-vivid-primary-cyan col-start-1 after:absolute after:inset-y-0 after:right-0 after:w-2 after:bg-black"
              : "bg-mapache-vivid-primary-raspberry col-start-2",
          )}
        >
          <span className="@container row-start-2 flex w-full flex-col items-center">
            <span
              aria-hidden="true"
              data-card-focus-outline="animal"
              className="pointer-events-none absolute inset-0 z-40 hidden border-x-(length:--choice-focus-width) border-b-(length:--choice-focus-width) border-white group-has-[button:enabled:focus]/choice:block"
            />
            {combatant(
              isEnabled && isAttended,
              reward ? (
                <span className="block border-2 border-black bg-white px-1 text-center text-xs leading-4 font-black whitespace-nowrap text-black xl:text-base">
                  {reward.label}
                </span>
              ) : null,
            )}
          </span>
        </label>
      ) : null}
    </div>
  )
})
