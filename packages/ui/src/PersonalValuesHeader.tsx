import useLocaleCatalog from "@game/data/src/useLocaleCatalog"
import type { ElementType, ReactNode } from "react"

type HeaderText = { children: string; className: string }

export type PersonalValuesHeaderParts = {
  Group: ElementType<{ children?: ReactNode; className?: string }>
  Title: ElementType<HeaderText>
  Notice: ElementType<HeaderText>
}

export default function PersonalValuesHeader({
  hasComparisons,
  parts: { Group, Title, Notice },
  children,
}: {
  hasComparisons: boolean
  parts: PersonalValuesHeaderParts
  children: ReactNode
}) {
  const { hub } = useLocaleCatalog()
  return (
    <Group className="flex flex-row flex-wrap items-center xl:contents">
      <Group className="native:shrink-0 native:basis-[fontScale(136)] max-w-full min-w-0 flex-[1_1_8.5rem] self-center py-1 pr-1 pl-3 xl:col-span-2 xl:row-start-1 xl:w-full xl:flex-none xl:py-4 xl:pr-3">
        <Title className="text-player-card-ink text-[length:min(var(--text-2xl),max(var(--text-lg),5.625vw))] leading-tight font-black max-xl:text-balance max-xl:wrap-anywhere xl:text-center xl:text-3xl">
          {hasComparisons ? hub.rankedTitle : hub.unrankedTitle}
        </Title>
        {!hasComparisons && (
          <Notice className="text-player-card-muted mt-2 text-sm xl:text-center">
            {hub.unrankedNotice}
          </Notice>
        )}
      </Group>
      {children}
    </Group>
  )
}
