"use client"

import type { Heroes99Appearance } from "@game/data/src/Heroes99Appearance"
import { projectHubValues } from "@game/data/src/HubValueProjection"
import type { SeethingSwarmRuntimeClipCatalog } from "@game/data/src/SeethingSwarmRuntimeClipCatalog"
import useLocaleCatalog from "@game/data/src/useLocaleCatalog"
import type { RankedValue } from "@game/data/src/ValueRanking"
import PersonalValuesHeader, {
  type PersonalValuesHeaderParts,
} from "@game/ui/src/PersonalValuesHeader"
import type { StaticImageData } from "next/image"
import type { Ref } from "react"
import Heroes99Hero from "@/components/Heroes99Hero"
import PersonalValueRow from "@/components/PersonalValueRow"

const headerParts: PersonalValuesHeaderParts = {
  Group: "div",
  Title: ({ children, className }) => (
    <h2 id="your-values-heading" className={className}>
      {children}
    </h2>
  ),
  Notice: "p",
}

export default function PersonalValuesCard({
  appearance,
  rankedValues,
  catalog,
  shouldReduceMotion,
  inert,
  rosterRef,
}: {
  appearance: Heroes99Appearance
  rankedValues: readonly RankedValue[]
  catalog: SeethingSwarmRuntimeClipCatalog<StaticImageData>
  shouldReduceMotion: boolean
  inert?: boolean
  rosterRef?: Ref<HTMLDivElement>
}) {
  const localizedCopy = useLocaleCatalog()
  const PERSONAL_HUB_COPY = localizedCopy.hub

  const { hasComparisons, visibleValues, topFive, remainingValues } =
    projectHubValues(rankedValues)
  const renderValue = (value: RankedValue) => (
    <PersonalValueRow
      key={value.definition.id}
      value={value}
      hasComparisons={hasComparisons}
      catalog={catalog}
      shouldReduceMotion={shouldReduceMotion}
    />
  )
  return (
    <section
      inert={inert}
      aria-labelledby="your-values-heading"
      className="border-player-card-frame bg-player-card-background grid min-h-min w-full max-w-7xl min-w-0 flex-1 grid-cols-1 grid-rows-[auto_minmax(max(3rem,calc(13rem-160px)),1fr)] border-4 inert:opacity-50 xl:grid-cols-[minmax(12rem,1fr)_minmax(0,3fr)]"
    >
      <PersonalValuesHeader hasComparisons={hasComparisons} parts={headerParts}>
        <div className="xl:bg-player-card-values ml-auto flex min-h-0 w-[clamp(4rem,calc(45vw-2rem),10rem)] max-w-full shrink-0 items-center justify-center py-1 xl:col-start-1 xl:row-start-2 xl:ml-0 xl:w-auto xl:p-4">
          <Heroes99Hero
            appearance={appearance}
            shouldReduceMotion={shouldReduceMotion}
            className="h-24 w-full xl:h-32"
          />
        </div>
      </PersonalValuesHeader>
      <div
        role="region"
        ref={rosterRef}
        aria-label={
          hasComparisons
            ? PERSONAL_HUB_COPY.rankedList
            : PERSONAL_HUB_COPY.unrankedList
        }
        tabIndex={0}
        data-controller-scroll
        className="bg-player-card-values col-start-1 row-start-2 min-h-0 min-w-0 overflow-y-auto overscroll-contain [contain:size] focus-visible:outline-4 focus-visible:-outline-offset-4 xl:col-start-2"
      >
        <ol>{(hasComparisons ? topFive : visibleValues).map(renderValue)}</ol>
        {hasComparisons && remainingValues.length > 0 && (
          <>
            <h3 className="border-player-card-frame bg-player-card-rank text-player-card-ink border-y-2 px-3 py-2 font-bold">
              {PERSONAL_HUB_COPY.remainingValues}
            </h3>
            <ol start={topFive.length + 1}>
              {remainingValues.map(renderValue)}
            </ol>
          </>
        )}
      </div>
    </section>
  )
}
