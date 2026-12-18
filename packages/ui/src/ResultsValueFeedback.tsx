import useLocaleCatalog from "@game/data/src/useLocaleCatalog"
import type { ActiveValueDefinition } from "@game/data/src/Value"
import { getWrappableValueDisplayName } from "@game/data/src/ValueNameTypography"
import type { ValueRankMedalColor } from "@game/data/src/ValueRankMedal"
import { getLevelProgressFromXP } from "@game/utils/src/LevelMath"
import type { ComponentType, ReactNode } from "react"

export const RESULTS_TRAVEL_INSET = "mx-[6%]"

type FeedbackPart = ComponentType<{ className: string; children: ReactNode }>
export type ResultsValueFeedbackParts = {
  Layout: ComponentType<{
    name: string
    standing: ReactNode
    level: ReactNode
    children: ReactNode
  }>
  Group: FeedbackPart
  Text: FeedbackPart
  Counter: ComponentType<{ rank: number; placeholder: string }>
  Medal: ComponentType<{ color: ValueRankMedalColor | null }>
}

export default function ResultsValueFeedback({
  definition,
  rank,
  rankLabelPlaceholder,
  medal,
  totalXp,
  integer,
  parts: { Layout, Group, Text, Counter, Medal },
  children,
}: {
  definition: ActiveValueDefinition
  rank: number
  rankLabelPlaceholder: string
  medal: ValueRankMedalColor | null
  totalXp: number
  integer: (value: number) => string
  parts: ResultsValueFeedbackParts
  children: ReactNode
}) {
  const { values, metadata, interfaceCopy } = useLocaleCatalog()
  const { level, earnedXpTowardNextLevel, requiredXpForNextLevel } =
    getLevelProgressFromXP(totalXp)

  return (
    <Layout
      name={getWrappableValueDisplayName(
        definition,
        values,
        metadata.languageTag,
      )}
      standing={
        <Group className="flex max-w-full flex-row flex-wrap items-center gap-x-0.5 xl:order-first xl:shrink-0 xl:flex-col xl:gap-y-0.5">
          <Counter rank={rank} placeholder={rankLabelPlaceholder} />
          <Medal color={medal} />
        </Group>
      }
      level={
        <Text className="text-mapache-vivid-dark text-sm font-bold">
          {interfaceCopy.screen.valueLevel(integer(level))}
        </Text>
      }
    >
      {children}
      <Text className="text-mapache-vivid-dark text-xs">
        {interfaceCopy.screen.xpFraction(
          integer(earnedXpTowardNextLevel),
          integer(requiredXpForNextLevel),
        )}
      </Text>
    </Layout>
  )
}
