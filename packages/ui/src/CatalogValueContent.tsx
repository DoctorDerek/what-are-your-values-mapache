import type { LocalizationCatalog } from "@game/data/src/LocalizationCatalog"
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
import { getLevelProgressFromXP } from "@game/utils/src/LevelMath"
import type { ComponentType, ReactNode } from "react"

export function getCatalogProgress(
  totalXp: number,
  localization: LocalizationCatalog,
) {
  const { screen } = localization.interfaceCopy
  const {
    level,
    earnedXpTowardNextLevel: earned,
    requiredXpForNextLevel: required,
  } = getLevelProgressFromXP(totalXp)
  const nextLevel = String(level + 1)

  return {
    level: screen.valueLevel(String(level)),
    fraction: screen.xpFraction(String(earned), String(required)),
    target: screen.xpTowardLevel(nextLevel),
    description: screen.levelProgress(
      String(level),
      String(earned),
      String(required),
      nextLevel,
    ),
    earned,
    required,
  }
}

export type CatalogProgress = ReturnType<typeof getCatalogProgress>

type CatalogText = { className: string; children: string }

export type CatalogValueParts = {
  Header: ComponentType<{
    portrait: ReactNode
    heading: ReactNode
    standing: ReactNode
    progress: CatalogProgress
  }>
  Name: ComponentType<CatalogText & { label: string; language?: string }>
  Text: ComponentType<CatalogText>
  Standing: ComponentType<{
    label: string
    rank: number
    className: string
    medal: ValueRankMedalColor | undefined
  }>
  Definition: ComponentType<CatalogText>
}

export default function CatalogValueContent({
  value,
  localization,
  showRank,
  parts: { Header, Name, Text, Standing, Definition },
  portrait,
  actions,
}: {
  value: RankedValue
  localization: LocalizationCatalog
  showRank: boolean
  parts: CatalogValueParts
  portrait: ReactNode
  actions?: ReactNode
}) {
  const { definition, rank, progress } = value
  const { values, metadata, interfaceCopy } = localization
  const { medal, accessibleLabel } = getValueRankPresentation(
    rank,
    interfaceCopy.rank,
  )

  return (
    <>
      <Header
        portrait={portrait}
        heading={
          <>
            <Name
              label={getValueDisplayName(definition, values)}
              language={
                definition.kind === "canonical"
                  ? metadata.languageTag
                  : undefined
              }
              className="min-w-0 text-lg font-black"
            >
              {getWrappableValueDisplayName(
                definition,
                values,
                metadata.languageTag,
                "catalog",
              )}
            </Name>
            {definition.kind === "custom" && (
              <Text className="bg-mapache-vivid-primary-cyan border-2 border-black px-1 text-sm font-black text-black uppercase xl:border-4 xl:px-3 xl:py-2 xl:text-lg">
                {interfaceCopy.screen.yours}
              </Text>
            )}
          </>
        }
        standing={
          showRank && (
            <Standing
              label={accessibleLabel}
              rank={rank}
              medal={medal?.color}
              className="bg-mapache-vivid-secondary-purple px-0.5 py-1 text-sm leading-none font-black text-white tabular-nums"
            />
          )
        }
        progress={getCatalogProgress(progress.totalXp, localization)}
      />
      {actions}
      <Definition className="mt-1 border-t-2 border-black pt-1 text-base leading-snug font-bold">
        {`“${getValueDisplayDefinition(definition, values)}”`}
      </Definition>
    </>
  )
}
