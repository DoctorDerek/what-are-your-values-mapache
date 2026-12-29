"use client"

import type { LocalizationCatalog } from "@game/data/src/LocalizationCatalog"
import type { SeethingSwarmRuntimeClipCatalog } from "@game/data/src/SeethingSwarmRuntimeClipCatalog"
import type { RankedValue } from "@game/data/src/ValueRanking"
import resolveValuePortrait from "@game/machines/src/ValuePortrait"
import CatalogValueContent, {
  type CatalogValueParts,
} from "@game/ui/src/CatalogValueContent"
import { cx } from "classix"
import type { StaticImageData } from "next/image"
import type { ReactNode } from "react"
import RankMedal from "@/components/RankMedal"
import ValueAnimalPresentation from "@/components/ValueAnimalPresentation"
import ValueLevelProgress from "@/components/ValueLevelProgress"
import useAnimalAttentionInput from "@/lib/useAnimalAttentionInput"

const parts: CatalogValueParts = {
  Header: ({ portrait, heading, standing, progress }) => (
    <div className="flex min-w-0 flex-wrap items-center gap-2 xl:flex-nowrap xl:gap-5">
      <div className="flex min-w-0 grow basis-24 flex-wrap items-center gap-x-2 gap-y-0.5 xl:contents">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1 max-xl:w-full xl:flex-1 xl:gap-2">
          {heading}
        </div>
        {standing}
        <ValueLevelProgress
          level={progress.level}
          fraction={progress.fraction}
          description={progress.description}
          earned={progress.earned}
          required={progress.required}
          target={progress.target}
        />
      </div>
      {portrait}
    </div>
  ),
  Name: ({ label, language, className, children }) => (
    <h3
      aria-label={label}
      lang={language}
      className={cx(
        className,
        "wrap-anywhere hyphens-auto [hyphenate-limit-chars:6_3_3] max-xl:leading-tight xl:text-4xl xl:uppercase",
      )}
    >
      {children}
    </h3>
  ),
  Text: ({ className, children }) => (
    <span className={className}>{children}</span>
  ),
  Standing: ({ label, rank, className, medal }) => (
    <span className="flex shrink-0 items-center gap-0.5">
      <span className="sr-only">{label}</span>
      <span aria-hidden="true" className={className}>
        #{rank}
      </span>
      {medal && <RankMedal color={medal} />}
    </span>
  ),
  Definition: ({ className, children }) => (
    <p
      className={cx(
        className,
        "wrap-anywhere whitespace-pre-wrap xl:mt-5 xl:border-t-4 xl:pt-[0.6em] xl:text-xl xl:leading-relaxed",
      )}
    >
      {children}
    </p>
  ),
}

export default function AllValuesValueRow({
  rankedValue,
  hasComparisons,
  isHighlighted,
  runtimeClipCatalog,
  shouldReduceMotion,
  localization,
  actions,
}: {
  rankedValue: RankedValue
  hasComparisons: boolean
  isHighlighted: boolean
  runtimeClipCatalog: SeethingSwarmRuntimeClipCatalog<StaticImageData>
  shouldReduceMotion: boolean
  localization: LocalizationCatalog
  actions?: ReactNode
}) {
  const { isAttended, attentionHandlers, tapRequest } = useAnimalAttentionInput(
    undefined,
    "row",
  )
  const { definition } = rankedValue

  return (
    <li
      id={`all-values-row-${definition.id}`}
      tabIndex={-1}
      data-value-row="true"
      {...attentionHandlers}
      className={cx(
        "text-mapache-vivid-dark @container min-w-0 border-4 border-black bg-white p-[min(--spacing(5),2.5%)] shadow-[8px_8px_0px_0px_#000000] outline-none xl:p-7",
        isHighlighted && "ring-mapache-vivid-primary-cyan ring-8",
      )}
    >
      <CatalogValueContent
        value={rankedValue}
        showRank={hasComparisons}
        localization={localization}
        parts={parts}
        portrait={
          <ValueAnimalPresentation
            surface="catalog"
            catalog={runtimeClipCatalog}
            isAttended={isAttended}
            tapRequest={tapRequest}
            portrait={resolveValuePortrait(definition, runtimeClipCatalog)}
            shouldReduceMotion={shouldReduceMotion}
          />
        }
        actions={actions}
      />
    </li>
  )
}
