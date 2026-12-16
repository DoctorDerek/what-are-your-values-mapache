import useLocaleCatalog from "@game/data/src/useLocaleCatalog"
import {
  getValueDisplayName,
  type ActiveValueDefinition,
} from "@game/data/src/Value"
import { getWrappableValueDisplayName } from "@game/data/src/ValueNameTypography"
import { cx } from "classix"
import type { ComponentType, ReactNode } from "react"

export type BattleChoiceHeadingParts = {
  Badges: ComponentType<{ hint: ReactNode; level: ReactNode }>
  Badge: ComponentType<{
    children: ReactNode
    className: string
    hintSide?: "first" | "second"
  }>
  Name: ComponentType<{
    children: string
    label: string
    language?: string
  }>
}

export default function BattleChoiceHeading({
  value,
  level,
  controlHint,
  position,
  parts: { Badges, Badge, Name },
}: {
  value: ActiveValueDefinition
  level: number
  controlHint: ReactNode
  position: "first" | "second"
  parts: BattleChoiceHeadingParts
}) {
  const { interfaceCopy, metadata, values } = useLocaleCatalog()
  return (
    <>
      <Badges
        hint={
          controlHint ? (
            <Badge
              hintSide={position}
              className={cx(
                "min-w-0 border-2 border-transparent py-1 pr-2 text-center text-sm font-black uppercase xl:border-4 xl:py-2 xl:pr-0 xl:text-left xl:text-2xl",
                position === "first" ? "text-black" : "text-white",
              )}
            >
              {controlHint}
            </Badge>
          ) : null
        }
        level={
          <Badge
            className={cx(
              "max-w-full min-w-0 border-2 border-black bg-white px-2 py-1 text-sm font-black text-black shadow-[3px_3px_0px_0px_#000000] xl:border-4 xl:px-4 xl:py-2 xl:text-2xl xl:shadow-[6px_6px_0px_0px_#000000]",
              controlHint ? "ml-auto" : "mx-auto",
            )}
          >
            {interfaceCopy.screen.valueLevel(String(level))}
          </Badge>
        }
      />
      <Name
        label={getValueDisplayName(value, values)}
        language={value.kind === "canonical" ? metadata.languageTag : undefined}
      >
        {getWrappableValueDisplayName(value, values, metadata.languageTag)}
      </Name>
    </>
  )
}
