import useLocaleCatalog from "@game/data/src/useLocaleCatalog"
import { getLevelProgressFromXP } from "@game/utils/src/LevelMath"
import { Progress } from "@/components/ui/progress"

export default function ValueLevelProgress({ totalXp }: { totalXp: number }) {
  const localizedCopy = useLocaleCatalog()

  const { level, earnedXpTowardNextLevel, requiredXpForNextLevel } =
    getLevelProgressFromXP(totalXp)
  return (
    <div
      aria-label={localizedCopy.interfaceCopy.screen.levelProgress(
        String(level),
        String(earnedXpTowardNextLevel),
        String(requiredXpForNextLevel),
        String(level + 1),
      )}
      className="text-mapache-vivid-primary-raspberry contents font-bold xl:order-last xl:flex xl:w-44 xl:max-w-full xl:shrink-0 xl:flex-wrap xl:items-center xl:gap-x-3 xl:gap-y-1 xl:border-4 xl:border-black xl:bg-white xl:p-2 xl:font-black xl:uppercase xl:[--xp-column:10cqi]"
    >
      <span className="min-w-0 text-sm wrap-anywhere xl:basis-full xl:text-xl">
        <span className="xl:block xl:w-fit xl:max-w-full xl:min-w-[min(100%,calc(var(--xp-column)*1.5))] xl:text-right">
          {localizedCopy.interfaceCopy.screen.valueLevel(String(level))}
        </span>
      </span>
      <Progress
        aria-label={localizedCopy.interfaceCopy.screen.xpTowardLevel(
          String(level + 1),
        )}
        value={earnedXpTowardNextLevel}
        max={requiredXpForNextLevel}
        className="h-2 min-w-0 grow basis-full border border-black bg-white xl:h-3 xl:basis-[min(--spacing(24),var(--xp-column))] xl:border-2"
        indicatorClassName="bg-mapache-vivid-primary-raspberry transition-transform"
      />
      <span className="max-w-full min-w-0 text-sm wrap-anywhere xl:text-base">
        {localizedCopy.interfaceCopy.screen.xpFraction(
          String(earnedXpTowardNextLevel),
          String(requiredXpForNextLevel),
        )}
      </span>
    </div>
  )
}
