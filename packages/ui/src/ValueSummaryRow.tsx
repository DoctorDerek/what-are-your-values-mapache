import type { SeethingSwarmAnimalPresentationSize } from "@game/data/src/SeethingSwarmAnimalPresentation"
import useLocaleCatalog from "@game/data/src/useLocaleCatalog"
import {
  getValueDisplayDefinition,
  getValueDisplayName,
} from "@game/data/src/Value"
import { getWrappableValueDisplayName } from "@game/data/src/ValueNameTypography"
import type { RankedValue } from "@game/data/src/ValueRanking"
import {
  getValueRankPresentation,
  type ValueRankMedalColor,
} from "@game/data/src/ValueRankMedal"
import { getLevelFromXP } from "@game/utils/src/LevelMath"
import { cx } from "classix"
import type { ComponentType, ReactNode } from "react"

type SummaryChildren = { children: ReactNode; className: string }
export type ValueSummaryPresentation = "hub" | "matching"
export type ValueSummaryRowParts = {
  Frame: ComponentType<SummaryChildren>
  Group: ComponentType<SummaryChildren>
  Name: ComponentType<SummaryChildren & { accessibilityLabel: string }>
  Text: ComponentType<SummaryChildren & { accessibilityLabel?: string }>
  Medal: ComponentType<{ color: ValueRankMedalColor }>
}

export default function ValueSummaryRow({
  value,
  hasComparisons,
  presentation = "hub",
  renderAnimal,
  parts,
}: {
  value: RankedValue
  hasComparisons: boolean
  presentation?: ValueSummaryPresentation
  renderAnimal: (size: SeethingSwarmAnimalPresentationSize) => ReactNode
  parts: ValueSummaryRowParts
}) {
  const localization = useLocaleCatalog()
  const { Frame, Group, Name, Text, Medal } = parts
  const isMatching = presentation === "matching"
  const displayName = getValueDisplayName(value.definition, localization.values)
  const definition = getValueDisplayDefinition(
    value.definition,
    localization.values,
  )
  const { medal, accessibleLabel } = getValueRankPresentation(
    value.rank,
    localization.interfaceCopy.rank,
  )

  const rank = (
    <Group
      className={cx(
        "min-w-7 shrink-0 flex-row items-center gap-1 xl:flex-col",
        hasComparisons ? "flex" : "hidden xl:flex",
      )}
    >
      {hasComparisons && (
        <>
          <Text
            accessibilityLabel={accessibleLabel}
            className={cx(
              "text-player-card-ink min-w-0 px-1 text-center text-sm whitespace-nowrap tabular-nums xl:min-w-full xl:px-0 xl:text-lg",
              value.rank <= 5 && "bg-player-card-rank",
            )}
          >
            #{value.rank}
          </Text>
          {medal && <Medal color={medal.color} />}
        </>
      )}
    </Group>
  )
  const details = (
    <Group
      className={
        isMatching
          ? "contents"
          : "native:shrink-0 native:basis-[fontScale(96)] max-w-full min-w-0 shrink grow basis-24 [overflow-wrap:anywhere] xl:order-last xl:basis-32"
      }
    >
      <Group
        className={cx(
          "flex min-w-0 flex-row flex-wrap items-baseline gap-y-1",
          isMatching
            ? "shrink grow basis-32 gap-x-3 xl:grow-0 xl:basis-auto"
            : "gap-x-1.5 xl:gap-x-3",
        )}
      >
        <Name
          accessibilityLabel={displayName}
          className={
            isMatching
              ? "text-mapache-vivid-dark min-w-0 shrink text-base leading-snug font-black wrap-anywhere hyphens-manual"
              : "text-player-card-ink min-w-0 shrink text-[length:min(var(--text-lg),max(var(--text-base),5vw))] leading-tight font-black max-xl:hyphens-manual xl:text-2xl"
          }
        >
          {getWrappableValueDisplayName(
            value.definition,
            localization.values,
            localization.metadata.languageTag,
          )}
        </Name>
        {!isMatching && (
          <Text className="text-player-card-muted text-xs xl:text-sm">
            {localization.hub.level(getLevelFromXP(value.progress.totalXp))}
          </Text>
        )}
      </Group>
      <Text
        className={
          isMatching
            ? "text-mapache-vivid-dark mt-1 w-full basis-full text-base leading-relaxed wrap-anywhere xl:mt-0 xl:w-auto xl:min-w-0 xl:shrink xl:grow xl:basis-0"
            : "text-player-card-muted mt-1 text-xs leading-snug xl:text-base"
        }
      >
        {isMatching ? `“${definition}”` : definition}
      </Text>
    </Group>
  )

  const animal = (
    <Group className={isMatching ? "shrink-0" : "mx-auto shrink-0 xl:mx-0"}>
      {renderAnimal(isMatching ? "miniature" : "standard")}
    </Group>
  )

  return (
    <Frame
      className={cx(
        "flex min-w-0 flex-row flex-wrap items-center",
        isMatching
          ? "gap-x-3 gap-y-1 border-t border-black/20 py-3 xl:gap-x-4"
          : "border-player-card-frame gap-1 border-b p-1 xl:gap-3 xl:px-4 xl:py-2",
      )}
    >
      {isMatching ? (
        <>
          {animal}
          {details}
        </>
      ) : (
        <>
          <Group className="native:basis-[fontScale(96)] flex max-w-full min-w-0 grow basis-24 flex-row flex-wrap items-center gap-1 xl:contents">
            {rank}
            {details}
          </Group>
          {animal}
        </>
      )}
    </Frame>
  )
}
